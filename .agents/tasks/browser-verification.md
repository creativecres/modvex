# Browser preview verification

No `.agents/tasks/browser-review.json` was present, so this was the first implementation pass. Rust was not edited. `npm run dev` and `npm run tauri dev` were not started or killed. Seamly2D, Ghidra, and REA archives were not touched. No commit.

## Commands

| Command | Working directory | Result |
| --- | --- | --- |
| `npm test` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Exit 0. Vitest 4.0.8, 3 files, 21 tests passed (`projection.test.ts` 2, `geometry.test.ts` 7, `preview/session.test.ts` 12). |
| `npm run build` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Exit 0. `tsc -b && vite build` produced `dist/index.html`, `dist/assets/index-CbBX1Alx.css`, `dist/assets/index-Dc645IiM.js`. |
| `cargo test` | — | Not run. No Rust files changed. |
| `git status --short` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Not available. This folder is not a git repository (`fatal: not a git repository`). |

`dist/` is gitignored. The build refreshed it; it is not a source change.

## Mount check (no second dev server)

`src/App.tsx` initializes state with `previewSample()` only when `isTauri()` is false, and the mount effect returns before `createSampleDocument()` in that case. The string `Domain commands are unavailable outside the desktop shell.` is gone. In the browser the status is `Patrón válido. Herramienta: Seleccionar. Vista previa en navegador. El núcleo Rust actúa en la ventana de escritorio.` A reload of the Vite app already on port 1420 is enough to see the quarter-front sheet.

## Boundaries

- `createSampleDocument`, `moveConstructionPoint`, `openProject`, and `saveProject` run only inside `isTauri()` branches. The move queue is Tauri-only.
- `src/preview/session.ts` imports types from `src/api.ts` and does not call `invoke`.
- No file under `src-tauri/`, `crates/`, or `docs/` was edited. Nothing under `src-tauri` imports `preview/`.
- In Tauri, Punto, Línea, and Curva do not change the document. They set `El núcleo de escritorio no guarda puntos, líneas ni curvas nuevas. Use la vista previa del navegador para esas herramientas.`

## Changed files

- `index.html` — `lang="es"`
- `src/App.tsx` — browser session on mount, Spanish toolbar, tool routing, Tauri invoke gates
- `src/styles.css` — pattern sheet, tool rail, inspector
- `src/geometry.ts` — `distanceMm`, `nearestPointId`, `fitViewport`, `clampScale`
- `src/geometry.test.ts`
- `src/preview/ids.ts` — hardcoded UUID v5 sample ids
- `src/preview/session.ts` — sample, move, waist, add, open, save
- `src/preview/session.test.ts`
- `src/components/PatternCanvas.tsx`
- `src/components/ToolRail.tsx`
- `src/components/Inspector.tsx`
- `.agents/tasks/browser-verification.md` — this note

## Behavior notes

- Acercar and Alejar multiply the scale by `1.25` and `1/1.25`, clamped to `[0.05, 20]`, and shift the origin so the view-center model point stays put. Ajustar replaces the viewport with `fitViewport` of the current points, padding 28. The old `1.15 / (36, 560)` viewport is unused.
- The first user point is named `Punto 1`, then `Punto 2`. A document with no piece gets `Pieza 1`.
- Ease is not parsed. Only `measurement.waist / 4 + cm(2)` is reduced as `waist / 4 + 20`. Any other formula is kept, omitted from `evaluated_measurements`, and reported as `FORMULA_PREVIEW`.
