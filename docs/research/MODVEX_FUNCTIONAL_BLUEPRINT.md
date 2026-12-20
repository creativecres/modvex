# MODVEX Functional Blueprint

## Evidence boundary and reading rules

- **SOURCE FINDING** — This blueprint synthesizes only `EVIDENCE_INVENTORY.md`, `source_dependency_inventory.json`, and Dossiers A–C. The Seamly2D material is an extracted, non-Git source snapshot with local archive SHA-256 `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442`; upstream remote, tag, branch, and commit are unavailable.
- **OBSERVED BEHAVIOR** — No Seamly2D executable, build, automated test, export, measurement conversion, or GUI session ran on this host. All current Seamly2D capability statements below are source-read findings, not runtime claims.
- **MODVEX HYPOTHESIS/PROPOSAL** — MODVEX will remain independently engineered. GPL-3.0 Seamly2D source and schemas are research-only and must not be copied, linked, vendored, or used as the canonical MODVEX format.
- **MODVEX HYPOTHESIS/PROPOSAL** — “Verification status” means the status of Seamly2D evidence, not an assertion that a MODVEX feature exists.

## Intended user workflows

### Measurement setup

- **SOURCE FINDING** — The inspected source separates individual (`.smis`/legacy `.vit`) and multisize (`.smms`/legacy `.vst`) measurement documents, then loads converted measurement values into the pattern data container. Source: `dossiers/DOSSIER_C.md` §§2–4.
- **MODVEX HYPOTHESIS/PROPOSAL** — A user creates or selects a MODVEX measurement profile, enters metadata and dimensioned values or formulas, sees validation diagnostics, and attaches a versioned profile revision to a pattern. Multisize profiles declare grade dimensions, permitted values, base values, and grade policy.
- **MODVEX HYPOTHESIS/PROPOSAL** — Acceptance tests will cover profile creation, duplicate normalized identifiers, formula cycles, metadata retention, invalid units, and reopen equivalence.

### Pattern drafting and parametric edits

- **SOURCE FINDING** — Source declarations cover point, line, arc, elliptical arc, spline, cubic-Bézier, path, piece, and transformation tool types. Source: `dossiers/DOSSIER_A.md` §4; `dossiers/DOSSIER_B.md` §§1–2.
- **MODVEX HYPOTHESIS/PROPOSAL** — A user drafts typed entities from explicit construction commands, assigns named dimensions and formulas, and receives a new deterministic evaluation snapshot after each committed edit. The UI renders that snapshot and never owns geometry calculations.
- **MODVEX HYPOTHESIS/PROPOSAL** — Tests will prove command replay, undo/redo, dependency recomputation, candidate selection, and diagnostics for degenerate construction rather than treating a rendered image as sufficient evidence.

### Grading, pieces, and seam allowance

- **SOURCE FINDING** — Inspected Seamly2D grading updates selected multisize measurement variables and reparses formula-dependent geometry; inspected evidence does not establish direct per-point grade-rule storage. Source: `dossiers/DOSSIER_C.md` §5.
- **MODVEX HYPOTHESIS/PROPOSAL** — Users select a grade dimension value to create a transactionally consistent snapshot. Direct pattern grade rules remain a later, separately specified feature.
- **MODVEX HYPOTHESIS/PROPOSAL** — Users construct a piece contour, associate internal paths, notches, labels, grainlines, and derived allowances, then review blocking manufacturing diagnostics before layout or export.

### Layout, export, and persistence

- **SOURCE FINDING** — Inspected source contains layout generation and format-specific export paths, while actual output validity is unverified. Source: `dossiers/DOSSIER_B.md` §§4–5.
- **MODVEX HYPOTHESIS/PROPOSAL** — Users persist a versioned MODVEX document, reopen it without semantic change, arrange validated pieces on a manufacturing layout, and export through deterministic, independently tested adapters with machine-readable diagnostics.

## Cross-topic technical implementation and dependency register

**SOURCE FINDING** — This register supplies the technical-implementation and dependency fields for all 18 capability specifications below. It records static source-snapshot evidence only. The corresponding numbered specification supplies the functional behavior, inputs/outputs, edge cases, source references, verification status, and independent MODVEX proposal. Canonical path, symbol, line-range, and unavailable-commit details are resolved in `dossiers/DOSSIER_A.md`, `dossiers/DOSSIER_B.md`, and `dossiers/DOSSIER_C.md`.

