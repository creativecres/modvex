# MODVEX Architecture Blueprint

## Status and evidence boundary

**MODVEX PROPOSAL** — This is an original target architecture for MODVEX. It is not an implementation plan for reproducing a third-party codebase, and it does not claim functional parity with any research subject.

**MODVEX PROPOSAL** — Every interface sketch, diagram, table, technology verdict, test strategy, and ADR in this document is a proposal rather than a statement of implemented or verified capability.

**MODVEX PROPOSAL** — The technology choices below are provisional. No external technology fact, compatibility claim, performance claim, license conclusion, or security claim is asserted as verified here. Before adoption, MODVEX must perform a dated primary-source review, record the URL, access date, version, license evidence, security posture, and a proof-of-concept result in the architecture decision record (ADR) for that component.

**MODVEX PROPOSAL** — The system must keep research evidence, independently written requirements, MODVEX code, generated test fixtures, and third-party packages in separate locations with separately reviewable provenance.

## Architectural goals and non-goals

**MODVEX PROPOSAL** — Build a desktop-first fashion CAD system whose engineering results are deterministic, unit-safe, inspectable, and reproducible.

**MODVEX PROPOSAL** — Keep geometry, formulas, grading, piece construction, and export logic independent of the user interface, renderer, operating system shell, and storage engine.

**MODVEX PROPOSAL** — Preserve enough provenance to explain a generated contour, measurement value, grading result, or export result from its input entities and command history.

**MODVEX PROPOSAL** — Treat an invalid, ambiguous, non-convergent, or non-manufacturable result as structured diagnostic output. Do not silently substitute placeholder geometry.

**MODVEX PROPOSAL** — Initial scope excludes external-format compatibility, collaboration synchronization, 3D garment simulation, plug-in execution, and direct grade-rule authoring unless a subsequent ADR accepts each capability.

## System context

**MODVEX PROPOSAL** — The desktop application is a local-first composition of an application shell, a React/TypeScript presentation layer, and a Rust domain core. The presentation layer issues typed commands and renders read-only projections. The domain core owns calculations, validation, transactions, persistence contracts, and export contracts.

**MODVEX PROPOSAL** — The domain core exposes a stable command/query interface. The UI must not mutate document records directly, evaluate authoritative formulas, calculate seam allowances, or serialize canonical documents.

**MODVEX PROPOSAL** — The application shell may provide native file selection, printing integration, application lifecycle, and narrowly scoped system services. It must not contain garment-engineering rules.

```text
Presentation UI ──typed commands/queries──> Application facade
                                            │
             ┌──────────────────────────────┼──────────────────────────────┐
             │                              │                              │
        Document engine                Domain engines                 Adapters
   transactions / validation      geometry / parametrics /       persistence / export /
   undo / derived-state graph     measurements / pieces          render / native shell
```

## Module boundaries and interfaces

### 1. Application facade and document engine

**MODVEX PROPOSAL** — `modvex-application` coordinates use cases and owns no geometry algorithm. It accepts commands, opens a transaction, invokes domain services, validates the resulting snapshot, records undo information, persists only after an explicit save command, and returns a result or diagnostics.

**MODVEX PROPOSAL** — Core command interface:

```text
Command { command_id, document_id, expected_revision, actor, payload }
CommandResult { revision, changed_entity_ids, derived_changes, diagnostics }
Query { document_id, revision_selector, projection_request }
Projection { revision, entities, derived_geometry, diagnostics }
```

**MODVEX PROPOSAL** — `expected_revision` prevents an old UI projection from overwriting a newer state. A command either commits one complete document revision or leaves the document unchanged.

**MODVEX PROPOSAL** — Undo/redo records domain commands plus inverse data or immutable before/after revisions. Commands that produce external files are not reversed by undo; the UI must label those effects separately.

### 2. Geometry kernel

**MODVEX PROPOSAL** — `modvex-geometry` owns unit-bearing points, vectors, affine transforms, lines, circular arcs, elliptical arcs, cubic Béziers, paths, bounding boxes, topology classifications, intersections, offsets, tessellation, and numerical diagnostics.

**MODVEX PROPOSAL** — All persisted engineering lengths use millimetres. Angles use a documented canonical unit. Display pixels, paper coordinates, printer resolution, and target-format units exist only at adapters.

