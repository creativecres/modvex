# MODVEX Research Documentation Audit Notes

## Audit scope and result

- **SOURCE FINDING** — Audit date: 2026-11-14. `review/verdict.json` and `review/review.md` did not exist at audit start, so this was a first-iteration self-audit.
- **SOURCE FINDING** — The eight required research documents exist and are non-empty: the seven mandatory blueprints/audit/roadmap documents plus `EVIDENCE_INVENTORY.md`.
- **SOURCE FINDING** — The functional blueprint covers all 18 required subjects. For each subject it records functional behavior, technical implementation, dependencies, inputs/outputs, edge cases, source references, verification status, and an independent MODVEX proposal. The feature parity matrix contains no parity claim and labels all MODVEX scope entries as proposals.
- **SOURCE FINDING** — The architecture, geometry, parametric, dependency/license, and roadmap documents retain their stated classification boundaries. No audit edit changes a user-visible product behavior, implementation scope, dependency decision, or format-compatibility decision.

## Finding repaired: missing dossier evidence targets

- **SOURCE FINDING** — Core documents and the research index referenced Dossiers A–C, but the cited files were absent. This left citation chains incomplete.
- **SOURCE FINDING** — Added `dossiers/DOSSIER_A.md`, `dossiers/DOSSIER_B.md`, and `dossiers/DOSSIER_C.md`. Each dossier states the non-Git provenance limitation, citation convention, relative source root, exact path, line range, inspected symbol/artifact, and unavailable-commit status.
- **SOURCE FINDING** — Updated references in the functional blueprint, feature-parity matrix, geometry specification, parametric specification, dependency/license audit, and roadmap to use the restored dossier paths or explicitly map the roadmap A/B/C shorthand to them.
- **SOURCE FINDING** — Corrected the root-project filename typo `seamly2d.pro` to `Seamly2D.pro` in the functional blueprint.

## Required evidence status

- **SOURCE FINDING** — The Seamly2D, Ghidra, and REA research materials are extracted snapshots rather than Git worktrees. The local archive SHA-256 values remain the only available local identifiers. Remote URL, branch, tag, and commit hash are **unavailable (non-Git local snapshot)**.
- **OBSERVED BEHAVIOR** — No Seamly2D build, executable, automated test, conversion, export, or GUI workflow was run in this audit. Documentation continues to distinguish source inspection from runtime evidence.
- **SOURCE FINDING** — The license audit does not infer unverified license terms or component obligations. It records observed license headings/artifacts and requires separate legal review.
- **MODVEX HYPOTHESIS/PROPOSAL** — Parity must remain unclaimed until authorized, reproducible Seamly2D functional evidence and independently authored MODVEX tests support a scoped assertion.

## Spot checks of source citations

All checks used read-only file inspection under `docs/research/_scratch/Seamly2D-develop/Seamly2D-develop`.

| # | Citation checked | Result |
|---:|---|---|
| 1 | `Seamly2D.pro:3-16 — root qmake `SUBDIRS`/`out.depends` stanza` | Present. The inspected stanza rejects paths with spaces and lists `src` and `out`. |
| 2 | `src/libs/vmisc/def.cpp:220-300 — `PrintDPI`, `ToPixel`, `FromPixel`, `UnitConvertor`` | Present. The inspected definitions use 96 DPI and enumerate mm/cm/inch/pixel conversions. |
| 3 | `src/libs/vgeometry/vgobject.cpp:313-579 — `VGObject::IntersectionCircles`, `VGObject::LineIntersectCircle`` | Present. The inspected functions include equal-circle and zero-length-line branches. |
| 4 | `src/libs/vpatterndb/calculator.cpp:74-165 — `Calculator::EvalFormula`, `Calculator::InitVariables`` | Present. The inspected functions perform token-based variable resolution and an unassignable-token error path. |
| 5 | `src/libs/vpatterndb/vformula.cpp:258-309 — `VFormula::Eval`` | Present. The inspected error branches mark formula errors and assign zero. |
| 6 | `src/libs/vformat/measurements.cpp:285-363 — `MeasurementDoc::readMeasurements`` | Present. The inspected branch handles multisize values and formula-backed individual values. |
| 7 | `src/libs/vpatterndb/variables/measurement_variable.cpp:110-264 — `MeasurementVariable::WholeListHeights`, `WholeListSizes`, `CalcValue`` | Present. The inspected code contains the list/rule surfaces and inch warning/zero path. |
| 8 | `src/libs/vlayout/vabstractpiece.cpp:207-1051 — `VAbstractPiece::Equidistant`, `CheckLoops`` | Present. The inspected function rejects negative width and insufficient corrected points before loop checking. |
| 9 | `src/app/seamly2d/xml/vpattern.h:60-174 — `VPattern` parse/save and element parser declarations` | Present. The class declares document, piece, primitive, path, and operation parsing surfaces. |
| 10 | `src/app/seamly2d/mainwindowsnogui.cpp:180-250 — `MainWindowsNoGUI::LayoutSettings`` | Present. The inspected method configures a layout generator and handles named layout states. |
| 11 | `src/test/test.pro:1-7 — test aggregate `SUBDIRS` stanza` | Present. The project lists the four cited test subprojects. |
| 12 | `LICENSE:1-3 — Seamly2D root license heading` | Present. The artifact heading identifies GNU General Public License version 3 text. |

## Third-party snapshot integrity check

- **SOURCE FINDING** — Read-only `git -C <snapshot> status --short` was run for Seamly2D, Ghidra, and REA extraction roots. Each returned `fatal: not a git repository`, which corroborates the documented absence of `.git` metadata. Because no worktrees exist, Git cannot report a clean/dirty index; no write operation was performed on any third-party extraction.
- **SOURCE FINDING** — This audit created and edited only files below `MODVEX/docs/research`, including the new MODVEX-authored dossiers and this audit record. It did not modify third-party source snapshots, archives, or implementation files.

## Validation performed

- **SOURCE FINDING** — Verified required documents are present and non-empty.
- **SOURCE FINDING** — Verified the 18 required functional-blueprint capability headings are present.
- **SOURCE FINDING** — Verified the dossier citation targets now exist and the core documentation no longer contains the stale bare `DOSSIER_A.md`, `DOSSIER_B.md`, or `DOSSIER_C.md` references.
- **SOURCE FINDING** — Documentation-only task: no application build or automated test applies. No implementation or Git commit was created, per task scope.