| Topic | Technical implementation | Dependencies |
|---|---|---|
| 1. Repository structure | qmake root/subdirectory projects organize application, library, and optional test targets. | qmake project files; Qt build tooling; C++ toolchain availability is unverified. |
| 2. Application architecture | `VAbstractApplication`, `VPattern`, `VContainer`, Qt scenes/views, and XML converters are the inspected surfaces. | Qt application, GUI, XML, and undo facilities; project-local pattern libraries. |
| 3. Geometric construction | `VGObject` helpers and draw-tool classes implement primitive/intersection paths. | Qt geometric types and `vgeometry`/`vtools` project-local libraries. |
| 4. Coordinate systems | Unit conversion helpers and a DXF exporter boundary perform inspected conversions/transforms. | Unit definitions, Qt numeric/point types, and the DXF library surface. |
| 5. Pattern entities | Piece/path/node records, XML parsing, and draw tools represent inspected entities. | `vpatterndb`, `vtools`, Qt DOM, and graphics-scene surfaces. |
| 6. Parametric formulas | qmuparser definitions, `Calculator`, and `VFormula` are the inspected parser/evaluation path. | qmuparser and `vpatterndb` variable-container surfaces. |
| 7. Measurement management | `MeasurementDoc` reads/writes metadata and converts rows into measurement variables. | `vformat`, `vpatterndb`, XML DOM, unit conversion, and formula evaluation. |
| 8. Individual measurement files | Measurement XML and `IndividualSizeConverter` implement inspected individual-format handling. | `vformat`, `ifc` converter/schema resources, and `MeasurementVariable`. |
| 9. Multisize measurement tables | Measurement XML rows and `MeasurementVariable::CalcValue` implement inspected table/value calculation. | `vformat`, `vpatterndb`, unit conversion, and selected size/height state. |
| 10. Pattern grading | Main-window grade handlers update measurements and request a light document parse. | Qt UI, `MeasurementDoc`, `MeasurementVariable`, and document parsing. |
| 11. Curves and Bézier geometry | Abstract curve/cubic/path classes implement sampling, length, cutting, and handle routines. | `vgeometry` and Qt geometry/painter-path types. |
| 12. Seam allowances | `VAbstractPiece` equidistant/loop handling and piece-path state are inspected. | `vlayout`, `vpatterndb`, Qt point/path types, and resolved piece geometry. |
| 13. Pattern piece relationships | Piece nodes, paths, and `VPattern` XML handling express inspected associations. | `vpatterndb`, XML parsing, and layout/piece surfaces. |
| 14. Export mechanisms | CLI options, no-GUI layout/export flow, SVG generator, and format enums are inspected. | Qt SVG/print/rendering, `vformat`, `vdxf`, layout, and destination filesystem. |
| 15. User interaction and editing tools | `MainWindow` handlers, draw-tool declarations, and undo commands are inspected. | Qt Widgets/graphics/undo, `vtools`, dialogs, and pattern document state. |
| 16. Persistence and project formats | `VPattern` document methods and converter/schema mappings are inspected. | Qt XML DOM, `ifc` converters/schema resources, and `vpatterndb`. |
| 17. Automated testing | qmake test aggregate and individual test projects define the inspected test surfaces. | qmake, Qt Test, project-local test libraries, fixtures, and a C++ toolchain. |
| 18. External dependencies and licenses | qmake manifests and observed license artifacts describe build/deployment/legal surfaces. | Qt, OpenSSL/Xerces deployment references, qmuparser, libdxfrw, and project-local libraries; complete transitive resolution is unavailable. |

## Capability specifications

### 1. Repository structure

- **SOURCE FINDING — Functional behavior:** The snapshot qmake topology builds `src`, then `out`; `src` lists libraries, applications, and optional tests. The applications are named `seamly2d` and `seamlyme`.
- **SOURCE FINDING — Inputs/outputs:** qmake configuration inputs produce subproject build outputs; exact build directories and binaries are unverified.
- **SOURCE FINDING — Edge cases:** Root configuration aborts when source or output paths contain spaces. The current workspace path contains a space.
- **SOURCE FINDING — Source refs:** `Seamly2D.pro:3-16`; `src/src.pro:1-16`; `src/app/app.pro:1-10`; `src/libs/libs.pro:1-18 @commit unavailable (local snapshot)`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; configuration and build unavailable because qmake and C/C++ toolchains were not found.
- **MODVEX HYPOTHESIS/PROPOSAL:** Use independently owned Rust crates and TypeScript packages for domain core, geometry, expression evaluation, rendering, persistence, layout/export, and testing.

