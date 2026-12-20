# Implementation Plan

Browser preview at `http://localhost:1420/` must show the quarter-front sample immediately and support every listed tool. Tauri keeps using the existing invoke commands. Do not edit Rust, do not run cargo, do not start or kill `npm run dev` / `npm run tauri dev`, and do not touch the Seamly2D, Ghidra, or REA archives.

## Decisions

- No Rust this pass. `modvex-core` has no add-point, add-segment, or add-curve API, and `src-tauri/src/commands.rs` only exposes sample, projection, move, open, and save. `npm run tauri dev` may already be holding the desktop binary, so a cargo rebuild is the wrong risk. New geometry lives only in the browser session. In Tauri, Punto, Línea, and Curva stay real focusable buttons and set an explicit Spanish status instead of mutating the Rust document. Seleccionar, Medir, Mano, zoom, Nuevo ejemplo, Abrir, and Guardar work in both modes. Medir and the view tools never need the core.
- Do not port the formula parser. The sample ease formula is stored exactly as `measurement.waist / 4 + cm(2)`. The preview displays waist `700` and ease `195`. Editing the waist literal recomputes ease as `waist / 4 + 20` and sets the linked waist-quarter X to that magnitude. Dragging a point only changes its coordinates, matching `validation::move_point`, and does not clear `x_measurement`.
- Browser open/save uses the serde shape from `crates/modvex-core/src/pattern.rs`, `measurement.rs`, and `geometry.rs`. `JsonProjectStore::save` is `serde_json::to_string_pretty` (two-space indent, struct field order). `Option` fields are serialized as `null` and are not `#[serde(default)]`, so `x_measurement` must be present. `pieces`, `segments`, and `curves` are `#[serde(default)]` on read, but save still writes them. Measurement `source` is internally tagged: `{"kind":"literal","value":700}` or `{"kind":"formula","expression":"..."}`. `dimension` is `{"length":1,"angle":0}`. Ids are hyphenated lowercase UUID strings. A browser save of the untouched sample must parse with the Rust opener.
- Sample ids are UUID v5 of the Rust string keys under namespace `f3c6d75a-a111-5da5-9261-6411a9022dce` (`Uuid::from_u128(0xf3c6d75aa1115da592616411a9022dce)`). Hardcode the table below. Do not add a uuid package and do not import Rust.
- Vitest only collects `src/**/*.test.ts` (`vite.config.ts`). New tests are `.test.ts` modules. Do not add Testing Library or change the include pattern.
- The filled sheet is the original closed quarter-front loop only (hem, side-lower, side-upper, shoulder-side, reversed neckline cubic, center). Extra user segments and curves are stroked, not folded into a new fill. Point labels use the stored `name` (the sample names are English in the core). Chrome, tools, inspector, and status are Spanish.
- Initial view is a fitted viewport, not the old `scale 1.15 / origin (36, 560)`. That old viewport remains unused. `viewBox` stays `0 0 360 620`.

Stable ids:

| Key | UUID |
| --- | --- |
| document:sample | `0c790268-28e6-5665-8f45-799a11d2cc99` |
| measurement:waist | `f3645161-a1ca-5bf9-b5cd-18a86aaa5f38` |
| measurement:ease | `d27e885d-e74f-5666-b1b7-c291a473fad3` |
| piece:quarter-front | `303cf0d9-2f4f-58c4-ba9e-f24f812b9def` |
| point:waist-quarter | `74da3375-3fef-5003-a1ba-cbb9fb6feeda` |
| point:center-hem | `78aaa38c-7e9d-54ac-993c-d8bed1c9811a` |
| point:side-hip | `eefbdcfd-c695-54e8-b158-c5e2b23c0c53` |
| point:side-armhole | `b334384f-3c1f-51a9-a57f-88d5485c67b2` |
| point:shoulder-tip | `bd9b1b0a-9a6f-5427-864e-38d3b55ed1eb` |
| point:center-neck | `433f480f-d35f-5e34-982e-52c2bf74a55d` |
| point:neck-control | `eb7a5335-1620-5a7e-a866-bc2a28b1bcfe` |
| point:shoulder-control | `de3601de-5ee5-58f1-99ae-cbc9d9447a3d` |
| segment:hem | `2fa66bb2-6b97-5c46-9501-72c4f7534cea` |
| segment:side-lower | `16ffd835-b754-5fb5-ac14-be9c720523c0` |
| segment:side-upper | `882e67d2-2c3a-533c-bd6f-0b36761725d1` |
| segment:center | `5c1c0b84-0f59-5bed-afe1-a1f4383729e2` |
| segment:shoulder-side | `eeb7d2b4-7a03-59d0-b504-dd44de0ad7de` |
| curve:neckline | `3e07ec47-805f-5e54-93cf-698894f7aa45` |

