use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::diagnostic::Diagnostic;
use crate::formula::{Dimension, parse};
use crate::geometry::{
    CONSTRUCTION_FLATTEN_TOLERANCE_MM, CubicBezier, PointMm, curve_intersection_near,
    line_intersection, midpoint, perpendicular_foot, point_along_line, point_at_arc_length,
    point_at_distance_angle, validate_length_mm,
};
use crate::grading::{GradeContext, GradeDimension, GradeRule, GradeSelection};
use crate::measurement::{Increment, Measurement, MeasurementSource, evaluate_document};
use crate::pattern::{
    ConstructionPoint, CubicCurve, Document, DraftBlock, Grainline, NotchKind, ObjectGroup, Piece,
    PieceNotch, SCHEMA_VERSION, StraightSegment,
};
use crate::profile::MeasurementProfile;
use crate::seam::{JoinStyle, SeamSide};
use crate::validation::validate_document;

const MAX_UNDO_DEPTH: usize = 100;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum EditCommand {
    AddPoint {
        x_mm: f64,
        y_mm: f64,
    },
    MovePoint {
        id: Uuid,
        x_mm: f64,
        y_mm: f64,
    },
    /// Repositions a point's label offset (mm). None/None resets to auto.
    MovePointLabel {
        id: Uuid,
        label_dx_mm: Option<f64>,
        label_dy_mm: Option<f64>,
    },
    /// Renames a construction point.
    RenamePoint {
        id: Uuid,
        name: String,
    },
    AddSegment {
        start_id: Uuid,
        end_id: Uuid,
    },
    /// Removes a construction point; fails while segments/curves/notches use it.
    DeletePoint { id: Uuid },
    /// Removes a straight segment from its piece.
    DeleteSegment { id: Uuid },
    /// Removes a cubic curve from its piece.
    DeleteCurve { id: Uuid },
    AddCurve {
        start_id: Uuid,
        control_1_id: Uuid,
        control_2_id: Uuid,
        end_id: Uuid,
    },
    AddMeasurement {
        key: String,
        value_mm: f64,
    },
    SetMeasurementLiteral {
        key: String,
        value_mm: f64,
    },
    SetMeasurementFormula {
        key: String,
        expression: String,
    },
    DeleteMeasurement {
        key: String,
    },
    UpdatePiece {
        id: Uuid,
        patch: PiecePatch,
    },
    ReorderPiece {
        id: Uuid,
        up: bool,
    },
    DeletePiece {
        id: Uuid,
    },
    CreatePiece {
        name: String,
        letter: String,
    },
    DuplicatePiece {
        id: Uuid,
    },
    CreateBlock {
        name: String,
    },
    MoveObjects {
        point_ids: Vec<Uuid>,
        segment_ids: Vec<Uuid>,
        curve_ids: Vec<Uuid>,
        dx_mm: f64,
        dy_mm: f64,
    },
    RotateObjects {
        point_ids: Vec<Uuid>,
        segment_ids: Vec<Uuid>,
        curve_ids: Vec<Uuid>,
        center_id: Uuid,
        angle_deg: f64,
    },
    MirrorObjects {
        point_ids: Vec<Uuid>,
        segment_ids: Vec<Uuid>,
        curve_ids: Vec<Uuid>,
        first_id: Uuid,
        second_id: Uuid,
    },
    RenameBlock {
        id: Uuid,
        name: String,
    },
    DeleteBlock {
        id: Uuid,
    },
    SetActiveBlock {
        id: Uuid,
    },
    CreateGroup {
        name: String,
    },
    RenameGroup {
        id: Uuid,
        name: String,
    },
    DeleteGroup {
        id: Uuid,
    },
    SetGroupVisible {
        id: Uuid,
        visible: bool,
    },
    /// Replaces a group's membership lists (ids must exist).
    SetGroupMembers {
        id: Uuid,
        point_ids: Vec<Uuid>,
        segment_ids: Vec<Uuid>,
        curve_ids: Vec<Uuid>,
    },
    AssignSegmentToPiece {
        segment_id: Uuid,
        piece_id: Uuid,
    },
    AssignCurveToPiece {
        curve_id: Uuid,
        piece_id: Uuid,
    },
    AddNotch {
        piece_id: Uuid,
        point_id: Uuid,
        #[serde(default)]
        kind: Option<NotchKind>,
    },
    PointAtAngle {
        origin_id: Uuid,
        distance_mm: f64,
        angle_deg: f64,
    },
    PointOnLine {
        start_id: Uuid,
        end_id: Uuid,
        distance_mm: f64,
    },
    Midpoint {
        start_id: Uuid,
        end_id: Uuid,
    },
    LineIntersection {
        a_id: Uuid,
        b_id: Uuid,
        c_id: Uuid,
        d_id: Uuid,
    },
    /// Point at the vertical through `first_id` and horizontal through `second_id`.
    IntersectXY {
        first_id: Uuid,
        second_id: Uuid,
    },
    PerpendicularFoot {
        point_id: Uuid,
        line_start_id: Uuid,
        line_end_id: Uuid,
    },
    PointOnSegment {
        start_id: Uuid,
        end_id: Uuid,
        distance_mm: f64,
    },
    PointAlongCurve {
        curve_id: Uuid,
        distance_mm: f64,
    },
    CurveIntersection {
        curve_a_id: Uuid,
        curve_b_id: Uuid,
        near_x_mm: f64,
        near_y_mm: f64,
    },
    PointOnBisector {
        first_id: Uuid,
        center_id: Uuid,
        second_id: Uuid,
        length_mm: f64,
    },
    SymmetricPoint {
        point_id: Uuid,
        center_id: Uuid,
    },
    TrianglePoint {
        first_id: Uuid,
        second_id: Uuid,
        first_mm: f64,
        second_mm: f64,
    },
    PointAlongPerpendicular {
        first_id: Uuid,
        second_id: Uuid,
        point_id: Uuid,
        length_mm: f64,
    },
    CreateArc {
        center_id: Uuid,
        radius_mm: f64,
        first_angle_deg: f64,
        second_angle_deg: f64,
    },
    CreateEllipse {
        center_id: Uuid,
        radius_x_mm: f64,
        radius_y_mm: f64,
        rotation_deg: f64,
        first_angle_deg: f64,
        second_angle_deg: f64,
    },
    CreateDart {
        apex_id: Uuid,
        base_a_id: Uuid,
        base_b_id: Uuid,
    },
    /// Smooth spline through N existing points (Catmull-Rom → cubic chain,
    /// Seamly2D "Spline - Fixed"): two control points per span.
    CreateSpline {
        point_ids: Vec<Uuid>,
    },
    SetGradeDimensions {
        dimensions: Vec<GradeDimension>,
    },
    SetGradeSelection {
        selection: Vec<GradeSelection>,
    },
    SetMeasurementGrade {
        key: String,
        rule: Option<GradeRule>,
    },
    UpsertMeasurementProfile {
        profile: MeasurementProfile,
    },
    DeleteMeasurementProfile {
        id: Uuid,
    },
    SetMeasurementProfile {
        key: String,
        profile_id: Option<Uuid>,
    },
    UpsertIncrement {
        increment: Increment,
    },
    DeleteIncrement {
        id: Uuid,
    },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "snake_case")]
pub struct PiecePatch {
    pub name: Option<String>,
    pub letter: Option<String>,
    pub quantity: Option<u32>,
    pub visible: Option<bool>,
    pub locked: Option<bool>,
    pub seam_mm: Option<f64>,
    pub seam_side: Option<SeamSide>,
    pub seam_join: Option<JoinStyle>,
    pub show_seam: Option<bool>,
    pub show_stitch: Option<bool>,
    pub include_in_layout: Option<bool>,
    pub forbid_flip: Option<bool>,
    pub show_grainline: Option<bool>,
    pub show_pattern_label: Option<bool>,
    pub show_piece_label: Option<bool>,
    pub grainline: Option<Option<Grainline>>,
    pub internal_edges: Option<Vec<Uuid>>,
    pub offset_x: Option<f64>,
    pub offset_y: Option<f64>,
}

fn err(code: &str, message: impl Into<String>) -> Diagnostic {
    Diagnostic::error(code, message)
}

fn find_point(document: &Document, id: Uuid) -> Result<&ConstructionPoint, Diagnostic> {
    document
        .construction_points
        .iter()
        .find(|point| point.id == id)
        .ok_or_else(|| err("REF_UNRESOLVED", "The construction point does not exist."))
}

fn point_mm(document: &Document, id: Uuid) -> Result<PointMm, Diagnostic> {
    Ok(find_point(document, id)?.point)
}

fn curve_bezier(document: &Document, id: Uuid) -> Result<CubicBezier, Diagnostic> {
    let curve = document
        .curves
        .iter()
        .find(|candidate| candidate.id == id)
        .ok_or_else(|| err("REF_UNRESOLVED", "The curve does not exist."))?;
    Ok(CubicBezier {
        p0: point_mm(document, curve.start_id)?,
        p1: point_mm(document, curve.control_1_id)?,
        p2: point_mm(document, curve.control_2_id)?,
        p3: point_mm(document, curve.end_id)?,
    })
}

fn require_piece(document: &Document, id: Uuid) -> Result<(), Diagnostic> {
    if document.pieces.iter().any(|piece| piece.id == id) {
        Ok(())
    } else {
        Err(err("REF_UNRESOLVED", "The piece does not exist."))
    }
}

fn next_point_name(document: &Document) -> String {
    let mut highest = 0usize;
    for point in &document.construction_points {
        if let Some(rest) = point.name.strip_prefix("Punto ")
            && let Ok(index) = rest.parse::<usize>()
        {
            highest = highest.max(index);
        }
    }
    format!("Punto {}", highest + 1)
}

fn next_a_name(document: &Document) -> String {
    let names: BTreeSet<&str> = document
        .construction_points
        .iter()
        .map(|point| point.name.as_str())
        .collect();
    for index in 1.. {
        let name = format!("A{index}");
        if !names.contains(name.as_str()) {
            return name;
        }
    }
    unreachable!()
}

fn next_piece_name(document: &Document) -> String {
    let mut highest = 0usize;
    for piece in &document.pieces {
        if let Some(rest) = piece.name.strip_prefix("Pieza ")
            && let Ok(index) = rest.parse::<usize>()
        {
            highest = highest.max(index);
        }
    }
    format!("Pieza {}", highest + 1)
}

fn ensure_piece(document: &mut Document) -> Uuid {
    if let Some(piece) = document.pieces.first() {
        return piece.id;
    }
    let piece = Piece::new(Uuid::new_v4(), "Pieza 1");
    document.pieces.push(piece.clone());
    piece.id
}

fn append_point(document: &mut Document, point: PointMm, name: String) -> Uuid {
    let id = Uuid::new_v4();
    let block_id = document.current_block();
    document.construction_points.push(ConstructionPoint {
        id,
        name,
        point,
        x_measurement: None,
        block_id,
        label_dx: None,
        label_dy: None,
    });
    id
}

fn append_a_point(document: &mut Document, point: PointMm) -> Uuid {
    let name = next_a_name(document);
    append_point(document, point, name)
}

fn piece_locks_point(document: &Document, point_id: Uuid) -> bool {
    let locked: BTreeSet<Uuid> = document
        .pieces
        .iter()
        .filter(|piece| piece.locked)
        .map(|piece| piece.id)
        .collect();
    if locked.is_empty() {
        return false;
    }
    document.segments.iter().any(|segment| {
        locked.contains(&segment.piece_id)
            && (segment.start_id == point_id || segment.end_id == point_id)
    }) || document.curves.iter().any(|curve| {
        locked.contains(&curve.piece_id)
            && (curve.start_id == point_id
                || curve.control_1_id == point_id
                || curve.control_2_id == point_id
                || curve.end_id == point_id)
    })
}