### 2. Application architecture

- **SOURCE FINDING — Functional behavior:** `VPattern` declares parse, save, stage, and element-specific parsing for draft blocks, pieces, geometry, variables, and operations. The application base retains document, container, scenes/views, unit, measurement type, and undo state.
- **SOURCE FINDING — Inputs/outputs:** XML document state, container data, units, and graphics scenes enter the application layer; parsed/saved document state and graphics items are declared outputs.
- **SOURCE FINDING — Edge cases:** Several current-document/data/scene accessors assert initialized pointers. A converter repairs missing or misordered groups/images elements.
- **SOURCE FINDING — Source refs:** `src/libs/vmisc/vabstractapplication.h:80-159`; `src/libs/vpatterndb/vcontainer.h:115-161,263-300`; `src/app/seamly2d/xml/vpattern.h:60-222`; `src/libs/ifc/xml/vpatternconverter.cpp:241-311 @commit unavailable (local snapshot)`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; parse, save, selection, scene, and undo behavior were not run.
- **MODVEX HYPOTHESIS/PROPOSAL:** Keep a deterministic UI-free core with immutable snapshots, typed commands, validation, dependency evaluation, and transactional undo/redo. Tauri/React adapters dispatch commands and render projections.

### 3. Geometric construction

- **SOURCE FINDING — Functional behavior:** Tools and helpers cover point, line, arc, elliptical-arc, spline, cubic-Bézier, and intersection construction. Inspected curve intersections use sampled segments and rank candidate points.
- **SOURCE FINDING — Inputs/outputs:** Point/object IDs, radii, angles, lengths, directions, and candidate rules enter construction; output includes geometry, persisted tool records, and graphics items.
- **SOURCE FINDING — Edge cases:** Zero-length line/circle intersections return no result; coincident circles are distinguished; unavailable curve intersections can yield an origin placeholder after a reported error.
- **SOURCE FINDING — Source refs:** `src/libs/vgeometry/vgobject.cpp:313-579`; `src/libs/vtools/tools/drawTools/vtoolline.cpp:140-210`; `src/libs/vtools/tools/drawTools/toolpoint/toolsinglepoint/vtoolpointofintersectioncurves.cpp:129-313 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; construction and numerical behavior unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Build an original millimetre-domain Rust kernel with explicit `None`/`One`/`Many`/`Coincident`/`Degenerate` results, deterministic selection metadata, analytic or bounded adaptive solvers, and property tests.

### 4. Coordinate systems

- **SOURCE FINDING — Functional behavior:** Unit types include mm, cm, inch, and pixels. Inspected conversion code uses 96 DPI. DXF code subtracts scene Y from export height, indicating a Y inversion at that exporter boundary.
- **SOURCE FINDING — Inputs/outputs:** Scalar values plus units map to/from pixels; DXF maps scene points through its inversion and target-unit conversion.
- **SOURCE FINDING — Edge cases:** Unknown units return zero in inspected conversion functions. A point tolerance derives from 0.1555 mm at 96 DPI; universal use is unverified.
- **SOURCE FINDING — Source refs:** `src/libs/vmisc/def.h:164-167,620-632`; `src/libs/vmisc/def.cpp:220-262`; `src/libs/vdxf/vdxfengine.cpp:192-238 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read arithmetic only; visible origin, display transform, paper convention, and physical output dimensions unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Store geometry only in millimetres. Declare a right-handed model convention and use named display, printer, and exporter transforms with orientation and dimension tests.

### 5. Pattern entities

