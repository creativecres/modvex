# MODVEX Geometry Specification

## 1. Scope and evidence boundary

This is a normative specification for an **independently engineered MODVEX** geometry kernel. It defines proposed MODVEX behavior; it is not a file-format or source-code compatibility specification for another product.

- **MODVEX HYPOTHESIS/PROPOSAL** — Implement the kernel as a UI-free Rust domain component. Rendering, printing, export, and user interaction consume its results through explicit adapters.
- **SOURCE FINDING** — The reviewed Seamly2D snapshot declares points, lines, arcs, elliptical arcs, splines, cubic Béziers, paths, and piece entities. It also uses pixel conversion at 96 DPI in inspected paths. `dossiers/DOSSIER_A.md`, §§3–4; `dossiers/DOSSIER_B.md`, §§1–2, `@unavailable`.
- **SOURCE FINDING** — The reviewed snapshot samples cubic curves for inspected intersection paths and has sampled and quadrature-based length routines. `dossiers/DOSSIER_B.md`, §2, `@unavailable`.
- **SOURCE FINDING** — The reviewed snapshot contains an equidistant seam-allowance path with duplicate/collinear correction and loop handling. `dossiers/DOSSIER_B.md`, §3, `@unavailable`.
- **OBSERVED BEHAVIOR** — No Seamly2D executable or test suite was run. The above comparisons are static-source findings only; runtime equivalence is unverified.

## 2. Canonical model, units, and coordinates

### 2.1 Domain values

- **MODVEX HYPOTHESIS/PROPOSAL** — All persisted engineering lengths use finite IEEE-754 binary64 values in **millimetres (mm)**. A `LengthMm` value is never a screen pixel.
- **MODVEX HYPOTHESIS/PROPOSAL** — Coordinates are Cartesian points `(x_mm, y_mm)` in a right-handed model plane: X grows right, Y grows up, and positive rotation is counter-clockwise. Angles are finite radians and normalize to `[0, 2π)` only at angular comparison or serialization boundaries; calculations retain the unwrapped angle where continuity matters.
- **MODVEX HYPOTHESIS/PROPOSAL** — Pixels, printer DPI, SVG view boxes, and exporter-specific units are boundary representations. The default display adapter maps model `(x, y)` to `(sx × x + tx, -sy × y + ty)` with `sx, sy > 0`; it must not modify model geometry.
- **MODVEX HYPOTHESIS/PROPOSAL** — Input and presentation adapters convert exactly by their declared factor: `1 in = 25.4 mm`, `1 cm = 10 mm`. Pixel conversion requires an explicit DPI parameter. No global DPI is a geometry-kernel setting.

### 2.2 Entity model

- **MODVEX HYPOTHESIS/PROPOSAL** — Every persisted entity has a UUID, entity kind, schema version, immutable creation ID, and typed payload. UUID ordering is lexical over the 16 raw bytes, not locale text.
- **MODVEX HYPOTHESIS/PROPOSAL** — Primitive definitions are `Point`, `Segment`, `CircularArc`, `CubicBezier`, `Path`, `PieceContour`, `InternalPath`, `NotchAnchor`, and `SeamAllowanceSpec`. An elliptical arc or NURBS is not a version-1 canonical primitive. Importers may approximate such inputs into cubic Bézier segments while recording the approximation error and source provenance.
- **MODVEX HYPOTHESIS/PROPOSAL** — A `Path` is an ordered, directed sequence of references to curve primitives with an explicit `open` or `closed` flag. Curve endpoints must connect within `joinTolerance`; a closed path has no duplicated terminal edge or duplicated closing point.

## 3. Numeric policy and determinism

### 3.1 Finite values and tolerances

- **MODVEX HYPOTHESIS/PROPOSAL** — Reject NaN, positive infinity, negative infinity, and values whose absolute magnitude exceeds `1e12 mm` at the public geometry boundary with `GEO_NONFINITE` or `GEO_RANGE`.
- **MODVEX HYPOTHESIS/PROPOSAL** — The base positional tolerance is `εp = 1e-8 mm`; the relative comparison tolerance is `εr = 1e-12`. Two finite lengths `a` and `b` compare equal when `|a-b| ≤ max(εp, εr × max(|a|, |b|))`.
- **MODVEX HYPOTHESIS/PROPOSAL** — `joinTolerance = 1e-6 mm`, `angularTolerance = 1e-10 rad`, and `areaTolerance = 1e-10 mm²`. A segment is degenerate when its length is at most `εp`. These tolerances are independent from display and export flattening tolerances.
- **MODVEX HYPOTHESIS/PROPOSAL** — Manufacturing/export adapters choose an explicit output precision, initially `0.01 mm`, and report that quantization. They may not silently use it as a kernel predicate tolerance.

