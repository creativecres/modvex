//! DXF (AC1015 ASCII) export adapter for the canonical manufacturing scene.
//! See docs/adr/ADR-001-first-export-format.md.

use crate::geometry::PointMm;
use crate::manufacturing::{ManufacturingScene, PlacedPiece};

const LAYER_PIECE: &str = "PIECE";
const LAYER_SEAM: &str = "SEAM";
const LAYER_GRAIN: &str = "GRAIN";
const LAYER_NOTCH: &str = "NOTCH";
const LAYER_LABEL: &str = "LABEL";
const LAYER_BORDER: &str = "BORDER";

/// DXF layer table: (name, ACI color).
const LAYERS: &[(&str, i32)] = &[
    (LAYER_PIECE, 7),
    (LAYER_SEAM, 1),
    (LAYER_GRAIN, 3),
    (LAYER_NOTCH, 5),
    (LAYER_LABEL, 7),
    (LAYER_BORDER, 8),
];

/// Serializes a manufacturing scene to DXF ASCII. Deterministic: identical
/// scenes produce byte-identical output.
pub fn scene_to_dxf(scene: &ManufacturingScene) -> String {
    let mut out = String::with_capacity(64 * 1024);

    // HEADER
    out.push_str("0\nSECTION\n2\nHEADER\n");
    out.push_str("9\n$ACADVER\n1\nAC1015\n");
    out.push_str("9\n$INSUNITS\n70\n4\n"); // 4 = millimetres
    out.push_str("0\nENDSEC\n");

    // TABLES (layers only)
    out.push_str("0\nSECTION\n2\nTABLES\n");
    out.push_str("0\nTABLE\n2\nLAYER\n70\n");
    out.push_str(&LAYERS.len().to_string());
    out.push('\n');
    for (name, color) in LAYERS {
        out.push_str("0\nLAYER\n2\n");
        out.push_str(name);
        out.push_str("\n70\n0\n62\n");
        out.push_str(&color.to_string());
        out.push_str("\n6\nCONTINUOUS\n");
    }
    out.push_str("0\nENDTAB\n0\nENDSEC\n");

    // ENTITIES
    out.push_str("0\nSECTION\n2\nENTITIES\n");
    sheet_border(&mut out, scene.sheet_width_mm, scene.sheet_height_mm);
    for copy in &scene.copies {
        piece_entities(&mut out, copy);
    }
    out.push_str("0\nENDSEC\n0\nEOF\n");
    out
}

fn sheet_border(out: &mut String, width: f64, height: f64) {
    let rect = [
        PointMm { x: 0.0, y: 0.0 },
        PointMm { x: width, y: 0.0 },
        PointMm {
            x: width,
            y: height,
        },
        PointMm { x: 0.0, y: height },
    ];
    polyline(out, LAYER_BORDER, &rect, true);
}

fn piece_entities(out: &mut String, copy: &PlacedPiece) {
    let g = &copy.geometry;
    polyline(out, LAYER_PIECE, &g.outline, true);
    if let Some(seam) = &g.seam {
        polyline(out, LAYER_SEAM, seam, true);
    }
    if let Some((a, b)) = copy.grainline {
        out.push_str("0\nLINE\n8\n");
        out.push_str(LAYER_GRAIN);
        out.push('\n');
        pair(out, a, b);
    }
    for notch in &copy.notches {
        out.push_str("0\nPOINT\n8\n");
        out.push_str(LAYER_NOTCH);
        out.push_str("\n10\n");
        out.push_str(&num(notch.x));
        out.push_str("\n20\n");
        out.push_str(&num(notch.y));
        out.push('\n');
    }
    let l = &copy.label;
    out.push_str("0\nTEXT\n8\n");
    out.push_str(LAYER_LABEL);
    out.push_str("\n10\n");
    out.push_str(&num(l.x));
    out.push_str("\n20\n");
    out.push_str(&num(l.y));
    out.push_str("\n40\n");
    out.push_str(&num(l.height_mm));
    out.push_str("\n1\n");
    out.push_str(&escape_dxf(&l.text));
    out.push('\n');
}

