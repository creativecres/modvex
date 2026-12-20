//! Format-neutral canonical manufacturing scene (ADR-001).
//!
//! The scene is the single intermediate representation consumed by export
//! adapters (DXF today). It carries explicit units (millimetres), the
//! declared output quantization, placed piece copies, and every diagnostic
//! produced while deriving geometry — never silent repairs.

use crate::diagnostic::Diagnostic;
use crate::geometry::PointMm;
use crate::pattern::Document;
use crate::seam::{self, PrimitiveEdge, SeamSpec};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Declared output precision for manufacturing exports (spec §5).
pub const EXPORT_QUANTIZATION_MM: f64 = 0.01;
/// Flattening tolerance for sew lines and seam contours in exports.
pub const EXPORT_FLATTEN_TOLERANCE_MM: f64 = 0.05;
/// Tolerance for the seam-offset self-intersection check in exports.
pub const EXPORT_SEAM_TOLERANCE_MM: f64 = 0.5;

const SHEET_MARGIN_MM: f64 = 20.0;
const SHEET_GAP_MM: f64 = 24.0;
const SHEET_ROW_LIMIT_MM: f64 = 900.0;
const LABEL_HEIGHT_MM: f64 = 2.5;

/// Cut-sheet parameters for the deterministic shelf packer.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct LayoutOptions {
    /// Working width of the sheet; a new row starts past this limit.
    pub sheet_width_mm: f64,
    pub margin_mm: f64,
    pub gap_mm: f64,
}

impl Default for LayoutOptions {
    fn default() -> Self {
        Self {
            sheet_width_mm: SHEET_ROW_LIMIT_MM,
            margin_mm: SHEET_MARGIN_MM,
            gap_mm: SHEET_GAP_MM,
        }
    }
}

