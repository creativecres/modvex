# MODVEX Conformance Status

Audit of `crates/modvex-core` against the acceptance vectors in
`docs/research/MODVEX_GEOMETRY_SPECIFICATION.md` §8 and
`docs/research/MODVEX_PARAMETRIC_ENGINE_SPECIFICATION.md` §9.
Updated: 2026-12-02 after Phase A (A1–A7), Phase B (editing core + undo/redo),
Phase C (grading + profiles), and PAR-002 (`increment` namespace). All vectors
are MODVEX proposals, not Seamly2D claims.

## Geometry vectors

| ID | Status | Evidence |
|---|---|---|
| GEO-001 | PASS | `measures_and_intersects_segments` (5 mm exact). |
| GEO-002 | PASS | `evaluates_inch_conversion` — `inch(1) = 25.4 mm`. |
| GEO-003 | PASS | `geo_003_triangle_area_and_orientation` — signed area +50 mm², CCW/CW via Neumaier sum. |
| GEO-004 | PASS | `evaluates_cubic` + `geo_004_cubic_split_shares_endpoint` — Bernstein eval and De Casteljau split agree within 1e-8. |
| GEO-005 | PASS | `geo_005_quarter_arc_length_and_midpoint` — `CircularArc` length 5π and midpoint (5√2, 5√2). |
| GEO-006 | PASS | `geo_006_square_exterior_miter` — CCW square, exterior 1 mm, miter → `(-1,-1),(11,-1),(11,11),(-1,11)`, area 144 mm². Engine: `seam.rs` (`offset_contour`, `piece_contour`), exposed via `seam_allowance` command. |
| GEO-007 | PASS | `topology.rs` — bow-tie reports `TOPO_SELF_INTERSECTION` naming both edge UUIDs; overlap reports `TOPO_OVERLAP`. |
| GEO-008 | PASS | `geo_008_segment_intersection_parameters_stable` — point (5,0), t = 0.5/0.5, stable over 100 runs. |

## Parametric vectors

| ID | Status | Evidence |
|---|---|---|
| PAR-001 | PASS | `par_001_units_combine` — `mm(10) + cm(2) = 30 mm` Length. |
| PAR-002 | PASS | `par_002_increment_namespace_graph_ordering` — `increment.half = (measurement.waist + increment.ease)/2 = 370 mm`; measurements and increments share one dependency graph (`evaluate_document`); `geometry.*`/`grade.*` resolve through the values map. |
| PAR-003 | PASS | `par_003_dimension_mismatch` — `mm(1) + deg(1)` → `DIM_MISMATCH`, caught by static type check. |
| PAR-004 | PASS | `par_004_cycle_lists_scc_members_in_uuid_order` — Tarjan SCC, members listed in UUID order, dependents get `DEP_BLOCKED`. |
| PAR-005 | PASS | `par_005_linear_grade` — base 900 + 2×20 + 2×6 = 952 mm within 1e-8. |
| PAR-006 | PASS | `par_006_bilinear_grid` — bilinear at u=0.25, v=0.5 → 23.75 mm within 1e-8. |
| PAR-007 | PASS | `par_007_sqrt_halves_dimensions` — `sqrt(mm(9)*mm(9)) = 9 mm` Length. |
| PAR-008 | PASS | `par_008_sin_degrees` — `sin(deg(30)) = 0.5` Scalar. |
| PAR-009 | PASS | `par_009_domain_errors` — `NUM_DIV_ZERO` and `NUM_DOMAIN` (`ln(0)`). |
| PAR-010 | PASS | `par_010_token_limit` — 4,097-token source → `LIMIT_TOKENS`. |

## Determinism

- `determinism_100_evaluations_byte_identical` — 100 `evaluate_all` runs produce
  byte-identical canonical JSON reports.
- `geo_008` verifies stable intersection ordering over 100 runs.

## Structural notes

- Grammar now implements the full EBNF in spec §3: ternary `?:`, `||`, `&&`,
  `==`/`!=`, comparisons, `%`, right-associative `^`, unary `+`/`-`/`!`,
  boolean literals, and the complete function allowlist (`abs`, `min`, `max`,
  `clamp`, `round`, `floor`, `ceil`, `sqrt`, `sin`, `cos`, `tan`, `asin`,
  `acos`, `atan2`, `ln`, `log10`, `exp`, `mm`, `cm`, `inch`, `rad`, `deg`,
  `pi`, `e`).
- Static dimension checking (`type_check`) runs before evaluation; `^` results
  carry an unknown static dimension resolved at evaluation.
- Limits enforced: 16 KiB source, 4,096 tokens, AST depth 64, 256 call
  arguments, 1,000,000 fuel units (`LIMIT_TOKENS`/`LIMIT_DEPTH`/`LIMIT_ARGS`/
  `LIMIT_FUEL`).
- Dependency graph uses Tarjan SCC; evaluation order is lexical raw-UUID order
  over ready nodes (Kahn's algorithm).
- `pattern.rs` `Piece` now matches the frontend schema (letter, quantity,
  visibility/lock flags, seam width, grainline, notches) with serde defaults.
- `measurement.rs` `evaluate_document` evaluates the `measurement` and
  `increment` namespaces as one dependency graph keyed by qualified names;
  `Increment` records live in `Document.increments` and are editable via
  `UpsertIncrement`/`DeleteIncrement`. `geometry.*`/`grade.*` references
  resolve through the injected values map (populated by later phases).
- `grading.rs` implements grade dimensions, linear rules (PAR-005), grid
  tables with bilinear interpolation (PAR-006), `GRADE_OUT_OF_RANGE`,
  `GRADE_GRID_INCOMPLETE`, and transactional grade selection via
  `set_grade_selection` (failed selections preserve the prior snapshot).
- `seam.rs` implements the seam-allowance engine: ordered piece contours,
  exact line offsets, tolerance-flattened cubics/arcs, miter (limit 4.0 with
  `SA_MITER_CLIPPED` bevel fallback), bevel and round joins, per-edge linear
  width profiles, source `(edge UUID, arc-length fraction)` provenance per
  output vertex, and `SA_TOPOLOGY_INVALID` rejection (no contour) on
  self-intersecting source or candidate offsets. All 18 conformance vectors
  now PASS.
- Remaining Phase A gap: none — all GEO/PAR vectors pass.