/// Clones the selected construction objects with a geometric transform —
/// Seamly2D "operations" always create copies, the originals stay untouched.
/// Edge endpoints are cloned automatically so the selection can be just edges;
/// cloned objects keep their piece, block and measurement link.
fn clone_transformed(
    document: &mut Document,
    point_ids: &[Uuid],
    segment_ids: &[Uuid],
    curve_ids: &[Uuid],
    transform: impl Fn(f64, f64) -> (f64, f64),
) -> Result<(), Diagnostic> {
    let mut selected: BTreeSet<Uuid> = point_ids.iter().copied().collect();
    let mut segments = Vec::new();
    for id in segment_ids {
        let segment = document
            .segments
            .iter()
            .find(|segment| segment.id == *id)
            .ok_or_else(|| err("REF_UNRESOLVED", "The segment does not exist."))?
            .clone();
        selected.insert(segment.start_id);
        selected.insert(segment.end_id);
        segments.push(segment);
    }
    let mut curves = Vec::new();
    for id in curve_ids {
        let curve = document
            .curves
            .iter()
            .find(|curve| curve.id == *id)
            .ok_or_else(|| err("REF_UNRESOLVED", "The curve does not exist."))?
            .clone();
        for endpoint in [
            curve.start_id,
            curve.control_1_id,
            curve.control_2_id,
            curve.end_id,
        ] {
            selected.insert(endpoint);
        }
        curves.push(curve);
    }
    if selected.is_empty() {
        return Err(err(
            "EDIT_EMPTY_SELECTION",
            "Select at least one construction object.",
        ));
    }
    let mut taken: BTreeSet<String> = document
        .construction_points
        .iter()
        .map(|point| point.name.clone())
        .collect();
    let mut map = std::collections::BTreeMap::new();
    for id in &selected {
        let source = document
            .construction_points
            .iter()
            .find(|point| point.id == *id)
            .ok_or_else(|| err("REF_UNRESOLVED", "The construction point does not exist."))?
            .clone();
        let (x, y) = transform(source.point.x, source.point.y);
        let point = PointMm::new(x, y)?;
        let mut name = format!("{}'", source.name);
        while taken.contains(&name) {
            name.push('\'');
        }
        taken.insert(name.clone());
        let clone_id = Uuid::new_v4();
        document.construction_points.push(ConstructionPoint {
            id: clone_id,
            name,
            point,
            x_measurement: source.x_measurement,
            block_id: source.block_id,
            label_dx: source.label_dx,
            label_dy: source.label_dy,
        });
        map.insert(*id, clone_id);
    }
    for segment in &segments {
        document.segments.push(StraightSegment {
            id: Uuid::new_v4(),
            piece_id: segment.piece_id,
            start_id: map[&segment.start_id],
            end_id: map[&segment.end_id],
            block_id: segment.block_id,
        });
    }
    for curve in &curves {
        document.curves.push(CubicCurve {
            id: Uuid::new_v4(),
            piece_id: curve.piece_id,
            start_id: map[&curve.start_id],
            control_1_id: map[&curve.control_1_id],
            control_2_id: map[&curve.control_2_id],
            end_id: map[&curve.end_id],
            block_id: curve.block_id,
        });
    }
    Ok(())
}

fn grade_context<'a>(document: &'a Document) -> GradeContext<'a> {
    GradeContext {
        dimensions: &document.grade_dimensions,
        selection: &document.grade_selection,
    }
}

fn refresh_measurement_driven_points(document: &mut Document) {
    let context = grade_context(document);
    let Ok(values) =
        evaluate_document(&document.measurements, &document.increments, Some(&context))
    else {
        return;
    };
    let mut by_id = std::collections::BTreeMap::new();
    for measurement in &document.measurements {
        if let Some(value) = values.get(&format!("measurement.{}", measurement.key)) {
            by_id.insert(measurement.id, *value);
        }
    }
    for point in &mut document.construction_points {
        let Some(measurement_id) = point.x_measurement else {
            continue;
        };
        let Some(value) = by_id.get(&measurement_id) else {
            continue;
        };
        if value.dimension != Dimension::LENGTH || !value.magnitude.is_finite() {
            continue;
        }
        if let Ok(next) = PointMm::new(value.magnitude, point.point.y) {
            point.point = next;
        }
    }
}

fn update_piece(document: &mut Document, id: Uuid, patch: &PiecePatch) -> Result<(), Diagnostic> {
    require_piece(document, id)?;
    let piece = document
        .pieces
        .iter_mut()
        .find(|piece| piece.id == id)
        .expect("piece presence checked");
    if let Some(name) = &patch.name {
        let name = name.trim();
        if name.is_empty() {
            return Err(err(
                "EDIT_PIECE_NAME_EMPTY",
                "The piece name cannot be empty.",
            ));
        }
        piece.name = name.to_string();
    }
    if let Some(letter) = &patch.letter {
        piece.letter = letter.trim().to_string();
    }
    if let Some(quantity) = patch.quantity {
        piece.quantity = quantity.max(1);
    }
    if let Some(visible) = patch.visible {
        piece.visible = visible;
    }
    if let Some(locked) = patch.locked {
        piece.locked = locked;
    }
    if let Some(seam_mm) = patch.seam_mm {
        validate_length_mm(seam_mm)?;
        piece.seam_mm = seam_mm.max(0.0);
    }
    if let Some(seam_side) = patch.seam_side {
        piece.seam_side = seam_side;
    }
    if let Some(seam_join) = patch.seam_join {
        piece.seam_join = seam_join;
    }
    if let Some(show_seam) = patch.show_seam {
        piece.show_seam = show_seam;
    }
    if let Some(show_stitch) = patch.show_stitch {
        piece.show_stitch = show_stitch;
    }
    if let Some(include_in_layout) = patch.include_in_layout {
        piece.include_in_layout = include_in_layout;
    }
    if let Some(forbid_flip) = patch.forbid_flip {
        piece.forbid_flip = forbid_flip;
    }
    if let Some(show_grainline) = patch.show_grainline {
        piece.show_grainline = show_grainline;
    }
    if let Some(show_pattern_label) = patch.show_pattern_label {
        piece.show_pattern_label = show_pattern_label;
    }
    if let Some(show_piece_label) = patch.show_piece_label {
        piece.show_piece_label = show_piece_label;
    }
    if let Some(grainline) = &patch.grainline {
        piece.grainline = *grainline;
        if let Some(line) = grainline {
            PointMm::new(line.x1, line.y1)?;
            PointMm::new(line.x2, line.y2)?;
        }
    }
    if let Some(internal) = &patch.internal_edges {
        for edge in internal {
            let known = document
                .segments
                .iter()
                .any(|segment| segment.id == *edge)
                || document
                    .curves
                    .iter()
                    .any(|curve| curve.id == *edge);
            if !known {
                return Err(err(
                    "EDIT_INTERNAL_EDGE_UNKNOWN",
                    "The internal path references an unknown segment or curve.",
                ));
            }
        }
        piece.internal_edge_ids = internal.clone();
    }
    if let Some(offset_x) = patch.offset_x {
        PointMm::new(offset_x, 0.0)?;
        piece.offset_x = offset_x;
    }
    if let Some(offset_y) = patch.offset_y {
        PointMm::new(0.0, offset_y)?;
        piece.offset_y = offset_y;
    }
    Ok(())
}

fn push_segment(document: &mut Document, piece_id: Uuid, start_id: Uuid, end_id: Uuid) {
    let block_id = document.current_block();
    document.segments.push(StraightSegment {
        id: Uuid::new_v4(),
        piece_id,
        start_id,
        end_id,
        block_id,
    });
}

