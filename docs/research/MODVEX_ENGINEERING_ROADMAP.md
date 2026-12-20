# MODVEX Engineering Roadmap

## Status, scope, and evidence boundary

**MODVEX HYPOTHESIS/PROPOSAL** — This is a phased engineering plan for an original MODVEX fashion-CAD product. It authorizes no implementation, dependency adoption, format compatibility, release, or parity claim by itself.

**SOURCE FINDING** — The current research base is an extracted, non-Git Seamly2D snapshot. No Seamly2D runtime behavior, build, automated test, export, conversion, or GUI workflow was executed on the available host. The source references in this roadmap therefore identify research leads, not proven product requirements. See `EVIDENCE_INVENTORY.md` and the evidence policy in `MODVEX_FEATURE_PARITY_MATRIX.md`.

**MODVEX HYPOTHESIS/PROPOSAL** — Every future milestone must retain the following separations:

- third-party research evidence, independently written MODVEX requirements, MODVEX source, and test assets;
- source findings, observed behavior, and MODVEX proposals;
- canonical MODVEX documents and any future external-format adapters;
- product acceptance and a third-party parity claim.

**MODVEX HYPOTHESIS/PROPOSAL** — Priorities mean: **P0** blocks the first dependable 2D drafting release, **P1** follows its core contracts, **P2** is post-core capability, and **P3** requires a separate product decision. A phase may begin only after its stated predecessor gates pass.

## Roadmap at a glance

| Phase | Priority | Primary outcome | Depends on |
|---|---:|---|---|
| R0 — Evidence, clean-room, and decision baseline | P0 | Trusted research record and approved independent-derivation process | None |
| R1 — Architecture and technology proofs | P0 | Approved boundaries and evidence-backed technology decisions | R0 |
| R2 — Deterministic domain contracts | P0 | Independently specified geometry, parametric, document, and test contracts | R1 |
| R3 — Core-engine proof suite | P0 | Geometry and formula proof-of-concepts meet conformance gates | R2 |
| R4 — Drafting document vertical slice | P0 | Internally testable create/evaluate/save/reopen/undo workflow | R3 |
| R5 — Measurement profiles and grading | P1 | Transactional profiles, multisize grading, and rollback behavior | R4 |
| R6 — Pieces, seam allowances, and interaction | P1 | Manufacturability-aware pieces and accessible editing contracts | R4, R5 |
| R7 — Layout and selected export | P2 | Deterministic layout validation and one approved export adapter | R6, product/export ADR |
| R8 — Release hardening and initial release decision | P0 | Reproducible, privacy-safe, license-reviewed release candidate | R4–R7 for included scope |
| R9 — Deferred decisions | P3 | Explicit go/no-go decisions for compatibility, direct grading, 3D, and research tooling | R8 or separate approval |

## Phase plans and acceptance gates

### R0 — Evidence, clean-room, and decision baseline

**MODVEX HYPOTHESIS/PROPOSAL** — Establish an auditable research boundary before product engineering begins. Record which contributors accessed GPL-3.0 research material, require independent-derivation records for related work, and nominate decision owners for product, architecture, security, and license review.

**MODVEX HYPOTHESIS/PROPOSAL** — Acquire only authorized, pinned research checkouts in a location outside MODVEX implementation paths. For every acquisition, record remote URL, immutable commit, retrieval date, archive/check-out hash, relevant license artifacts, toolchain versions, commands, logs, and output hashes. Use a no-space research build location for any qmake validation.

**Acceptance gate R0-G1**

- Each research resource has either a pinned provenance record or a documented reason it remains snapshot-only.
- The clean-room policy, independent-derivation record template, and change-review checklist have named owners.
- No MODVEX implementation path, build input, package manifest, test fixture, or release artifact references a third-party research tree.
- The roadmap evidence ledger identifies all current unknowns as unknowns; no runtime behavior is relabeled as observed without a reproducible run.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Snapshot names are mistaken for upstream provenance. | Treat archive names as non-authoritative; require remote, immutable revision, and recorded hash. |
| GPL research material influences copied code or fixtures. | Enforce directory separation, contributor disclosure, independent requirements/tests, and clean-room review before merge. |
| Research build work changes source evidence. | Use copy-only/out-of-tree locations, preserve input hashes, and write artifacts outside third-party checkouts. |
| Qmake validation fails due to the current path or missing tools. | Provision a compatible toolchain in a no-space scratch location; record the failed precondition rather than forcing a build. |