Coordinates, in document order: waist-quarter `(195, 0)` with `x_measurement` ease id; center-hem `(0, 0)`; side-hip `(198, 120)`; side-armhole `(188, 240)`; shoulder-tip `(126, 390)`; center-neck `(0, 392)`; neck-control `(28, 430)`; shoulder-control `(92, 428)`. Other points have `x_measurement: null`. Document name `MODVEX sample bodice`, piece name `Quarter front`, `schema_version` `1`. Segment and curve endpoints match `crates/modvex-core/src/sample.rs`.

- [ ] 1. Add pure geometry helpers and their tests.
      Add `distanceMm`, `nearestPointId(points, x, y, toleranceMm)`, and `fitViewport(bounds, viewWidth, viewHeight, padding)` in `src/geometry.ts`. Distance is `Math.hypot`. Nearest returns the closest id inside the tolerance, otherwise `null`. Fit uses model bounds, keeps the 360×620 view, and centers the piece: `scale = min((width - 2*pad) / spanX, (height - 2*pad) / spanY)` with spans at least `1`, `originX = (width - spanX*scale) / 2 - minX*scale`, `originY = (height - spanY*scale) / 2 + maxY*scale`. Clamp later zoom to `[0.05, 20]`. Export a `HIT_TOLERANCE_MM` of `8`.
      Files: `src/geometry.ts`, `src/geometry.test.ts`
      Verify: `npm test` in `d:\WEB CREATIVECR\respaldo\MODVEX` — 3-4-5 distance passes, a point 8 mm away hits, a point farther than 8 mm misses, and fitting the sample bounds `(0..198, 0..430)` with padding `28` places both `(0,0)` and `(28,430)` inside the padded viewBox.

- [ ] 2. Add the browser session that is used only when `isTauri()` is false.
      Create `src/preview/session.ts` exporting `previewSample`, `previewMove`, `previewSetWaist`, `previewAddPoint`, `previewAddSegment`, `previewAddCurve`, `previewOpen`, and `previewSave`. Types stay the ones already in `src/api.ts` (`PatternDocument`, `WorkspaceProjection`). `previewSample` returns version `1`, the hardcoded document, empty diagnostics, and evaluated measurements waist `700` and ease `195`, both dimension `{ length: 1, angle: 0 }`. `previewMove` copies the document and updates that point's `x`/`y`; unknown id throws `Punto de construcción no disponible.` `previewSetWaist` sets the waist literal, sets ease's displayed magnitude to `waist / 4 + 20`, moves every point whose `x_measurement` is the ease id (sample: waist-quarter X only), and leaves the formula expression unchanged. `previewAddPoint` appends `{ id: crypto.randomUUID(), name: "Punto N", point, x_measurement: null }` on the first piece, creating `{ name: "Pieza 1" }` when the document has no piece. `previewAddSegment` and `previewAddCurve` append to that same piece and reject ids that are not construction points. `previewSave` builds one object in Rust field order and `JSON.stringify(value, null, 2)`. `previewOpen` parses text, rejects malformed JSON, `schema_version > 1`, and any other schema with Spanish errors (`El JSON del proyecto está mal formado.`, `El proyecto usa un esquema futuro.`, `El esquema del proyecto no es compatible.`), checks UUID shape, finite coordinates inside `1e12`, unique ids, and resolved piece/point/measurement references. Structural failure throws and must not replace the open document. A formula other than the known ease expression is kept verbatim, omitted from `evaluated_measurements`, and reported as diagnostic `{ code: "FORMULA_PREVIEW", severity: "warning", message: "La fórmula no se evalúa en la vista previa.", subject }`. Do not call `invoke` from this module.
      Files: `src/preview/session.ts`, `src/preview/session.test.ts`
      Verify: `npm test` — sample has 8 points, 5 straight segments, 1 curve, ease 195, waist 700, and the document/curve ids above; `previewSetWaist(document, 800)` yields ease 220 and waist-quarter X 220 with the original formula string; `previewOpen(previewSave(sample))` deep-equals the document; `previewOpen("{")` and `previewOpen('{"schema_version":2}')` throw; add-point, add-segment, and add-curve increase the matching arrays and reuse the quarter-front piece id.