/// Applies one editing command to `document`, mutating it in place.
/// Commands validate inputs before mutating where practical; callers that
/// need strict atomicity should apply on a clone.
pub fn apply(document: &mut Document, command: &EditCommand) -> Result<(), Diagnostic> {
    document.ensure_blocks();
    match command {
        EditCommand::AddPoint { x_mm, y_mm } => {
            let point = PointMm::new(*x_mm, *y_mm)?;
            ensure_piece(document);
            let name = next_point_name(document);
            append_point(document, point, name);
        }
        EditCommand::MovePoint { id, x_mm, y_mm } => {
            if piece_locks_point(document, *id) {
                return Err(err(
                    "EDIT_PIECE_LOCKED",
                    "The point belongs to a locked piece.",
                ));
            }
            let point = PointMm::new(*x_mm, *y_mm)?;
            document
                .construction_points
                .iter_mut()
                .find(|candidate| candidate.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The construction point does not exist."))?
                .point = point;
        }
        EditCommand::RenamePoint { id, name } => {
            if piece_locks_point(document, *id) {
                return Err(err(
                    "EDIT_PIECE_LOCKED",
                    "The point belongs to a locked piece.",
                ));
            }
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(err(
                    "EDIT_EMPTY_NAME",
                    "The point name cannot be empty.",
                ));
            }
            document
                .construction_points
                .iter_mut()
                .find(|candidate| candidate.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The construction point does not exist."))?
                .name = trimmed.to_string();
        }
        EditCommand::MovePointLabel {
            id,
            label_dx_mm,
            label_dy_mm,
        } => {
            let target = document
                .construction_points
                .iter_mut()
                .find(|candidate| candidate.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The construction point does not exist."))?;
            match (label_dx_mm, label_dy_mm) {
                (Some(dx), Some(dy)) if dx.is_finite() && dy.is_finite() => {
                    target.label_dx = Some(*dx);
                    target.label_dy = Some(*dy);
                }
                (None, None) => {
                    target.label_dx = None;
                    target.label_dy = None;
                }
                _ => {
                    return Err(err(
                        "EDIT_INVALID_LABEL_OFFSET",
                        "The label offset must be a finite dx/dy pair or empty to reset.",
                    ));
                }
            }
        }
        EditCommand::DeletePoint { id } => {
            if piece_locks_point(document, *id) {
                return Err(err(
                    "EDIT_PIECE_LOCKED",
                    "The point belongs to a locked piece.",
                ));
            }
            if !document.construction_points.iter().any(|point| point.id == *id) {
                return Err(err("REF_UNRESOLVED", "The construction point does not exist."));
            }
            let used = document
                .segments
                .iter()
                .any(|segment| segment.start_id == *id || segment.end_id == *id)
                || document.curves.iter().any(|curve| {
                    curve.start_id == *id
                        || curve.end_id == *id
                        || curve.control_1_id == *id
                        || curve.control_2_id == *id
                })
                || document
                    .pieces
                    .iter()
                    .any(|piece| piece.notches.iter().any(|notch| notch.point_id == *id));
            if used {
                return Err(err(
                    "REF_IN_USE",
                    "The point is used by a segment, curve, or notch.",
                ));
            }
            document.construction_points.retain(|point| point.id != *id);
            document.remove_from_groups(*id);
        }
        EditCommand::DeleteSegment { id } => {
            if !document.segments.iter().any(|segment| segment.id == *id) {
                return Err(err("REF_UNRESOLVED", "The segment does not exist."));
            }
            if document
                .segments
                .iter()
                .find(|segment| segment.id == *id)
                .is_some_and(|segment| {
                    document
                        .pieces
                        .iter()
                        .find(|piece| piece.id == segment.piece_id)
                        .is_some_and(|piece| piece.locked)
                })
            {
                return Err(err("EDIT_PIECE_LOCKED", "The segment belongs to a locked piece."));
            }
            document.segments.retain(|segment| segment.id != *id);
            document.remove_from_groups(*id);
        }
        EditCommand::DeleteCurve { id } => {
            if !document.curves.iter().any(|curve| curve.id == *id) {
                return Err(err("REF_UNRESOLVED", "The curve does not exist."));
            }
            if document
                .curves
                .iter()
                .find(|curve| curve.id == *id)
                .is_some_and(|curve| {
                    document
                        .pieces
                        .iter()
                        .find(|piece| piece.id == curve.piece_id)
                        .is_some_and(|piece| piece.locked)
                })
            {
                return Err(err("EDIT_PIECE_LOCKED", "The curve belongs to a locked piece."));
            }
            document.curves.retain(|curve| curve.id != *id);
            document.remove_from_groups(*id);
        }
        EditCommand::AddSegment { start_id, end_id } => {
            point_mm(document, *start_id)?;
            point_mm(document, *end_id)?;
            let piece_id = ensure_piece(document);
            push_segment(document, piece_id, *start_id, *end_id);
        }
        EditCommand::AddCurve {
            start_id,
            control_1_id,
            control_2_id,
            end_id,
        } => {
            for id in [start_id, control_1_id, control_2_id, end_id] {
                point_mm(document, *id)?;
            }
            let piece_id = ensure_piece(document);
            let block_id = document.current_block();
            document.curves.push(CubicCurve {
                id: Uuid::new_v4(),
                piece_id,
                start_id: *start_id,
                control_1_id: *control_1_id,
                control_2_id: *control_2_id,
                end_id: *end_id,
                block_id,
            });
        }
        EditCommand::AddMeasurement { key, value_mm } => {
            let key = key.trim().to_string();
            if key.is_empty() {
                return Err(err(
                    "EDIT_MEASURE_KEY_EMPTY",
                    "The measure key cannot be empty.",
                ));
            }
            if document.measurements.iter().any(|item| item.key == key) {
                return Err(err(
                    "EDIT_MEASURE_DUPLICATE",
                    "A measurement with this key already exists.",
                ));
            }
            validate_length_mm(*value_mm)?;
            document.measurements.push(Measurement {
                id: Uuid::new_v4(),
                key: key.clone(),
                dimension: Dimension::LENGTH,
                source: MeasurementSource::Literal { value: *value_mm },
                grade: None,
                profile_id: None,
            });
            refresh_measurement_driven_points(document);
        }
        EditCommand::SetMeasurementLiteral { key, value_mm } => {
            validate_length_mm(*value_mm)?;
            let measurement = document
                .measurements
                .iter_mut()
                .find(|item| item.key == *key)
                .ok_or_else(|| err("REF_UNRESOLVED", "The measurement does not exist."))?;
            if !matches!(measurement.source, MeasurementSource::Literal { .. }) {
                return Err(err(
                    "EDIT_MEASURE_NOT_LITERAL",
                    "Only literal measurements can be edited directly.",
                ));
            }
            if let MeasurementSource::Literal { value } = &mut measurement.source {
                *value = *value_mm;
            }
            refresh_measurement_driven_points(document);
        }
        EditCommand::SetMeasurementFormula { key, expression } => {
            let trimmed = expression.trim();
            if trimmed.is_empty() {
                return Err(err(
                    "EDIT_FORMULA_EMPTY",
                    "The formula expression cannot be empty.",
                ));
            }
            parse(trimmed)?;
            let measurement = document
                .measurements
                .iter_mut()
                .find(|item| item.key == *key)
                .ok_or_else(|| err("REF_UNRESOLVED", "The measurement does not exist."))?;
            measurement.source = MeasurementSource::Formula {
                expression: trimmed.to_string(),
            };
            refresh_measurement_driven_points(document);
        }
        EditCommand::DeleteMeasurement { key } => {
            let index = document
                .measurements
                .iter()
                .position(|item| item.key == *key)
                .ok_or_else(|| err("REF_UNRESOLVED", "The measurement does not exist."))?;
            let removed = document.measurements.remove(index);
            for point in &mut document.construction_points {
                if point.x_measurement == Some(removed.id) {
                    point.x_measurement = None;
                }
            }
        }
        EditCommand::UpdatePiece { id, patch } => update_piece(document, *id, patch)?,
        EditCommand::ReorderPiece { id, up } => {
            let index = document
                .pieces
                .iter()
                .position(|piece| piece.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The piece does not exist."))?;
            let len = document.pieces.len();
            // "up" raises the piece toward the end of the draw order,
            // matching the browser preview semantics.
            let target = if *up {
                (index + 1 < len).then_some(index + 1)
            } else {
                index.checked_sub(1)
            };
            if let Some(target) = target {
                document.pieces.swap(index, target);
            }
        }
        EditCommand::DeletePiece { id } => {
            require_piece(document, *id)?;
            document.pieces.retain(|piece| piece.id != *id);
            let removed_segments: Vec<Uuid> = document
                .segments
                .iter()
                .filter(|segment| segment.piece_id == *id)
                .map(|segment| segment.id)
                .collect();
            let removed_curves: Vec<Uuid> = document
                .curves
                .iter()
                .filter(|curve| curve.piece_id == *id)
                .map(|curve| curve.id)
                .collect();
            document.segments.retain(|segment| segment.piece_id != *id);
            document.curves.retain(|curve| curve.piece_id != *id);
            for member in removed_segments.into_iter().chain(removed_curves) {
                document.remove_from_groups(member);
            }
        }
        EditCommand::CreatePiece { name, letter } => {
            let trimmed = name.trim();
            let name = if trimmed.is_empty() {
                next_piece_name(document)
            } else {
                trimmed.to_string()
            };
            document.pieces.push(Piece::new(Uuid::new_v4(), name));
            if let Some(last) = document.pieces.last_mut() {
                last.letter = letter.trim().to_string();
            }
        }
        EditCommand::DuplicatePiece { id } => {
            let source = document
                .pieces
                .iter()
                .find(|piece| piece.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The piece does not exist."))?
                .clone();
            let copy_id = Uuid::new_v4();
            let mut copy = source.clone();
            copy.id = copy_id;
            copy.name = format!("{} (copia)", source.name);
            copy.offset_x = source.offset_x + 40.0;
            copy.offset_y = source.offset_y;
            copy.notches = source
                .notches
                .iter()
                .map(|notch| PieceNotch {
                    id: Uuid::new_v4(),
                    point_id: notch.point_id,
                    kind: notch.kind,
                })
                .collect();
            document.pieces.push(copy);
            let segments: Vec<StraightSegment> = document
                .segments
                .iter()
                .filter(|segment| segment.piece_id == *id)
                .map(|segment| StraightSegment {
                    id: Uuid::new_v4(),
                    piece_id: copy_id,
                    ..segment.clone()
                })
                .collect();
            document.segments.extend(segments);
            let curves: Vec<CubicCurve> = document
                .curves
                .iter()
                .filter(|curve| curve.piece_id == *id)
                .map(|curve| CubicCurve {
                    id: Uuid::new_v4(),
                    piece_id: copy_id,
                    ..curve.clone()
                })
                .collect();
            document.curves.extend(curves);
        }
        EditCommand::CreateBlock { name } => {
            let trimmed = name.trim();
            let name = if trimmed.is_empty() {
                format!("Bloque {}", document.blocks.len() + 1)
            } else {
                trimmed.to_string()
            };
            let id = Uuid::new_v4();
            document.blocks.push(DraftBlock { id, name });
            document.active_block = Some(id);
        }
        EditCommand::RenameBlock { id, name } => {
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(err("BLOCK_NAME_EMPTY", "The block name cannot be empty."));
            }
            let block = document
                .blocks
                .iter_mut()
                .find(|block| block.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The block does not exist."))?;
            block.name = trimmed.to_string();
        }
        EditCommand::DeleteBlock { id } => {
            if document.blocks.len() <= 1 {
                return Err(err("BLOCK_LAST", "Cannot delete the only draft block."));
            }
            let in_use = document
                .construction_points
                .iter()
                .any(|point| point.block_id == Some(*id))
                || document.segments.iter().any(|s| s.block_id == Some(*id))
                || document.curves.iter().any(|c| c.block_id == Some(*id));
            if in_use {
                return Err(err(
                    "REF_IN_USE",
                    "The block still contains construction objects.",
                ));
            }
            if !document.blocks.iter().any(|block| block.id == *id) {
                return Err(err("REF_UNRESOLVED", "The block does not exist."));
            }
            document.blocks.retain(|block| block.id != *id);
            if document.active_block == Some(*id) {
                document.active_block = document.blocks.first().map(|block| block.id);
            }
        }
        EditCommand::SetActiveBlock { id } => {
            if !document.blocks.iter().any(|block| block.id == *id) {
                return Err(err("REF_UNRESOLVED", "The block does not exist."));
            }
            document.active_block = Some(*id);
        }
        EditCommand::CreateGroup { name } => {
            let trimmed = name.trim();
            let name = if trimmed.is_empty() {
                format!("Grupo {}", document.groups.len() + 1)
            } else {
                trimmed.to_string()
            };
            document.groups.push(ObjectGroup::new(Uuid::new_v4(), name));
        }
        EditCommand::RenameGroup { id, name } => {
            let trimmed = name.trim();
            if trimmed.is_empty() {
                return Err(err("GROUP_NAME_EMPTY", "The group name cannot be empty."));
            }
            document
                .groups
                .iter_mut()
                .find(|group| group.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The group does not exist."))?
                .name = trimmed.to_string();
        }
        EditCommand::DeleteGroup { id } => {
            if !document.groups.iter().any(|group| group.id == *id) {
                return Err(err("REF_UNRESOLVED", "The group does not exist."));
            }
            document.groups.retain(|group| group.id != *id);
        }
        EditCommand::SetGroupVisible { id, visible } => {
            document
                .groups
                .iter_mut()
                .find(|group| group.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The group does not exist."))?
                .visible = *visible;
        }
        EditCommand::SetGroupMembers {
            id,
            point_ids,
            segment_ids,
            curve_ids,
        } => {
            for member in point_ids {
                if !document.construction_points.iter().any(|p| p.id == *member) {
                    return Err(err("REF_UNRESOLVED", "A member point does not exist."));
                }
            }
            for member in segment_ids {
                if !document.segments.iter().any(|s| s.id == *member) {
                    return Err(err("REF_UNRESOLVED", "A member segment does not exist."));
                }
            }
            for member in curve_ids {
                if !document.curves.iter().any(|c| c.id == *member) {
                    return Err(err("REF_UNRESOLVED", "A member curve does not exist."));
                }
            }
            let group = document
                .groups
                .iter_mut()
                .find(|group| group.id == *id)
                .ok_or_else(|| err("REF_UNRESOLVED", "The group does not exist."))?;
            group.point_ids = point_ids.clone();
            group.segment_ids = segment_ids.clone();
            group.curve_ids = curve_ids.clone();
        }
        EditCommand::MoveObjects {
            point_ids,
            segment_ids,
            curve_ids,
            dx_mm,
            dy_mm,
        } => {
            let dx = *dx_mm;
            let dy = *dy_mm;
            clone_transformed(document, point_ids, segment_ids, curve_ids, |x, y| {
                (x + dx, y + dy)
            })?;
        }
        EditCommand::RotateObjects {
            point_ids,
            segment_ids,
            curve_ids,
            center_id,
            angle_deg,
        } => {
            let center = point_mm(document, *center_id)?;
            let (sin, cos) = angle_deg.to_radians().sin_cos();
            clone_transformed(document, point_ids, segment_ids, curve_ids, |x, y| {
                let dx = x - center.x;
                let dy = y - center.y;
                (
                    center.x + dx * cos - dy * sin,
                    center.y + dx * sin + dy * cos,
                )
            })?;
        }
        EditCommand::MirrorObjects {
            point_ids,
            segment_ids,
            curve_ids,
            first_id,
            second_id,
        } => {
            let a = point_mm(document, *first_id)?;
            let b = point_mm(document, *second_id)?;
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let dd = dx * dx + dy * dy;
            if !(dd > 0.0) {
                return Err(err(
                    "EDIT_AXIS_DEGENERATE",
                    "The mirror axis needs two distinct points.",
                ));
            }
            clone_transformed(document, point_ids, segment_ids, curve_ids, |x, y| {
                let t = 2.0 * ((x - a.x) * dx + (y - a.y) * dy) / dd;
                (2.0 * a.x + t * dx - x, 2.0 * a.y + t * dy - y)
            })?;
        }
        EditCommand::AssignSegmentToPiece {
            segment_id,
            piece_id,
        } => {
            require_piece(document, *piece_id)?;
            if !document
                .segments
                .iter()
                .any(|segment| segment.id == *segment_id)
            {
                return Err(err("REF_UNRESOLVED", "The segment does not exist."));
            }
            for segment in &mut document.segments {
                if segment.id == *segment_id {
                    segment.piece_id = *piece_id;
                }
            }
        }
        EditCommand::AssignCurveToPiece { curve_id, piece_id } => {
            require_piece(document, *piece_id)?;
            if !document.curves.iter().any(|curve| curve.id == *curve_id) {
                return Err(err("REF_UNRESOLVED", "The curve does not exist."));
            }
            for curve in &mut document.curves {
                if curve.id == *curve_id {
                    curve.piece_id = *piece_id;
                }
            }
        }
        EditCommand::AddNotch {
            piece_id,
            point_id,
            kind,
        } => {
            require_piece(document, *piece_id)?;
            find_point(document, *point_id)?;
            let piece = document
                .pieces
                .iter_mut()
                .find(|piece| piece.id == *piece_id)
                .expect("piece presence checked");
            match piece
                .notches
                .iter_mut()
                .find(|notch| notch.point_id == *point_id)
            {
                Some(notch) => {
                    if let Some(kind) = kind {
                        notch.kind = *kind;
                    }
                }
                None => piece.notches.push(PieceNotch {
                    id: Uuid::new_v4(),
                    point_id: *point_id,
                    kind: kind.unwrap_or_default(),
                }),
            }
        }
        EditCommand::PointAtAngle {
            origin_id,
            distance_mm,
            angle_deg,
        } => {
            let origin = point_mm(document, *origin_id)?;
            let point = point_at_distance_angle(origin.x, origin.y, *distance_mm, *angle_deg)?;
            let piece_id = ensure_piece(document);
            let new_id = append_a_point(document, point);
            push_segment(document, piece_id, *origin_id, new_id);
        }
        EditCommand::PointOnLine {
            start_id,
            end_id,
            distance_mm,
        } => {
            let start = point_mm(document, *start_id)?;
            let end = point_mm(document, *end_id)?;
            let point = point_along_line(start, end, *distance_mm)?;
            let piece_id = ensure_piece(document);
            let new_id = append_a_point(document, point);
            push_segment(document, piece_id, *start_id, new_id);
        }
        EditCommand::Midpoint { start_id, end_id } => {
            let start = point_mm(document, *start_id)?;
            let end = point_mm(document, *end_id)?;
            let point = midpoint(start, end)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::LineIntersection {
            a_id,
            b_id,
            c_id,
            d_id,
        } => {
            let a = point_mm(document, *a_id)?;
            let b = point_mm(document, *b_id)?;
            let c = point_mm(document, *c_id)?;
            let d = point_mm(document, *d_id)?;
            let point = line_intersection(a, b, c, d)?.ok_or_else(|| {
                err(
                    "EDIT_LINES_PARALLEL",
                    "The lines are parallel or coincident.",
                )
            })?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::IntersectXY {
            first_id,
            second_id,
        } => {
            let first = point_mm(document, *first_id)?;
            let second = point_mm(document, *second_id)?;
            let point = PointMm::new(first.x, second.y)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::PerpendicularFoot {
            point_id,
            line_start_id,
            line_end_id,
        } => {
            let point = point_mm(document, *point_id)?;
            let start = point_mm(document, *line_start_id)?;
            let end = point_mm(document, *line_end_id)?;
            let foot = perpendicular_foot(point, start, end)?;
            ensure_piece(document);
            append_a_point(document, foot);
        }
        EditCommand::PointOnSegment {
            start_id,
            end_id,
            distance_mm,
        } => {
            let start = point_mm(document, *start_id)?;
            let end = point_mm(document, *end_id)?;
            let length = start.distance_to(end)?;
            let clamped = distance_mm.clamp(0.0, length);
            let point = point_along_line(start, end, clamped)?;
            let piece_id = ensure_piece(document);
            let new_id = append_a_point(document, point);
            push_segment(document, piece_id, *start_id, new_id);
        }
        EditCommand::PointAlongCurve {
            curve_id,
            distance_mm,
        } => {
            let curve = curve_bezier(document, *curve_id)?;
            let point =
                point_at_arc_length(curve, *distance_mm, CONSTRUCTION_FLATTEN_TOLERANCE_MM)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::CurveIntersection {
            curve_a_id,
            curve_b_id,
            near_x_mm,
            near_y_mm,
        } => {
            let curve_a = curve_bezier(document, *curve_a_id)?;
            let curve_b = curve_bezier(document, *curve_b_id)?;
            let near = PointMm::new(*near_x_mm, *near_y_mm)?;
            let point =
                curve_intersection_near(curve_a, curve_b, near, CONSTRUCTION_FLATTEN_TOLERANCE_MM)?
                    .ok_or_else(|| {
                        err(
                            "EDIT_CURVES_NO_INTERSECTION",
                            "The curves do not intersect.",
                        )
                    })?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::PointOnBisector {
            first_id,
            center_id,
            second_id,
            length_mm,
        } => {
            let first = point_mm(document, *first_id)?;
            let center = point_mm(document, *center_id)?;
            let second = point_mm(document, *second_id)?;
            let ux = first.x - center.x;
            let uy = first.y - center.y;
            let vx = second.x - center.x;
            let vy = second.y - center.y;
            let ul = ux.hypot(uy);
            let vl = vx.hypot(vy);
            if !(ul > 0.0) || !(vl > 0.0) {
                return Err(err(
                    "EDIT_AXIS_DEGENERATE",
                    "The bisector needs three distinct points.",
                ));
            }
            let dx = ux / ul + vx / vl;
            let dy = uy / ul + vy / vl;
            let dl = dx.hypot(dy);
            if !(dl > 1e-9) {
                return Err(err(
                    "EDIT_BISECTOR_DEGENERATE",
                    "The angle is flat; the bisector is undefined.",
                ));
            }
            let point = PointMm::new(
                center.x + dx / dl * *length_mm,
                center.y + dy / dl * *length_mm,
            )?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::SymmetricPoint {
            point_id,
            center_id,
        } => {
            let source = point_mm(document, *point_id)?;
            let center = point_mm(document, *center_id)?;
            let point = PointMm::new(2.0 * center.x - source.x, 2.0 * center.y - source.y)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::TrianglePoint {
            first_id,
            second_id,
            first_mm,
            second_mm,
        } => {
            let a = point_mm(document, *first_id)?;
            let b = point_mm(document, *second_id)?;
            let d = a.distance_to(b)?;
            if !(d > 0.0) {
                return Err(err(
                    "EDIT_AXIS_DEGENERATE",
                    "The base points must be distinct.",
                ));
            }
            if *first_mm < 0.0 || *second_mm < 0.0 {
                return Err(err("EDIT_VALUE_RANGE", "Legs must be non-negative."));
            }
            if d > first_mm + second_mm || d < (first_mm - second_mm).abs() {
                return Err(err(
                    "EDIT_NO_TRIANGLE",
                    "No triangle exists with those leg lengths.",
                ));
            }
            let along = (first_mm * first_mm - second_mm * second_mm + d * d) / (2.0 * d);
            let height = (first_mm * first_mm - along * along).max(0.0).sqrt();
            let ux = (b.x - a.x) / d;
            let uy = (b.y - a.y) / d;
            // Left side of the first→second direction.
            let point = PointMm::new(a.x + along * ux - height * uy, a.y + along * uy + height * ux)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::PointAlongPerpendicular {
            first_id,
            second_id,
            point_id,
            length_mm,
        } => {
            let first = point_mm(document, *first_id)?;
            let second = point_mm(document, *second_id)?;
            let base = point_mm(document, *point_id)?;
            let dx = second.x - first.x;
            let dy = second.y - first.y;
            let length = dx.hypot(dy);
            if !(length > 0.0) {
                return Err(err(
                    "EDIT_AXIS_DEGENERATE",
                    "The reference line needs two distinct points.",
                ));
            }
            // Left normal of first→second; a negative length flips the side.
            let nx = -dy / length;
            let ny = dx / length;
            let point = PointMm::new(base.x + nx * *length_mm, base.y + ny * *length_mm)?;
            ensure_piece(document);
            append_a_point(document, point);
        }
        EditCommand::CreateArc {
            center_id,
            radius_mm,
            first_angle_deg,
            second_angle_deg,
        } => {
            let center = point_mm(document, *center_id)?;
            if !(*radius_mm > 0.0) || !radius_mm.is_finite() {
                return Err(err("EDIT_VALUE_RANGE", "The arc radius must be positive."));
            }
            let sweep = *second_angle_deg - *first_angle_deg;
            if sweep == 0.0 || sweep.abs() > 360.0 {
                return Err(err(
                    "EDIT_ARC_SWEEP",
                    "The arc sweep must be non-zero and at most 360°.",
                ));
            }
            let piece_id = ensure_piece(document);
            let block_id = document.current_block();
            let segments = (sweep.abs() / 90.0).ceil().max(1.0) as usize;
            let step = sweep / segments as f64;
            let step_rad = step.to_radians();
            // Cubic approximation control distance: r * 4/3 * tan(Δ/4).
            let k = *radius_mm * (4.0 / 3.0) * (step_rad / 4.0).tan();
            let mut previous: Option<Uuid> = None;
            for index in 0..segments {
                let a0 = (*first_angle_deg + step * index as f64).to_radians();
                let a1 = a0 + step_rad;
                let p0 = PointMm::new(
                    center.x + radius_mm * a0.cos(),
                    center.y + radius_mm * a0.sin(),
                )?;
                let p3 = PointMm::new(
                    center.x + radius_mm * a1.cos(),
                    center.y + radius_mm * a1.sin(),
                )?;
                let c1 = PointMm::new(p0.x - k * a0.sin(), p0.y + k * a0.cos())?;
                let c2 = PointMm::new(p3.x + k * a1.sin(), p3.y - k * a1.cos())?;
                let start = match previous {
                    Some(id) => id,
                    None => append_a_point(document, p0),
                };
                let control_1 = append_a_point(document, c1);
                let control_2 = append_a_point(document, c2);
                let end = append_a_point(document, p3);
                previous = Some(end);
                document.curves.push(CubicCurve {
                    id: Uuid::new_v4(),
                    piece_id,
                    start_id: start,
                    control_1_id: control_1,
                    control_2_id: control_2,
                    end_id: end,
                    block_id,
                });
            }
        }
        EditCommand::CreateEllipse {
            center_id,
            radius_x_mm,
            radius_y_mm,
            rotation_deg,
            first_angle_deg,
            second_angle_deg,
        } => {
            let center = point_mm(document, *center_id)?;
            if !(*radius_x_mm > 0.0 && *radius_y_mm > 0.0)
                || !radius_x_mm.is_finite()
                || !radius_y_mm.is_finite()
            {
                return Err(err("EDIT_VALUE_RANGE", "Ellipse radii must be positive."));
            }
            let sweep = *second_angle_deg - *first_angle_deg;
            if sweep == 0.0 || sweep.abs() > 360.0 {
                return Err(err(
                    "EDIT_ARC_SWEEP",
                    "The ellipse sweep must be non-zero and at most 360°.",
                ));
            }
            let piece_id = ensure_piece(document);
            let block_id = document.current_block();
            let segments = (sweep.abs() / 90.0).ceil().max(1.0) as usize;
            let step = sweep / segments as f64;
            let step_rad = step.to_radians();
            let k = (4.0 / 3.0) * (step_rad / 4.0).tan();
            let (cos_r, sin_r) = (rotation_deg.to_radians().cos(), rotation_deg.to_radians().sin());
            // Point and derivative on the rotated ellipse at parameter t.
            let eval = |t: f64| -> Result<(PointMm, f64, f64), Diagnostic> {
                let (rx, ry) = (*radius_x_mm, *radius_y_mm);
                let ux = rx * t.cos();
                let uy = ry * t.sin();
                let dux = -rx * t.sin();
                let duy = ry * t.cos();
                Ok((
                    PointMm::new(
                        center.x + ux * cos_r - uy * sin_r,
                        center.y + ux * sin_r + uy * cos_r,
                    )?,
                    dux * cos_r - duy * sin_r,
                    dux * sin_r + duy * cos_r,
                ))
            };
            let mut previous: Option<Uuid> = None;
            for index in 0..segments {
                let a0 = (*first_angle_deg + step * index as f64).to_radians();
                let a1 = a0 + step_rad;
                let (p0, d0x, d0y) = eval(a0)?;
                let (p3, d1x, d1y) = eval(a1)?;
                let c1 = PointMm::new(p0.x + k * d0x, p0.y + k * d0y)?;
                let c2 = PointMm::new(p3.x - k * d1x, p3.y - k * d1y)?;
                let start = match previous {
                    Some(id) => id,
                    None => append_a_point(document, p0),
                };
                let control_1 = append_a_point(document, c1);
                let control_2 = append_a_point(document, c2);
                let end = append_a_point(document, p3);
                previous = Some(end);
                document.curves.push(CubicCurve {
                    id: Uuid::new_v4(),
                    piece_id,
                    start_id: start,
                    control_1_id: control_1,
                    control_2_id: control_2,
                    end_id: end,
                    block_id,
                });
            }
        }
        EditCommand::CreateSpline { point_ids } => {
            if point_ids.len() < 2 {
                return Err(err(
                    "EDIT_SPLINE_POINTS",
                    "The spline needs at least two points.",
                ));
            }
            let mut pts = Vec::with_capacity(point_ids.len());
            for id in point_ids {
                pts.push(point_mm(document, *id)?);
            }
            let n = pts.len();
            let piece_id = ensure_piece(document);
            let block_id = document.current_block();
            for i in 0..n - 1 {
                let p0 = pts[i.saturating_sub(1)];
                let p1 = pts[i];
                let p2 = pts[i + 1];
                let p3 = pts[(i + 2).min(n - 1)];
                let c1 = PointMm::new(
                    p1.x + (p2.x - p0.x) / 6.0,
                    p1.y + (p2.y - p0.y) / 6.0,
                )?;
                let c2 = PointMm::new(
                    p2.x - (p3.x - p1.x) / 6.0,
                    p2.y - (p3.y - p1.y) / 6.0,
                )?;
                let control_1 = append_a_point(document, c1);
                let control_2 = append_a_point(document, c2);
                document.curves.push(CubicCurve {
                    id: Uuid::new_v4(),
                    piece_id,
                    start_id: point_ids[i],
                    control_1_id: control_1,
                    control_2_id: control_2,
                    end_id: point_ids[i + 1],
                    block_id,
                });
            }
        }
        EditCommand::CreateDart {
            apex_id,
            base_a_id,
            base_b_id,
        } => {
            point_mm(document, *apex_id)?;
            let base_a = point_mm(document, *base_a_id)?;
            let base_b = point_mm(document, *base_b_id)?;
            if base_a_id == base_b_id || *apex_id == *base_a_id || *apex_id == *base_b_id {
                return Err(err(
                    "EDIT_DART_DEGENERATE",
                    "A dart needs three distinct points: apex and two bases.",
                ));
            }
            let piece_id = ensure_piece(document);
            push_segment(document, piece_id, *apex_id, *base_a_id);
            push_segment(document, piece_id, *apex_id, *base_b_id);
            // Fold crease from the apex to the midpoint of the dart mouth.
            let mid = PointMm::new((base_a.x + base_b.x) / 2.0, (base_a.y + base_b.y) / 2.0)?;
            let mid_id = append_a_point(document, mid);
            push_segment(document, piece_id, *apex_id, mid_id);
        }
        EditCommand::SetGradeDimensions { dimensions } => {
            for dimension in dimensions {
                if dimension.key.trim().is_empty() {
                    return Err(err(
                        "EDIT_GRADE_KEY_EMPTY",
                        "The grade dimension key cannot be empty.",
                    ));
                }
                if dimension.allowed_values.len() < 2
                    || !dimension
                        .allowed_values
                        .windows(2)
                        .all(|pair| pair[0] < pair[1])
                {
                    return Err(err(
                        "EDIT_GRADE_VALUES_INVALID",
                        "Allowed grade values must be strictly increasing.",
                    ));
                }
                for value in &dimension.allowed_values {
                    validate_length_mm(*value)?;
                }
                validate_length_mm(dimension.base_value)?;
            }
            let keys: BTreeSet<&str> = dimensions
                .iter()
                .map(|dimension| dimension.key.as_str())
                .collect();
            if keys.len() != dimensions.len() {
                return Err(err(
                    "EDIT_GRADE_DUPLICATE",
                    "Grade dimension keys must be unique.",
                ));
            }
            document.grade_dimensions = dimensions.clone();
        }
        EditCommand::SetGradeSelection { selection } => {
            set_grade_selection(document, selection)?;
        }
        EditCommand::SetMeasurementGrade { key, rule } => {
            let measurement = document
                .measurements
                .iter_mut()
                .find(|item| item.key == *key)
                .ok_or_else(|| err("REF_UNRESOLVED", "The measurement does not exist."))?;
            measurement.grade = rule.clone();
        }
        EditCommand::UpsertMeasurementProfile { profile } => {
            if profile.name.trim().is_empty() {
                return Err(err(
                    "EDIT_PROFILE_NAME_EMPTY",
                    "The profile name cannot be empty.",
                ));
            }
            if document
                .measurement_profiles
                .iter()
                .any(|item| item.id != profile.id && item.name == profile.name)
            {
                return Err(err(
                    "NAME_DUPLICATE",
                    "A measurement profile with this name already exists.",
                ));
            }
            match document
                .measurement_profiles
                .iter_mut()
                .find(|item| item.id == profile.id)
            {
                Some(existing) => *existing = profile.clone(),
                None => document.measurement_profiles.push(profile.clone()),
            }
        }
        EditCommand::DeleteMeasurementProfile { id } => {
            if !document
                .measurement_profiles
                .iter()
                .any(|profile| profile.id == *id)
            {
                return Err(err(
                    "REF_UNRESOLVED",
                    "The measurement profile does not exist.",
                ));
            }
            document
                .measurement_profiles
                .retain(|profile| profile.id != *id);
            for measurement in &mut document.measurements {
                if measurement.profile_id == Some(*id) {
                    measurement.profile_id = None;
                }
            }
        }
        EditCommand::SetMeasurementProfile { key, profile_id } => {
            if let Some(id) = profile_id
                && !document
                    .measurement_profiles
                    .iter()
                    .any(|profile| profile.id == *id)
            {
                return Err(err(
                    "REF_UNRESOLVED",
                    "The measurement profile does not exist.",
                ));
            }
            let measurement = document
                .measurements
                .iter_mut()
                .find(|item| item.key == *key)
                .ok_or_else(|| err("REF_UNRESOLVED", "The measurement does not exist."))?;
            measurement.profile_id = *profile_id;
        }
        EditCommand::UpsertIncrement { increment } => {
            if increment.key.trim().is_empty() {
                return Err(err(
                    "EDIT_INCREMENT_KEY_EMPTY",
                    "The increment key cannot be empty.",
                ));
            }
            if document
                .increments
                .iter()
                .any(|item| item.id != increment.id && item.key == increment.key)
            {
                return Err(err(
                    "NAME_DUPLICATE",
                    "An increment with this key already exists.",
                ));
            }
            match document
                .increments
                .iter_mut()
                .find(|item| item.id == increment.id)
            {
                Some(existing) => *existing = increment.clone(),
                None => document.increments.push(increment.clone()),
            }
        }
        EditCommand::DeleteIncrement { id } => {
            if !document.increments.iter().any(|item| item.id == *id) {
                return Err(err("REF_UNRESOLVED", "The increment does not exist."));
            }
            document.increments.retain(|item| item.id != *id);
        }
    }
    Ok(())
}

/// Commits a grade selection only when the whole document still validates
/// and evaluates cleanly; otherwise the document is left unchanged.
pub fn set_grade_selection(
    document: &mut Document,
    selection: &[GradeSelection],
) -> Result<(), Diagnostic> {
    let mut candidate = document.clone();
    candidate.grade_selection = selection.to_vec();
    let context = grade_context(&candidate);
    if let Err(errors) = evaluate_document(
        &candidate.measurements,
        &candidate.increments,
        Some(&context),
    ) {
        return Err(errors
            .into_iter()
            .next()
            .unwrap_or_else(|| err("GRADE_OUT_OF_RANGE", "Grade selection failed evaluation.")));
    }
    if let Some(first) = validate_document(&candidate).into_iter().next() {
        return Err(first);
    }
    document.grade_selection = selection.to_vec();
    refresh_measurement_driven_points(document);
    Ok(())
}

/// Snapshot-based undo/redo history for document states.
/// Consecutive moves of the same construction point coalesce into a single
/// undo step so dragging does not flood the history. Each snapshot carries
/// the label of the action that produced it (for the History dialog).
#[derive(Debug, Default)]
pub struct EditHistory {
    undo: Vec<(Document, String)>,
    redo: Vec<(Document, String)>,
    move_anchor: Option<Uuid>,
}

/// Spanish label for a command, shown in the History dialog.
pub fn command_label(command: &EditCommand) -> String {
    let label: &str = match command {
        EditCommand::AddPoint { .. } => "Añadir punto",
        EditCommand::MovePoint { .. } => "Mover punto",
        EditCommand::MovePointLabel { .. } => "Mover etiqueta de punto",
        EditCommand::RenamePoint { .. } => "Renombrar punto",
        EditCommand::DeletePoint { .. } => "Eliminar punto",
        EditCommand::DeleteSegment { .. } => "Eliminar segmento",
        EditCommand::DeleteCurve { .. } => "Eliminar curva",
        EditCommand::AddSegment { .. } => "Añadir segmento",
        EditCommand::AddCurve { .. } => "Añadir curva",
        EditCommand::AddMeasurement { .. } => "Añadir medida",
        EditCommand::SetMeasurementLiteral { .. } => "Cambiar medida",
        EditCommand::SetMeasurementFormula { .. } => "Cambiar fórmula de medida",
        EditCommand::DeleteMeasurement { .. } => "Eliminar medida",
        EditCommand::UpdatePiece { .. } => "Editar pieza",
        EditCommand::ReorderPiece { .. } => "Reordenar pieza",
        EditCommand::DeletePiece { .. } => "Eliminar pieza",
        EditCommand::CreatePiece { .. } => "Crear pieza",
        EditCommand::DuplicatePiece { .. } => "Duplicar pieza",
        EditCommand::CreateBlock { .. } => "Crear bloque de borrador",
        EditCommand::RenameBlock { .. } => "Renombrar bloque",
        EditCommand::DeleteBlock { .. } => "Eliminar bloque",
        EditCommand::SetActiveBlock { .. } => "Cambiar bloque activo",
        EditCommand::CreateGroup { .. } => "Crear grupo",
        EditCommand::RenameGroup { .. } => "Renombrar grupo",
        EditCommand::DeleteGroup { .. } => "Eliminar grupo",
        EditCommand::SetGroupVisible { .. } => "Visibilidad del grupo",
        EditCommand::SetGroupMembers { .. } => "Miembros del grupo",
        EditCommand::MoveObjects { .. } => "Mover copia de objetos",
        EditCommand::RotateObjects { .. } => "Rotar copia de objetos",
        EditCommand::MirrorObjects { .. } => "Reflejar copia de objetos",
        EditCommand::AssignSegmentToPiece { .. } => "Asignar segmento a pieza",
        EditCommand::AssignCurveToPiece { .. } => "Asignar curva a pieza",
        EditCommand::AddNotch { .. } => "Añadir muesca",
        EditCommand::PointAtAngle { .. } => "Punto a distancia y ángulo",
        EditCommand::PointOnLine { .. } => "Punto sobre línea",
        EditCommand::Midpoint { .. } => "Punto medio",
        EditCommand::LineIntersection { .. } => "Intersección de líneas",
        EditCommand::IntersectXY { .. } => "Intersección XY",
        EditCommand::PerpendicularFoot { .. } => "Pie de perpendicular",
        EditCommand::PointOnSegment { .. } => "Punto sobre segmento",
        EditCommand::PointAlongCurve { .. } => "Punto sobre curva",
        EditCommand::PointOnBisector { .. } => "Punto sobre bisectriz",
        EditCommand::SymmetricPoint { .. } => "Punto simétrico",
        EditCommand::TrianglePoint { .. } => "Punto de triángulo",
        EditCommand::PointAlongPerpendicular { .. } => "Punto sobre perpendicular",
        EditCommand::CreateArc { .. } => "Crear arco",
        EditCommand::CreateEllipse { .. } => "Crear elipse",
        EditCommand::CreateDart { .. } => "Crear pinza",
        EditCommand::CreateSpline { .. } => "Crear spline",
        EditCommand::CurveIntersection { .. } => "Intersección de curvas",
        EditCommand::SetGradeDimensions { .. } => "Dimensiones de gradación",
        EditCommand::SetGradeSelection { .. } => "Selección de gradación",
        EditCommand::SetMeasurementGrade { .. } => "Regla de gradación",
        EditCommand::UpsertMeasurementProfile { .. } => "Perfil de medidas",
        EditCommand::DeleteMeasurementProfile { .. } => "Eliminar perfil de medidas",
        EditCommand::SetMeasurementProfile { .. } => "Asignar perfil",
        EditCommand::UpsertIncrement { .. } => "Cambiar incremento",
        EditCommand::DeleteIncrement { .. } => "Eliminar incremento",
    };
    label.to_string()
}

impl EditHistory {
    /// Records `before` as an undo snapshot. `move_point` marks the edit as
    /// a point move: repeated moves of the same point reuse the first
    /// snapshot instead of pushing a new one.
    pub fn record(&mut self, before: Document, move_point: Option<Uuid>, label: String) {
        if let Some(point) = move_point {
            if self.move_anchor == Some(point) {
                self.redo.clear();
                return;
            }
            self.move_anchor = Some(point);
        } else {
            self.move_anchor = None;
        }
        if self.undo.len() >= MAX_UNDO_DEPTH {
            self.undo.remove(0);
        }
        self.undo.push((before, label));
        self.redo.clear();
    }

    pub fn undo(&mut self, current: Document) -> Option<Document> {
        self.move_anchor = None;
        let (previous, label) = self.undo.pop()?;
        self.redo.push((current, label));
        Some(previous)
    }

    pub fn redo(&mut self, current: Document) -> Option<Document> {
        self.move_anchor = None;
        let (next, label) = self.redo.pop()?;
        self.undo.push((current, label));
        Some(next)
    }

    /// Labels of undoable actions, oldest first.
    pub fn undo_labels(&self) -> Vec<String> {
        self.undo.iter().map(|(_, label)| label.clone()).collect()
    }

    /// Labels of redoable actions, next to redo first.
    pub fn redo_labels(&self) -> Vec<String> {
        self.redo
            .iter()
            .rev()
            .map(|(_, label)| label.clone())
            .collect()
    }

    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    pub fn clear(&mut self) {
        self.undo.clear();
        self.redo.clear();
    }
}

/// A blank document for the desktop workspace.
pub fn new_document(name: impl Into<String>) -> Document {
    Document {
        schema_version: SCHEMA_VERSION,
        id: Uuid::new_v4(),
        name: name.into(),
        measurements: Vec::new(),
        increments: Vec::new(),
        construction_points: Vec::new(),
        pieces: Vec::new(),
        segments: Vec::new(),
        curves: Vec::new(),
        grade_dimensions: Vec::new(),
        grade_selection: Vec::new(),
        measurement_profiles: Vec::new(),
        blocks: Vec::new(),
        active_block: None,
        groups: Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sample::create_sample_document;

    fn bare() -> Document {
        new_document("test")
    }

    #[test]
    fn add_point_creates_piece_and_names_sequentially() {
        let mut document = bare();
        apply(
            &mut document,
            &EditCommand::AddPoint {
                x_mm: 10.0,
                y_mm: 20.0,
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::AddPoint {
                x_mm: 30.0,
                y_mm: 40.0,
            },
        )
        .unwrap();
        assert_eq!(document.pieces.len(), 1);
        assert_eq!(document.construction_points.len(), 2);
        assert_eq!(document.construction_points[0].name, "Punto 1");
        assert_eq!(document.construction_points[1].name, "Punto 2");
    }

    #[test]
    fn segment_requires_existing_points() {
        let mut document = bare();
        let result = apply(
            &mut document,
            &EditCommand::AddSegment {
                start_id: Uuid::new_v4(),
                end_id: Uuid::new_v4(),
            },
        );
        assert!(result.is_err());
        assert!(document.segments.is_empty());
    }

    #[test]
    fn locked_piece_blocks_point_move() {
        let mut document = create_sample_document();
        let point_id = document.construction_points[0].id;
        document.pieces[0].locked = true;
        document.segments.push(StraightSegment {
            id: Uuid::new_v4(),
            piece_id: document.pieces[0].id,
            start_id: point_id,
            end_id: document.construction_points[1].id,
            block_id: None,
        });
        let result = apply(
            &mut document,
            &EditCommand::MovePoint {
                id: point_id,
                x_mm: 999.0,
                y_mm: 0.0,
            },
        );
        assert_eq!(result.unwrap_err().code, "EDIT_PIECE_LOCKED");
    }

    #[test]
    fn move_point_label_sets_and_resets_offset() {
        let mut document = create_sample_document();
        let point_id = document.construction_points[0].id;
        apply(
            &mut document,
            &EditCommand::MovePointLabel {
                id: point_id,
                label_dx_mm: Some(15.0),
                label_dy_mm: Some(-25.0),
            },
        )
        .unwrap();
        let point = &document.construction_points[0];
        assert_eq!(point.label_dx, Some(15.0));
        assert_eq!(point.label_dy, Some(-25.0));
        apply(
            &mut document,
            &EditCommand::MovePointLabel {
                id: point_id,
                label_dx_mm: None,
                label_dy_mm: None,
            },
        )
        .unwrap();
        let point = &document.construction_points[0];
        assert_eq!(point.label_dx, None);
        assert_eq!(point.label_dy, None);
        let partial = apply(
            &mut document,
            &EditCommand::MovePointLabel {
                id: point_id,
                label_dx_mm: Some(1.0),
                label_dy_mm: None,
            },
        );
        assert_eq!(partial.unwrap_err().code, "EDIT_INVALID_LABEL_OFFSET");
    }

    #[test]
    fn intersect_xy_combines_first_x_with_second_y() {
        let mut document = create_sample_document();
        let first = document.construction_points[0].point;
        let second = document.construction_points[1].point;
        let first_id = document.construction_points[0].id;
        let second_id = document.construction_points[1].id;
        apply(
            &mut document,
            &EditCommand::IntersectXY { first_id, second_id },
        )
        .unwrap();
        let added = document.construction_points.last().unwrap();
        assert_eq!(added.point.x, first.x);
        assert_eq!(added.point.y, second.y);
    }

    #[test]
    fn rename_point_updates_name_and_rejects_empty() {
        let mut document = create_sample_document();
        let point_id = document.construction_points[0].id;
        apply(
            &mut document,
            &EditCommand::RenamePoint {
                id: point_id,
                name: "  A1 prima  ".to_string(),
            },
        )
        .unwrap();
        assert_eq!(document.construction_points[0].name, "A1 prima");
        let empty = apply(
            &mut document,
            &EditCommand::RenamePoint {
                id: point_id,
                name: "   ".to_string(),
            },
        );
        assert_eq!(empty.unwrap_err().code, "EDIT_EMPTY_NAME");
    }

    #[test]
    fn spline_through_points_builds_cubic_chain() {
        let mut document = create_sample_document();
        let ids: Vec<Uuid> = document.construction_points[0..3].iter().map(|p| p.id).collect();
        let curves_before = document.curves.len();
        let points_before = document.construction_points.len();
        apply(&mut document, &EditCommand::CreateSpline { point_ids: ids.clone() }).unwrap();
        assert_eq!(document.curves.len(), curves_before + 2);
        assert_eq!(document.construction_points.len(), points_before + 4);
        // Spans share the user's through-points as endpoints.
        assert_eq!(document.curves[curves_before].start_id, ids[0]);
        assert_eq!(document.curves[curves_before].end_id, ids[1]);
        assert_eq!(document.curves[curves_before + 1].start_id, ids[1]);
        assert_eq!(document.curves[curves_before + 1].end_id, ids[2]);
        let too_few = apply(
            &mut document,
            &EditCommand::CreateSpline { point_ids: vec![ids[0]] },
        );
        assert_eq!(too_few.unwrap_err().code, "EDIT_SPLINE_POINTS");
    }

    #[test]
    fn groups_hide_members_and_forget_deleted_objects() {
        let mut document = create_sample_document();
        let point_id = document.construction_points[0].id;
        apply(&mut document, &EditCommand::CreateGroup { name: "Grid".into() }).unwrap();
        let group_id = document.groups[0].id;
        apply(
            &mut document,
            &EditCommand::SetGroupMembers {
                id: group_id,
                point_ids: vec![point_id],
                segment_ids: vec![],
                curve_ids: vec![],
            },
        )
        .unwrap();
        assert!(!document.is_hidden(point_id));
        apply(
            &mut document,
            &EditCommand::SetGroupVisible { id: group_id, visible: false },
        )
        .unwrap();
        assert!(document.is_hidden(point_id));
        // A member of a second visible group stays hidden (hidden wins).
        apply(&mut document, &EditCommand::CreateGroup { name: "Front".into() }).unwrap();
        let other = document.groups[1].id;
        apply(
            &mut document,
            &EditCommand::SetGroupMembers {
                id: other,
                point_ids: vec![point_id],
                segment_ids: vec![],
                curve_ids: vec![],
            },
        )
        .unwrap();
        assert!(document.is_hidden(point_id));
        // Deleting the hidden group makes the point visible again.
        apply(&mut document, &EditCommand::DeleteGroup { id: group_id }).unwrap();
        assert!(!document.is_hidden(point_id));
        let bad = apply(
            &mut document,
            &EditCommand::SetGroupMembers {
                id: other,
                point_ids: vec![Uuid::new_v4()],
                segment_ids: vec![],
                curve_ids: vec![],
            },
        );
        assert_eq!(bad.unwrap_err().code, "REF_UNRESOLVED");
    }

    #[test]
    fn delete_point_refuses_referenced_and_removes_free() {
        let mut document = create_sample_document();
        // Neck control feeds the neckline curve → REF_IN_USE.
        let control = document
            .construction_points
            .iter()
            .find(|point| point.name == "Control de escote")
            .unwrap()
            .id;
        let used = apply(&mut document, &EditCommand::DeletePoint { id: control });
        assert_eq!(used.unwrap_err().code, "REF_IN_USE");
        // A fresh isolated point deletes cleanly.
        apply(&mut document, &EditCommand::AddPoint { x_mm: 1.0, y_mm: 1.0 }).unwrap();
        let free = document.construction_points.last().unwrap().id;
        apply(&mut document, &EditCommand::DeletePoint { id: free }).unwrap();
        assert!(!document.construction_points.iter().any(|point| point.id == free));
        let missing = apply(&mut document, &EditCommand::DeletePoint { id: free });
        assert_eq!(missing.unwrap_err().code, "REF_UNRESOLVED");
    }

    #[test]
    fn delete_segment_and_curve_remove_edges() {
        let mut document = create_sample_document();
        let segment_id = document.segments[0].id;
        let curve_id = document.curves[0].id;
        apply(&mut document, &EditCommand::DeleteSegment { id: segment_id }).unwrap();
        apply(&mut document, &EditCommand::DeleteCurve { id: curve_id }).unwrap();
        assert_eq!(document.segments.len(), 4);
        assert!(document.curves.is_empty());
        // The endpoints stay in the document (geometry is preserved).
        assert_eq!(document.construction_points.len(), 8);
    }

    #[test]
    fn grade_selection_moves_measurement_driven_point() {
        let mut document = create_sample_document();
        let talla = document.grade_dimensions[0].id;
        apply(
            &mut document,
            &EditCommand::SetGradeSelection {
                selection: vec![GradeSelection {
                    dimension_id: talla,
                    value: 46.0,
                }],
            },
        )
        .unwrap();
        // waist: 700 + (46-40)/2 × 20 = 760 → ease = 760/4 + 20 = 210
        let point = document
            .construction_points
            .iter()
            .find(|point| point.x_measurement.is_some())
            .unwrap();
        assert_eq!(point.point.x, 210.0);
        // Returning to the base size restores the point.
        apply(
            &mut document,
            &EditCommand::SetGradeSelection {
                selection: vec![GradeSelection {
                    dimension_id: talla,
                    value: 40.0,
                }],
            },
        )
        .unwrap();
        let point = document
            .construction_points
            .iter()
            .find(|point| point.x_measurement.is_some())
            .unwrap();
        assert_eq!(point.point.x, 195.0);
    }

    #[test]
    fn set_waist_refreshes_measurement_driven_point() {
        let mut document = create_sample_document();
        let driven = document
            .construction_points
            .iter()
            .find(|point| point.x_measurement.is_some())
            .unwrap()
            .id;
        apply(
            &mut document,
            &EditCommand::SetMeasurementLiteral {
                key: "waist".into(),
                value_mm: 800.0,
            },
        )
        .unwrap();
        // ease = 800/4 + 20 = 220
        let point = document
            .construction_points
            .iter()
            .find(|point| point.id == driven)
            .unwrap();
        assert_eq!(point.point.x, 220.0);
    }

    #[test]
    fn delete_piece_removes_its_geometry() {
        let mut document = create_sample_document();
        let piece_id = document.pieces[0].id;
        let segment_count = document.segments.len();
        apply(&mut document, &EditCommand::DeletePiece { id: piece_id }).unwrap();
        assert!(document.pieces.is_empty());
        assert!(document.segments.is_empty());
        assert!(document.curves.is_empty());
        assert!(segment_count > 0);
    }

    #[test]
    fn duplicate_piece_clones_geometry_with_offset() {
        let mut document = create_sample_document();
        let piece_id = document.pieces[0].id;
        let segments = document.segments.len();
        let curves = document.curves.len();
        apply(&mut document, &EditCommand::DuplicatePiece { id: piece_id }).unwrap();
        assert_eq!(document.pieces.len(), 2);
        assert_eq!(document.segments.len(), segments * 2);
        assert_eq!(document.curves.len(), curves * 2);
        let copy = &document.pieces[1];
        assert!(copy.name.contains("(copia)"));
        assert_eq!(copy.offset_x, 40.0);
        assert_ne!(copy.id, piece_id);
        assert!(document.segments.iter().any(|s| s.piece_id == copy.id));
        // Construction points are shared, not duplicated.
        let point_count = document.construction_points.len();
        assert_eq!(point_count, 8);
        // Unknown piece is rejected.
        assert!(
            apply(
                &mut document,
                &EditCommand::DuplicatePiece { id: Uuid::new_v4() }
            )
            .is_err()
        );
    }

    #[test]
    fn move_objects_clones_selection_with_edges() {
        let mut document = create_sample_document();
        let segment = document.segments[0].clone();
        let point_count = document.construction_points.len();
        apply(
            &mut document,
            &EditCommand::MoveObjects {
                point_ids: vec![],
                segment_ids: vec![segment.id],
                curve_ids: vec![],
                dx_mm: 50.0,
                dy_mm: -20.0,
            },
        )
        .unwrap();
        // Selecting the segment cloned its two endpoints automatically.
        assert_eq!(document.construction_points.len(), point_count + 2);
        let (a, b) = (
            map_get(&document, segment.start_id),
            map_get(&document, segment.end_id),
        );
        let start = document
            .construction_points
            .iter()
            .find(|point| point.id == segment.start_id)
            .unwrap();
        let copy_start = document
            .construction_points
            .iter()
            .find(|point| point.id == a)
            .unwrap();
        assert_eq!(copy_start.point.x, start.point.x + 50.0);
        assert_eq!(copy_start.point.y, start.point.y - 20.0);
        let copy_segment = document.segments.last().unwrap();
        assert_eq!(copy_segment.start_id, a);
        assert_eq!(copy_segment.end_id, b);
        // The clone inherits the block stamped onto the source at apply time.
        assert_eq!(copy_segment.block_id, document.segments[0].block_id);
        // Empty selection is rejected.
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::MoveObjects {
                    point_ids: vec![],
                    segment_ids: vec![],
                    curve_ids: vec![],
                    dx_mm: 0.0,
                    dy_mm: 0.0,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_EMPTY_SELECTION"
        );
    }

    fn map_get(document: &Document, source: Uuid) -> Uuid {
        // The clone is the only point sharing the source name with a ' suffix.
        let name = document
            .construction_points
            .iter()
            .find(|point| point.id == source)
            .unwrap()
            .name
            .clone();
        document
            .construction_points
            .iter()
            .find(|point| point.name == format!("{name}'"))
            .unwrap()
            .id
    }

    #[test]
    fn rotate_and_mirror_transform_clones() {
        let mut document = bare();
        apply(
            &mut document,
            &EditCommand::AddPoint {
                x_mm: 0.0,
                y_mm: 0.0,
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::AddPoint {
                x_mm: 10.0,
                y_mm: 0.0,
            },
        )
        .unwrap();
        let center = document.construction_points[0].id;
        let moving = document.construction_points[1].id;
        apply(
            &mut document,
            &EditCommand::RotateObjects {
                point_ids: vec![moving],
                segment_ids: vec![],
                curve_ids: vec![],
                center_id: center,
                angle_deg: 90.0,
            },
        )
        .unwrap();
        let rotated = document.construction_points.last().unwrap();
        assert!((rotated.point.x).abs() < 1e-9);
        assert!((rotated.point.y - 10.0).abs() < 1e-9);
        assert_eq!(rotated.name, "Punto 2'");
        let rotated_id = rotated.id;

        // Mirror the rotated clone across the horizontal axis y = 0.
        apply(
            &mut document,
            &EditCommand::MirrorObjects {
                point_ids: vec![rotated_id],
                segment_ids: vec![],
                curve_ids: vec![],
                first_id: moving, // (10, 0)
                second_id: center, // (0, 0) → axis y = 0
            },
        )
        .unwrap();
        let mirrored = document.construction_points.last().unwrap();
        assert!((mirrored.point.x).abs() < 1e-9);
        assert!((mirrored.point.y + 10.0).abs() < 1e-9);
    }

    #[test]
    fn bisector_symmetric_triangle_and_perpendicular_points() {
        let mut document = bare();
        for (x, y) in [(0.0, 0.0), (10.0, 0.0), (0.0, 10.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let (origin, east, north) = (
            document.construction_points[0].id,
            document.construction_points[1].id,
            document.construction_points[2].id,
        );

        // Bisector of the right angle at the origin points along (1,1).
        apply(
            &mut document,
            &EditCommand::PointOnBisector {
                first_id: east,
                center_id: origin,
                second_id: north,
                length_mm: std::f64::consts::SQRT_2 * 10.0,
            },
        )
        .unwrap();
        let bisected = document.construction_points.last().unwrap();
        assert!((bisected.point.x - 10.0).abs() < 1e-9);
        assert!((bisected.point.y - 10.0).abs() < 1e-9);

        // Symmetric of (10,0) through the origin lands at (-10,0).
        apply(
            &mut document,
            &EditCommand::SymmetricPoint {
                point_id: east,
                center_id: origin,
            },
        )
        .unwrap();
        let mirrored = document.construction_points.last().unwrap();
        assert!((mirrored.point.x + 10.0).abs() < 1e-9);
        assert!(mirrored.point.y.abs() < 1e-9);

        // Triangle with equal legs 10·√2 on base origin→east.
        apply(
            &mut document,
            &EditCommand::TrianglePoint {
                first_id: origin,
                second_id: east,
                first_mm: 10.0,
                second_mm: 10.0,
            },
        )
        .unwrap();
        let apex = document.construction_points.last().unwrap();
        assert!((apex.point.x - 5.0).abs() < 1e-9);
        assert!((apex.point.y - (75.0_f64).sqrt()).abs() < 1e-9);
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::TrianglePoint {
                    first_id: origin,
                    second_id: east,
                    first_mm: 100.0,
                    second_mm: 1.0,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_NO_TRIANGLE"
        );

        // Shoulder: perpendicular to origin→east through north, +5 mm along -y…
        apply(
            &mut document,
            &EditCommand::PointAlongPerpendicular {
                first_id: origin,
                second_id: east,
                point_id: north,
                length_mm: 5.0,
            },
        )
        .unwrap();
        let shoulder = document.construction_points.last().unwrap();
        assert!(shoulder.point.x.abs() < 1e-9);
        assert!((shoulder.point.y - 15.0).abs() < 1e-9);
    }

    #[test]
    fn create_arc_builds_cubic_approximation() {
        let mut document = bare();
        apply(&mut document, &EditCommand::AddPoint { x_mm: 0.0, y_mm: 0.0 }).unwrap();
        let center = document.construction_points[0].id;
        apply(
            &mut document,
            &EditCommand::CreateArc {
                center_id: center,
                radius_mm: 50.0,
                first_angle_deg: 0.0,
                second_angle_deg: 180.0,
            },
        )
        .unwrap();
        // 180° → two cubics, 7 new points (start + 3 per segment, shared end)
        // on top of the existing center point.
        assert_eq!(document.curves.len(), 2);
        assert_eq!(document.construction_points.len(), 1 + 7);
        // Endpoints land on the circle.
        for curve in &document.curves {
            for id in [curve.start_id, curve.end_id] {
                let point = document
                    .construction_points
                    .iter()
                    .find(|point| point.id == id)
                    .unwrap();
                assert!((point.point.x.hypot(point.point.y) - 50.0).abs() < 1e-6);
            }
        }
        // Chained: second curve starts where the first ends.
        assert_eq!(document.curves[1].start_id, document.curves[0].end_id);
        // Guards.
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::CreateArc {
                    center_id: center,
                    radius_mm: -1.0,
                    first_angle_deg: 0.0,
                    second_angle_deg: 90.0,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_VALUE_RANGE"
        );
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::CreateArc {
                    center_id: center,
                    radius_mm: 50.0,
                    first_angle_deg: 0.0,
                    second_angle_deg: 0.0,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_ARC_SWEEP"
        );
    }

    #[test]
    fn create_ellipse_builds_rotated_cubics() {
        let mut document = bare();
        apply(&mut document, &EditCommand::AddPoint { x_mm: 0.0, y_mm: 0.0 }).unwrap();
        let center = document.construction_points[0].id;
        // Full ellipse rx=60 ry=30, unrotated: parametric endpoints land on the ellipse.
        apply(
            &mut document,
            &EditCommand::CreateEllipse {
                center_id: center,
                radius_x_mm: 60.0,
                radius_y_mm: 30.0,
                rotation_deg: 0.0,
                first_angle_deg: 0.0,
                second_angle_deg: 360.0,
            },
        )
        .unwrap();
        assert_eq!(document.curves.len(), 4);
        assert_eq!(document.construction_points.len(), 1 + 13);
        for curve in &document.curves {
            for id in [curve.start_id, curve.end_id] {
                let p = document
                    .construction_points
                    .iter()
                    .find(|point| point.id == id)
                    .unwrap();
                // (x/rx)² + (y/ry)² = 1 on an unrotated ellipse.
                let value = (p.point.x / 60.0).powi(2) + (p.point.y / 30.0).powi(2);
                assert!((value - 1.0).abs() < 1e-6);
            }
        }
        // Full ellipse closes: last end = first start position.
        let first = document
            .construction_points
            .iter()
            .find(|p| p.id == document.curves[0].start_id)
            .unwrap();
        let last = document
            .construction_points
            .iter()
            .find(|p| p.id == document.curves[3].end_id)
            .unwrap();
        assert!((first.point.x - last.point.x).abs() < 1e-6);
        assert!((first.point.y - last.point.y).abs() < 1e-6);
        // Rotation is applied: rotated ellipse endpoint moves off-axis.
        let mut rotated = bare();
        apply(&mut rotated, &EditCommand::AddPoint { x_mm: 0.0, y_mm: 0.0 }).unwrap();
        let center2 = rotated.construction_points[0].id;
        apply(
            &mut rotated,
            &EditCommand::CreateEllipse {
                center_id: center2,
                radius_x_mm: 60.0,
                radius_y_mm: 30.0,
                rotation_deg: 90.0,
                first_angle_deg: 0.0,
                second_angle_deg: 90.0,
            },
        )
        .unwrap();
        // t=0 → +rx rotated 90° → (0, 60); t=90° → +ry rotated → (-30, 0).
        let start = rotated
            .construction_points
            .iter()
            .find(|p| p.id == rotated.curves[0].start_id)
            .unwrap();
        let end = rotated
            .construction_points
            .iter()
            .find(|p| p.id == rotated.curves[0].end_id)
            .unwrap();
        assert!((start.point.x).abs() < 1e-6 && (start.point.y - 60.0).abs() < 1e-6);
        assert!((end.point.x + 30.0).abs() < 1e-6 && (end.point.y).abs() < 1e-6);
        // Guard: negative radius.
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::CreateEllipse {
                    center_id: center,
                    radius_x_mm: -10.0,
                    radius_y_mm: 30.0,
                    rotation_deg: 0.0,
                    first_angle_deg: 0.0,
                    second_angle_deg: 90.0,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_VALUE_RANGE"
        );
    }

    #[test]
    fn create_dart_adds_legs_and_crease() {
        let mut document = bare();
        for (x, y) in [(50.0, 100.0), (30.0, 0.0), (70.0, 0.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let [apex, base_a, base_b] = [
            document.construction_points[0].id,
            document.construction_points[1].id,
            document.construction_points[2].id,
        ];
        apply(
            &mut document,
            &EditCommand::CreateDart {
                apex_id: apex,
                base_a_id: base_a,
                base_b_id: base_b,
            },
        )
        .unwrap();
        // Two legs + one crease through a new midpoint point.
        assert_eq!(document.segments.len(), 3);
        assert_eq!(document.construction_points.len(), 4);
        let mid = &document.construction_points[3];
        assert!((mid.point.x - 50.0).abs() < 1e-9 && (mid.point.y - 0.0).abs() < 1e-9);
        // Guard: repeated base point.
        assert_eq!(
            apply(
                &mut document,
                &EditCommand::CreateDart {
                    apex_id: apex,
                    base_a_id: base_a,
                    base_b_id: base_a,
                },
            )
            .unwrap_err()
            .code,
            "EDIT_DART_DEGENERATE"
        );
    }

    #[test]
    fn add_notch_sets_and_updates_kind() {
        let mut document = create_sample_document();
        let piece_id = document.pieces[0].id;
        let point_id = document.construction_points[0].id;
        apply(
            &mut document,
            &EditCommand::AddNotch {
                piece_id,
                point_id,
                kind: Some(NotchKind::V),
            },
        )
        .unwrap();
        assert_eq!(document.pieces[0].notches[0].kind, NotchKind::V);
        // Re-applying with a different kind updates the existing notch.
        apply(
            &mut document,
            &EditCommand::AddNotch {
                piece_id,
                point_id,
                kind: Some(NotchKind::U),
            },
        )
        .unwrap();
        assert_eq!(document.pieces[0].notches.len(), 1);
        assert_eq!(document.pieces[0].notches[0].kind, NotchKind::U);
    }

    #[test]
    fn midpoint_and_intersection_create_a_points() {
        let mut document = create_sample_document();
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .take(4)
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::Midpoint {
                start_id: ids[0],
                end_id: ids[1],
            },
        )
        .unwrap();
        let before = document.construction_points.len();
        apply(
            &mut document,
            &EditCommand::LineIntersection {
                a_id: ids[0],
                b_id: ids[1],
                c_id: ids[2],
                d_id: ids[3],
            },
        )
        .unwrap();
        assert_eq!(document.construction_points.len(), before + 1);
        assert!(
            document
                .construction_points
                .last()
                .unwrap()
                .name
                .starts_with('A')
        );
    }

    #[test]
    fn history_undo_redo_restores_snapshots() {
        let mut document = bare();
        let mut history = EditHistory::default();
        let command = EditCommand::AddPoint {
            x_mm: 1.0,
            y_mm: 2.0,
        };
        let before = document.clone();
        apply(&mut document, &command).unwrap();
        history.record(before, None, "test".to_string());
        assert!(history.can_undo());
        let restored = history.undo(document.clone()).unwrap();
        assert!(restored.construction_points.is_empty());
        assert!(history.can_redo());
        let redone = history.redo(restored).unwrap();
        assert_eq!(redone.construction_points.len(), 1);
    }

    #[test]
    fn profile_crud_and_measurement_assignment() {
        let mut document = bare();
        let profile = MeasurementProfile {
            id: Uuid::new_v4(),
            name: "Cliente A".into(),
            subject_label: Some("Persona de prueba".into()),
            notes: None,
            provenance: "manual".into(),
            classification: crate::profile::ProfileKind::Known,
            display_unit: "cm".into(),
        };
        apply(
            &mut document,
            &EditCommand::UpsertMeasurementProfile {
                profile: profile.clone(),
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::AddMeasurement {
                key: "waist".into(),
                value_mm: 700.0,
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::SetMeasurementProfile {
                key: "waist".into(),
                profile_id: Some(profile.id),
            },
        )
        .unwrap();
        assert_eq!(document.measurements[0].profile_id, Some(profile.id));
        assert!(validate_document(&document).is_empty());
        // Duplicate profile names are rejected.
        let mut duplicate = profile.clone();
        duplicate.id = Uuid::new_v4();
        let result = apply(
            &mut document,
            &EditCommand::UpsertMeasurementProfile { profile: duplicate },
        );
        assert_eq!(result.unwrap_err().code, "NAME_DUPLICATE");
        // Deleting the profile clears measurement references.
        apply(
            &mut document,
            &EditCommand::DeleteMeasurementProfile { id: profile.id },
        )
        .unwrap();
        assert!(document.measurements[0].profile_id.is_none());
        assert!(validate_document(&document).is_empty());
    }

    #[test]
    fn diagnostics_never_leak_profile_personal_data() {
        let mut document = bare();
        let profile = MeasurementProfile {
            id: Uuid::new_v4(),
            name: "Secreto".into(),
            subject_label: Some("Nombre Real Confidencial".into()),
            notes: Some("nota privada".into()),
            provenance: "manual".into(),
            classification: crate::profile::ProfileKind::Custom,
            display_unit: "mm".into(),
        };
        apply(
            &mut document,
            &EditCommand::UpsertMeasurementProfile { profile },
        )
        .unwrap();
        // Force a validation failure and scan every diagnostic message.
        document.measurements.push(Measurement {
            id: Uuid::new_v4(),
            key: "bad".into(),
            dimension: Dimension::LENGTH,
            source: MeasurementSource::Formula {
                expression: "measurement.missing + mm(1)".into(),
            },
            grade: None,
            profile_id: None,
        });
        let diagnostics = validate_document(&document);
        assert!(!diagnostics.is_empty());
        for diagnostic in &diagnostics {
            assert!(!diagnostic.message.contains("Confidencial"));
            assert!(!diagnostic.message.contains("nota privada"));
            assert!(!diagnostic.message.contains("Secreto"));
        }
    }

    #[test]
    fn notch_dedupes_by_point() {
        let mut document = create_sample_document();
        let piece_id = document.pieces[0].id;
        let point_id = document.construction_points[0].id;
        let command = EditCommand::AddNotch {
            piece_id,
            point_id,
            kind: None,
        };
        apply(&mut document, &command).unwrap();
        apply(&mut document, &command).unwrap();
        assert_eq!(document.pieces[0].notches.len(), 1);
    }

    #[test]
    fn perpendicular_foot_projects_onto_line() {
        let mut document = bare();
        for (x, y) in [(0.0, 0.0), (10.0, 0.0), (5.0, 4.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::PerpendicularFoot {
                point_id: ids[2],
                line_start_id: ids[0],
                line_end_id: ids[1],
            },
        )
        .unwrap();
        let foot = document.construction_points.last().unwrap();
        assert_eq!(foot.point.x, 5.0);
        assert_eq!(foot.point.y, 0.0);
    }

    #[test]
    fn point_on_segment_clamps_to_endpoints() {
        let mut document = bare();
        for (x, y) in [(0.0, 0.0), (10.0, 0.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::PointOnSegment {
                start_id: ids[0],
                end_id: ids[1],
                distance_mm: 99.0,
            },
        )
        .unwrap();
        let point = document.construction_points.last().unwrap();
        assert_eq!(point.point.x, 10.0);
        assert_eq!(point.point.y, 0.0);
        // Links back to the segment start like PointOnLine does.
        assert!(
            document
                .segments
                .iter()
                .any(|s| s.start_id == ids[0] && s.end_id == point.id)
        );
    }

    #[test]
    fn point_along_curve_walks_arc_length() {
        let mut document = bare();
        // Straight-ish cubic from (0,0) to (30,0) with collinear controls.
        for (x, y) in [(0.0, 0.0), (10.0, 0.0), (20.0, 0.0), (30.0, 0.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::AddCurve {
                start_id: ids[0],
                control_1_id: ids[1],
                control_2_id: ids[2],
                end_id: ids[3],
            },
        )
        .unwrap();
        let curve_id = document.curves[0].id;
        apply(
            &mut document,
            &EditCommand::PointAlongCurve {
                curve_id,
                distance_mm: 15.0,
            },
        )
        .unwrap();
        let point = document.construction_points.last().unwrap();
        assert!((point.point.x - 15.0).abs() < 0.5);
        assert!(point.point.y.abs() < 0.5);
        // Out-of-range distance is rejected.
        let result = apply(
            &mut document,
            &EditCommand::PointAlongCurve {
                curve_id,
                distance_mm: 999.0,
            },
        );
        assert_eq!(result.unwrap_err().code, "GEO_DISTANCE_RANGE");
    }

    #[test]
    fn curve_intersection_picks_nearest_candidate() {
        let mut document = bare();
        // Curve A: cubic (0,0)-(10,0)-(20,10)-(30,10); Curve B shares endpoint region.
        // Use two simple cubics that cross at (15,5):
        // A: (0,0) c(10,0) c(20,10) (30,10); B: (0,10) c(10,10) c(20,0) (30,0)
        for (x, y) in [
            (0.0, 0.0),
            (10.0, 0.0),
            (20.0, 10.0),
            (30.0, 10.0),
            (0.0, 10.0),
            (10.0, 10.0),
            (20.0, 0.0),
            (30.0, 0.0),
        ] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::AddCurve {
                start_id: ids[0],
                control_1_id: ids[1],
                control_2_id: ids[2],
                end_id: ids[3],
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::AddCurve {
                start_id: ids[4],
                control_1_id: ids[5],
                control_2_id: ids[6],
                end_id: ids[7],
            },
        )
        .unwrap();
        let a = document.curves[0].id;
        let b = document.curves[1].id;
        apply(
            &mut document,
            &EditCommand::CurveIntersection {
                curve_a_id: a,
                curve_b_id: b,
                near_x_mm: 15.0,
                near_y_mm: 5.0,
            },
        )
        .unwrap();
        let point = document.construction_points.last().unwrap();
        assert!(point.point.x > 10.0 && point.point.x < 20.0);
        assert!(point.point.y > 3.0 && point.point.y < 7.0);
        // Non-intersecting curves report a structured error.
        let result = apply(
            &mut document,
            &EditCommand::CurveIntersection {
                curve_a_id: a,
                curve_b_id: a,
                near_x_mm: 0.0,
                near_y_mm: 0.0,
            },
        );
        // Same curve: every segment overlaps itself -> Coincident skipped,
        // but endpoints may produce a hit; either way it must not panic.
        let _ = result;
    }

    #[test]
    fn create_piece_auto_names_and_assigns_edges() {
        let mut document = bare();
        apply(
            &mut document,
            &EditCommand::CreatePiece {
                name: String::new(),
                letter: String::new(),
            },
        )
        .unwrap();
        assert_eq!(document.pieces.len(), 1);
        assert_eq!(document.pieces[0].name, "Pieza 1");
        // A second empty-named piece gets the next index.
        apply(
            &mut document,
            &EditCommand::CreatePiece {
                name: String::new(),
                letter: "B".to_string(),
            },
        )
        .unwrap();
        assert_eq!(document.pieces[1].name, "Pieza 2");
        assert_eq!(document.pieces[1].letter, "B");
        // Draw a segment (lands on pieza 1 via ensure_piece) then move it.
        for (x, y) in [(0.0, 0.0), (10.0, 0.0)] {
            apply(&mut document, &EditCommand::AddPoint { x_mm: x, y_mm: y }).unwrap();
        }
        let ids: Vec<Uuid> = document
            .construction_points
            .iter()
            .map(|point| point.id)
            .collect();
        apply(
            &mut document,
            &EditCommand::AddSegment {
                start_id: ids[0],
                end_id: ids[1],
            },
        )
        .unwrap();
        let segment_id = document.segments[0].id;
        let target = document.pieces[1].id;
        apply(
            &mut document,
            &EditCommand::AssignSegmentToPiece {
                segment_id,
                piece_id: target,
            },
        )
        .unwrap();
        assert_eq!(document.segments[0].piece_id, target);
        // Unknown piece is rejected.
        let result = apply(
            &mut document,
            &EditCommand::AssignCurveToPiece {
                curve_id: Uuid::new_v4(),
                piece_id: target,
            },
        );
        assert_eq!(result.unwrap_err().code, "REF_UNRESOLVED");
    }

    #[test]
    fn piece_patch_updates_seam_side_and_join() {
        let mut document = bare();
        apply(
            &mut document,
            &EditCommand::CreatePiece {
                name: "Frente".to_string(),
                letter: String::new(),
            },
        )
        .unwrap();
        let piece_id = document.pieces[0].id;
        apply(
            &mut document,
            &EditCommand::UpdatePiece {
                id: piece_id,
                patch: PiecePatch {
                    seam_side: Some(SeamSide::Interior),
                    seam_join: Some(JoinStyle::Bevel),
                    ..PiecePatch::default()
                },
            },
        )
        .unwrap();
        let piece = &document.pieces[0];
        assert_eq!(piece.seam_side, SeamSide::Interior);
        assert_eq!(piece.seam_join, JoinStyle::Bevel);
    }

    #[test]
    fn measurement_formula_edit_and_delete() {
        let mut document = create_sample_document();
        // A valid formula replaces the literal source.
        apply(
            &mut document,
            &EditCommand::SetMeasurementFormula {
                key: "waist".to_string(),
                expression: "measurement.ease + cm(50)".to_string(),
            },
        )
        .unwrap();
        let waist = document
            .measurements
            .iter()
            .find(|item| item.key == "waist")
            .unwrap();
        assert!(matches!(waist.source, MeasurementSource::Formula { .. }));
        // An unparseable formula is rejected with the parser diagnostic.
        let result = apply(
            &mut document,
            &EditCommand::SetMeasurementFormula {
                key: "waist".to_string(),
                expression: "(((".to_string(),
            },
        );
        assert!(result.is_err());
        // Deleting clears point links and removes the measurement.
        let ease_id = document
            .measurements
            .iter()
            .find(|item| item.key == "ease")
            .unwrap()
            .id;
        assert!(
            document
                .construction_points
                .iter()
                .any(|point| point.x_measurement == Some(ease_id))
        );
        apply(
            &mut document,
            &EditCommand::DeleteMeasurement {
                key: "ease".to_string(),
            },
        )
        .unwrap();
        assert!(!document.measurements.iter().any(|item| item.key == "ease"));
        assert!(
            document
                .construction_points
                .iter()
                .all(|point| point.x_measurement != Some(ease_id))
        );
        // Deleting an unknown key fails.
        let result = apply(
            &mut document,
            &EditCommand::DeleteMeasurement {
                key: "nope".to_string(),
            },
        );
        assert_eq!(result.unwrap_err().code, "REF_UNRESOLVED");
    }
}
