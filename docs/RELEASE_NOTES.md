# MODVEX 0.1.0 — Release Notes (draft)

Status: **pre-release candidate**. This document describes supported
workflows precisely; it makes no third-party feature-parity claims.

## Supported document schema

- `schema_version: 1` — pattern documents with construction points,
  measurements, increments, pieces, segments, cubic curves, grade
  dimensions/selection, and measurement profiles.
- Forward-versioned documents are rejected (`SCHEMA_FUTURE`); unknown older
  schemas are rejected (`SCHEMA_UNSUPPORTED`).

## Platforms

- **Desktop**: Windows, Tauri 2 shell + React frontend + Rust core.
  Rust toolchain pinned to 1.97.1 (`rust-toolchain.toml`).
- **Browser preview**: development aid only; formula evaluation is a stub
  and grading/export are desktop-only.

## Data handling

- Documents are plain JSON, stored locally by the user. No telemetry, no
  network calls, no cloud services.
- Measurement profiles may carry `subject_label`/`notes`; diagnostics never
  include those fields (verified by test).

## Supported workflows

- Drafting: points, segments, cubic curves, construction tools, pieces,
  notches, grainlines; undo/redo; expected-revision concurrency.
- Grading: linear and bilinear-grid grade rules, transactional size
  selection, measurement profiles.
- Seam allowances: miter/bevel/round joins, per-edge width profiles,
  desktop overlay.
- Export: **DXF (AC1015 ASCII, millimetres)** via desktop button or
  `modvex-headless <project.json|sample> <out.dxf>`.

## Export scope (selected)

- First and only export format: DXF. See `docs/adr/ADR-001-*`.
- Deterministic shelf layout (no rotation, no flipping, no automatic
  nesting). Grain/rotation constraints are not yet enforced.
- Quantization 0.01 mm; flattening tolerances declared per ADR-001.

## Known limitations

- DXF output has structural self-tests but **has not been validated with an
  independent DXF consumer** (recorded in ADR-001).
- Browser preview cannot evaluate formulas or grading.
- Accessibility contract (FP-20/22) is partially implemented: focusable
  points, aria labels, Escape-to-cancel, live status region; full
  screen-reader audit pending.
- Piece contours must form a single closed loop (degree-2 vertices);
  self-intersecting or branched pieces are rejected with diagnostics.

## Non-claims

- No claim of Seamly2D or any other product's feature parity.
- No claim of production-ready nesting, marker making, or cutting-machine
  certification.
- Version remains 0.x until the R8-G1 release decision is formally recorded.

## Build & supply chain

- Locked inputs: `Cargo.lock`, `package-lock.json`, `rust-toolchain.toml`.
- SBOM: `python scripts/generate-sbom.py` → `dist/sbom.cdx.json`
  (CycloneDX 1.5). Reproducible timestamp via `SOURCE_DATE_EPOCH`.
- Policy check: `cargo deny check` (config: `deny.toml`).