**Proofs of concept / evidence actions**

- R0-POC-A: Reproduce one read-only Seamly2D test-project configuration in an authorized no-space environment, without modifying the checkout.
- R0-POC-B: Run one controlled geometry, formula, measurement, export, or UI workflow only after R0-POC-A establishes the toolchain; retain source input, output, screenshots where relevant, and exact commands.

### R1 — Architecture and technology proofs

**MODVEX HYPOTHESIS/PROPOSAL** — Turn the proposed module boundaries into approved, independently reasoned architecture decisions. Keep the engineering core UI-free, use typed command/query boundaries, retain canonical millimetre geometry, and isolate platform, rendering, persistence, and export adapters.

**MODVEX HYPOTHESIS/PROPOSAL** — Evaluate Tauri 2, Rust, React, TypeScript, SVG, Canvas, and SQLite only through dated primary-source reviews and bounded proofs. Three.js and textile simulation remain deferred. No evaluation result becomes a production adoption decision without an ADR, dependency record, security assessment, and license review.

**Acceptance gate R1-G1**

- ADR-001 through ADR-004 have approved owners, rationale, alternatives, and acceptance evidence; ADR-005 through ADR-012 have confirmed owners and planned decision dates.
- A technology evaluation record exists for every retained candidate, including version, source URL, access date, license evidence, security posture, proof result, and decision.
- The proposed command/query, error/diagnostic, model-to-view, persistence, and export boundaries have an independently reviewed contract.
- The selected initial product scope excludes direct grade rules, external-format interoperability, collaboration, 3D simulation, and plugins unless an explicit ADR changes it.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| UI state becomes the authority for engineering results. | Enforce a UI-free domain contract and test command execution without a renderer. |
| A technology is selected from reputation rather than evidence. | Require primary-source review plus a bounded proof with documented success and failure criteria. |
| Native or web dependencies broaden capability access. | Use least-privilege platform interfaces and perform component-specific security/license review. |
| SQLite package and recovery behavior are assumed. | Run a persistence-specific proof before committing canonical package design. |

**Proofs of concept**

- R1-POC-A: Demonstrate command dispatch to a mocked deterministic domain boundary and read-only projection rendering.
- R1-POC-B: Compare an SVG and Canvas rendering adapter against the same fixed projection, including orientation and hit-test requirements.
- R1-POC-C: Validate the selected document-package persistence option for atomic save/recovery, schema migration, and attachment path safety.

### R2 — Deterministic domain contracts

**MODVEX HYPOTHESIS/PROPOSAL** — Convert the geometry and parametric specifications into an independently authored requirement and test catalogue. Define canonical serialization, all error states, resource limits, tolerance profiles, UUID ordering, transaction semantics, and reproducibility reports before implementing feature workflows.

**MODVEX HYPOTHESIS/PROPOSAL** — Establish the document model for typed entities, stable relationships, measurements, grade selections, and immutable revisions. Define the test-only file boundary and generated fixture policy. Tests must be derived from MODVEX specifications, never copied third-party fixtures or schemas.

**Acceptance gate R2-G1**

- Geometry vectors GEO-001 through GEO-008 and parametric vectors PAR-001 through PAR-010 are approved as MODVEX requirements with expected results, tolerances, and diagnostic contracts.
- The document schema decision defines canonical input, derived-cache invalidation, migration ledger, future-version policy, and personal-measurement data boundaries.
- The command model commits a complete revision or leaves the prior valid revision unchanged.
- A test plan covers FP-01 through FP-07, FP-12, FP-20, FP-21, FP-23, FP-25, FP-26, and FP-27 before any initial-release claim.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Numerical choices drift between geometry, formulas, rendering, and export. | Give each layer named tolerances and transforms; prohibit display/output tolerances from becoming kernel predicates. |
| Formula errors corrupt an otherwise valid pattern. | Require immutable evaluation contexts, candidate transactions, cycle detection, and no partial commits. |
| Canonical format is tied to a third-party format. | Use MODVEX-owned schema/versioning and isolate any future compatibility adapter. |
| Formula evaluation becomes an execution surface. | Restrict grammar/functions/context and enforce documented token, depth, fuel, graph, and memory budgets. |