**MODVEX PROPOSAL** — Core geometry interface:

```text
GeometryService::intersect(a, b, tolerance) -> IntersectionSet
GeometryService::offset(contour, profile, options) -> OffsetResult
GeometryService::tessellate(curve, tolerance) -> Tessellation
GeometryService::measure(curve_or_path, tolerance) -> Measurement
```

**MODVEX PROPOSAL** — Every operation returns an explicit classification such as `None`, `One`, `Many`, `Coincident`, `Degenerate`, `InvalidInput`, or `NonConvergent`, with tolerances and implicated entities in diagnostics.

### 3. Parametric engine

**MODVEX PROPOSAL** — `modvex-parametric` owns a MODVEX-authored grammar, tokenizer, parser, typed abstract syntax tree, evaluator, dependency graph, cycle detection, and formula diagnostics.

**MODVEX PROPOSAL** — Persist a locale-independent expression grammar. Localized number formatting and editor assistance are UI concerns and must translate only at the editor boundary.

**MODVEX PROPOSAL** — Formula interface:

```text
FormulaService::parse(source) -> ParsedFormula | FormulaDiagnostic
FormulaService::evaluate(ast, EvaluationContext) -> TypedValue | FormulaDiagnostic
DependencyGraph::plan(changed_keys) -> EvaluationPlan | CycleDiagnostic
```

**MODVEX PROPOSAL** — `EvaluationContext` is read-only and versioned. It provides measurement values, document variables, permitted geometric properties, and grade selections. First-release values should carry a dimension type, display unit, provenance, and validity status.

### 4. Measurement and grading engine

**MODVEX PROPOSAL** — `modvex-measurements` owns individual profiles, measurement definitions, metadata, units, grade dimensions, allowed values, linear or later approved grading rules, and selected grade state.

**MODVEX PROPOSAL** — Measurement records have immutable UUIDs, normalized identifiers, localized labels, a `known` or `custom` classification, dimension, formula or literal source, provenance, and revision metadata. A marker character alone must not define classification.

**MODVEX PROPOSAL** — Grade selection creates a new evaluation context and a transactionally consistent derived snapshot. The initial model may support a transparent linear rule, but it must reserve a versioned interface for other policies.

```text
GradeRule::evaluate(selection, base_value) -> TypedValue | GradeDiagnostic
MeasurementRepository::resolve(profile_id, selection) -> EvaluationContext
```

### 5. Pattern entities, pieces, and seam allowance engine

**MODVEX PROPOSAL** — `modvex-pattern` owns typed document entities: construction points, segments, curves, paths, construction operations, pieces, contour roles, internal paths, seam profiles, notches, grainlines, labels, annotations, groups, and layout intent.

**MODVEX PROPOSAL** — Relationships use UUID references and explicit role/cardinality rules. The integrity validator must report dangling references, cycles, duplicate ownership, invalid contour order, and regeneration impact before a save, export, or layout operation.

**MODVEX PROPOSAL** — `modvex-seams` is separate from the source-contour model. It accepts a resolved contour, per-edge or per-parameter allowance profile, winding, join style, miter limit, and tolerance budget. It returns derived cut geometry and a diagnostic report without altering the source contour.

```text
PieceResolver::resolve(piece_id, EvaluationContext) -> ResolvedPiece
SeamService::generate(resolved_piece, SeamOptions) -> SeamResult
PatternValidator::validate(snapshot) -> ValidationReport
```

**MODVEX PROPOSAL** — Source-curve parameter mappings must survive seam generation so notches, labels, and internal-path endpoints can be located reproducibly on derived contours.

### 6. Layout engine

**MODVEX PROPOSAL** — `modvex-layout` owns the representation of papers or material rolls, layout constraints, piece placements, rotations, gaps, grain restrictions, and layout diagnostics. It consumes resolved piece geometry and produces placements; it does not modify pattern definitions.

**MODVEX PROPOSAL** — Automatic nesting is deferred until a reproducible objective function, constraint set, cancellation behavior, and test corpus are approved. Manual placement and deterministic validation can precede automatic nesting.

### 7. Persistence engine

**MODVEX PROPOSAL** — `modvex-persistence` owns canonical package serialization, migration planning, atomic save/recovery, attachment indexing, integrity metadata, and SQLite repository adapters.