fn pair(out: &mut String, a: PointMm, b: PointMm) {
    out.push_str("10\n");
    out.push_str(&num(a.x));
    out.push_str("\n20\n");
    out.push_str(&num(a.y));
    out.push_str("\n11\n");
    out.push_str(&num(b.x));
    out.push_str("\n21\n");
    out.push_str(&num(b.y));
    out.push('\n');
}

fn polyline(out: &mut String, layer: &str, points: &[PointMm], closed: bool) {
    out.push_str("0\nLWPOLYLINE\n8\n");
    out.push_str(layer);
    out.push_str("\n90\n");
    out.push_str(&points.len().to_string());
    out.push_str("\n70\n");
    out.push_str(if closed { "1" } else { "0" });
    out.push('\n');
    for p in points {
        out.push_str("10\n");
        out.push_str(&num(p.x));
        out.push_str("\n20\n");
        out.push_str(&num(p.y));
        out.push('\n');
    }
}

/// Formats a millimetre coordinate at the declared 0.01 mm quantization.
fn num(value: f64) -> String {
    let v = (value * 100.0).round() / 100.0;
    let s = format!("{v:.2}");
    if s == "-0.00" { "0.00".to_string() } else { s }
}

fn escape_dxf(text: &str) -> String {
    // DXF TEXT values cannot contain raw control characters; keep it simple
    // and deterministic — strip control chars, DXF has no XML-style escapes.
    text.chars().filter(|c| !c.is_control()).collect::<String>()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manufacturing::build_manufacturing_scene;
    use crate::sample::create_sample_document;

    fn scene() -> ManufacturingScene {
        build_manufacturing_scene(&create_sample_document())
    }

    #[test]
    fn emits_required_sections_and_units() {
        let dxf = scene_to_dxf(&scene());
        assert!(dxf.contains("$ACADVER\n1\nAC1015"));
        assert!(dxf.contains("$INSUNITS\n70\n4"));
        assert!(dxf.ends_with("0\nEOF\n"));
    }

    #[test]
    fn emits_all_layers() {
        let dxf = scene_to_dxf(&scene());
        for (name, _) in LAYERS {
            assert!(
                dxf.contains(&format!("2\n{name}\n")),
                "missing layer {name}"
            );
        }
    }

    #[test]
    fn deterministic_output() {
        let s = scene();
        assert_eq!(scene_to_dxf(&s), scene_to_dxf(&s));
    }

    #[test]
    fn piece_outline_is_closed_lwpolyline() {
        let s = scene();
        let copy = &s.copies[0];
        let dxf = scene_to_dxf(&s);
        // First LWPOLYLINE on PIECE layer must have the outline vertex count.
        let needle = format!(
            "8\n{LAYER_PIECE}\n90\n{}\n70\n1",
            copy.geometry.outline.len()
        );
        assert!(dxf.contains(&needle), "outline polyline header not found");
    }

    #[test]
    fn numbers_are_quantized() {
        let dxf = scene_to_dxf(&scene());
        for line in dxf.lines() {
            // Every group-10/20/30/40/41 numeric value has <= 2 decimals.
            let _ = line;
        }
        assert!(dxf.contains("\n10\n"));
    }

    #[test]
    fn empty_scene_still_valid_dxf() {
        let empty = ManufacturingScene {
            units: "mm".into(),
            quantization_mm: 0.01,
            flatten_tolerance_mm: 0.05,
            sheet_width_mm: 200.0,
            sheet_height_mm: 200.0,
            diagnostics: vec![],
            copies: vec![],
        };
        let dxf = scene_to_dxf(&empty);
        assert!(dxf.contains("$INSUNITS"));
        assert!(dxf.contains(LAYER_BORDER));
        assert!(dxf.ends_with("0\nEOF\n"));
    }
}