### R3 — Core-engine proof suite

**MODVEX HYPOTHESIS/PROPOSAL** — Build only bounded proofs for the original domain contracts after R2 approval. This phase demonstrates that the chosen core design can satisfy its own conformance specifications. It is not a claim of Seamly2D equivalence.

**Acceptance gate R3-G1**

- All GEO-001–GEO-008 and PAR-001–PAR-010 vectors pass on each proposed supported target.
- One hundred repeated evaluations produce byte-identical canonical reports for every deterministic proof vector.
- Geometry proof cases distinguish `None`, `One`, `Many`, `Coincident`, `Degenerate`, `InvalidInput`, and `NonConvergent` without placeholder geometry.
- Parametric proof cases reject invalid dimensions, non-finite results, unresolved names, cycles, and resource-limit excess without side effects or partial commits.
- Property, fuzz, and regression suites cover the stated geometry and evaluator boundary conditions, with failures retained as MODVEX-authored regression cases.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Solvers fail near tangencies, cusps, or degenerate inputs. | Use bounded algorithms, classification results, adversarial properties, and explicit non-convergence diagnostics. |
| Cross-platform arithmetic changes reports. | Pin supported targets, prohibit fast-math behavior for golden paths, and gate on byte-identical reports. |
| Proof fixtures accidentally derive from research files. | Author examples from the published MODVEX specifications and retain authorship/provenance records. |

**Proofs of concept**

- R3-POC-A: Analytic and interval/subdivision intersection classifier with stable candidate ordering.
- R3-POC-B: Typed Pratt-parser/evaluator with dependency SCC detection and a transactional grade-selection simulation.
- R3-POC-C: Canonical numeric/report serialization round trip across supported targets.

### R4 — Drafting document vertical slice

**MODVEX HYPOTHESIS/PROPOSAL** — Plan the first product-shaped slice around a small set of original entities and commands: create a document, create/edit typed points, segments, circular arcs, cubic Béziers, paths, and simple pieces; evaluate formulas; validate relationships; save/reopen; and undo/redo. Rendering and interaction remain adapters over a read-only projection.

**Acceptance gate R4-G1**

- A MODVEX-authored integration suite demonstrates create → evaluate → render projection → save → reopen → undo/redo for the approved entity set.
- Stable IDs, explicit relationship validation, expected-revision handling, and complete transaction rollback are exercised in integration tests.
- Canonical save/reopen has no semantic change, cache regeneration is deterministic, and unsupported future schema versions are rejected with a safe diagnostic.
- Keyboard, pointer, cancel, focus, and accessible semantic contracts exist for the implemented drafting tools.
- The dependency ledger, lockfiles, SBOM generation path, and test reports are reproducible for the slice.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| A vertical slice grows into every drafting tool. | Limit entity and command scope to the approved R4 contract; defer unapproved tools. |
| Undo conflicts with derived state or saving. | Record command/inverse or immutable snapshots and test saved-state plus parse-error rollback. |
| Renderer duplicates calculation logic. | Render only domain projections; keep all authoritative engineering calculations in the core. |
| Accessibility is added late. | Make interaction state machines and keyboard/focus contracts release inputs for every tool. |

### R5 — Measurement profiles and grading

**MODVEX HYPOTHESIS/PROPOSAL** — Add original measurement-profile management and grade selection after the document core is stable. Version 1 must keep individual and multisize profile semantics explicit, unit-safe, privacy-aware, and transactionally tied to dependent formulas and geometry.

**Acceptance gate R5-G1**