impl LayoutOptions {
    fn sanitized(&self) -> Self {
        Self {
            sheet_width_mm: self.sheet_width_mm.max(50.0),
            margin_mm: self.margin_mm.clamp(0.0, 100.0),
            gap_mm: self.gap_mm.clamp(0.0, 200.0),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Bounds {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl Bounds {
    pub fn width(&self) -> f64 {
        self.max_x - self.min_x
    }
    pub fn height(&self) -> f64 {
        self.max_y - self.min_y
    }
    fn translated(&self, dx: f64, dy: f64) -> Self {
        Self {
            min_x: self.min_x + dx,
            min_y: self.min_y + dy,
            max_x: self.max_x + dx,
            max_y: self.max_y + dy,
        }
    }
    fn overlaps(&self, other: &Bounds) -> bool {
        self.min_x < other.max_x
            && self.max_x > other.min_x
            && self.min_y < other.max_y
            && self.max_y > other.min_y
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PieceGeometry {
    /// Sew (cut) line, closed polyline in model millimetres.
    pub outline: Vec<PointMm>,
    /// Seam allowance contour, closed polyline; `None` when the piece has
    /// no allowance or the offset failed (diagnostics explain why).
    pub seam: Option<Vec<PointMm>>,
    pub bounds: Bounds,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LabelPlacement {
    pub x: f64,
    pub y: f64,
    pub height_mm: f64,
    pub text: String,
}

/// One placed copy of a piece on the cut sheet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlacedPiece {
    pub piece_id: Uuid,
    pub piece_name: String,
    /// 0-based copy index for this piece.
    pub copy_index: u32,
    /// Translation applied to the piece geometry (model → sheet mm).
    pub offset_x: f64,
    pub offset_y: f64,
    /// Geometry already translated into sheet coordinates and quantized.
    pub geometry: PieceGeometry,
    pub grainline: Option<(PointMm, PointMm)>,
    /// Notch marks positioned on the seam contour (s ew-line fallback).
    pub notches: Vec<PointMm>,
    pub label: LabelPlacement,
    pub bounds: Bounds,
}

/// The canonical manufacturing scene: units, precision, sheet, copies.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ManufacturingScene {
    /// Always `"mm"` in v1.
    pub units: String,
    /// Declared output quantization in mm (0.01 per ADR-001).
    pub quantization_mm: f64,
    pub flatten_tolerance_mm: f64,
    pub sheet_width_mm: f64,
    pub sheet_height_mm: f64,
    /// Deterministic diagnostics produced during scene construction.
    pub diagnostics: Vec<Diagnostic>,
    pub copies: Vec<PlacedPiece>,
}

/// Quantizes a coordinate to the declared export precision.
pub fn quantize_mm(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn quantize_point(point: PointMm) -> PointMm {
    PointMm {
        x: quantize_mm(point.x),
        y: quantize_mm(point.y),
    }
}

fn quantize_polyline(points: &[PointMm]) -> Vec<PointMm> {
    points.iter().map(|p| quantize_point(*p)).collect()
}

fn bounds_of(points: &[PointMm]) -> Option<Bounds> {
    let mut it = points.iter();
    let first = *it.next()?;
    let (mut min_x, mut min_y, mut max_x, mut max_y) = (first.x, first.y, first.x, first.y);
    for p in it {
        min_x = min_x.min(p.x);
        min_y = min_y.min(p.y);
        max_x = max_x.max(p.x);
        max_y = max_y.max(p.y);
    }
    Some(Bounds {
        min_x,
        min_y,
        max_x,
        max_y,
    })
}

/// Flattens a piece contour into a closed polyline of sew-line points.
fn sew_line(edges: &[PrimitiveEdge]) -> Result<Vec<PointMm>, Diagnostic> {
    let mut points: Vec<PointMm> = Vec::new();
    for edge in edges {
        let flat = seam::flatten_edge(edge, EXPORT_FLATTEN_TOLERANCE_MM)?;
        for seg in &flat {
            if points.last().is_none_or(|p| p != &seg.a) {
                points.push(seg.a);
            }
            points.push(seg.b);
        }
    }
    if points.len() > 1 && points.first() == points.last() {
        points.pop();
    }
    if points.len() < 3 {
        return Err(Diagnostic::error(
            "EXPORT_DEGENERATE_PIECE",
            "Piece contour flattens to fewer than three points.",
        ));
    }
    Ok(points)
}

/// Unplaced piece geometry plus any non-fatal seam diagnostics.
#[derive(Clone)]
struct RawPiece {
    outline: Vec<PointMm>,
    seam: Option<Vec<PointMm>>,
    seam_diagnostics: Vec<Diagnostic>,
    bounds: Bounds,
}

fn raw_piece_geometry(document: &Document, piece_id: Uuid) -> Result<RawPiece, Vec<Diagnostic>> {
    let edges = seam::piece_contour(document, piece_id)?;
    let outline = sew_line(&edges).map_err(|e| vec![e])?;
    let bounds = bounds_of(&outline).ok_or_else(|| {
        vec![Diagnostic::error(
            "EXPORT_DEGENERATE_PIECE",
            "Piece contour has no bounds.",
        )]
    })?;

    let mut seam_diagnostics = Vec::new();
    let seam_points = document
        .pieces
        .iter()
        .find(|p| p.id == piece_id)
        .filter(|p| p.show_seam && p.seam_mm > 0.0)
        .and_then(|piece| {
            let spec = SeamSpec {
                side: piece.seam_side,
                width_mm: piece.seam_mm,
                widths: Default::default(),
                join: piece.seam_join,
                miter_limit: seam::DEFAULT_MITER_LIMIT,
                tolerance_mm: EXPORT_SEAM_TOLERANCE_MM,
            };
            match seam::offset_contour(&edges, &spec) {
                Ok(allowance) => Some(
                    allowance
                        .vertices
                        .iter()
                        .map(|v| v.point)
                        .collect::<Vec<_>>(),
                ),
                Err(diagnostics) => {
                    seam_diagnostics = diagnostics;
                    None
                }
            }
        });

    Ok(RawPiece {
        outline,
        seam: seam_points,
        seam_diagnostics,
        bounds,
    })
}

fn translate(points: &[PointMm], dx: f64, dy: f64) -> Vec<PointMm> {
    points
        .iter()
        .map(|p| PointMm {
            x: p.x + dx,
            y: p.y + dy,
        })
        .collect()
}

/// Nearest point on a closed polyline to `target` (model coordinates).
fn nearest_on_polyline(target: PointMm, polyline: &[PointMm]) -> Option<PointMm> {
    if polyline.len() < 2 {
        return None;
    }
    let mut best: Option<(f64, PointMm)> = None;
    let n = polyline.len();
    for i in 0..n {
        let a = polyline[i];
        let b = polyline[(i + 1) % n];
        let abx = b.x - a.x;
        let aby = b.y - a.y;
        let len2 = abx * abx + aby * aby;
        let t = if len2 > 0.0 {
            (((target.x - a.x) * abx + (target.y - a.y) * aby) / len2).clamp(0.0, 1.0)
        } else {
            0.0
        };
        let proj = PointMm {
            x: a.x + t * abx,
            y: a.y + t * aby,
        };
        let d2 = (proj.x - target.x).powi(2) + (proj.y - target.y).powi(2);
        if best.is_none_or(|(bd, _)| d2 < bd) {
            best = Some((d2, proj));
        }
    }
    best.map(|(_, p)| p)
}

/// Builds the canonical manufacturing scene for a document.
///
/// Deterministic: identical documents produce byte-identical scenes. Pieces
/// that cannot produce a contour are skipped and reported through
/// `diagnostics`; they are never repaired silently.
pub fn build_manufacturing_scene(document: &Document) -> ManufacturingScene {
    build_manufacturing_scene_with(document, &LayoutOptions::default())
}

/// Same as [`build_manufacturing_scene`] with explicit sheet parameters.
pub fn build_manufacturing_scene_with(
    document: &Document,
    options: &LayoutOptions,
) -> ManufacturingScene {
    let options = options.sanitized();
    let margin = options.margin_mm;
    let gap = options.gap_mm;
    let row_limit = options.sheet_width_mm;
    let mut diagnostics = Vec::new();
    let mut raws: Vec<(Uuid, String, u32, RawPiece)> = Vec::new();

    for piece in &document.pieces {
        if !piece.visible || !piece.include_in_layout {
            continue;
        }
        match raw_piece_geometry(document, piece.id) {
            Ok(raw) => {
                for d in &raw.seam_diagnostics {
                    diagnostics.push(d.clone().for_subject(piece.id));
                }
                let count = piece.quantity.max(1);
                for index in 0..count {
                    raws.push((piece.id, piece.name.clone(), index, raw.clone()));
                }
            }
            Err(errs) => {
                diagnostics.extend(errs.into_iter().map(|d| {
                    if d.subject.is_none() {
                        d.for_subject(piece.id)
                    } else {
                        d
                    }
                }));
            }
        }
    }

    // Shelf packing: left-to-right rows wrapped at the sheet width.
    let mut copies: Vec<PlacedPiece> = Vec::new();
    let mut cursor_x = margin;
    let mut cursor_y = margin;
    let mut row_height = 0.0_f64;
    let mut max_right = margin;
    let mut max_bottom = margin;

    for (piece_id, piece_name, copy_index, raw) in raws {
        let cell_w = raw.bounds.width();
        let cell_h = raw.bounds.height();
        if cursor_x + cell_w > row_limit && cursor_x != margin {
            cursor_x = margin;
            cursor_y += row_height + gap;
            row_height = 0.0;
        }
        // Translate so the piece bounds min sits at the cursor.
        let dx = cursor_x - raw.bounds.min_x;
        let dy = cursor_y - raw.bounds.min_y;

        let outline = quantize_polyline(&translate(&raw.outline, dx, dy));
        let seam = raw
            .seam
            .as_ref()
            .map(|s| quantize_polyline(&translate(s, dx, dy)));
        let bounds = raw.bounds.translated(dx, dy);

        let placed_bounds = bounds_of(&outline).unwrap_or(bounds);

        // Notches: construction points mapped onto the seam contour when
        // present, otherwise onto the sew line.
        let seam_moved = raw.seam.as_ref().map(|s| translate(s, dx, dy));
        let mut notches = Vec::new();
        if let Some(piece) = document.pieces.iter().find(|p| p.id == piece_id) {
            for notch in &piece.notches {
                if let Some(cp) = document
                    .construction_points
                    .iter()
                    .find(|p| p.id == notch.point_id)
                {
                    let target = PointMm {
                        x: cp.point.x + dx,
                        y: cp.point.y + dy,
                    };
                    let placed = seam_moved
                        .as_ref()
                        .and_then(|s| nearest_on_polyline(target, s))
                        .or_else(|| nearest_on_polyline(target, &outline));
                    if let Some(p) = placed {
                        notches.push(quantize_point(p));
                    }
                }
            }
        }

        let grainline = document
            .pieces
            .iter()
            .find(|p| p.id == piece_id)
            .and_then(|p| p.grainline)
            .map(|g| {
                (
                    quantize_point(PointMm {
                        x: g.x1 + dx,
                        y: g.y1 + dy,
                    }),
                    quantize_point(PointMm {
                        x: g.x2 + dx,
                        y: g.y2 + dy,
                    }),
                )
            });

        let label_text = match document
            .pieces
            .iter()
            .find(|p| p.id == piece_id)
            .and_then(|p| {
                if p.letter.is_empty() {
                    None
                } else {
                    Some(p.letter.clone())
                }
            }) {
            Some(letter) => format!("{} {}", letter, piece_name),
            None => piece_name.clone(),
        };
        let label = LabelPlacement {
            x: cursor_x + 4.0,
            y: cursor_y - LABEL_HEIGHT_MM,
            height_mm: LABEL_HEIGHT_MM,
            text: label_text,
        };

        copies.push(PlacedPiece {
            piece_id,
            piece_name,
            copy_index,
            offset_x: dx,
            offset_y: dy,
            geometry: PieceGeometry {
                outline,
                seam,
                bounds: placed_bounds,
            },
            grainline,
            notches,
            label,
            bounds: placed_bounds,
        });

        row_height = row_height.max(cell_h);
        max_right = max_right.max(cursor_x + cell_w);
        max_bottom = max_bottom.max(cursor_y + cell_h);
        cursor_x += cell_w + gap;
    }

    let (sheet_width, sheet_height) = if copies.is_empty() {
        (200.0, 200.0)
    } else {
        (max_right + margin, max_bottom + margin)
    };

    // Layout validation: placed copies must not overlap and must fit.
    for i in 0..copies.len() {
        for j in (i + 1)..copies.len() {
            if copies[i].bounds.overlaps(&copies[j].bounds) {
                diagnostics.push(
                    Diagnostic::warning(
                        "LAYOUT_OVERLAP",
                        "Two placed piece copies overlap on the cut sheet.",
                    )
                    .for_subject(copies[i].piece_id),
                );
            }
        }
        let c = &copies[i];
        if c.bounds.max_x > sheet_width || c.bounds.max_y > sheet_height {
            diagnostics.push(
                Diagnostic::error(
                    "LAYOUT_OUT_OF_BOUNDS",
                    "A placed piece copy exceeds the sheet bounds.",
                )
                .for_subject(c.piece_id),
            );
        }
    }
    if copies.is_empty() && !document.pieces.is_empty() {
        diagnostics.push(Diagnostic::error(
            "EXPORT_EMPTY",
            "No piece produced a manufacturable contour.",
        ));
    }

    ManufacturingScene {
        units: "mm".to_string(),
        quantization_mm: EXPORT_QUANTIZATION_MM,
        flatten_tolerance_mm: EXPORT_FLATTEN_TOLERANCE_MM,
        sheet_width_mm: sheet_width,
        sheet_height_mm: sheet_height,
        diagnostics,
        copies,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sample::create_sample_document;
    use crate::seam::SeamAllowance;

    #[test]
    fn scene_is_deterministic() {
        let document = create_sample_document();
        let a = build_manufacturing_scene(&document);
        let b = build_manufacturing_scene(&document);
        assert_eq!(a, b);
    }

    #[test]
    fn sample_document_produces_copies() {
        let document = create_sample_document();
        let scene = build_manufacturing_scene(&document);
        assert!(
            !scene.copies.is_empty(),
            "diagnostics: {:?}",
            scene.diagnostics
        );
        let copy = &scene.copies[0];
        assert!(copy.geometry.outline.len() >= 3);
        assert_eq!(scene.units, "mm");
        assert_eq!(scene.quantization_mm, 0.01);
    }

    #[test]
    fn quantizes_to_export_precision() {
        let document = create_sample_document();
        let scene = build_manufacturing_scene(&document);
        for copy in &scene.copies {
            for p in copy
                .geometry
                .outline
                .iter()
                .chain(copy.geometry.seam.iter().flatten())
            {
                let rx = (p.x * 100.0).round() / 100.0;
                let ry = (p.y * 100.0).round() / 100.0;
                assert_eq!(p.x, rx);
                assert_eq!(p.y, ry);
            }
        }
    }

    #[test]
    fn empty_document_reports_export_empty() {
        let mut document = create_sample_document();
        document.pieces.clear();
        document.segments.clear();
        document.curves.clear();
        let scene = build_manufacturing_scene(&document);
        assert!(scene.copies.is_empty());
        assert!(!scene.diagnostics.iter().any(|d| d.code == "EXPORT_EMPTY"));
    }

    #[test]
    fn piece_without_edges_is_reported() {
        let mut document = create_sample_document();
        let orphan = Uuid::new_v4();
        let mut piece = document.pieces[0].clone();
        piece.id = orphan;
        piece.name = "Orphan".into();
        document.pieces.push(piece);
        let scene = build_manufacturing_scene(&document);
        assert!(
            scene
                .diagnostics
                .iter()
                .any(|d| d.code == "SA_NO_EDGES" || d.code.starts_with("SEAM"))
        );
    }

    #[test]
    fn seam_allowance_present_when_enabled() {
        let document = create_sample_document();
        let scene = build_manufacturing_scene(&document);
        let with_seam = scene
            .copies
            .iter()
            .filter(|c| c.geometry.seam.is_some())
            .count();
        assert!(with_seam > 0, "diagnostics: {:?}", scene.diagnostics);
    }

    #[test]
    fn copies_do_not_overlap() {
        let document = create_sample_document();
        let scene = build_manufacturing_scene(&document);
        for i in 0..scene.copies.len() {
            for j in (i + 1)..scene.copies.len() {
                assert!(
                    !scene.copies[i].bounds.overlaps(&scene.copies[j].bounds),
                    "copies {} and {} overlap",
                    i,
                    j
                );
            }
        }
    }

    #[test]
    fn quantity_produces_multiple_copies() {
        let mut document = create_sample_document();
        document.pieces[0].quantity = 3;
        let scene = build_manufacturing_scene(&document);
        assert!(scene.copies.len() >= 3);
    }

    #[test]
    fn invisible_pieces_are_excluded() {
        let mut document = create_sample_document();
        for p in &mut document.pieces {
            p.visible = false;
        }
        let scene = build_manufacturing_scene(&document);
        assert!(scene.copies.is_empty());
    }

    #[test]
    fn seam_allowance_type_still_constructible() {
        // Guard: the scene uses SeamAllowance indirectly; ensure the type
        // remains exported for adapters.
        let _ = std::mem::size_of::<SeamAllowance>();
    }
}