- **SOURCE FINDING — Functional behavior:** The snapshot declares geometry entities, paths, pieces, nodes, labels, grainlines, notches, anchors, groups, and move/rotation/mirror operations. Piece tooling declares main/cut paths and allowance-related state.
- **SOURCE FINDING — Inputs/outputs:** IDs, geometry/formula parameters, document/container/scene state, and node paths enter tools; stored entities, DOM data, and graphics items result.
- **SOURCE FINDING — Edge cases:** Piece construction removes duplicate node points. Adding to a locked group can return no DOM element and display a message.
- **SOURCE FINDING — Source refs:** `src/libs/vgeometry/vgeometrydef.h:57-61`; `src/libs/vpatterndb/vpiece.h:76-91`; `src/libs/vpatterndb/vpiecepath.h:68-71`; `src/libs/vtools/tools/pattern_piece_tool.h:74-230`; `src/app/seamly2d/mainwindow.cpp:1559-1594 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; rendering and tool behavior unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Model typed versioned entities with UUIDs and explicit derived relations; represent operations as replayable commands with declared inputs and outputs.

### 6. Parametric formulas

- **SOURCE FINDING — Functional behavior:** The inspected parser supports literals, variables, constants, functions, unary/arithmetic/comparison/logical/assignment/ternary tokens. Formula evaluation resolves used tokens against a variable container and reports unresolved names as parser errors.
- **SOURCE FINDING — Inputs/outputs:** Formula text and variable bindings yield a numeric value plus display/error state.
- **SOURCE FINDING — Edge cases:** Empty or non-finite formulas return error state with zero; zero-argument aggregate functions error; formula postfix unit behavior is unverified end to end.
- **SOURCE FINDING — Source refs:** `src/libs/qmuparser/qmuparserdef.h:69-154`; `qmuparser.cpp:326-398`; `src/libs/vpatterndb/calculator.cpp:74-165`; `vformula.cpp:258-309 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; grammar acceptance, localization, dependency order, and numerical equivalence unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Implement a fresh typed AST, Pratt parser, evaluator, dependency graph, cycle detector, and structured diagnostics. Persist a locale-independent grammar and use dimensioned values.

### 7. Measurement management

- **SOURCE FINDING — Functional behavior:** `MeasurementDoc` declares create/load/save/edit/reorder operations, document metadata, known/custom filtering, and conversion into containers in the active pattern unit.
- **SOURCE FINDING — Inputs/outputs:** Named rows with metadata and individual values or multisize increments become measurement variables.
- **SOURCE FINDING — Edge cases:** Missing description/full name can be empty-parameter exceptions; empty name lookup warns; unrecognized conversion routes return zero.
- **SOURCE FINDING — Source refs:** `src/libs/vformat/measurements.h:72-168`; `measurements.cpp:83-113,285-746`; `src/libs/ifc/ifcdef.cpp:72-75`; `src/libs/vpatterndb/measurements_def.h:63-352 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; no measurement document was opened, changed, saved, or reloaded.
- **MODVEX HYPOTHESIS/PROPOSAL:** Use a versioned SQLite model with immutable IDs, normalized unique identifiers, localized labels, provenance, explicit known/custom classification, and a standalone physical-units crate.

### 8. Individual measurement files

- **SOURCE FINDING — Functional behavior:** Current individual documents use root `smis`; legacy `vit` is accepted. New documents include version, read-only, notes, unit, system, personal metadata, and body measurements whose rows retain a formula/value expression.
- **SOURCE FINDING — Inputs/outputs:** An XML individual document becomes calculated `MeasurementVariable` records with formula, value, validity, and optional metadata.
- **SOURCE FINDING — Edge cases:** A failed row formula still creates a variable with an `ok` state. Unsupported versions, malformed XML, duplicate names, and forward compatibility are unverified.
- **SOURCE FINDING — Source refs:** `src/libs/vformat/measurements.cpp:83-107,285-363,768-833`; `src/libs/ifc/xml/individual_size_converter.cpp:80-141`; `src/libs/ifc/schema.qrc:59 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; fixtures and schema validation were not executed.
- **MODVEX HYPOTHESIS/PROPOSAL:** Use a MODVEX-owned JSON or SQLite package with a versioned schema and migration ledger. Any interoperability adapter requires a future product and legal decision.

### 9. Multisize measurement tables