### 3.2 Repeatable operations

- **MODVEX HYPOTHESIS/PROPOSAL** — Computation uses IEEE-754 binary64 operations with round-to-nearest, ties-to-even assumptions. The supported build targets must disable fast-math reassociation and fused-operation changes for golden-test paths.
- **MODVEX HYPOTHESIS/PROPOSAL** — Before a result is committed, the kernel rejects non-finite intermediates. Summed lengths and signed areas use a specified serial Neumaier compensated summation in path order.
- **MODVEX HYPOTHESIS/PROPOSAL** — Algorithms must not derive output order from hash-map iteration, thread completion order, memory address, or locale. Candidate intersections sort by `(curveA UUID, curveA t, curveB UUID, curveB t, x, y)` using tolerant clustering followed by raw IEEE total order.
- **MODVEX HYPOTHESIS/PROPOSAL** — Parallel implementation is permitted only where each partition has a specified order and the reduction reproduces the serial result. A calculation report records kernel version, input snapshot hash, tolerance profile, and any approximation bounds.

## 4. Curves, parameters, and length

### 4.1 Exact definitions

- **MODVEX HYPOTHESIS/PROPOSAL** — A segment is `L(t) = (1-t)P0 + tP1`, `0 ≤ t ≤ 1`.
- **MODVEX HYPOTHESIS/PROPOSAL** — A circular arc stores center `C`, positive radius `r`, start angle `a0`, signed sweep `Δa`, and `|Δa| ≤ 2π`. Its point is `C + r(cos(a0+tΔa), sin(a0+tΔa))`. Radius must exceed `εp`; zero-sweep arcs are rejected.
- **MODVEX HYPOTHESIS/PROPOSAL** — A cubic Bézier stores four points `P0..P3` and evaluates with the Bernstein form `B(t)=(1-t)^3P0+3(1-t)^2tP1+3(1-t)t^2P2+t^3P3`. De Casteljau subdivision is the required split operation because it is stable and preserves the original curve exactly in binary64 arithmetic to normal rounding.
- **MODVEX HYPOTHESIS/PROPOSAL** — A cubic path is a sequence of cubic Béziers with C0 continuity required. C1/G1 continuity is metadata or a constraint, never inferred from coincident endpoints.

### 4.2 Parameterization, arc length, and tessellation

- **MODVEX HYPOTHESIS/PROPOSAL** — Every derived point carries `(primitive UUID, t)` when it originates from a curve. Parameter `t` remains the native curve parameter; arc-length parameter `s` is supplied by a monotone lookup table, never substituted silently for `t`.
- **MODVEX HYPOTHESIS/PROPOSAL** — Segment and circular-arc lengths are analytic. Cubic Bézier length uses adaptive Gauss-Legendre integration of `|B'(t)|`, stopping when the estimated absolute error is at most `min(1e-7 mm, requestedTolerance)` or reporting `GEO_NONCONVERGENT` after 24 refinement levels.
- **MODVEX HYPOTHESIS/PROPOSAL** — Display and export flattening use adaptive De Casteljau subdivision. A chord is accepted only when its maximum control-polygon distance from the chord is no greater than the caller's declared deviation tolerance. The returned polyline preserves each segment's `[t0,t1]` interval and has a recursion cap of 32; reaching it reports a bounded approximation warning.
- **MODVEX HYPOTHESIS/PROPOSAL** — Intersection routines use analytic predicates for line/line, line/circle, and circle/circle cases. Bézier intersections use interval subdivision plus bounding-box rejection and refine candidates to `εp`; tangent, coincident, none, one, many, and degenerate results are distinct result states. Approximation never creates a placeholder origin point.

## 5. Topology and constraints

### 5.1 Validation

