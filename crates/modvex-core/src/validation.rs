use crate::Diagnostic;
use crate::geometry::PointMm;
use crate::grading::GradeContext;
use crate::measurement::evaluate_document;
use crate::pattern::{Document, SCHEMA_VERSION};
use std::collections::BTreeSet;
use uuid::Uuid;

pub fn validate_document(document: &Document) -> Vec<Diagnostic> {
    let mut diagnostics = Vec::new();
    if document.schema_version != SCHEMA_VERSION {
        diagnostics.push(Diagnostic::error(
            "SCHEMA_UNSUPPORTED",
            "Document schema is unsupported.",
        ));
    }

    let mut seen_ids = BTreeSet::new();
    for id in document
        .measurements
        .iter()
        .map(|measurement| measurement.id)
    {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document.construction_points.iter().map(|point| point.id) {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document.pieces.iter().map(|piece| piece.id) {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document.segments.iter().map(|segment| segment.id) {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document.curves.iter().map(|curve| curve.id) {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document.increments.iter().map(|increment| increment.id) {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for id in document
        .grade_dimensions
        .iter()
        .map(|dimension| dimension.id)
    {
        record_id(&mut seen_ids, id, &mut diagnostics);
    }
    for profile in &document.measurement_profiles {
        record_id(&mut seen_ids, profile.id, &mut diagnostics);
    }
    let mut profile_names = BTreeSet::new();
    for profile in &document.measurement_profiles {
        if !profile_names.insert(profile.name.as_str()) {
            diagnostics.push(
                Diagnostic::error("NAME_DUPLICATE", "Profile names must be unique.")
                    .for_subject(profile.id),
            );
        }
    }

    let measurement_ids: BTreeSet<_> = document
        .measurements
        .iter()
        .map(|measurement| measurement.id)
        .collect();
    let point_ids: BTreeSet<_> = document
        .construction_points
        .iter()
        .map(|point| point.id)
        .collect();
    let piece_ids: BTreeSet<_> = document.pieces.iter().map(|piece| piece.id).collect();
    let profile_ids: BTreeSet<_> = document
        .measurement_profiles
        .iter()
        .map(|profile| profile.id)
        .collect();

    for measurement in &document.measurements {
        if measurement
            .profile_id
            .is_some_and(|id| !profile_ids.contains(&id))
        {
            diagnostics.push(
                Diagnostic::error(
                    "REF_UNRESOLVED",
                    "Measurement references an unavailable profile.",
                )
                .for_subject(measurement.id),
            );
        }
    }
    for point in &document.construction_points {
        if let Err(error) = point.point.validate() {
            diagnostics.push(error.for_subject(point.id));
        }
        if point
            .x_measurement
            .is_some_and(|id| !measurement_ids.contains(&id))
        {
            diagnostics.push(
                Diagnostic::error(
                    "REF_UNRESOLVED",
                    "Construction point references an unavailable measurement.",
                )
                .for_subject(point.id),
            );
        }
    }
    for segment in &document.segments {
        if !piece_ids.contains(&segment.piece_id) {
            diagnostics.push(
                Diagnostic::error("REF_UNRESOLVED", "Segment references an unavailable piece.")
                    .for_subject(segment.id),
            );
        }
        require_point(&point_ids, segment.start_id, segment.id, &mut diagnostics);
        require_point(&point_ids, segment.end_id, segment.id, &mut diagnostics);
    }
    for curve in &document.curves {
        if !piece_ids.contains(&curve.piece_id) {
            diagnostics.push(
                Diagnostic::error("REF_UNRESOLVED", "Curve references an unavailable piece.")
                    .for_subject(curve.id),
            );
        }
        for point_id in [
            curve.start_id,
            curve.control_1_id,
            curve.control_2_id,
            curve.end_id,
        ] {
            require_point(&point_ids, point_id, curve.id, &mut diagnostics);
        }
    }

    // Piece integrity: notch anchors must resolve and be unique per piece.
    for piece in &document.pieces {
        let mut notch_points = BTreeSet::new();
        for notch in &piece.notches {
            record_id(&mut seen_ids, notch.id, &mut diagnostics);
            if !point_ids.contains(&notch.point_id) {
                diagnostics.push(
                    Diagnostic::error(
                        "REF_UNRESOLVED",
                        "Piece notch references an unavailable point.",
                    )
                    .for_subject(piece.id),
                );
            }
            if !notch_points.insert(notch.point_id) {
                diagnostics.push(
                    Diagnostic::error(
                        "NOTCH_DUPLICATE",
                        "A piece cannot place two notches on the same point.",
                    )
                    .for_subject(piece.id),
                );
            }
        }
    }

    // Ownership: a construction point used by edges of two different pieces
    // is an integrity conflict. Warn rather than fail — shared drill points
    // may be legitimate in future schemas.
    let mut point_pieces: std::collections::BTreeMap<Uuid, BTreeSet<Uuid>> =
        std::collections::BTreeMap::new();
    for edge in document
        .segments
        .iter()
        .map(|segment| (segment.piece_id, vec![segment.start_id, segment.end_id]))
        .chain(document.curves.iter().map(|curve| {
            (
                curve.piece_id,
                vec![
                    curve.start_id,
                    curve.control_1_id,
                    curve.control_2_id,
                    curve.end_id,
                ],
            )
        }))
    {
        for point_id in edge.1 {
            point_pieces.entry(point_id).or_default().insert(edge.0);
        }
    }
    for (point_id, owners) in point_pieces {
        if owners.len() > 1 {
            diagnostics.push(
                Diagnostic::warning(
                    "PIECE_OWNERSHIP_CONFLICT",
                    "A construction point is shared by edges of different pieces.",
                )
                .for_subject(point_id),
            );
        }
    }

    let context = GradeContext {
        dimensions: &document.grade_dimensions,
        selection: &document.grade_selection,
    };
    if let Err(errors) =
        evaluate_document(&document.measurements, &document.increments, Some(&context))
    {
        diagnostics.extend(errors);
    }
    diagnostics
}

pub fn move_point(document: &mut Document, id: Uuid, point: PointMm) -> Result<(), Diagnostic> {
    point.validate()?;
    document
        .construction_points
        .iter_mut()
        .find(|candidate| candidate.id == id)
        .map(|candidate| candidate.point = point)
        .ok_or_else(|| Diagnostic::error("REF_UNRESOLVED", "Construction point is unavailable."))
}

fn record_id(seen: &mut BTreeSet<Uuid>, id: Uuid, diagnostics: &mut Vec<Diagnostic>) {
    if !seen.insert(id) {
        diagnostics.push(
            Diagnostic::error("ID_DUPLICATE", "Document identifiers must be unique.")
                .for_subject(id),
        );
    }
}

fn require_point(
    point_ids: &BTreeSet<Uuid>,
    id: Uuid,
    subject: Uuid,
    diagnostics: &mut Vec<Diagnostic>,
) {
    if !point_ids.contains(&id) {
        diagnostics.push(
            Diagnostic::error(
                "REF_UNRESOLVED",
                "Geometry references an unavailable construction point.",
            )
            .for_subject(subject),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::formula::Dimension;
    use crate::measurement::{Measurement, MeasurementSource};
    use crate::pattern::{ConstructionPoint, CubicCurve, Piece, StraightSegment};

    fn bare_document() -> Document {
        Document {
            schema_version: SCHEMA_VERSION,
            id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"document"),
            name: "validation".into(),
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

    fn point(id: Uuid) -> ConstructionPoint {
        ConstructionPoint {
            id,
            name: "Point".into(),
            point: PointMm::new(0.0, 0.0).unwrap(),
            x_measurement: None,
            block_id: None,
            label_dx: None,
            label_dy: None,
        }
    }

    #[test]
    fn rejects_duplicate_ids() {
        let id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"shared-point");
        let mut document = bare_document();
        document.construction_points = vec![point(id), point(id)];
        assert!(
            validate_document(&document)
                .iter()
                .any(|diagnostic| diagnostic.code == "ID_DUPLICATE")
        );
    }

    #[test]
    fn rejects_dangling_piece_and_point_ids() {
        let point_id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"point");
        let segment_id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"segment");
        let curve_id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"curve");
        let missing_piece = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"missing-piece");
        let missing_point = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"missing-point");
        let mut document = bare_document();
        document.construction_points = vec![point(point_id)];
        document.pieces = vec![Piece::new(
            Uuid::new_v5(&Uuid::NAMESPACE_OID, b"piece"),
            "Panel",
        )];
        document.segments = vec![StraightSegment {
            id: segment_id,
            piece_id: missing_piece,
            start_id: point_id,
            end_id: missing_point,
            block_id: None,
        }];
        document.curves = vec![CubicCurve {
            id: curve_id,
            piece_id: document.pieces[0].id,
            start_id: point_id,
            control_1_id: missing_point,
            control_2_id: point_id,
            end_id: point_id,
            block_id: None,
        }];
        let codes: Vec<_> = validate_document(&document)
            .into_iter()
            .map(|diagnostic| diagnostic.code)
            .collect();
        assert!(
            codes
                .iter()
                .filter(|code| *code == "REF_UNRESOLVED")
                .count()
                >= 3
        );
    }

    #[test]
    fn cycle_fails_document_validation() {
        let mut document = bare_document();
        document.measurements = vec![
            Measurement {
                id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"a"),
                key: "a".into(),
                dimension: Dimension::LENGTH,
                source: MeasurementSource::Formula {
                    expression: "measurement.b".into(),
                },
                grade: None,
                profile_id: None,
            },
            Measurement {
                id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"b"),
                key: "b".into(),
                dimension: Dimension::LENGTH,
                source: MeasurementSource::Formula {
                    expression: "measurement.a".into(),
                },
                grade: None,
                profile_id: None,
            },
        ];
        assert!(
            validate_document(&document)
                .iter()
                .any(|diagnostic| diagnostic.code == "DEP_CYCLE")
        );
    }

    #[test]
    fn notch_with_dangling_point_fails() {
        let piece_id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"piece");
        let missing = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"missing-notch-point");
        let mut piece = Piece::new(piece_id, "Panel");
        piece.notches.push(crate::pattern::PieceNotch {
            id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"notch"),
            point_id: missing,
            kind: crate::pattern::NotchKind::Slit,
        });
        let mut document = bare_document();
        document.pieces = vec![piece];
        assert!(
            validate_document(&document)
                .iter()
                .any(|d| d.code == "REF_UNRESOLVED")
        );
    }

    #[test]
    fn duplicate_notch_point_fails() {
        let point_id = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"notch-point");
        let mut piece = Piece::new(Uuid::new_v5(&Uuid::NAMESPACE_OID, b"piece"), "Panel");
        for suffix in [b"n1".as_slice(), b"n2".as_slice()] {
            piece.notches.push(crate::pattern::PieceNotch {
                id: Uuid::new_v5(&Uuid::NAMESPACE_OID, suffix),
                point_id,
                kind: crate::pattern::NotchKind::Slit,
            });
        }
        let mut document = bare_document();
        document.construction_points = vec![point(point_id)];
        document.pieces = vec![piece];
        assert!(
            validate_document(&document)
                .iter()
                .any(|d| d.code == "NOTCH_DUPLICATE")
        );
    }

    #[test]
    fn shared_point_across_pieces_warns() {
        let p1 = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"p1");
        let p2 = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"p2");
        let shared = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"shared");
        let piece_a = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"piece-a");
        let piece_b = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"piece-b");
        let mut document = bare_document();
        document.construction_points = vec![point(p1), point(p2), point(shared)];
        document.pieces = vec![Piece::new(piece_a, "A"), Piece::new(piece_b, "B")];
        document.segments = vec![
            StraightSegment {
                id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"s1"),
                piece_id: piece_a,
                start_id: p1,
                end_id: shared,
                block_id: None,
            },
            StraightSegment {
                id: Uuid::new_v5(&Uuid::NAMESPACE_OID, b"s2"),
                piece_id: piece_b,
                start_id: shared,
                end_id: p2,
                block_id: None,
            },
        ];
        let diagnostics = validate_document(&document);
        assert!(diagnostics.iter().any(
            |d| d.code == "PIECE_OWNERSHIP_CONFLICT" && d.severity == crate::Severity::Warning
        ));
    }

    #[test]
    fn increment_and_grade_dimension_ids_must_be_unique() {
        let shared = Uuid::new_v5(&Uuid::NAMESPACE_OID, b"shared-id");
        let mut document = bare_document();
        document.increments = vec![crate::measurement::Increment {
            id: shared,
            key: "step".into(),
            dimension: Dimension::LENGTH,
            source: crate::measurement::MeasurementSource::Literal { value: 1.0 },
        }];
        document.grade_dimensions = vec![crate::grading::GradeDimension {
            id: shared,
            key: "size".into(),
            dimension: Dimension::LENGTH,
            base_value: 500.0,
            allowed_values: vec![500.0],
            display_unit: "mm".into(),
        }];
        assert!(
            validate_document(&document)
                .iter()
                .any(|d| d.code == "ID_DUPLICATE")
        );
    }
}