- [ ] 3. Make the canvas a patternmaking sheet and fit it on first paint.
      Extend `src/styles.css` and add `src/components/PatternCanvas.tsx`. Paper background stays `--paper`. Draw a 50 mm grid via `modelToSvg` (light line `#e4ddd0`). Draw one filled closed outline (`class="sheet"`) in pale teal `#d7ebe6` using center-hem → waist-quarter → side-hip → side-armhole → shoulder-tip, then cubic shoulder-control / neck-control / center-neck, then close. Stroke straight segments in `#243044` and curves in `#0f6e6b`. For every curve, draw a dashed `#b45309` control polygon and square handles on the two control points, distinct from the round construction markers. Label each point with its stored name. Selected marker uses the existing accent. Forward the svg ref. Points stay `role="button"`, `tabIndex={0}`, `aria-label={name}`, `aria-pressed` when selected. `pointer-events: none` on grid, fill, labels, and control polygon so clicks hit points or the background. Set `index.html` to `lang="es"`.
      Files: `src/components/PatternCanvas.tsx`, `src/styles.css`, `index.html`
      Verify: `npm run build` in `d:\WEB CREATIVECR\respaldo\MODVEX` — `tsc -b && vite build` succeeds. `npm test` still passes.

- [ ] 4. Split the shell into a Spanish tool rail, inspector, and toolbar, and load the preview session on browser mount.
      Rewrite the layout in `src/App.tsx` using `src/components/ToolRail.tsx` and `src/components/Inspector.tsx`. On mount, if `isTauri()` is false, call `previewSample()` synchronously and store it; do not set the desktop-shell error. If `isTauri()` is true, keep the current `createSampleDocument` invoke path and never call the preview session. Route move, open, save, and Nuevo ejemplo through invoke only inside Tauri; otherwise through `previewMove`, `previewOpen`, `previewSave`, and `previewSample`. Keep the existing move queue for Tauri only.
      Tool state is `select | point | line | curve | measure | pan`. Rail buttons, in order: Seleccionar, Punto, Línea, Curva, Medir, Mano, each `aria-pressed` when active. Toolbar buttons: Nuevo ejemplo, Abrir, Guardar, then Acercar (`scale * 1.25`), Alejar (`scale / 1.25`), Ajustar (`fitViewport` of current point bounds, padding 28). Seleccionar drags and keeps arrow nudge (1 mm, Shift 10 mm) in model space. Punto adds a point on empty canvas. Línea collects two clicks and Curva four (start, control 1, control 2, end); a click within `HIT_TOLERANCE_MM` reuses that point, otherwise it creates one and uses it. Medir collects two existing points and does not create geometry; a miss sets `Seleccione un punto de construcción.` Mano pans by converting the pointer delta through the svg screen matrix into a change of origin. In Tauri, Punto, Línea, and Curva do not change the document; they set status `El núcleo de escritorio no guarda puntos, líneas ni curvas nuevas. Use la vista previa del navegador para esas herramientas.`
      Inspector: piece name, selected point name, numeric X/Y inputs in mm that commit on change through the same move path, measurements list, and `Distancia: N mm` after Medir (three decimals when not integral). Waist is an editable number only in the browser and calls `previewSetWaist`; ease is read-only. In Tauri, measurements stay read-only and X/Y still commit through `moveConstructionPoint`.
      Status bar `aria-live="polite"` always includes validity (`Patrón válido.` or `El patrón tiene diagnósticos.`) and `Herramienta: <label>.` In the browser it also includes this exact sentence, unchanged: `Vista previa en navegador. El núcleo Rust actúa en la ventana de escritorio.` Show diagnostic code and message under that line. Remove the empty-canvas error string.
      Files: `src/App.tsx`, `src/components/ToolRail.tsx`, `src/components/Inspector.tsx`, `src/styles.css`
      Verify: `npm test` and `npm run build` in `d:\WEB CREATIVECR\respaldo\MODVEX` both succeed. Do not start a server. A reload of the already running Vite app at `http://localhost:1420/` shows the quarter-front piece without the Tauri-only error; the coding agent confirms that by reading the mount branch, not by launching another dev process.

- [ ] 5. Confirm the browser and desktop boundaries before stopping.
      Re-read `src/App.tsx` and check that every `invoke` wrapper stays behind `isTauri()`, that `preview/*` is not imported from `src-tauri`, and that no file under `crates/`, `src-tauri/`, or `docs/` changed. Do not commit.
      Files: none beyond the files above
      Verify: `npm test` and `npm run build` exit 0. `git status --short` shows only the intended frontend files and this plan.