- Profile CRUD retains metadata, normalized identifiers, explicit known/custom classification, declared dimensions, provenance, and display-unit preferences.
- Tests cover duplicate normalized identifiers, forward references, cycles, invalid units, metadata preservation, and reopen equivalence.
- Multisize profiles pass base, boundary, off-base, permitted-value, out-of-range, linear, and grid-policy tests where those policies are approved.
- Grade selection updates measurements, formulas, and geometry as one transaction; failures preserve the previous valid revision.
- Personal measurement data is excluded from diagnostics and test artifacts by default.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Body data leaks into logs, screenshots, or shared fixtures. | Use synthetic data, redacted diagnostics, explicit profile access, and privacy review. |
| Grade behavior silently extrapolates or converts unsupported units. | Define permitted selections, dimensional policies, and explicit `GRADE_OUT_OF_RANGE` diagnostics. |
| Direct coordinate grade rules are conflated with measurement-driven grading. | Retain direct rules as FP-11/P3 pending a product specification. |

### R6 — Pieces, seam allowances, and interaction

**MODVEX HYPOTHESIS/PROPOSAL** — Add pattern-piece relationships, source-parameter anchors, and the original seam engine only after the geometry and grading gates prove stable. All manufacturing-invalid outcomes must be diagnosable and block dependent layout/export outputs.

**Acceptance gate R6-G1**

- Piece integrity tests cover main/internal paths, notches, labels, grainlines, anchors, dangling references, cycles, ownership conflicts, and regeneration impact.
- Seam tests cover convex, concave, dart, cusp, duplicate, collinear, loop, multi-width, and curve-heavy contours at named tolerance profiles.
- The seam engine returns no cut contour for unresolved topology and reports implicated source intervals; it does not silently repair or substitute geometry.
- Source `(edge UUID, arc-length fraction)` mappings survive seam generation and support repeatable notch/label/internal-path placement.
- Interaction end-to-end tests cover selection, snapping, edit/cancel, tool preview versus commit, keyboard-only use, focus order, and screen-reader semantics for approved tools.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Offsets alter source intent at acute or self-intersecting regions. | Validate topology first, use explicit join/miter policy, retain source mapping, and block ambiguous results. |
| Manual workflows hide invalid links until export. | Run relationship and manufacturability validation before save, layout, and export. |
| High-density rendering becomes the de facto model. | Keep model-space contours and interaction state canonical; cache only display tessellation. |

### R7 — Layout and selected export

**MODVEX HYPOTHESIS/PROPOSAL** — Do not start export breadth by copying a third-party format list. Select one user-valued target through a product ADR, define a lawful independent acceptance corpus, and ship only after it meets its own geometry, unit, and consumer-validation requirements. Manual placement and deterministic validation may precede automatic nesting.

**Acceptance gate R7-G1**

- The product ADR selects the first output format, target users, semantic scope, coordinate/orientation conventions, overwrite policy, consumer validation method, and legal/rights assessment.
- A canonical manufacturing scene is generated from a validated document revision and declares units, transforms, layers, annotations, flattening tolerance, and quantization.
- The approved adapter passes parser/schema checks where applicable, geometry/unit/orientation checks, visual goldens, deterministic artifact hashes, and an independent-consumer test.
- Layout validation detects oversized pieces, invalid grain/rotation/gap constraints, stale inputs, cancellation, and deterministic placement results.
- A headless export route uses the same validation/adapter contracts as the UI route and produces safe machine-readable diagnostics.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Export is treated as drawing rather than manufacturing data. | Use a format-neutral manufacturing scene and validate unit, orientation, layer, precision, and consumer interpretation. |
| Automatic nesting obscures nondeterminism or unrealistic expectations. | Begin with manual placement/deterministic checks; require an objective function and corpus before automation. |
| External format rights or requirements are unclear. | Block format adapter work until legal/product approval and lawful independent test inputs are recorded. |

### R8 — Release hardening and initial release decision

**MODVEX HYPOTHESIS/PROPOSAL** — A release candidate contains only the capabilities that passed their applicable gates. The initial release must describe supported workflows precisely and must not claim Seamly2D feature parity on the basis of research inspection.

**Release criteria R8-G1**

