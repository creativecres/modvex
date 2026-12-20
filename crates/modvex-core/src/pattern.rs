use crate::geometry::PointMm;
use crate::grading::{GradeDimension, GradeSelection};
use crate::measurement::{Increment, Measurement};
use crate::profile::MeasurementProfile;
use crate::seam::{JoinStyle, SeamSide};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Document {
    pub schema_version: u32,
    pub id: Uuid,
    pub name: String,
    pub measurements: Vec<Measurement>,
    /// Named values in the `increment` namespace, evaluated in the same
    /// dependency graph as measurements.
    #[serde(default)]
    pub increments: Vec<Increment>,
    pub construction_points: Vec<ConstructionPoint>,
    #[serde(default)]
    pub pieces: Vec<Piece>,
    #[serde(default)]
    pub segments: Vec<StraightSegment>,
    #[serde(default)]
    pub curves: Vec<CubicCurve>,
    #[serde(default)]
    pub grade_dimensions: Vec<GradeDimension>,
    #[serde(default)]
    pub grade_selection: Vec<GradeSelection>,
    #[serde(default)]
    pub measurement_profiles: Vec<MeasurementProfile>,
    /// Draft blocks: independent construction areas (Seamly2D "draft blocks").
    /// Documents without any get one default block on load (see `ensure_blocks`).
    #[serde(default)]
    pub blocks: Vec<DraftBlock>,
    /// The block new construction objects are created in.
    #[serde(default)]
    pub active_block: Option<Uuid>,
    /// Named groups of construction objects with shared visibility
    /// (Seamly2D object groups: "Grid", "Curves", "Front", ...).
    #[serde(default)]
    pub groups: Vec<ObjectGroup>,
}

/// A named group of construction objects with a shared visibility flag.
/// An object may belong to several groups; it hides when ANY of its
/// groups is hidden. Objects in no group are always visible.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ObjectGroup {
    pub id: Uuid,
    pub name: String,
    #[serde(default = "default_visible")]
    pub visible: bool,
    #[serde(default)]
    pub point_ids: Vec<Uuid>,
    #[serde(default)]
    pub segment_ids: Vec<Uuid>,
    #[serde(default)]
    pub curve_ids: Vec<Uuid>,
}

fn default_visible() -> bool {
    true
}

