# Dossier B — Seamly2D Geometry, Pieces, Export, and Interaction

## Evidence boundary and citation convention

- **SOURCE FINDING** — This dossier records static inspection of the local Seamly2D extraction at `../_scratch/Seamly2D-develop/Seamly2D-develop`, whose archive SHA-256 is `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442`.
- **SOURCE FINDING** — The extracted snapshot has no `.git` directory. Each cited source revision is **unavailable (non-Git local snapshot)**. Paths are relative to the extraction root, and citations name the inspected symbol or artifact plus its line range.
- **OBSERVED BEHAVIOR** — No geometry, allowance, layout, export, CLI, or GUI interaction was executed.

## 1. Geometric construction

- **SOURCE FINDING** — `src/libs/vgeometry/vgobject.cpp:313-579 — `VGObject::LineIntersectRect`, `VGObject::IntersectionCircles`, and `VGObject::LineIntersectCircle` @commit unavailable (non-Git local snapshot)` implements rectangle/line and circle intersection helpers.
- **SOURCE FINDING** — The inspected `VGObject::IntersectionCircles` classifies equal circles with return value `3` and returns zero, one, or two points in other branches. `VGObject::LineIntersectCircle` returns zero for a zero-length line. These are code-path observations; their numerical correctness and callers’ behavior are unverified.
- **SOURCE FINDING** — `src/libs/vtools/tools/drawTools/vtoolline.cpp:140-210 — `VToolLine` construction/update path @commit unavailable (non-Git local snapshot)` and `src/libs/vtools/tools/drawTools/toolpoint/toolsinglepoint/vtoolpointofintersectioncurves.cpp:129-313 — `VToolPointOfIntersectionCurves` construction path @commit unavailable (non-Git local snapshot)` are further construction-tool leads.

## 2. Curves and Bézier geometry

- **SOURCE FINDING** — `src/libs/vgeometry/vabstractcurve.cpp:249-421 — `VAbstractCurve` length/point-segment helpers @commit unavailable (non-Git local snapshot)`; `src/libs/vgeometry/vabstractcubicbezier.cpp:102-806 — `VAbstractCubicBezier` sampling, length, cutting, and handle routines @commit unavailable (non-Git local snapshot)`; and `src/libs/vgeometry/vabstractcubicbezierpath.cpp:198-256 — `VAbstractCubicBezierPath` path routines @commit unavailable (non-Git local snapshot)` are the cited curve implementation surfaces.
- **SOURCE FINDING** — Inputs evidenced in this area are control/endpoint positions, curve parameters, and paths. Output surfaces include points, sampled geometry, lengths, and cuts. Static evidence does not establish display tolerance, numerical accuracy, tangent classification, or user-visible behavior.
- **SOURCE FINDING** — The functional blueprint’s stated recursion and minimum-cut edge cases are source-read leads requiring a future focused runtime suite; they are not observed behavior.

## 3. Seam allowance

- **SOURCE FINDING** — `src/libs/vlayout/vabstractpiece.cpp:207-1051 — `VAbstractPiece::Equidistant`, `CorrectEquidistantPoints`, and `CheckLoops` @commit unavailable (non-Git local snapshot)` is the inspected allowance-offset/cleanup surface.
- **SOURCE FINDING** — At `VAbstractPiece::Equidistant`, negative width returns an empty point vector and fewer than three corrected points returns an empty point vector; it closes an open point list before offsetting and invokes loop checking. This establishes local code paths, not manufacturing validity.
- **SOURCE FINDING** — `src/libs/vpatterndb/vpiece.cpp:173-335 — `VPiece` allowance-related methods @commit unavailable (non-Git local snapshot)` and `src/libs/vpatterndb/vpiecepath.cpp:390-535,1016-1112 — `VPiecePath` allowance/path methods @commit unavailable (non-Git local snapshot)` are related source references for piece-owned allowance state.
- **OBSERVED BEHAVIOR** — No generated contour was inspected. Acute corners, concavity, darts, self-intersections, loop removal, notch mapping, and artifact quality all require separate tests.