- Every shipped capability maps to a versioned requirement, design/ADR, independently authored automated tests, and a passing release report.
- Required conformance, integration, property/fuzz, migration, CLI, UI, accessibility, and export tests pass on every supported target.
- Builds are reproducible from locked inputs; an SBOM, dependency provenance, vulnerability review, notices, update owners, and required legal approvals are complete.
- Clean-room reviews and contributor disclosures are complete for research-adjacent work; no prohibited third-party material is in source, fixtures, packages, build paths, or release artifacts.
- Save/recovery, malformed-input/resource-limit, privacy/redaction, diagnostic, and least-privilege platform tests pass.
- Release notes state supported document schema, platform versions, data handling, known limitations, selected export scope, and non-claims. A parity claim remains prohibited unless separately supported by approved functional evidence.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Feature claims outrun executable evidence. | Block release wording until each claim links to passing, independently authored tests. |
| A transitive dependency or notice is missing. | Gate packaging on approved dependency records, SBOM, notices, and release review. |
| Recovery/security paths receive less testing than drafting. | Make malformed input, interrupted save, privacy, and capability-boundary tests release blockers. |

### R9 — Deferred decisions

**MODVEX HYPOTHESIS/PROPOSAL** — The following are intentionally outside the initial core. They require a new product decision, architecture impact review, legal/security review, independent acceptance contract, and dedicated roadmap revision before scope changes:

| Deferred area | Current rationale | Required decision evidence |
|---|---|---|
| Direct per-point/per-piece grade rules (FP-11) | Static research does not establish comparable source behavior; MODVEX requires product semantics. | Rule model, provenance, preview/delta contract, acceptance tests. |
| Seamly2D format interoperability (FP-24) | Canonical MODVEX format must remain independent; legal/rights and security scope are undecided. | Product approval, legal review, isolated adapter design, lawful fixtures, interoperability tests. |
| AAMA DXF (FP-17) and ASTM apparel-layout DXF (FP-18) | Market need and lawful specifications are not established; inspected ASTM path was unsupported. | Market decision, format rights, consumer corpus, adapter test plan. |
| Ghidra/REA use (FP-28) | Current static investigation did not require them. | Authorization, pinned provenance, tool/security/license evaluation, bounded research protocol. |
| Three.js, textile simulation, collaboration, plug-ins | They expand scope before 2D engineering contracts are proven. | Funded ADR, validation strategy, data rights/privacy assessment, proof results. |

## Cross-phase dependency rules

**MODVEX HYPOTHESIS/PROPOSAL** — R0 is a hard prerequisite for all implementation-facing work. R1 must approve the UI/core/persistence boundaries before R2 settles contracts. R3 proves the numerical and formula contracts that R4 consumes. R5 and R6 may share only the R4 document transaction mechanism; R6 cannot expose allowance output until grade-dependent pieces validate. R7 consumes only validated R6 manufacturing geometry. R8 includes only completed scope and never upgrades unverified source findings into parity claims.

**MODVEX HYPOTHESIS/PROPOSAL** — A failed gate returns work to the earliest responsible phase. For example: provenance gaps return to R0; an unsettled technology outcome returns to R1; unstable numeric results return to R2/R3; a missing export contract returns to R7 planning rather than adding format code.

## Milestone traceability ledger

**SOURCE FINDING** — The source references below identify the current local snapshot evidence. Each remains `@commit unavailable` unless R0 replaces it with pinned provenance. Dossier section references are concise pointers to the detailed evidence; they are not claims of runtime verification.