- **MODVEX HYPOTHESIS/PROPOSAL** — Validation runs before a contour can be used for allowance, layout, or manufacturing export. It checks finite values, reference existence, endpoint joins, nondegenerate edges, path cardinality, duplicate consecutive vertices, winding, and self-intersections.
- **MODVEX HYPOTHESIS/PROPOSAL** — A closed piece contour requires at least three non-collinear boundary positions, nonzero signed area, and exactly one exterior face. Touching nonadjacent edges, overlapping nonadjacent edges, a bow-tie crossing, or unresolved curve intersection produces `TOPO_SELF_INTERSECTION` or `TOPO_OVERLAP`; the contour is invalid rather than repaired silently.
- **MODVEX HYPOTHESIS/PROPOSAL** — Adjacent edges may meet only at their declared shared endpoint. A curve cusp is allowed only when explicitly tagged and cannot be offset through a rounded or mitered join without a stated cusp policy.
- **MODVEX HYPOTHESIS/PROPOSAL** — Winding is measured by compensated signed area of a tolerance-bounded flattening. Piece exterior contours normalize to counter-clockwise (CCW); holes normalize to clockwise (CW). Normalization changes path direction and curve parameter orientation together, and is reported as a deterministic derived operation.

### 5.2 Geometric constraints

- **MODVEX HYPOTHESIS/PROPOSAL** — Version 1 supports typed constraints: coincident, horizontal, vertical, fixed distance, fixed angle, parallel, perpendicular, tangent, equal length, symmetry, and point-on-curve. Each constraint has a UUID, enabled flag, priority, references, and dimensioned target value.
- **MODVEX HYPOTHESIS/PROPOSAL** — Constraints are hard by default. The solver evaluates a deterministic ordered constraint set, uses a bounded damped least-squares iteration for nonlinear groups, and accepts a solution only if every residual is within its typed tolerance. No partially solved coordinates replace the last valid document snapshot.
- **MODVEX HYPOTHESIS/PROPOSAL** — Underconstrained systems return degrees-of-freedom metadata; inconsistent, singular, or iteration-limited systems return diagnostics identifying involved UUIDs. Soft constraints require an explicit future schema feature and must not alter hard-constraint semantics.

## 6. Seam allowance

### 6.1 Input contract

- **MODVEX HYPOTHESIS/PROPOSAL** — A seam allowance is derived data, separate from the sewn/main contour. Its specification names a validated closed contour, side (`exterior` or `interior`), default nonnegative width, optional per-edge width profile, join style, miter limit, and flattening tolerance.
- **MODVEX HYPOTHESIS/PROPOSAL** — For a CCW exterior contour, positive exterior offset follows the right normal `(dy, -dx)` of each directed edge. For a CW hole, positive interior offset uses the corresponding material-side normal. A negative width is rejected rather than reinterpreted as side reversal.
- **MODVEX HYPOTHESIS/PROPOSAL** — Constant width is the version-1 default. A variable profile is linear in source **arc length** over its named edge or curve interval. Width values must be finite and at least zero.

### 6.2 Algorithm and validity

- **MODVEX HYPOTHESIS/PROPOSAL** — The engine first normalizes winding and validates source topology. It offsets analytic lines and circular arcs exactly where possible; it flattens cubic portions at a declared allowance tolerance, retaining source parameter provenance. Adjacent offset primitives join by `miter`, `bevel`, or `round` policy.
- **MODVEX HYPOTHESIS/PROPOSAL** — A miter uses the intersection of adjacent offset tangents only if the miter length is at most `miterLimit × localWidth`; otherwise it deterministically falls back to bevel and emits `SA_MITER_CLIPPED`. Initial `miterLimit = 4.0`. A round join follows the original vertex center with radius equal to local width and uses the same flattening tolerance for its output representation.
- **MODVEX HYPOTHESIS/PROPOSAL** — The engine constructs a planar arrangement of the candidate offset, classifies faces by the material-side winding rule, and extracts the requested boundary in lexical edge order. It may remove only loops proven not to belong to that selected face. If the requested face is absent, ambiguous, or has residual self-intersections, it returns `SA_TOPOLOGY_INVALID` with offending source intervals and emits no cut contour.
- **MODVEX HYPOTHESIS/PROPOSAL** — Widths at or above the local radius of curvature are evaluated as potential topology changes. The engine reports the condition and requires a valid arrangement result; it must not substitute an arbitrary shortened contour.
- **MODVEX HYPOTHESIS/PROPOSAL** — Notches, labels, and internal paths attach to source `(edge UUID, arc-length fraction)` anchors. The allowance result maps each retained derived edge back to its source interval, allowing subsequent notch placement without nearest-point guessing.

## 7. Serialization