**MODVEX PROPOSAL** — The canonical document contract must contain schema version, document metadata, entity records, relationship records, command/revision metadata, formula sources, units, extensions, and optional provenance. Derived geometry is cacheable and must be recomputable from canonical input.

**MODVEX PROPOSAL** — Persistence interface:

```text
DocumentStore::open(locator) -> DocumentSnapshot | OpenDiagnostic
DocumentStore::save(snapshot, SavePolicy) -> SaveReceipt | SaveDiagnostic
Migrator::plan(source_version, target_version) -> MigrationPlan
Migrator::apply(copy, plan) -> MigratedDocument | MigrationDiagnostic
```

**MODVEX PROPOSAL** — Migrations operate on a copy or an atomic temporary target, write a migration ledger, identify lossy steps before execution, and reject unsupported future versions by default.

### 8. Export engine

**MODVEX PROPOSAL** — `modvex-export` owns a format-neutral manufacturing scene and independent format adapters. The manufacturing scene contains resolved paths, units, layers, annotations, paper/layout placements, flattening tolerance, and export metadata.

**MODVEX PROPOSAL** — Each format adapter declares its accepted features, quantization, curve flattening, coordinate transform, text policy, destination policy, and validation method. An adapter returns an artifact receipt with hashes and warnings.

```text
ExportService::prepare(document_revision, ExportRequest) -> ManufacturingScene
Exporter::write(scene, destination, options) -> ExportReceipt | ExportDiagnostic
Exporter::validate(artifact) -> ValidationReport
```

**MODVEX PROPOSAL** — Initial exporter work should begin only with formats selected by a product ADR and tested with independently authored golden geometry. A headless API and a UI path must use the same validation and export implementation.

### 9. Rendering and interaction adapters

**MODVEX PROPOSAL** — `modvex-render` converts read-only domain projections to render primitives. It holds camera, viewport, selection overlay, hit-test acceleration structures, and display tessellation caches, but never canonical geometry.

**MODVEX PROPOSAL** — `modvex-interaction` models selection, snapping, tool state, keyboard actions, pointer actions, accessibility events, command previews, and transaction commitment as explicit state machines. Tool states must be testable without a browser canvas.

**MODVEX PROPOSAL** — Rendering uses a documented model-to-view transform. Any Y-axis inversion, paper origin, or target-export origin occurs in one named adapter and receives dedicated tests.

### 10. Platform, integration, and diagnostics adapters

**MODVEX PROPOSAL** — `modvex-platform` provides a least-privilege capability boundary for local file selection, file reads/writes, printing, optional OS integration, and diagnostic collection. Domain modules cannot make arbitrary shell, network, or filesystem calls.

**MODVEX PROPOSAL** — `modvex-observability` records structured local diagnostics with document identifiers redacted or consent-gated. It must never log measurement profiles, document contents, secrets, or unredacted filesystem paths by default.

## Data ownership and lifecycle

**MODVEX PROPOSAL** — The document engine owns canonical document revisions. Domain engines own only pure calculation results, which are invalidated by revision/dependency changes. The UI owns ephemeral view state such as open panels, cursor position, viewport, and uncommitted form text.

**MODVEX PROPOSAL** — Attachments are owned by the document package through content hashes and logical metadata. The persistence layer owns physical location and garbage-collection policy. Exported artifacts are external effects identified by receipt but are not document-owned source data.

**MODVEX PROPOSAL** — Every persisted record must state schema version and stable ID. Every derived result must state its source revision, evaluation-context revision, algorithm version, and tolerance profile.

**MODVEX PROPOSAL** — The system must segregate personal measurement data from general pattern templates. Access to profile data must be explicit in UI flows, and exported diagnostic bundles must omit it by default.

## Persistence strategy

**MODVEX PROPOSAL** — Use a document package with a MODVEX-owned manifest and canonical records. SQLite is a candidate internal store for structured records, indexes, transaction logs, and local search; package layout and binary attachment policy require a dedicated ADR and prototype.

**MODVEX PROPOSAL** — Store formula source, entity intent, and user-authored annotations as canonical data. Store tessellations, derived cut contours, bounds, thumbnails, and layout previews as rebuildable caches with invalidation keys.