## 4. Pattern-piece relationships and layout

- **SOURCE FINDING** — `src/libs/vpatterndb/vpiecenode.h:63-137 — `VPieceNode` declaration @commit unavailable (non-Git local snapshot)` and `src/libs/vpatterndb/vpiecepath.cpp:390-535 — `VPiecePath` relation/path methods @commit unavailable (non-Git local snapshot)` are direct sources for main/internal path node relationships.
- **SOURCE FINDING** — `src/app/seamly2d/xml/vpattern.cpp:818-944 — `VPattern` piece parsing path @commit unavailable (non-Git local snapshot)` is a persistence-to-piece relationship lead. It does not establish automatic repair or rendering of bad references.
- **SOURCE FINDING** — `src/app/seamly2d/mainwindowsnogui.cpp:180-250 — `MainWindowsNoGUI::LayoutSettings` @commit unavailable (non-Git local snapshot)` sets pieces on a `VLayoutGenerator`, invokes generation, handles no-error, stopped, preparation-error, and empty-paper states, and turns an oversized-piece condition into a console error in `ErrorConsoleMode`.
- **OBSERVED BEHAVIOR** — The source does not prove placement quality, optimality, completion timing, cancellation responsiveness, or output-paper correctness.

## 5. Export mechanisms

- **SOURCE FINDING** — `src/libs/vmisc/def.h:119-160 — export-format enumeration artifact @commit unavailable (non-Git local snapshot)` is the cited format-list lead.
- **SOURCE FINDING** — `src/app/seamly2d/core/vcmdexport.cpp:131-600 — `VCmdExport` command-line option construction/validation surface @commit unavailable (non-Git local snapshot)` exposes options for basename, destination, measurement file, output format, DXF binary mode, text-as-path, detail-only export, and grading selections.
- **SOURCE FINDING** — `src/app/seamly2d/mainwindowsnogui.cpp:180-456,1656-1744 — `MainWindowsNoGUI::LayoutSettings` and export path @commit unavailable (non-Git local snapshot)` and `src/libs/vformat/svg_generator.cpp:56-279 — `SvgGenerator::mergeSvgDoms` and SVG cleanup/writing surface @commit unavailable (non-Git local snapshot)` are implementation references for layout/export dispatch and SVG handling.
- **SOURCE FINDING** — These paths evidence supported code surfaces, not valid SVG, PDF, raster, OBJ, PS/EPS, flat DXF, AAMA DXF, or ASTM DXF artifacts. The inspected source marks some ASTM apparel-layout branches unsupported; exact interoperability needs future, lawful consumer tests.

## 6. User interaction and editing

- **SOURCE FINDING** — `src/app/seamly2d/mainwindow.cpp:808-1779,8528-8739 — `MainWindow` action/tool handlers @commit unavailable (non-Git local snapshot)` is the primary static source surface for selection, dialogs, pointer tool flows, and creation/update actions.
- **SOURCE FINDING** — `src/libs/vtools/tools/drawTools/drawtools.h:60-86 — draw-tool type declarations @commit unavailable (non-Git local snapshot)` and `src/libs/vtools/tools/piece/addpiece.cpp:72-116 — `AddPiece` undo-command path @commit unavailable (non-Git local snapshot)` are focused interaction/undo leads.
- **SOURCE FINDING** — `src/app/seamly2d/xml/vpattern.cpp:480-488,558-566,647-653 — `VPattern` tool parsing paths @commit unavailable (non-Git local snapshot)` supplies a persistence boundary for some tool records.
- **OBSERVED BEHAVIOR** — Accessibility, keyboard coverage, pointer-device behavior, modal sequencing, cancellation, undo/redo interaction, and screen-reader semantics were not executed and remain unavailable.

## MODVEX research use

- **MODVEX HYPOTHESIS/PROPOSAL** — MODVEX should independently specify its geometry classifications, piece integrity model, seam diagnostics, export contracts, and interaction state machine. No cited algorithm, data representation, fixture, or source text is authorized for reuse.
