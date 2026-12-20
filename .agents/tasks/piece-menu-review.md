# Piece context menu, stitch, grainline, labels, and notches

The browser preview keeps schema 1 and the existing piece properties, and adds stitch visibility, layout and flip flags, a grainline, pattern and piece labels, and notches. Right-click on the quarter-front fill opens a Spanish menu whose commands call the preview session or move focus. A missing key on an old piece becomes the preview default. A present key of the wrong type is still malformed JSON. MODVEX has no `.git` directory, so this pass read the files named in `.agents/tasks/piece-menu-plan.md` and `.agents/tasks/piece-menu-verification.md` rather than a branch diff. That log is present and was not re-run: `npm test` (4 files, 48 passed, exit 0) and `npm run build` (`tsc -b && vite build`, exit 0).

Watch for: none of the reject conditions are present. Every menu command changes the document or moves focus (confirmed). Grainline, both labels, and notches are drawn from piece data, and the stitch, seam, grainline, and label flags gate their marks (confirmed). Old JSON without the new keys opens with the defaults, and `previewSave` writes the keys (confirmed). A second notch on the same point is not appended, and delete drops that piece's segments and curves while leaving construction points (confirmed). Rust, `src-tauri`, and `crates` are dated 15–16 Nov; the logo SVGs are dated 17 Nov 13:41, before this slice; `src/` has no Seamly2D, Ghidra, or rea copy (confirmed). Name, letter, quantity, visibility, lock, seam, and `show_seam` still update through `previewUpdatePiece`, and a locked point still refuses `previewMove` (confirmed).

**Verdict**: APPROVED

## High-level view

`Piece` carries the new fields as optional members, the same way it already carries `letter` and `show_seam`. `pieceDefaults` is the single source: stitch, layout, grainline, and both labels on; flip off; `grainline` null; `notches` empty. `parsePiece` uses that only when the key is absent. `savePiece` always emits the keys after the seam keys. The sample overrides `grainline` to the vertical center `{ x1: 99, y1: 40, x2: 99, y2: 360 }`. Schema stays 1. The Rust piece is still `id` and `name`.

The canvas paints one group per piece, in array order, and skips `visible === false`. Only `SAMPLE_IDS.piece` builds `quarterFrontOutline`. That loop is a fill-only `.sheet` (the right-click target) and, unless `show_stitch === false`, a `.stitch` stroke. Hiding the stitch also drops that piece's `.segment` and `.curve` strokes and leaves `.control`, `.handle`, and the fill. The dashed seam stays gated only by `show_seam`. A non-null `grainline` with `show_grainline !== false` is a line plus a triangle at `(x2, y2)`. Labels use the outline bounds, or the piece's own construction points when there is no loop. Notches are ticks through the referenced point.

The menu is browser-only. `isTauri()` returns before the menu state is set, and the desktop piece row is still only `id` and `name`. Each menuitem calls `previewUpdatePiece`, `previewReorderPiece`, `previewDeletePiece`, or a focus request. Subir moves toward the later index and is a no-op on the last piece and on a one-piece document; the function still runs. Delete asks `window.confirm` first. `forbid_flip` and `include_in_layout` are stored and toggled. The piece list shows Tendido or Fuera. Añadir muesca sits under the piece fields and calls `previewAddNotch`, which refuses a second notch on the same point.

<details>
<summary>Issues (0)</summary>

No blocking issues.

</details>

<details>
<summary>Details</summary>

## Menu commands are not stubs

`PieceMenu` renders thirteen rows whose labels follow the piece, treating a missing flag as the default: Propiedades; Bloquear or Desbloquear; Incluir en el tendido (`menuitemcheckbox`, checked when `include_in_layout !== false`); Prohibir volteo (checked when `forbid_flip === true`); Subir; Bajar; Ocultar or Mostrar línea de costura, margen, hilo, etiqueta del patrón, and etiqueta de la pieza; Renombrar; Eliminar pieza. Each button calls `onCommand`.

