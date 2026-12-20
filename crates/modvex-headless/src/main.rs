//! Headless MODVEX export route (ADR-001, roadmap R7).
//!
//! Usage: `modvex-headless <project.json|sample> <output.dxf> [--width W] [--margin M] [--gap G]`
//!
//! Loads a project through the same `JsonProjectStore` validation used by
//! the desktop app, builds the canonical manufacturing scene, and writes
//! DXF. Diagnostics are printed to stderr; the process exits non-zero when
//! the scene contains error-severity diagnostics.

use modvex_core::diagnostic::Severity;
use modvex_core::dxf::scene_to_dxf;
use modvex_core::manufacturing::{LayoutOptions, build_manufacturing_scene_with};
use modvex_core::persistence::{JsonProjectStore, ProjectStore};
use std::process::ExitCode;

const USAGE: &str =
    "usage: modvex-headless <project.json|sample> <output.dxf> [--width W] [--margin M] [--gap G]";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.len() < 2 {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    }
    let mut options = LayoutOptions::default();
    let mut flags = args[2..].iter().map(String::as_str);
    while let Some(flag) = flags.next() {
        let value = match flags.next() {
            Some(v) => v,
            None => {
                eprintln!("{USAGE}");
                return ExitCode::from(2);
            }
        };
        let parsed: Result<f64, _> = value.parse();
        let number = match parsed {
            Ok(n) if n.is_finite() => n,
            _ => {
                eprintln!("invalid number for {flag}: {value}");
                return ExitCode::from(2);
            }
        };
        match flag {
            "--width" => options.sheet_width_mm = number,
            "--margin" => options.margin_mm = number,
            "--gap" => options.gap_mm = number,
            _ => {
                eprintln!("unknown flag {flag}\n{USAGE}");
                return ExitCode::from(2);
            }
        }
    }
    let document = if args[0] == "sample" {
        modvex_core::sample::create_sample_document()
    } else {
        let source = match std::fs::read_to_string(&args[0]) {
            Ok(s) => s,
            Err(e) => {
                eprintln!("cannot read {}: {e}", args[0]);
                return ExitCode::from(2);
            }
        };
        match JsonProjectStore.open(&source) {
            Ok(d) => d,
            Err(d) => {
                eprintln!("{}: {}", d.code, d.message);
                return ExitCode::from(1);
            }
        }
    };
    let scene = build_manufacturing_scene_with(&document, &options);
    for d in &scene.diagnostics {
        eprintln!("[{:?}] {}: {}", d.severity, d.code, d.message);
    }
    if scene
        .diagnostics
        .iter()
        .any(|d| d.severity == Severity::Error)
    {
        return ExitCode::from(1);
    }
    let dxf = scene_to_dxf(&scene);
    match std::fs::write(&args[1], dxf) {
        Ok(()) => {
            eprintln!(
                "wrote {} ({} copies, {} mm × {} mm)",
                args[1],
                scene.copies.len(),
                scene.sheet_width_mm,
                scene.sheet_height_mm
            );
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("cannot write {}: {e}", args[1]);
            ExitCode::from(2)
        }
    }
}