**MODVEX PROPOSAL** — Make save operations atomic where the selected platform permits it. Retain recoverable temporary state only with explicit retention limits and privacy-safe names. Validate structural integrity and referential integrity on open, migration, and save.

**MODVEX PROPOSAL** — Do not use any third-party pattern or measurement format as the internal canonical format. Compatibility import/export can exist only as isolated adapters after product, legal, schema, and test decisions.

## Security and license isolation

**MODVEX PROPOSAL** — Treat pattern files, measurement profiles, formula text, imports, and plug-in-like payloads as untrusted input. Parse with size, recursion, entity-count, and numerical-work budgets. Reject unexpected archive entries, unsafe paths, unsupported versions, and malformed numbers.

**MODVEX PROPOSAL** — Formula evaluation must have no filesystem, network, process, reflection, dynamic-library, or host-language execution capability. Its context must expose only allowlisted values and functions.

**MODVEX PROPOSAL** — Any native command, export writer, parser, or renderer that processes untrusted content requires fuzzing and resource-limit tests before release use.

**MODVEX PROPOSAL** — Keep GPL-3.0 research material outside MODVEX implementation directories. Do not copy source, tests, schemas, comments, data fixtures, algorithms expressed as implementation detail, or generated output from that material into MODVEX.

**MODVEX PROPOSAL** — Maintain a software bill of materials for every adopted dependency, including version, source URL, hash, declared license evidence, notice obligations as reviewed by counsel or designated reviewer, usage location, update owner, and approval ADR.

## Technology evaluation gate

**MODVEX PROPOSAL** — A verdict is an authorization to investigate at the stated scope, not authorization to ship. All entries need primary-source web verification and a dated evidence record before use.

| Candidate | Evaluation criteria | Principal risks to investigate | Provisional verdict |
|---|---|---|---|
| Tauri 2 | Native capability model, Rust boundary quality, desktop lifecycle, build/release support, accessibility, update model, plugin review, license | Unverified platform compatibility, plugin capability expansion, UI/webview variance, tooling maturity | **Prototype** application shell only; do not couple domain logic to it. |
| Rust | Numeric safety, deterministic builds, FFI containment, error modeling, geometry performance, contributor capability, package provenance | Unverified crate suitability, unsafe-code exposure, compile-time cost, cross-platform build complexity | **Adopt for evaluation** as the proposed domain-core language, contingent on prototype and dependency review. |
| React | UI composition, accessibility workflow, state isolation, testability, long-lived maintenance, renderer integration | Unverified package/version suitability, state duplication, dependency volume, browser rendering constraints | **Prototype** the presentation layer with strict domain/UI separation. |
| TypeScript | Typed UI contracts, code generation compatibility, editor productivity, runtime validation boundary, tooling | Compile-time types do not validate runtime inputs; package supply-chain and configuration risks | **Adopt for evaluation** for UI contracts only, with runtime validation at boundaries. |
| SVG | Print/vector fidelity, path/text support, deterministic output, accessibility overlays, large-scene behavior | Large-document responsiveness, font/print variation, hit-test limitations, unsupported target features | **Prototype** as a vector rendering/export surface. |
| Canvas | Interactive frame rate, picking, large-scene behavior, device scaling, deterministic screenshots | Text fidelity, accessibility, retained-state duplication, pixel-ratio and antialiasing variance | **Prototype** for high-density interactive rendering; retain SVG comparison path. |
| SQLite | Transactionality, package portability, migration control, query performance, backup/recovery, license evidence | Concurrent-access semantics, file corruption recovery, encryption requirements, native binding supply chain | **Prototype** as a local structured persistence adapter; retain format abstraction. |
| Three.js | 3D visualization scope, renderer portability, performance, asset handling, license/provenance | Expands 2D scope, web rendering constraints, dependency volume, unsuitable cloth physics assumptions | **Defer** until a separately funded 3D visualization ADR. |
| Textile simulation technologies | Physical-model validity, material calibration, numerical reproducibility, hardware requirements, data rights, integration boundary | Unverified accuracy, proprietary formats/terms, user expectation mismatch, substantial validation cost | **Defer**; prepare a simulation boundary only, with no early product dependency. |

## Test strategy

**MODVEX PROPOSAL** — Test the domain core before testing UI presentation. Every feature claim must link to independently authored executable tests and a defined acceptance criterion.

