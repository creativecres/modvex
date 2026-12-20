# MODVEX Implementation Plan

Working plan from the current slice (early R3 / partial R4) to the initial release
candidate defined by `docs/research/MODVEX_ENGINEERING_ROADMAP.md`. Phases map to
roadmap gates; do not start a phase before its predecessor gate passes.

## Current state (updated after Phase A + Phase B core)

- R0 complete: research dossiers, evidence inventory, audit notes.
- R1 base: Tauri 2 + React 19 + TS + `modvex-core` Rust crate; command/projection
  boundary in `src-tauri/src/commands.rs`; dependencies recorded in
  `docs/DEPENDENCIES.md`.
- R3 core conformance: DONE — 55 Rust tests green; GEO-001–005, 007, 008 and
  PAR-001, 003, 004, 007–010 pass (see `docs/CONFORMANCE_STATUS.md`).
  Deferred by design: GEO-006 seam allowance (Phase D), PAR-002/005/006
  grading (Phase C).
- R4 in progress: `modvex-core/src/editing.rs` ports the full preview session
  (points, segments, curves, measurements, pieces, notches, construction
  tools) as typed `EditCommand`s applied transactionally on a clone;
  `EditHistory` provides snapshot undo/redo with move coalescing.
  `execute_edit`/`undo_edit`/`redo_edit` Tauri commands registered;
  `Workspace.revision` + `expected_revision` give optimistic concurrency.
  `tauri dev` verified launching the desktop window (vite on :1430 via
  node_modules CLI; MSVC env required). `App.tsx` routes desktop edits
  through the core and keeps `src/preview/session.ts` as browser fallback.
  Pending: interactive desktop verification, accessibility contract
  (FP-20/22), preview deduplication, SBOM/dependency ledger for the slice.
- R5 mostly done: `grading.rs` (linear PAR-005, bilinear grid PAR-006,
  `GRADE_OUT_OF_RANGE`/`GRADE_GRID_INCOMPLETE`, transactional
  `set_grade_selection`) and `profile.rs` (`MeasurementProfile` with
  subject/notes/provenance/classification/display_unit, profile CRUD via
  `execute_edit`, `Measurement.profile_id`, privacy test proving diagnostics
  never leak personal data). `GradePanel` UI selects grade values on desktop.
  Pending: profile management UI, browser-preview grading, multisize
  profile sets beyond the two-axis model.
- R6–R8: not started (seam engine, export ADR, release hardening).

## Phase A — Close R3: deterministic core conformance

Goal: `modvex-core` is the single authority for engineering logic and passes its
own conformance vectors.

1. Inventory GEO-001–008 and PAR-001–010 from
   `docs/research/MODVEX_GEOMETRY_SPECIFICATION.md` and
   `MODVEX_PARAMETRIC_ENGINE_SPECIFICATION.md`; mark which vectors existing
   tests already cover.
2. Extend `geometry.rs`: intersection classification
   (`None/One/Many/Coincident/Degenerate/InvalidInput/NonConvergent`), elliptical
   arcs, arc length, curve splitting.
3. Extend `formula.rs`: cycle detection, unresolved names, non-finite results,
   token/depth/fuel/memory budgets.
4. Add measurement dimension/unit safety per spec.
5. Determinism test: 100 repeated evaluations → byte-identical canonical report.
6. Property/fuzz-style regression cases authored from MODVEX specs only.

Gate: all GEO/PAR vectors pass on supported targets; `cargo test --workspace`,
`cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --check` green.

## Phase B — Close R4: drafting vertical slice in the core

Goal: port the preview session into `modvex-core` and drive the UI from Tauri
commands only. The TS preview becomes a pure renderer.

1. Move session operations into Rust commands (one command per operation or a
   typed command envelope): add/move/delete construction point, add segment,
   add cubic curve, add measurement, add/update/delete piece, add notch,
   reorder piece.
2. Port construction tools to core: point-at-distance/angle, point-on-line,
   midpoint, line-line intersection (results carry diagnostics, no placeholder
   geometry).
3. Transaction semantics: every command commits a complete revision or leaves
   the prior valid revision unchanged; expected-revision handling; stable IDs.
4. Persistence already rejects unknown/future schema versions — extend with
   save/reopen equivalence and migration-ledger hooks per R2 contract.
5. Undo/redo: immutable snapshots or command/inverse stack in core; test
   replay, multi-step history, parse-error rollback.
6. Accessibility contract: keyboard operation and focus order for each tool;
   pointer/keyboard parity tests.
7. Reduce `src/preview/session.ts` to view-state/projection helpers; delete
   duplicated domain logic. Keep `DESKTOP_DRAW_LIMIT` workaround removed.

