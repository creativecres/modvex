# Dossier C — Seamly2D Parametrics, Measurements, Dependencies, and Licenses

## Evidence boundary and citation convention

- **SOURCE FINDING** — This dossier records static inspection of the local Seamly2D extraction at `../_scratch/Seamly2D-develop/Seamly2D-develop`. Its archive SHA-256 is `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442`.
- **SOURCE FINDING** — The extraction contains no `.git` directory. All source citations therefore have commit status **unavailable (non-Git local snapshot)**. Paths are relative to the extraction root and identify a symbol or named artifact and line range.
- **OBSERVED BEHAVIOR** — No parser, profile document, grade selection, command-line export, build, or test was run.

## 1. Parametric formulas

- **SOURCE FINDING** — `src/libs/qmuparser/qmuparserdef.h:69-154 — `qmu::ECmdCode` and `qmu::ETypeCode` @commit unavailable (non-Git local snapshot)` declares parser command codes for arithmetic, comparison, logical, assignment, ternary, argument-separator, variable, and value categories.
- **SOURCE FINDING** — `src/libs/vpatterndb/calculator.cpp:74-165 — `Calculator::EvalFormula` and `Calculator::InitVariables` @commit unavailable (non-Git local snapshot)` evaluates once, extracts tokens, adds referenced variables from a container, and throws an unassignable-token parser error when a token is neither a container variable nor a recognized built-in function.
- **SOURCE FINDING** — `src/libs/vpatterndb/vformula.cpp:258-309 — `VFormula::Eval` @commit unavailable (non-Git local snapshot)` marks empty or non-finite results as errors and assigns numeric zero in its inspected error branches. This is an implementation observation, not a specification for MODVEX or proof of all parser behavior.
- **OBSERVED BEHAVIOR** — Grammar acceptance, localization, dependency order, token handling, unit postfix semantics, and numeric equivalence remain unverified without a runnable test record.

## 2. Measurement management and individual files

- **SOURCE FINDING** — `src/libs/vformat/measurements.h:72-168 — `MeasurementDoc` declaration @commit unavailable (non-Git local snapshot)` declares measurement-document operations and metadata accessors.
- **SOURCE FINDING** — `src/libs/vformat/measurements.cpp:285-363 — `MeasurementDoc::readMeasurements` @commit unavailable (non-Git local snapshot)` reads measurement DOM rows, conditionally constructs multisize rows from base/size/height values, otherwise evaluates a value formula, converts values to the pattern unit, and adds variables to containers.
- **SOURCE FINDING** — `src/libs/vformat/measurements.cpp:768-833 — `MeasurementDoc` individual-document serialization/read surface @commit unavailable (non-Git local snapshot)` and `src/libs/ifc/xml/individual_size_converter.cpp:80-141 — `IndividualSizeConverter` conversion surface @commit unavailable (non-Git local snapshot)` are the cited individual-measurement format leads.
- **SOURCE FINDING** — `src/libs/ifc/schema.qrc:59 — individual-size schema resource entry @commit unavailable (non-Git local snapshot)` is static schema-resource evidence. Unsupported versions, malformed inputs, duplicate-name handling, and round-trip behavior need runtime tests.

## 3. Multisize measurement tables and grading

- **SOURCE FINDING** — `src/libs/vpatterndb/variables/measurement_variable.cpp:110-264 — `MeasurementVariable::WholeListHeights`, `WholeListSizes`, and `CalcValue` @commit unavailable (non-Git local snapshot)` supplies direct source evidence for whole size/height lists and a base-plus-size/height-increment calculation.
- **SOURCE FINDING** — In the inspected `MeasurementVariable::CalcValue`, inch gradation emits a warning and returns zero; it defines size and height increments by converting 2 cm and 6 cm, then adds independent terms to the base. This does not establish expected user-visible grading behavior.
- **SOURCE FINDING** — `src/libs/vformat/measurements.cpp:315-346 — `MeasurementDoc::readMeasurements` multisize branch @commit unavailable (non-Git local snapshot)` and `src/app/seamly2d/mainwindow.cpp:5141-5215 — `MainWindow` grade-selection handlers @commit unavailable (non-Git local snapshot)` are cited source leads for table loading and grade-triggered document updates.
- **OBSERVED BEHAVIOR** — No selected size/height was applied to a pattern. Atomicity, rollback, extrapolation, and direct coordinate grade-rule storage are unavailable as runtime evidence.

## 4. Build and dependency evidence

- **SOURCE FINDING** — `Seamly2D.pro:3-16 — root qmake `SUBDIRS` stanza @commit unavailable (non-Git local snapshot)`; `common.pri:1-69,95-112 — build/deployment configuration @commit unavailable (non-Git local snapshot)`; and `src/libs/libs.pro:1-18 — library `SUBDIRS` stanza @commit unavailable (non-Git local snapshot)` are the source basis for qmake/C++14, project-local libraries, and named deployment references.
- **SOURCE FINDING** — `src/app/seamly2d/seamly2d.pro:8-98 — Seamly2D application project configuration @commit unavailable (non-Git local snapshot)` and `src/app/seamlyme/seamlyme.pro:9-10 — SeamlyMe Qt module stanza @commit unavailable (non-Git local snapshot)` are static evidence of named Qt modules and application build surfaces.
- **OBSERVED BEHAVIOR** — No dependency was installed or resolved and no target was built. Exact resolved versions, transitive graph, binary contents, and runtime use are unavailable.

## 5. License evidence and research-tool inventory

- **SOURCE FINDING** — `LICENSE:1-3 — Seamly2D root license heading @commit unavailable (non-Git local snapshot)` identifies GNU General Public License version 3 text. `src/libs/vdxf/libdxfrw/COPYING:1-3 — libdxfrw license heading @commit unavailable (non-Git local snapshot)` identifies GNU General Public License version 2 text. `src/libs/vpropertyexplorer/LICENSE.txt:1-3 — vpropertyexplorer license heading @commit unavailable (non-Git local snapshot)` identifies GNU Lesser General Public License version 3 text. `src/libs/xerces-c/LICENSE:1-3 — Xerces-C license heading @commit unavailable (non-Git local snapshot)` identifies Apache License version 2.0 text.
- **SOURCE FINDING** — `src/libs/qmuparser/LICENSE_BSD.txt:1-25 — qmuparser license artifact @commit unavailable (non-Git local snapshot)` and `src/libs/fervor/LICENSE:1-9 — fervor license artifact @commit unavailable (non-Git local snapshot)` were located, but this pass does not make a complete term or SPDX conclusion for either artifact.
- **SOURCE FINDING** — Ghidra and REA evidence is limited to snapshot artifacts catalogued in `../EVIDENCE_INVENTORY.md` and `../source_dependency_inventory.json`; no Git provenance or executed research-tool workflow exists. The local paths and archive hashes are recorded in the evidence inventory.
- **MODVEX HYPOTHESIS/PROPOSAL** — This dossier is not legal advice. Any use of a third-party component requires a separate complete license/provenance review and explicit product decision.

## MODVEX research use

- **MODVEX HYPOTHESIS/PROPOSAL** — Use source findings only to formulate independently authored requirements and tests. Do not copy parser grammar, measurement schemas, formula semantics, code, fixtures, or license conclusions into MODVEX implementation decisions.
