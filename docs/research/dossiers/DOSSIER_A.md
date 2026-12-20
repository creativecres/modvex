# Dossier A — Seamly2D Structure, Application, Persistence, and Tests

## Evidence boundary and citation convention

- **SOURCE FINDING** — This dossier records static inspection of the local Seamly2D archive extraction at `../_scratch/Seamly2D-develop/Seamly2D-develop`. The extraction has no `.git` directory; upstream remote, branch, tag, and commit hash are **unavailable (non-Git local snapshot)**. The archive SHA-256 is `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442`.
- **OBSERVED BEHAVIOR** — No Seamly2D executable, build, test, file conversion, export, or GUI session ran in this research pass.
- **SOURCE FINDING** — Every source path below is relative to that extraction root. A citation has the form ``path:line-range — symbol @commit unavailable (non-Git local snapshot)``. A qmake stanza or license heading is the cited artifact when no C++ symbol exists.

## 1. Repository structure

- **SOURCE FINDING** — `Seamly2D.pro:3-16 — root qmake `SUBDIRS`/`out.depends` stanza @commit unavailable (non-Git local snapshot)` rejects source or output paths containing spaces and declares `src` followed by `out`.
- **SOURCE FINDING** — `src/src.pro:1-16 — qmake `SUBDIRS` and dependency stanza @commit unavailable (non-Git local snapshot)` lists libraries, applications, and conditionally tests; `src/app/app.pro:1-10 — application `SUBDIRS` stanza @commit unavailable (non-Git local snapshot)` names `seamlyme` and `seamly2d`.
- **SOURCE FINDING** — `src/libs/libs.pro:1-18 — library `SUBDIRS` stanza @commit unavailable (non-Git local snapshot)` enumerates project-local library subprojects. This proves source topology, not a successfully resolved build graph.
- **SOURCE FINDING** — Inputs are qmake configuration and the source tree; declared outputs are qmake subprojects. The artifact does not prove resulting binary names, build success, or deployment contents.

## 2. Application architecture

- **SOURCE FINDING** — `src/libs/vmisc/vabstractapplication.h:80-159 — `VAbstractApplication` accessors and state members @commit unavailable (non-Git local snapshot)` declares current document, data container, graphics scene/view, pattern unit/type, file path, and undo-stack access.
- **SOURCE FINDING** — `src/app/seamly2d/xml/vpattern.h:60-174 — `VPattern` parsing, saving, and element-parser declarations @commit unavailable (non-Git local snapshot)` declares document parse/save operations plus parsers for draft blocks, pieces, points, lines, splines, arcs, paths, and operations.
- **SOURCE FINDING** — Inputs evidenced by these declarations are document XML, a container, scenes, and application state. Declared result surfaces include document state, graphics items/scenes, and save output. Ownership and runtime call ordering remain unverified.
- **SOURCE FINDING** — `src/libs/ifc/xml/vpatternconverter.cpp:241-311 — `VPatternConverter::fixGroupsOrder` @commit unavailable (non-Git local snapshot)` repairs missing or misordered `groups` and `images` elements in draft blocks. This is a source path for a compatibility repair, not proof that all affected files open successfully.

## 3. Coordinate systems

- **SOURCE FINDING** — `src/libs/vmisc/def.cpp:220-300 — `PrintDPI`, `ToPixel`, `FromPixel`, and `UnitConvertor` @commit unavailable (non-Git local snapshot)` defines a 96-DPI conversion path for millimetres, centimetres, inches, and pixels. Its default branch returns zero for an unrecognized unit.
- **SOURCE FINDING** — The cited conversion functions accept scalar values and units and return scalar conversions. They do not by themselves establish the global model origin, screen transform, print scaling, or the orientation of every exporter.
- **OBSERVED BEHAVIOR** — No display or export coordinate result was observed. Any asserted user-visible origin or physical output size needs a recorded runtime test.

## 4. Pattern entities and editing surfaces

- **SOURCE FINDING** — `src/app/seamly2d/xml/vpattern.h:131-174 — `VPattern::ParsePointElement`, `ParseLineElement`, `ParseSplineElement`, `ParseArcElement`, `ParseEllipticalArcElement`, `ParsePathElement`, and `ParseOperationElement` @commit unavailable (non-Git local snapshot)` supplies direct declaration evidence for several pattern-element categories.
- **SOURCE FINDING** — `src/libs/vpatterndb/vpiece.h:76-91 — `VPiece` declaration @commit unavailable (non-Git local snapshot)` and `src/libs/vpatterndb/vpiecepath.h:68-71 — `VPiecePath` declaration @commit unavailable (non-Git local snapshot)` are source leads for piece and path state. Their complete runtime semantics require focused reading and execution.
- **SOURCE FINDING** — `src/app/seamly2d/mainwindow.cpp:808-1779,8528-8739 — `MainWindow` tool/action handlers @commit unavailable (non-Git local snapshot)` is the cited editing-surface lead for selection and tool flows. Static inspection does not establish timing, accessibility, keyboard behavior, or cancel/undo behavior.

## 5. Persistence and project formats

- **SOURCE FINDING** — `src/app/seamly2d/xml/vpattern.h:72-83 — `VPattern::CreateEmptyFile`, `setXMLContent`, and `SaveDocument` declarations @commit unavailable (non-Git local snapshot)` supplies the document persistence entry points referenced by the functional blueprint.
- **SOURCE FINDING** — `src/libs/ifc/xml/vpatternconverter.cpp:241-427 — `VPatternConverter::fixGroupsOrder` and `VPatternConverter::getSchema` @commit unavailable (non-Git local snapshot)` evidences schema-version mapping and a repair path. It does not establish fixture coverage, migration completeness, backup behavior, or forward-version preservation.
- **SOURCE FINDING** — The functional blueprint’s `.val`/`.sm2d` extension and UI-save references remain source-read evidence only: `src/app/seamly2d/mainwindow.cpp:4307-4339,4496-4500,7902-7925 — `MainWindow` file workflow handlers @commit unavailable (non-Git local snapshot)`.

## 6. Automated testing

- **SOURCE FINDING** — `src/test/test.pro:1-7 — test aggregate `SUBDIRS` stanza @commit unavailable (non-Git local snapshot)` lists `ParserTest`, `Seamly2DTest`, `TranslationsTest`, and `CollectionTest`.
- **SOURCE FINDING** — `src/test/ParserTest/main.cpp:54-88 — ParserTest test-runner entry point @commit unavailable (non-Git local snapshot)`; `src/test/Seamly2DTest/Seamly2DTest.pro:8-68 — Seamly2DTest qmake target stanza @commit unavailable (non-Git local snapshot)`; and `src/test/CollectionTest/CollectionTest.pro:10-180 — CollectionTest qmake target stanza @commit unavailable (non-Git local snapshot)` are static evidence of test surfaces.
- **OBSERVED BEHAVIOR** — No test target executed because the available host lacked qmake and a C/C++ toolchain, and the current source location contains a space that the root qmake project rejects.

## MODVEX research use

- **MODVEX HYPOTHESIS/PROPOSAL** — Use these paths only as traceable research leads. Independently define MODVEX document, UI, persistence, and test contracts; do not copy source, schemas, comments, fixtures, or implementation details from the snapshot.