- **SOURCE FINDING — Functional behavior:** Current tables use `smms`; legacy `vst` is accepted. Rows store base, size increase, and height increase. Inspected default whole lists span sizes 22–72 by 2 cm and heights 50–200 by 6 cm.
- **SOURCE FINDING — Inputs/outputs:** XML base dimensions and row increments create variables tied to selected size/height values.
- **SOURCE FINDING — Edge cases:** Missing base dimensions default to size 50 and height 176 (expressed in cm before conversion). Inspected grading calculation warns and returns zero for inches; invalid selections and malformed increments are unverified.
- **SOURCE FINDING — Source refs:** `src/libs/vformat/measurements.cpp:83-107,285-343,720-767`; `measurement_variable.cpp:110-264`; `multi_size_converter.cpp:80-170`; `mainwindow.cpp:2461-2482 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; no table loaded or selection evaluated.
- **MODVEX HYPOTHESIS/PROPOSAL:** Define grade dimensions explicitly with identifier, physical dimension, base, permitted values, step policy, display unit, and a versioned path to non-linear policies.

### 10. Pattern grading

- **SOURCE FINDING — Functional behavior:** Changing selected size/height calls a measurement update, lightweight reparse, and scene-dimensions signal. The inspected calculation is linear measurement-driven recalculation, not established direct coordinate grade-rule storage.
- **SOURCE FINDING — Inputs/outputs:** Selected dimensions, base dimensions, and row increments produce updated measurements; subsequent formula re-evaluation may update geometry.
- **SOURCE FINDING — Edge cases:** An update failure triggers a UI restoration attempt; inches are unsupported in inspected gradation; atomicity and extrapolation controls are unverified.
- **SOURCE FINDING — Source refs:** `measurement_variable.cpp:237-257`; `src/app/seamly2d/mainwindow.cpp:5141-5215`; `src/libs/vformat/measurements.cpp:315-346 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; no pattern was graded and no geometry comparison was performed.
- **MODVEX HYPOTHESIS/PROPOSAL:** Separate body-table grading from future direct pattern grade rules. Evaluate dimension changes as an atomic dependency-graph transaction and test rollback after formula or geometry failures.

### 11. Curves and Bézier geometry

- **SOURCE FINDING — Functional behavior:** Cubic Bézier and path types provide sampling, full/partial length, length-to-parameter, cutting, and handle calculations. Inspected intersections consume sampled polylines.
- **SOURCE FINDING — Inputs/outputs:** Four control positions yield sampled points and length values; path points yield component splines and transformations.
- **SOURCE FINDING — Edge cases:** Sampling recursion caps at 32; invalid `t` returns zero after reporting invalidity; cuts use a 1 mm minimum; null handles can be perturbed. Sampled intersections can miss or duplicate close/tangent crossings.
- **SOURCE FINDING — Source refs:** `src/libs/vgeometry/vabstractcurve.cpp:249-421`; `vabstractcubicbezier.cpp:102-806`; `vabstractcubicbezierpath.cpp:198-256 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; numerical accuracy and user-visible curve behavior unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Separate exact definitions, display tessellation, and manufacturing approximations. Preserve parameter intervals, use tolerance budgets, deduplicate/classify intersections, and issue structured non-convergence diagnostics.

### 12. Seam allowances

- **SOURCE FINDING — Functional behavior:** Pieces can declare allowance state, global width, node-local formulas, corner modes, curve-width interpolation, and custom allowance paths. The inspected generator offsets an ordered closed contour and cleans loops.
- **SOURCE FINDING — Inputs/outputs:** Piece nodes, widths/formulas, curve samples, corners, custom paths, and direction yield allowance/cut contours, painter paths, and notch geometry.
- **SOURCE FINDING — Edge cases:** Negative widths, fewer than three usable points, duplicate/collinear inputs, empty curve segments, darts, acute corners, overlaps, and loops have explicit code paths. Manufacturability for all cusps/concavities/self-intersections is unverified.
- **SOURCE FINDING — Source refs:** `src/libs/vlayout/vabstractpiece.h:65-316`; `vabstractpiece.cpp:207-1051`; `src/libs/vpatterndb/vpiece.cpp:173-335`; `vpiecepath.cpp:390-535,1016-1112 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; allowance tests exist in source but did not run.
- **MODVEX HYPOTHESIS/PROPOSAL:** Implement an original offset engine with explicit contour semantics, winding, profiles, join choices, miter limits, source-parameter mapping, and immutable diagnostics. Block unresolved non-manufacturable contours.

### 13. Pattern piece relationships