impl ObjectGroup {
    pub fn new(id: Uuid, name: impl Into<String>) -> Self {
        Self {
            id,
            name: name.into(),
            visible: true,
            point_ids: Vec::new(),
            segment_ids: Vec::new(),
            curve_ids: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DraftBlock {
    pub id: Uuid,
    pub name: String,
}

impl Document {
    /// Migrates a document without blocks: creates one default block, assigns
    /// every orphan construction object to it, and makes it active.
    pub fn ensure_blocks(&mut self) {
        if self.blocks.is_empty() {
            self.blocks.push(DraftBlock {
                id: Uuid::new_v4(),
                name: "Bloque 1".to_string(),
            });
        }
        let first = self.blocks[0].id;
        if self
            .active_block
            .is_none_or(|active| !self.blocks.iter().any(|block| block.id == active))
        {
            self.active_block = Some(first);
        }
        for point in &mut self.construction_points {
            if point.block_id.is_none() {
                point.block_id = Some(first);
            }
        }
        for segment in &mut self.segments {
            if segment.block_id.is_none() {
                segment.block_id = Some(first);
            }
        }
        for curve in &mut self.curves {
            if curve.block_id.is_none() {
                curve.block_id = Some(first);
            }
        }
    }

    /// True when the object belongs to at least one hidden group.
    /// Objects in no group are always visible.
    pub fn is_hidden(&self, id: Uuid) -> bool {
        self.groups.iter().any(|group| {
            !group.visible
                && (group.point_ids.contains(&id)
                    || group.segment_ids.contains(&id)
                    || group.curve_ids.contains(&id))
        })
    }

    /// Drops a deleted object from every group's member list.
    pub fn remove_from_groups(&mut self, id: Uuid) {
        for group in &mut self.groups {
            group.point_ids.retain(|member| *member != id);
            group.segment_ids.retain(|member| *member != id);
            group.curve_ids.retain(|member| *member != id);
        }
        for piece in &mut self.pieces {
            piece.internal_edge_ids.retain(|member| *member != id);
        }
    }
    /// The block new construction objects belong to (active, else first).
    pub fn current_block(&self) -> Option<Uuid> {
        self.active_block.or_else(|| self.blocks.first().map(|block| block.id))
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ConstructionPoint {
    pub id: Uuid,
    pub name: String,
    pub point: PointMm,
    pub x_measurement: Option<Uuid>,
    /// Draft block this point belongs to (migrated on load if missing).
    #[serde(default)]
    pub block_id: Option<Uuid>,
    /// User-placed label offset in mm (like Seamly2D mx/my). None = auto.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label_dx: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label_dy: Option<f64>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Piece {
    pub id: Uuid,
    pub name: String,
    #[serde(default)]
    pub letter: String,
    #[serde(default = "default_quantity")]
    pub quantity: u32,
    #[serde(default = "default_true")]
    pub visible: bool,
    #[serde(default)]
    pub locked: bool,
    #[serde(default = "default_seam_mm")]
    pub seam_mm: f64,
    #[serde(default)]
    pub seam_side: SeamSide,
    #[serde(default)]
    pub seam_join: JoinStyle,
    #[serde(default = "default_true")]
    pub show_seam: bool,
    #[serde(default = "default_true")]
    pub show_stitch: bool,
    #[serde(default = "default_true")]
    pub include_in_layout: bool,
    #[serde(default)]
    pub forbid_flip: bool,
    #[serde(default = "default_true")]
    pub show_grainline: bool,
    #[serde(default = "default_true")]
    pub show_pattern_label: bool,
    #[serde(default = "default_true")]
    pub show_piece_label: bool,
    #[serde(default)]
    pub grainline: Option<Grainline>,
    #[serde(default)]
    pub notches: Vec<PieceNotch>,
    /// Edges (segments/curves) drawn inside the piece outline — dart legs,
    /// pocket lines, style marks. They do not shape the contour.
    #[serde(default)]
    pub internal_edge_ids: Vec<Uuid>,
    /// Display offset of the piece in piece mode (mm); never affects export.
    #[serde(default)]
    pub offset_x: f64,
    #[serde(default)]
    pub offset_y: f64,
}

impl Piece {
    pub fn new(id: Uuid, name: impl Into<String>) -> Self {
        Self {
            id,
            name: name.into(),
            letter: String::new(),
            quantity: 1,
            visible: true,
            locked: false,
            seam_mm: 10.0,
            seam_side: SeamSide::Exterior,
            seam_join: JoinStyle::Miter,
            show_seam: true,
            show_stitch: true,
            include_in_layout: true,
            forbid_flip: false,
            show_grainline: true,
            show_pattern_label: true,
            show_piece_label: true,
            grainline: None,
            notches: Vec::new(),
            internal_edge_ids: Vec::new(),
            offset_x: 0.0,
            offset_y: 0.0,
        }
    }
}

fn default_quantity() -> u32 {
    1
}
fn default_seam_mm() -> f64 {
    10.0
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Grainline {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NotchKind {
    /// Straight slit crossing the edge (default).
    #[default]
    Slit,
    /// Slit with a perpendicular cap — T notch.
    T,
    /// Semicircular cutout — U notch.
    U,
    /// Triangular cutout — V notch.
    V,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PieceNotch {
    pub id: Uuid,
    pub point_id: Uuid,
    #[serde(default)]
    pub kind: NotchKind,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StraightSegment {
    pub id: Uuid,
    pub piece_id: Uuid,
    pub start_id: Uuid,
    pub end_id: Uuid,
    /// Draft block this segment was drawn in.
    #[serde(default)]
    pub block_id: Option<Uuid>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CubicCurve {
    pub id: Uuid,
    pub piece_id: Uuid,
    pub start_id: Uuid,
    pub control_1_id: Uuid,
    pub control_2_id: Uuid,
    pub end_id: Uuid,
    /// Draft block this curve was drawn in.
    #[serde(default)]
    pub block_id: Option<Uuid>,
}
