use crate::formula::Dimension;
use crate::geometry::PointMm;
use crate::grading::{GradeAxis, GradeDimension, GradeRule};
use crate::measurement::{Measurement, MeasurementSource};
use crate::pattern::{
    ConstructionPoint, CubicCurve, Document, DraftBlock, Grainline, Piece, SCHEMA_VERSION,
    StraightSegment,
};
use uuid::Uuid;

const SAMPLE_NAMESPACE: Uuid = Uuid::from_u128(0xf3c6d75aa1115da592616411a9022dce);

fn sample_id(name: &str) -> Uuid {
    Uuid::new_v5(&SAMPLE_NAMESPACE, name.as_bytes())
}

fn sample_point(
    key: &str,
    name: &str,
    x: f64,
    y: f64,
    x_measurement: Option<Uuid>,
) -> ConstructionPoint {
    ConstructionPoint {
        id: sample_id(key),
        name: name.into(),
        point: PointMm::new(x, y).expect("finite constant"),
        x_measurement,
        block_id: None,
        label_dx: None,
        label_dy: None,
    }
}

pub fn create_sample_document() -> Document {
    let waist_id = sample_id("measurement:waist");
    let ease_id = sample_id("measurement:ease");
    let piece_id = sample_id("piece:quarter-front");
    let talla_id = sample_id("grade:talla");
    Document {
        schema_version: SCHEMA_VERSION,
        id: sample_id("document:sample"),
        name: "Corpiño de ejemplo MODVEX".into(),
        measurements: vec![
            Measurement {
                id: waist_id,
                key: "waist".into(),
                dimension: Dimension::LENGTH,
                source: MeasurementSource::Literal { value: 700.0 },
                grade: Some(GradeRule::Linear {
                    base_value: 700.0,
                    axes: vec![GradeAxis {
                        dimension_id: talla_id,
                        base_value: 40.0,
                        step: 2.0,
                        increment: 20.0,
                    }],
                }),
                profile_id: None,
            },
            Measurement {
                id: ease_id,
                key: "ease".into(),
                dimension: Dimension::LENGTH,
                source: MeasurementSource::Formula {
                    expression: "measurement.waist / 4 + cm(2)".into(),
                },
                grade: None,
                profile_id: None,
            },
        ],
        construction_points: vec![
            sample_point(
                "point:waist-quarter",
                "Cuarto de cintura",
                195.0,
                0.0,
                Some(ease_id),
            ),
            sample_point("point:center-hem", "Centro del bajo", 0.0, 0.0, None),
            sample_point("point:side-hip", "Cadera del costado", 198.0, 120.0, None),
            sample_point("point:side-armhole", "Sisa del costado", 188.0, 240.0, None),
            sample_point("point:shoulder-tip", "Punta del hombro", 126.0, 390.0, None),
            sample_point("point:center-neck", "Centro del cuello", 0.0, 392.0, None),
            sample_point("point:neck-control", "Control de escote", 28.0, 430.0, None),
            sample_point(
                "point:shoulder-control",
                "Control de hombro",
                92.0,
                428.0,
                None,
            ),
        ],
        increments: Vec::new(),
        pieces: vec![{
            let mut piece = Piece::new(piece_id, "Cuarto delantero");
            piece.grainline = Some(Grainline {
                x1: 99.0,
                y1: 40.0,
                x2: 99.0,
                y2: 360.0,
            });
            piece
        }],
        segments: vec![
            StraightSegment {
                id: sample_id("segment:hem"),
                piece_id,
                start_id: sample_id("point:center-hem"),
                end_id: sample_id("point:waist-quarter"),
                block_id: None,
            },
            StraightSegment {
                id: sample_id("segment:side-lower"),
                piece_id,
                start_id: sample_id("point:waist-quarter"),
                end_id: sample_id("point:side-hip"),
                block_id: None,
            },
            StraightSegment {
                id: sample_id("segment:side-upper"),
                piece_id,
                start_id: sample_id("point:side-hip"),
                end_id: sample_id("point:side-armhole"),
                block_id: None,
            },
            StraightSegment {
                id: sample_id("segment:center"),
                piece_id,
                start_id: sample_id("point:center-hem"),
                end_id: sample_id("point:center-neck"),
                block_id: None,
            },
            StraightSegment {
                id: sample_id("segment:shoulder-side"),
                piece_id,
                start_id: sample_id("point:shoulder-tip"),
                end_id: sample_id("point:side-armhole"),
                block_id: None,
            },
        ],
        curves: vec![CubicCurve {
            id: sample_id("curve:neckline"),
            piece_id,
            start_id: sample_id("point:center-neck"),
            control_1_id: sample_id("point:neck-control"),
            control_2_id: sample_id("point:shoulder-control"),
            end_id: sample_id("point:shoulder-tip"),
            block_id: None,
        }],
        grade_dimensions: vec![GradeDimension {
            id: talla_id,
            key: "talla".into(),
            dimension: Dimension::LENGTH,
            base_value: 40.0,
            allowed_values: vec![36.0, 38.0, 40.0, 42.0, 44.0, 46.0],
            display_unit: String::new(),
        }],
        grade_selection: Vec::new(),
        measurement_profiles: Vec::new(),
        blocks: Vec::new(),
        active_block: None,
        groups: Vec::new(),
    }
}

/// Creates a blank document: one draft block and one empty piece, so the
/// user can start drawing immediately (like Seamly2D File > New).
pub fn create_empty_document() -> Document {
    let piece_id = Uuid::new_v4();
    let block_id = Uuid::new_v4();
    Document {
        schema_version: SCHEMA_VERSION,
        id: Uuid::new_v4(),
        name: "Sin título".into(),
        measurements: Vec::new(),
        construction_points: Vec::new(),
        increments: Vec::new(),
        pieces: vec![Piece::new(piece_id, "Pieza 1")],
        segments: Vec::new(),
        curves: Vec::new(),
        grade_dimensions: Vec::new(),
        grade_selection: Vec::new(),
        measurement_profiles: Vec::new(),
        blocks: vec![DraftBlock {
            id: block_id,
            name: "Bloque 1".into(),
        }],
        active_block: Some(block_id),
        groups: Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::measurement::evaluate_all;
    use crate::validation::validate_document;

    #[test]
    fn empty_document_has_block_and_piece() {
        let document = create_empty_document();
        assert_eq!(document.blocks.len(), 1);
        assert_eq!(document.active_block, Some(document.blocks[0].id));
        assert_eq!(document.pieces.len(), 1);
        assert!(document.construction_points.is_empty());
        assert!(validate_document(&document).is_empty());
    }

    #[test]
    fn sample_ids_are_stable() {
        assert_eq!(create_sample_document().id, create_sample_document().id);
    }

    #[test]
    fn sample_outline_validates_and_ease_is_195_mm() {
        let document = create_sample_document();
        assert!(document.pieces.len() == 1);
        assert!(document.segments.len() >= 3);
        assert!(document.curves.len() == 1);
        assert!(validate_document(&document).is_empty());
        let values = evaluate_all(&document.measurements).expect("sample formulas");
        let ease = values["measurement.ease"];
        assert_eq!(ease.magnitude, 195.0);
        assert_eq!(ease.dimension, Dimension::LENGTH);
    }
}