Gate R4-G1: integration suite create → evaluate → render → save → reopen →
undo/redo passes for the approved entity set; reproducible SBOM/dependency
ledger for the slice.

## Phase C — R5: measurement profiles and grading

1. Profile model: metadata, normalized identifiers, known/custom
   classification, declared dimensions, provenance, display-unit preferences.
2. Profile CRUD with duplicate-name, forward-reference, cycle, invalid-unit,
   and reopen-equivalence tests.
3. Multisize profiles: base/boundary/off-base values, permitted values,
   linear/grid policies, `GRADE_OUT_OF_RANGE` diagnostics.
4. Grade selection as one transaction over measurements + formulas + geometry;
   failure preserves previous valid revision.
5. Privacy: personal measurement data excluded from diagnostics/test artifacts.

Gate R5-G1 per roadmap.

## Phase D — R6: pieces, seam allowances, interaction

Status: D-engine done. `seam.rs` implements the allowance engine — ordered
piece contours (`piece_contour`), exact line offsets, tolerance-flattened
cubics/arcs, miter/bevel/round joins with `SA_MITER_CLIPPED`, per-edge width
profiles, `(edge UUID, arc-length)` provenance per output vertex, and
`SA_TOPOLOGY_INVALID` rejection. GEO-006 PASS; all 18 vectors pass. Exposed
via the `seam_allowance` Tauri command + `api.ts`.

Progress: seam overlay live on desktop — `seam_allowance` results render as
`.seam-core` paths per piece (real engine output replaces the TS approximation
when available); failures surface in the status bar. Piece integrity extended:
notch anchor validation (`REF_UNRESOLVED`, `NOTCH_DUPLICATE`), ID uniqueness
for increments/grade dimensions/notches, and `PIECE_OWNERSHIP_CONFLICT`
warnings for points shared across pieces. Point-drag snapping (5 mm) added.

Remaining:
1. Notch/label placement on derived seam edges via `(edge, arc-length)`
   provenance (engine data ready; UI pending).
2. Full interaction contract: snapping during construction tools, tool
   preview vs commit audit, focus order, screen-reader semantics (FP-20/22).

Gate R6-G1 per roadmap.

## Phase E — R7: layout and selected export

Status: core done. ADR-001 selects DXF (AC1015 ASCII, `$INSUNITS=4` mm) as
the first export format — `docs/adr/ADR-001-first-export-format.md`.
`manufacturing.rs` builds the canonical scene (units, 0.01 mm quantization,
deterministic shelf layout, seam contours, grainlines, notches projected
onto the seam polyline, labels, overlap/bounds diagnostics); `dxf.rs`
serializes it deterministically; `modvex-headless` shares the same
`JsonProjectStore` → scene → adapter contracts; `export_dxf` Tauri command
+ "Exportar DXF" button. `piece_contour` now accepts undirected contours
(single closed loop, degree-2 vertices) — required for real documents.

Remaining:
1. Independent-consumer validation with a real DXF reader (recorded as a
   known limitation in the ADR).
2. Visual goldens / artifact-hash tests for the DXF output.
3. Grain/rotation constraints in layout (v1 never rotates or flips).

Gate R7-G1 per roadmap.

## Phase F — R8: release hardening

Status: evidence pack in place and `cargo deny check` is green
(advisories/bans/licenses/sources) after updating `url` 2.5.9,
`cookie` 0.18.3, `serde_json` 1.0.157 and unyanking
`pin-project-lite`. `docs/TRACEABILITY.md` maps every shipped
capability to requirement → design → implementation → tests.
`docs/RELEASE_NOTES.md` drafts v0.1.0 with schema, platforms, data handling,
export scope, known limitations, and explicit non-claims.
`scripts/generate-sbom.py` emits a CycloneDX 1.5 SBOM (581 components,
`SOURCE_DATE_EPOCH`-aware); `deny.toml` holds the advisory/license/source
policy; `rust-toolchain.toml` pins Rust 1.97.1; lockfiles unchanged.

Remaining before a release decision:
1. Run `cargo deny check` (and npm audit equivalent) on the release commit.
2. Independent DXF consumer validation (carried from Phase E).
3. Accessibility audit (FP-20/22) and interactive desktop verification
   (B4b) — user-side.
4. Clean-room/contributor disclosure sign-off (owner action).

Gate R8-G1 per roadmap. Version stays 0.x until the release decision.

## Cross-cutting rules

- No MODVEX implementation path, fixture, or artifact references the third-party
  research trees in `docs/research/_scratch/`.
- Engineering truth lives in `modvex-core`; React renders projections only.
- Personal measurement data never enters logs, diagnostics, or fixtures.
- Every new capability gets an independently authored test before it is claimed.