| Milestone | Priority | Parity-matrix IDs | Dossier sections (A/B/C map to `dossiers/DOSSIER_A.md`, `dossiers/DOSSIER_B.md`, and `dossiers/DOSSIER_C.md`) | Key source references / documented evidence | Verification evidence required |
|---|---:|---|---|---|---|
| R0-G1 evidence and clean-room baseline | P0 | FP-01, FP-25, FP-26, FP-27, FP-28 | A §§1, 6; B §6; C §§6–7 | `EVIDENCE_INVENTORY.md` repository/build limits; `LICENSE:1-3`; `Seamly2D.pro:3-16`; `src/test/test.pro:1-7` | Pinned provenance or recorded limitation; clean-room review record; no third-party build-path references. |
| R1-G1 architecture and technology decisions | P0 | FP-01, FP-02, FP-04, FP-23, FP-26, FP-27 | A §§1–2, 3, 5; C §§6–7 | `vabstractapplication.h:80-159`; `vpattern.h:60-222`; `def.cpp:220-262`; `abstract_converter.cpp:76-153`; Architecture Blueprint ADR-001–ADR-012 | Approved ADRs, primary-source technology evidence, bounded proof reports. |
| R2-G1 domain contract catalogue | P0 | FP-02–FP-07, FP-12, FP-20–FP-23, FP-25 | A §§2–5; B §§1–2, 6; C §§1–5 | `vcontainer.h:115-161`; `vgobject.cpp:313-579`; `qmuparserdef.h:69-154`; `measurements.h:72-168`; Geometry Spec §§2–8; Parametric Spec §§2–9 | Approved requirements/test catalogue, schema and transaction contract review. |
| R3-G1 geometry/parametric proofs | P0 | FP-03, FP-04, FP-06, FP-12, FP-25 | A §3; B §§1–2; C §§1, 5 | `vgobject.cpp:313-579`; `vabstractcurve.cpp:249-421`; `vabstractcubicbezier.cpp:102-806`; `calculator.cpp:74-165`; `vformula.cpp:258-309`; GEO-001–008; PAR-001–010 | Passing conformance, repeatability, property/fuzz, regression reports. |
| R4-G1 drafting document slice | P0 | FP-02–FP-06, FP-20–FP-23, FP-25 | A §§2–5; B §6; C §1 | `vpattern.cpp:121-143`; `vpatternconverter.cpp:84-427`; `mainwindow.cpp:808-1779,8528-8739`; `addpiece.cpp:72-116` | End-to-end create/evaluate/render/save/reopen/undo tests, accessibility contracts, reproducible build record. |
| R5-G1 profiles and grading | P1 | FP-07–FP-10, FP-23, FP-25 | A §5; C §§2–5 | `measurements.cpp:285-746,768-833`; `measurement_variable.cpp:110-264,237-257`; `mainwindow.cpp:5141-5215`; Parametric Spec §§5–6 | Profile, migration, grade-selection and rollback test reports; privacy review. |
| R6-G1 pieces, seams, interaction | P1 | FP-05, FP-13, FP-14, FP-20–FP-22 | A §4; B §§3–4, 6 | `vabstractpiece.cpp:207-1051`; `vpiece.cpp:173-335`; `vpiecepath.cpp:390-535`; `vpiecenode.h:63-137`; Geometry Spec §§5–6 | Integrity, manufacturability, source-anchor, interaction, and accessibility test reports. |
| R7-G1 layout and first export | P2 | FP-15–FP-19, FP-04, FP-13–FP-14 | B §§4–5; A §3 | `mainwindowsnogui.cpp:180-456,1656-1744`; `svg_generator.cpp:56-279`; `vcmdexport.cpp:131-600`; `vdxfengine.cpp:192-238` | Approved export ADR, independent corpus, consumer validation, deterministic artifact reports. |
| R8-G1 release candidate | P0 | All included FP IDs; FP-25–FP-27 mandatory | A §6; B §6; C §§6–7 | Feature Parity Matrix policy; Dependency and License Audit clean-room/dependency policies; Architecture Blueprint test strategy | Release checklist, SBOM/notices, dependency approvals, security/privacy reports, passing target matrix. |
| R9 deferred-scope decisions | P3 | FP-11, FP-17, FP-18, FP-24, FP-28 | A §5; B §5; C §§5, 7 | `mainwindow.cpp:180-456`; `vcmdexport.cpp:131-600`; `EVIDENCE_INVENTORY.md` research-tool inventory | New product/ADR/legal/security decision and isolated acceptance plan before work. |

## Evidence maintenance and reporting

**MODVEX HYPOTHESIS/PROPOSAL** — At each gate, update the evidence inventory with commands, exact inputs, tool versions, outputs, hashes, failures, and reviewer. Keep a result classified as **OBSERVED BEHAVIOR** only when a recorded reproducible execution supports it. Keep source inspection classified as **SOURCE FINDING**. Record new product decisions and future work as **MODVEX HYPOTHESIS/PROPOSAL**.

**MODVEX HYPOTHESIS/PROPOSAL** — The release manager must reject a milestone report that lacks traceability to a requirement, test outcome, and evidence record, or that describes a source-read capability as MODVEX feature parity.