- **SOURCE FINDING — Functional behavior:** A piece retains main path, internal paths, custom allowance records, anchors, labels, grainline, notch, locking, layout, and united-piece state. Internal paths may request extension to a cut contour.
- **SOURCE FINDING — Inputs/outputs:** Node IDs and flags, path relationships, allowance records, anchors, and cut contours yield main/cut/internal/notch/painter/layout geometry.
- **SOURCE FINDING — Edge cases:** Excluded/unsupported nodes are skipped or warned; missing internal-path extension intersection throws; missing-reference helpers exist; oversized pieces make layout preparation fail.
- **SOURCE FINDING — Source refs:** `src/libs/vpatterndb/vpiecenode.h:63-137`; `vpiecepath.cpp:390-535`; `vpiece.cpp:173-335`; `src/app/seamly2d/xml/vpattern.cpp:818-944 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; relationship rendering, repair, and layout behavior unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Use stable IDs and an integrity graph with relationship type, cardinality, lifecycle, and validation. Report dangling references, cycles, ownership conflicts, and regeneration impact before export.

### 14. Export mechanisms

- **SOURCE FINDING — Functional behavior:** Enumerated exports include SVG, PDF/tiled PDF, raster formats, OBJ, PS/EPS, flat DXF, AAMA DXF, and ASTM DXF. AAMA has an inspected dispatch route; inspected ASTM apparel-layout branches are unsupported.
- **SOURCE FINDING — Inputs/outputs:** Scenes/layouts/pieces, destination/basename, selected format, print/layout settings, and CLI flags create format-suffixed files, optionally page-indexed.
- **SOURCE FINDING — Edge cases:** Destination creation can fail; unknown flat formats warn; page unification documents a 32768×32768-pixel limit; stale layouts prompt; pieces exceeding paper fail preparation. Output validity, scaling, layers, and interoperability are unverified.
- **SOURCE FINDING — Source refs:** `src/libs/vmisc/def.h:119-160`; `mainwindowsnogui.cpp:180-456,1656-1744`; `svg_generator.cpp:56-279`; `vcmdexport.cpp:131-600 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; generated artifacts and CLI tests were not executed.
- **MODVEX HYPOTHESIS/PROPOSAL:** Create a canonical unit-aware manufacturing scene and deterministic export adapters. Test schemas/parsers, visual goldens, geometry tolerances, and round trips. Provide headless export with diagnostics and explicit overwrite policy.

### 15. User interaction and editing tools

- **SOURCE FINDING — Functional behavior:** The main window declares selection modes, dialogs, point/line/curve/arc/intersection/operation/piece/anchor/internal-path/node/layout/export tools, and Apply-based create/update flows. Operations include move, rotation, mirror, and true darts.
- **SOURCE FINDING — Inputs/outputs:** GUI actions, pointer selections, dialog values, keyboard modifiers, and model state produce selected objects, cursor/status changes, records/items, parser updates, undo commands, and dialogs.
- **SOURCE FINDING — Edge cases:** Cancelled Apply can have no tool; helpers guard it. Expected scene types are assertion-based. Undo and a separate modified flag coexist; their complete interplay is unverified.
- **SOURCE FINDING — Source refs:** `src/app/seamly2d/mainwindow.cpp:808-1779,8528-8739`; `drawtools.h:60-86`; `addpiece.cpp:72-116`; `src/app/seamly2d/xml/vpattern.cpp:480-488,558-566,647-653 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; UI timing, accessibility, keyboard coverage, dialogs, and undo history were not run.
- **MODVEX HYPOTHESIS/PROPOSAL:** Use a rendering-independent interaction state machine and serializable domain commands. Define accessible selection, snapping, constraint feedback, errors, keyboard behavior, and undo/redo as testable contracts.

### 16. Persistence and project formats

- **SOURCE FINDING — Functional behavior:** The pattern UI accepts `.val` and `.sm2d`, saves `.sm2d`, and creates a versioned XML root with unit, description, notes, measurements, and variables. Converters declare sequential migrations for pattern and measurement schema versions.
- **SOURCE FINDING — Inputs/outputs:** Converter inputs are versioned XML files; results can be unchanged, temporary converted, or rewritten copies. Pattern/measurement format field completeness remains unavailable because fixtures were not read in this pass.
- **SOURCE FINDING — Edge cases:** Missing/duplicate version tags are errors; certain pattern versions repair absent/misordered groups/images; read-only affects backup; future-version field preservation is unverified.
- **SOURCE FINDING — Source refs:** `src/app/seamly2d/mainwindow.cpp:4307-4339,4496-4500,7902-7925`; `vpattern.cpp:121-143`; `abstract_converter.cpp:76-153`; `vpatternconverter.cpp:84-427 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Source-read only; open/save/conversion/migration/backup behavior unverified.
- **MODVEX HYPOTHESIS/PROPOSAL:** Own a documented versioned schema with canonical units, entity records, expression references, extensions, and migration ledger. Migrate copies with clear loss reporting and reject unknown future versions by default.

