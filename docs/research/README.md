# MODVEX Research Documentation Index

## Purpose and evidence boundary

**SOURCE FINDING** — The Seamly2D, Ghidra, and REA materials currently available in this workspace are extracted source snapshots, not local Git worktrees. The current record has no verified upstream remote, commit, branch, or tag for any of them. See `EVIDENCE_INVENTORY.md`.

**OBSERVED BEHAVIOR** — No Seamly2D build, executable, automated test, export, measurement conversion, or GUI workflow ran during the initial research pass. Current Seamly2D capability statements are source-read findings unless a future evidence record explicitly identifies a reproducible run.

**MODVEX HYPOTHESIS/PROPOSAL** — MODVEX is independently engineered. The research documents do not authorize copying, linking, translating, vendoring, or treating third-party formats or source as MODVEX canonical design. Use the clean-room policy in `MODVEX_DEPENDENCY_AND_LICENSE_AUDIT.md` and the phase gates in `MODVEX_ENGINEERING_ROADMAP.md` before engineering work.

## Reading order

1. Start with the evidence inventory and license audit to understand provenance and legal boundaries.
2. Read Dossiers A–C for source-scoped research detail.
3. Use the functional blueprint and parity matrix to identify scope, evidence strength, and missing verification.
4. Read the architecture, geometry, and parametric specifications for proposed independent MODVEX design contracts.
5. Use the engineering roadmap to sequence decisions, proofs, acceptance gates, and release criteria.

## Core research documents

| Document | Classification and purpose | Primary use |
|---|---|---|
| [EVIDENCE_INVENTORY.md](EVIDENCE_INVENTORY.md) | **SOURCE FINDING** inventory of local snapshots, hashes, repository status, build/test constraints, and graph reconnaissance. | Establish what evidence exists and what remains unavailable. |
| [MODVEX_FUNCTIONAL_BLUEPRINT.md](MODVEX_FUNCTIONAL_BLUEPRINT.md) | Source-grounded functional research plus **MODVEX HYPOTHESIS/PROPOSAL** workflows. | Trace each researched capability to behavior, inputs/outputs, edge cases, references, verification status, and independent direction. |
| [MODVEX_FEATURE_PARITY_MATRIX.md](MODVEX_FEATURE_PARITY_MATRIX.md) | Capability matrix with evidence strength, verification status, proposed MODVEX scope, priority, and test needs. | Prioritize capabilities without claiming parity. |
| [MODVEX_ARCHITECTURE_BLUEPRINT.md](MODVEX_ARCHITECTURE_BLUEPRINT.md) | **MODVEX HYPOTHESIS/PROPOSAL** for independent architecture, module boundaries, data ownership, ADRs, technology evaluation, and tests. | Review or approve architecture before implementation. |
| [MODVEX_GEOMETRY_SPECIFICATION.md](MODVEX_GEOMETRY_SPECIFICATION.md) | **MODVEX HYPOTHESIS/PROPOSAL** normative geometry-kernel contract. | Define units, deterministic operations, topology, seam allowance, serialization, and GEO conformance vectors. |
| [MODVEX_PARAMETRIC_ENGINE_SPECIFICATION.md](MODVEX_PARAMETRIC_ENGINE_SPECIFICATION.md) | **MODVEX HYPOTHESIS/PROPOSAL** deterministic formula, dependency, measurement, and grading contract. | Define grammar, dimensions, diagnostics, resource limits, and PAR conformance vectors. |
| [MODVEX_DEPENDENCY_AND_LICENSE_AUDIT.md](MODVEX_DEPENDENCY_AND_LICENSE_AUDIT.md) | **SOURCE FINDING** license/build inventory and **MODVEX HYPOTHESIS/PROPOSAL** clean-room/dependency policy. Not legal advice. | Gate dependency selection, provenance, notices, and legal review. |
| [MODVEX_ENGINEERING_ROADMAP.md](MODVEX_ENGINEERING_ROADMAP.md) | **MODVEX HYPOTHESIS/PROPOSAL** phased execution plan. | Plan milestones, proof-of-concepts, gates, risks, release criteria, and evidence traceability. |

## Research dossiers

| Document | Focus | Related core documents |
|---|---|---|
| [dossiers/DOSSIER_A.md](dossiers/DOSSIER_A.md) | Seamly2D repository structure, application architecture, coordinate systems, entities, persistence, and tests. | Functional Blueprint §§1–5, 15–17; Feature Parity FP-01, FP-02, FP-04, FP-05, FP-20, FP-21, FP-23, FP-25. |
| [dossiers/DOSSIER_B.md](dossiers/DOSSIER_B.md) | Seamly2D geometry, curves, seam allowances, piece relationships, layout/export, and interaction. | Functional Blueprint §§3, 11–15; Feature Parity FP-03, FP-12–FP-22. |
| [dossiers/DOSSIER_C.md](dossiers/DOSSIER_C.md) | Seamly2D parametrics, measurements, grading, dependency evidence, licenses, Ghidra, and REA. | Functional Blueprint §§6–10, 17–18; Feature Parity FP-06–FP-11, FP-25–FP-28. |

## Structured inventory and graph-reconnaissance records

| Artifact | Classification and purpose | Notes |
|---|---|---|
| [source_dependency_inventory.json](source_dependency_inventory.json) | **SOURCE FINDING** machine-readable record of the initial archive and dependency inventory. | Use with the evidence inventory; it does not establish upstream provenance or complete license compliance. |
| [graphify/Seamly2D/GRAPH_RECON_REPORT.md](graphify/Seamly2D/GRAPH_RECON_REPORT.md) | **SOURCE FINDING** graph-reconnaissance record. | Documents why no full graph extraction was generated for the large snapshot corpus. |
| [graphify/Ghidra/GRAPH_RECON_REPORT.md](graphify/Ghidra/GRAPH_RECON_REPORT.md) | **SOURCE FINDING** graph-reconnaissance record. | Records the bounded graph analysis decision for Ghidra. |
| [graphify/REA/GRAPH_RECON_REPORT.md](graphify/REA/GRAPH_RECON_REPORT.md) | **SOURCE FINDING** graph-reconnaissance record. | Records the bounded graph analysis decision for REA. |

## Classification rules

- **OBSERVED BEHAVIOR**: A reproducible runtime execution supports the statement. The initial pass has no Seamly2D runtime observations.
- **SOURCE FINDING**: A statement is supported by cited local source-snapshot or artifact inspection. It is not a claim that the capability ran or worked.
- **MODVEX HYPOTHESIS/PROPOSAL**: An independently proposed MODVEX requirement, design, test, workflow, or roadmap item. It is not implemented or verified merely because it is documented.

## Maintenance rules

**MODVEX HYPOTHESIS/PROPOSAL** — When adding evidence, retain the three classifications above. Record inputs, commands, tool versions, environment, outputs, hashes, and failures for runtime verification. Update citations to immutable revisions when pinned research checkouts become available.

**MODVEX HYPOTHESIS/PROPOSAL** — Before adopting a dependency, beginning external-format compatibility, or making a release/parity claim, complete the applicable decision, legal, clean-room, security, and test gates in the roadmap and license audit.
