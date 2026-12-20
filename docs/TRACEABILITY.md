# Traceability — requirement → design → implementation → test

Every shipped capability maps to a versioned requirement, a design record,
implementation, and independently authored automated tests. Status reflects
the last verified run (`cargo test --workspace`, `vitest run`, `tsc`).

## R3 — Geometry and formula conformance (18/18 vectors PASS)

Evidence: `docs/CONFORMANCE_STATUS.md`. Tests live in the named modules.

| Vector | Requirement | Implementation | Tests |
|---|---|---|---|
| GEO-001 | 3-4-5 distance/intersection | `geometry.rs` | `measures_and_intersects_segments` |
| GEO-002 | inch→mm conversion | `formula.rs` units | `evaluates_units` |
| GEO-003 | signed area / CCW winding | `geometry.rs` `signed_area_mm2` | geometry tests |
| GEO-004 | cubic eval + De Casteljau split | `geometry.rs` `CubicBezier::split` | geometry tests |
| GEO-005 | circular arc | `geometry.rs` `CircularArc` | geometry tests |
| GEO-006 | seam allowance offset | `seam.rs` `offset_contour` | `geo_006_square_exterior_miter` |
| GEO-007 | `TOPO_SELF_INTERSECTION` | `topology.rs` `contour_issues` | `geo_007_bow_tie_reports_self_intersection` |
| GEO-008 | segment intersection params | `geometry.rs` `line_intersection` | geometry tests |
| PAR-001 | `mm(10)+cm(2)=30` | `formula.rs` evaluator | `evaluates_units` |
| PAR-002 | `increment.*` shared graph | `measurement.rs` `evaluate_document` | `par_002_increment_namespace_graph_ordering` |
| PAR-003 | `DIM_MISMATCH` | `formula.rs` static dimension check | formula tests |
| PAR-004 | `DEP_CYCLE` UUID-ordered SCC | `measurement.rs` Tarjan SCC | cycle tests |
| PAR-005 | linear grade | `grading.rs` `GradeRule::Linear` | `par_005_linear_grade` |
| PAR-006 | bilinear grid grade | `grading.rs` `GradeRule::Grid` | `par_006_bilinear_grid` |
| PAR-007 | `sqrt(mm(9)*mm(9))` | `formula.rs` dimensional sqrt | formula tests |
| PAR-008 | `sin(deg(30))` | `formula.rs` trig + `deg`/`rad` | formula tests |
| PAR-009 | `NUM_DIV_ZERO`/`NUM_DOMAIN` | `formula.rs` evaluator | formula tests |
| PAR-010 | `LIMIT_TOKENS` (4097) | `formula.rs` lexer limits | formula tests |

Determinism: `measurement::tests::determinism_100_evaluations_byte_identical`.

## R4 — Drafting and editing

| Capability | Implementation | Tests |
|---|---|---|
| Typed edit commands (14 ops + grading/profile/increment sets) | `editing.rs` `EditCommand`/`apply` | `editing::tests` (8+) |
| Undo/redo snapshots, move coalescing | `editing.rs` `EditHistory` | editing tests |
| Optimistic concurrency | `Workspace.revision`, `expected_revision` → `REVISION_MISMATCH` | commands tests |
| Construction tools | `geometry.rs` point_at_angle/point_on_line/midpoint/line_intersection | geometry + editing tests |
| Persistence round-trip | `persistence.rs` `JsonProjectStore` | `round_trips`, `rejects_*` |
| Browser preview parity | `src/preview/session.ts` | 28 vitest session tests |

## R5 — Grading and measurement profiles

| Capability | Implementation | Tests |
|---|---|---|
| Grade dimensions + linear/grid rules | `grading.rs` | PAR-005/006, out-of-range, grid-incomplete |
| Transactional grade selection | `set_grade_selection` atomic eval | grading transaction test |
| Measurement profiles (known/custom, provenance) | `profile.rs` | profile CRUD + privacy tests |
| Privacy: diagnostics never leak subject data | `validation.rs` | profile privacy test |
| Grade UI (desktop) | `src/components/GradePanel.tsx` | tsc; manual verification pending (B4b) |

## R6 — Pieces, seams, interaction

| Capability | Implementation | Tests |
|---|---|---|
| Seam allowance engine (miter/bevel/round, profiles, provenance) | `seam.rs` | 12 seam tests incl. GEO-006 |
| Undirected single-loop contours | `seam.rs` `piece_contour` | seam topology tests |
| Seam overlay (desktop) | `App.tsx` + `PatternCanvas.tsx` `.seam-core` | tsc; manual pending |
| Piece integrity (notches, ownership, ID uniqueness) | `validation.rs` | 4 validation tests |
| Drag snapping (5 mm) + Escape cancel | `App.tsx` | manual pending (B4b) |
| Accessibility basics (focus, aria, live region) | `PatternCanvas.tsx`, `App.tsx` | manual pending (B4b) |

## R7 — Layout and export

| Capability | Design | Implementation | Tests |
|---|---|---|---|
| First export format = DXF | `docs/adr/ADR-001-first-export-format.md` | `dxf.rs` | dxf tests (sections, layers, determinism) |
| Canonical manufacturing scene | ADR-001 | `manufacturing.rs` | 11 scene tests (determinism, quantization, layout, quantity) |
| Deterministic shelf layout + validation | ADR-001 | `manufacturing.rs` | overlap/bounds/empty tests |
| Headless export route | ADR-001 | `crates/modvex-headless` | manual: `sample → sample-corte.dxf` verified |
| Desktop export command | ADR-001 | `commands.rs` `export_dxf`, App button | tsc; manual pending |

Open R7 items: independent-consumer DXF validation, artifact-hash goldens,
grain/rotation constraints.

## R8 — Release hardening (this phase)

| Requirement | Evidence |
|---|---|
| Requirement→test traceability | this document |
| SBOM | `scripts/generate-sbom.py` → `dist/sbom.cdx.json` (CycloneDX 1.5, 581 components) |
| Dependency provenance | `docs/DEPENDENCIES.md` + Cargo.lock/package-lock.json hashes in SBOM |
| Vulnerability/advisory policy | `deny.toml`; `cargo deny check` → advisories/bans/licenses/sources **ok** (2026-12-02) |
| Reproducible builds | `Cargo.lock`, `package-lock.json`, `rust-toolchain.toml` (1.97.1), `SOURCE_DATE_EPOCH`-aware SBOM |
| Release notes | `docs/RELEASE_NOTES.md` |
| Malformed-input/resource-limit tests | `persistence.rs` rejects_*; `formula.rs` LIMIT_*; `seam.rs` SA_* |
| Privacy/redaction | profile privacy test; no telemetry anywhere |
| Clean-room / contributor disclosures | `docs/research/` provenance; no third-party material in src/ (see INDEPENDENT_DERIVATION.md) |

## Non-claims

- No Seamly2D (or any third-party) feature-parity claim is made anywhere.
- Browser preview is a development aid, not a supported manufacturing path.
- DXF output is not yet validated against an independent consumer.