- **MODVEX HYPOTHESIS/PROPOSAL** — Persist domain records in a MODVEX-owned, versioned document schema. Geometry contains only canonical mm/radian values, UUID references, explicit path direction, and the tolerance profile identifier used to derive cached results.
- **MODVEX HYPOTHESIS/PROPOSAL** — Binary64 values serialize as canonical C99/IEEE hexadecimal floating-point strings, such as `0x1.9p+3`, to preserve exact value across supported parsers. JSON object keys sort lexicographically by Unicode code point; entity arrays sort by raw UUID bytes. Human-readable exports may use decimal values but are not canonical snapshots.
- **MODVEX HYPOTHESIS/PROPOSAL** — Derived tessellations, allowances, and solver results are caches. Their input entity IDs, kernel/schema versions, tolerance profile, and input hash are persisted; a cache mismatch triggers deterministic regeneration. Unknown future mandatory geometry kinds are rejected, not discarded.

## 8. Conformance tests and acceptance criteria

Every vector in this section is a **MODVEX HYPOTHESIS/PROPOSAL**. It is self-derived mathematics, not claimed Seamly2D behavior.

| ID | Input and derivation | Expected result | Acceptance criterion |
|---|---|---|---|
| GEO-001 | `P=(0,0)`, `Q=(3,4)` mm. Distance is `sqrt((3-0)^2+(4-0)^2)=sqrt(25)`. | `5 mm` | Absolute error ≤ `1e-8 mm`. |
| GEO-002 | Convert one inch: `1 × 25.4 mm/in`. | `25.4 mm` | Exact binary64 comparison to the conversion constant result; decimal report `25.4`. |
| GEO-003 | Triangle `(0,0)→(10,0)→(0,10)→(0,0)`. Shoelace area is `(0+100+0 - 0-0-0)/2`. | Signed area `+50 mm²`, CCW | Area error ≤ `1e-10 mm²`; validator reports CCW. |
| GEO-004 | Cubic `P0=(0,0), P1=(0,3), P2=(3,3), P3=(3,0)`. At `t=1/2`, Bernstein weights are `1/8,3/8,3/8,1/8`; X is `0+0+9/8+3/8`, Y is `0+9/8+9/8+0`. | `B(0.5)=(1.5,2.25) mm` | Each coordinate error ≤ `1e-8 mm`. Splitting at `0.5` produces the same shared endpoint. |
| GEO-005 | Quarter arc, `C=(0,0)`, `r=10 mm`, `a0=0`, `Δa=π/2`. Length is `r × |Δa|`; midpoint has angle `π/4`. | Length `5π = 15.707963267948966 mm`; midpoint `(5√2,5√2) ≈ (7.0710678118654755, 7.0710678118654755) mm` | Length and coordinates within `1e-8 mm`. |
| GEO-006 | CCW square `(0,0),(10,0),(10,10),(0,10)` with exterior width `1 mm`, miter joins. Offset lines are `y=-1,x=11,y=11,x=-1`; their intersections form the result. | `(-1,-1),(11,-1),(11,11),(-1,11)`, signed area `144 mm²` | Vertices in canonical CCW order within `1e-8 mm`; no topology warning. |
| GEO-007 | Bow-tie contour `(0,0),(10,10),(0,10),(10,0)` has nonadjacent segments that cross at `(5,5)`. | No allowance output; `TOPO_SELF_INTERSECTION` | Diagnostic names both crossing edge UUIDs. |
| GEO-008 | Two segments `(0,0)→(10,0)` and `(5,-5)→(5,5)` solve `y=0` and `x=5`. | One intersection `(5,0)`, parameters `0.5,0.5` | Coordinates and parameters within `1e-8`; result order is stable over 100 identical runs. |

A geometry build is accepted when all vectors pass on every supported target, all results contain finite values, canonical serialization round-trips bit-for-bit, and test reruns produce byte-identical canonical reports. Property tests must additionally generate valid random segments, arcs, and cubics to verify split/rejoin, reverse/reverse, and unit-conversion invariants.

## 9. Research follow-up

- **MODVEX HYPOTHESIS/PROPOSAL** — Before asserting comparative behavior, obtain a pinned Seamly2D checkout and run authorized tests in a no-space build location. Test curve intersection, seam allowance, loop cleanup, and export orientation separately. Preserve commands, tool versions, input and output hashes, and labels distinguishing observed behavior from source findings.