**MODVEX PROPOSAL** — Geometry tests include analytic examples, property tests, fuzzing of degenerate inputs, tolerance-bound regression tests, orientation tests, and golden fixtures created from MODVEX requirements.

**MODVEX PROPOSAL** — Parametric tests include grammar validity, malformed input, dimension mismatch, missing variable, dependency ordering, cycles, non-finite values, locale-boundary behavior, and deterministic evaluation.

**MODVEX PROPOSAL** — Piece and seam tests include convex/concave contours, curves, cusps, darts, duplicate points, self-intersections, variable widths, join limits, parameter mapping, and rejection diagnostics.

**MODVEX PROPOSAL** — Persistence tests include empty/open/save/reopen, migration chains, future-version rejection, interrupted save recovery, integrity corruption, attachment-path safety, and cache invalidation.

**MODVEX PROPOSAL** — Export tests include canonical scene snapshots, adapter contract validation, parsed-output checks where lawful and available, visual golden tests, coordinate/unit invariants, deterministic filenames, and overwrite-policy tests.

**MODVEX PROPOSAL** — UI tests include command dispatch, tool state transitions, keyboard and pointer contracts, undo/redo, accessibility flows, selection/snap feedback, error presentation, and end-to-end save/export flows using a test-only filesystem boundary.

## Initial ADR register

| ADR | MODVEX PROPOSAL decision | Rejected or deferred alternative and reason |
|---|---|---|
| ADR-001 | Use a UI-free deterministic domain core with typed application commands. | Direct UI ownership of engineering state is rejected because it prevents reliable headless tests and makes calculation provenance unclear. |
| ADR-002 | Store canonical engineering geometry in millimetres with named display/export transforms. | Pixel-native or mixed-unit canonical geometry is rejected because its conversion boundaries cannot be audited consistently. |
| ADR-003 | Use stable UUIDs and explicit relationship validation. | Mutable positional or numeric-only references are rejected because they make migration and integrity diagnostics fragile. |
| ADR-004 | Build an original Rust geometry and parametric core after prototype validation. | Porting, linking, vendoring, translating, or copying research-source implementations is rejected by clean-room policy. |
| ADR-005 | Keep seam allowance as a derived engine with diagnostics and source-parameter mapping. | Persisting opaque, silently repaired cut geometry as the only source of truth is rejected because provenance is lost. |
| ADR-006 | Adopt a MODVEX-owned versioned canonical package and migration ledger. | Making any external legacy format canonical is rejected because product semantics and legal compatibility requirements are undecided. |
| ADR-007 | Permit isolated format adapters only after legal and product approval. | Unreviewed automatic compatibility with third-party formats is rejected because it may create legal, security, and data-loss risk. |
| ADR-008 | Prototype Tauri 2, React, TypeScript, SVG/Canvas, and SQLite behind interfaces. | Immediate production commitment to these technologies is rejected pending primary-source verification and proof-of-concept results. |
| ADR-009 | Defer Three.js and textile simulation. | Including 3D/simulation in the initial CAD core is rejected because it expands validation scope before 2D engineering contracts are proven. |
| ADR-010 | Use capability-limited platform services and a sandboxed formula evaluator. | Formulas or document content invoking arbitrary host services is rejected as an unbounded security risk. |
| ADR-011 | Require SBOM, provenance, license review, and approval per dependency. | Transitive adoption without recorded evidence is rejected because obligations and update ownership would be untraceable. |
| ADR-012 | Require independent fixtures and executable acceptance tests before parity claims. | Inferring parity from static research inspection or copied fixtures is rejected because neither demonstrates MODVEX behavior. |

## Validation and next decisions

**MODVEX PROPOSAL** — Before implementation, approve ADR-001 through ADR-004 with named owners and obtain primary-source verification for every technology retained after the prototype gate.

**MODVEX PROPOSAL** — Before persistence work, approve canonical package boundaries, SQLite’s exact role, backup/recovery policy, and personal-data handling.

**MODVEX PROPOSAL** — Before export work, select one target format, define its independent acceptance corpus, and document legal/format rights review.

**MODVEX PROPOSAL** — Before any compatibility work, complete the clean-room and legal process in `MODVEX_DEPENDENCY_AND_LICENSE_AUDIT.md` and obtain a dedicated product decision.