### 17. Automated testing

- **SOURCE FINDING — Functional behavior:** The test aggregate lists ParserTest, Seamly2DTest, TranslationsTest, and CollectionTest. Source manifests cover geometry, pieces, layouts, measurements, parsing, locale handling, command lines, locking, and movement.
- **SOURCE FINDING — Inputs/outputs:** Compiled test targets, fixtures, Qt Test, and internal libraries are intended inputs; exit statuses and test reports are intended outputs.
- **SOURCE FINDING — Edge cases:** Source test data includes bad paths, empty/malformed measurements, legacy conversions, invalid names, and locale-specific invalid numerics. Tests can be excluded via `CONFIG+=noTests`.
- **SOURCE FINDING — Source refs:** `src/test/test.pro:1-7`; `ParserTest/main.cpp:54-88`; `Seamly2DTest.pro:8-68`; `CollectionTest.pro:10-180`; `tst_seamlymecommandline.cpp:89-134 @commit unavailable`.
- **OBSERVED BEHAVIOR — Verification status:** Test execution unavailable because no qmake/C++ toolchain was present and the source path violates the root no-space requirement.
- **MODVEX HYPOTHESIS/PROPOSAL:** Establish independent Rust unit/property tests, migration tests, CLI integration tests, and Tauri/React end-to-end tests. Evidence for MODVEX claims must be executable MODVEX-owned tests.

### 18. External dependencies and licenses

- **SOURCE FINDING — Functional behavior:** Seamly2D uses qmake, C++14, Qt modules, internal static libraries, and Windows deployment references to OpenSSL 3 and Xerces. The snapshot contains embedded license artifacts for qmuparser, fervor, libdxfrw, vpropertyexplorer, and Xerces.
- **SOURCE FINDING — Inputs/outputs:** Build configuration names modules/libraries and deployment artifacts; complete resolved versions and transitive dependency graph are unavailable.
- **SOURCE FINDING — Edge cases:** The root source license is GPL-3.0; libdxfrw’s located `COPYING` is GPL v2; vpropertyexplorer’s located text is LGPL v3; Xerces’ located text is Apache 2.0; qmuparser/fervor license texts lack a confirmed SPDX label in the dossier. This is not an exhaustive legal audit.
- **SOURCE FINDING — Source refs:** `LICENSE:1-3`; `common.pri:1-69,95-112`; `Seamly2D.pro:8-98`; `src/libs/libs.pro:1-18`; `dossiers/DOSSIER_C.md` §§6–7; `EVIDENCE_INVENTORY.md` Artifact and license inventory.
- **OBSERVED BEHAVIOR — Verification status:** Build/dependency installation unavailable; license review is source-artifact inspection only.
- **MODVEX HYPOTHESIS/PROPOSAL:** Maintain a dependency ledger with pinned provenance, exact version, license/notice, security review, approval, and test evidence. Do not adopt any component from these snapshots without a component-specific legal and engineering decision.

## Verification sequence

- **MODVEX HYPOTHESIS/PROPOSAL:** Acquire a pinned Seamly2D clone in a no-space research location, record immutable commit and license artifacts, and provision a compatible Qt/qmake/compiler toolchain outside MODVEX.
- **MODVEX HYPOTHESIS/PROPOSAL:** Run authorized, non-destructive geometry, curve, allowance, parser, CLI export, measurement conversion, and UI workflows on copied fixtures; retain commands, versions, hashes, logs, screenshots, and artifacts.
- **MODVEX HYPOTHESIS/PROPOSAL:** Convert only resulting evidence into independently written MODVEX requirements and tests. Feature parity is not claimed until relevant functional tests pass.