`onPieceContextMenu` returns immediately when `isTauri()` is true, otherwise it selects the piece and stores `{ pieceId, x, y }`. The menu mounts only when that state is set and the shell is not the desktop. `onPieceCommand` clears the menu first. Propiedades sets `focusRequest` to `{ kind: "inspector" }`, and the inspector `<aside tabIndex={-1}>` focuses itself. Renombrar sets `{ kind: "name" }`, and the effect focuses and selects `#piece-name` (`aria-label="Nombre"`). Eliminar pieza calls `window.confirm` with `¿Eliminar la pieza "${name}"? Sus líneas y curvas se quitan. Los puntos de construcción se conservan.` Cancel returns. Accept calls `previewDeletePiece`. Subir and Bajar call `previewReorderPiece` with `"up"` or `"down"` even when the document has one piece. Lock and the six flags call `previewUpdatePiece` with the toggled boolean. An undefined flag turns off a default-on value, or turns on `forbid_flip` and `locked`.

Escape and a pointerdown outside the menu call `onClose`. The sheet's `onContextMenu` uses `preventDefault` and `stopPropagation` and does not stop pointerdown, so a click still reaches the svg handler.

`previewReorderPiece` throws `La pieza no está disponible.` for an unknown id. `"up"` swaps with the next index. `"down"` swaps with the previous. An index of `-1` or past the end reads `undefined`, the swap is skipped, and the order stays. Later index is the higher piece, which is what Subir moves toward.

## Drawing honors the piece

`PieceArt` returns null when `visible === false`, so a hidden piece has no fill, stitch, seam, grainline, labels, or notches. Construction-point markers stay outside the groups.

```
.sheet     fill #f4fbfa, no stroke, pointer-events: fill, context menu
.stitch    same loop, stroke #243044 1.4, only if show_stitch !== false
.seam      offsetClosedPolyline(loop without the repeat, seam_mm ?? 10), only if show_seam !== false
.segment   that piece only, omitted with the stitch
.curve     that piece's stroke omitted with the stitch; .control and .handle stay
grainline  modelToSvg of both ends, triangle 8 units back, base 7 wide, tip at (x2, y2)
labels     pattern letter + document name, piece name × quantity, 16 SVG units lower
notch      notchTick through the live point, then modelToSvg
```

The loop is `quarterFrontOutline` only for `SAMPLE_IDS.piece`. Other pieces get no invented polygon and no seam offset. They still draw a stored grainline, labels from points referenced by their segments and curves (including controls), and notches. No bounds means no labels. `notchTick` uses the clamped distance to the nearest edge and a 4 mm left normal `(-dy, dx) / length`. A missing polyline or a zero-length nearest edge is `(x, y - 4)` to `(x, y + 4)`. Grainline, labels, notches, stitch, and seam set `pointer-events: none`, so the fill remains the hit target after the stitch is hidden. `ToolRail` has no grainline, label, or notch tool.

## Save, open, notches, and delete

`previewSave` key order is still `schema_version`, `id`, `name`, `measurements`, `construction_points`, `pieces`, `segments`, `curves`. `savePiece` writes `show_stitch`, `include_in_layout`, `forbid_flip`, `show_grainline`, `show_pattern_label`, `show_piece_label`, `grainline` (or null), and `notches` after the existing seam keys, using the defaults when a value is missing in memory.

`parsePiece` still requires `id` and `name`. Absent booleans and numbers take the defaults. A present boolean that is not a boolean, or a present number that is not finite, throws `El JSON del proyecto está mal formado.` Missing `grainline` or JSON `null` becomes null. Any other grainline value goes through `asRecord` and `asCoordinate` (finite, absolute value at most 1e12). Missing `notches` becomes `[]`. A non-array throws. Each notch id is claimed, so a repeated id is `Los identificadores del proyecto están repetidos.` After the point set exists, a `point_id` that is not a construction point throws `El proyecto tiene una referencia sin resolver.` Two notches on the same piece with the same `point_id` throw the duplicate-id error. The name-only fixture in `session.test.ts` opens as the full default object, including `grainline: null` and `notches: []`. The new round-trip sets both stitch and grainline false, layout false, flip true, both label flags false, grainline `{ x1: 1, y1: 2, x2: 3, y2: 4 }`, and one notch, then expects `previewOpen(previewSave(document)).document` to equal that document.

`previewAddNotch` throws `La pieza no está disponible.` or `Punto de construcción no disponible.` when either id is missing. If that piece already has a notch with that `point_id`, it returns the clone without appending, so the id stays. Otherwise it appends `{ id: crypto.randomUUID(), point_id }`. `previewDeletePiece` throws the same missing-piece error, splices the piece, and filters segments and curves by `piece_id`. It does not touch construction points, measurements, or other pieces. A locked piece can still be deleted. The session function does not confirm.

`ensurePiece` ("Pieza 1") spreads `pieceDefaults()`. `previewUpdatePiece` patches the six new booleans and still patches name, letter, quantity, visible, locked, `seam_mm`, and `show_seam`. It does not patch `grainline` or `notches`. A non-finite quantity or margin throws `El valor numérico no es finito.` and does not write.

## Prior properties, and what was not touched

The inspector still lists Ocultar or Ver, Bloquear with `aria-pressed`, and the letter-plus-name select button. Nombre, Letra, Cantidad, Margen (mm), Ver margen, and Bloquear still call `onUpdatePiece`. `updatePiece` still returns when `isTauri()` is true. `seamEditing` is `!desktop`. Browser rows pass `includeInLayout`; the desktop row does not. `previewMove` still throws `La pieza está bloqueada.` when a locked piece's segment or curve references the point, before it writes coordinates.

`crates/` and `src-tauri/` last wrote on 15–16 Nov 2026. `src/brand/modvex-mark.svg` and `public/favicon.svg` last wrote at 17 Nov 2026 13:41, before `api.ts`, `session.ts`, `PieceMenu.tsx`, and `PatternCanvas.tsx`. Both files are still the full supplied mark. A search under `src/` for Seamly, Ghidra, Valentina, and rea matches nothing. `notchTick` and the arrow are short local functions. `docs/research` was not opened.

`.agents/tasks/piece-menu-verification.md` records Vitest 4.0.8, 4 files, 48 tests, exit 0, and a production build that emitted `dist/index.html` plus the hashed mark, css, and js. The five new tests are `notchTick`, the field round-trip, reorder, delete, and notch de-duplication. The two updated equalities are not new tests. This pass did not re-run either command.

Not tested here: a mounted canvas (the group order, the flag gates, the arrow) and a mounted menu (the Spanish labels and `window.confirm`). Those paths were read. The session commands the menu calls are what the 48 tests execute.

</details>

<details>
<summary>Files</summary>

- `src/api.ts` — optional stitch, layout, flip, grainline, label, and notch fields on `Piece`
- `src/preview/session.ts` — defaults, save/open, boolean patch, reorder, delete, add notch
- `src/preview/session.test.ts` — updated equalities and the four new session tests
- `src/geometry.ts` — `notchTick`
- `src/geometry.test.ts` — horizontal edge and no-polyline tick
- `src/components/PatternCanvas.tsx` — one group per piece and the sheet context menu
- `src/components/PieceMenu.tsx` — Spanish piece menu
- `src/components/Inspector.tsx` — focus target, Tendido/Fuera, Añadir muesca, `#piece-name`
- `src/App.tsx` — menu commands, notch button, layout flag on browser rows
- `src/styles.css` — `.stitch`, `.grainline`, `.notch`, labels, `.piece-menu`, `.layout-mark`
- `.agents/tasks/piece-menu-verification.md` — test and build log

</details>
