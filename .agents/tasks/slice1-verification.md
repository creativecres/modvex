# Slice 1 verification

No `.agents/tasks/slice1-review.json` was present, so this was the first implementation pass. Rust was not edited. `npm run dev` and `npm run tauri dev` were not started. `Seamly2D-develop.zip`, `ghidra-master.zip`, `rea-main.zip`, and `docs/research` were not opened. No commit. `src-tauri/tauri.conf.json` still has `"icon": []`.

## Commands

| Command | Working directory | Result |
| --- | --- | --- |
| `npm test` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Pass. Exit 0. Vitest 4.0.8, 3 files, **33 tests passed** (`projection.test.ts` 2, `geometry.test.ts` 15, `preview/session.test.ts` 16). |
| `npm run build` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Pass. Exit 0. `tsc -b && vite build` produced `dist/index.html`, `dist/favicon.svg`, `dist/assets/index-CIgt0zl6.css`, `dist/assets/index-BS0_UOn5.js`. |

`dist/` is a build output. The favicon there is the copy Vite made from `public/favicon.svg`.

## Tests added

Geometry, 8 new cases inside the 15: 10 mm at 0° is `(10, 0)` and at 90° is `(0, 10)`; non-finite inputs throw `El valor numérico no es finito.`; `pointOnSegment` places 4 mm along a vertical segment and extends `(0,0)-(10,0)` at 25 mm to `(25, 0)` with no clamp; a zero-length segment throws `El segmento no tiene longitud.`; `midpoint(0,0,10,4)` is `(5, 2)`; lines `(0,0)-(2,2)` and `(0,2)-(2,0)` meet at `(1, 1)`; a parallel pair and a coincident pair return null.

Session, 4 new cases inside the 16: `previewPointAtAngle` from center hem at 10 mm and 0° adds `A1` at `(10, 0)` and a segment on the quarter-front piece, and does not rename the sample points; parallel `previewLineIntersection` throws `Las líneas son paralelas.` and leaves the point and segment counts unchanged; `previewPointOnLine` extends past the end and the next free A-number skips a taken `A2`; a crossing intersection adds only the point `(1, 1)` named `A1`. The previous 21 tests still pass.

## Changed files

- `index.html` — `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`
- `public/favicon.svg` — same mark as the brand file (SHA-256 `F00B0D09EDF5EDD673F949FE34E9977DBD644652C29D5C0C99C56ACA0D24DF28`)
- `src/brand/modvex-mark.svg` — geometric M, `viewBox="0 0 64 64"`, no filters
- `src/svg.d.ts` — SVG URL module for the toolbar import
- `src/App.tsx` — mark in the toolbar, four construction tools, click sequences, inspector form, status counts
- `src/styles.css` — brand lockup, construction form, crosshair for the new tools
- `src/geometry.ts` — `pointAtDistanceAngle`, `pointOnSegment`, `midpoint`, `lineIntersection`
- `src/geometry.test.ts`
- `src/preview/session.ts` — `previewPointAtAngle`, `previewPointOnLine`, `previewMidpoint`, `previewLineIntersection`
- `src/preview/session.test.ts`
- `src/components/ToolRail.tsx` — Distancia y ángulo, Sobre línea, Punto medio, Intersección
- `src/components/Inspector.tsx` — Distancia (mm), Ángulo (°), button Crear punto
- `.agents/tasks/slice1-verification.md` — this note

## Behavior notes

- The ribbon faces are `#2DE2FF` (left leg and right slope) and `#C84BFF` (left slope and right leg). A `#10243F` navy keyline sits behind them so the neon cyan still reads on white. On a dark navy field the keyline blends and the two faces remain. No filters and no embedded PNG.
- The toolbar `h1` has accessible name `MODVEX` (`aria-label`), shows the mark, the word MODVEX, and a `TM` that is `aria-hidden`.
- 0° is +X and 90° is +Y, including exact axis results for 0/90/180/270. `pointOnSegment` keeps going past the second point. `lineIntersection` is the infinite lines and returns null when parallel, coincident, or degenerate.
- New points are named `A1`, `A2`, … using the smallest free positive A-number. Sample names and `Punto N` from the freehand point tool are left alone.
- `previewPointAtAngle` adds the point and the segment origin → point. `previewPointOnLine` adds the point and the segment start → point. `previewMidpoint` and `previewLineIntersection` add the point only. Parallel intersection throws before cloning, so the caller’s document gains nothing.
- Browser tools: Distancia y ángulo waits for one existing point, then the inspector offers Distancia (mm) default 50 and Ángulo (°) default 0. Sobre línea waits for two points, then Distancia defaults to half the segment length. Both use Crear punto. Punto medio runs on the second click. Intersección runs on the fourth click, or shows `Las líneas son paralelas.` Clicks must hit an existing point (`Seleccione un punto de construcción.` otherwise). The status and the inspector use the same `Nombre: N de M.` form as Línea and Curva; the four new tools also report `0 de N` before the first click.
- In the desktop shell the four tools stay on the rail. A click sets the existing notice `El núcleo de escritorio no guarda puntos, líneas ni curvas nuevas. Use la vista previa del navegador para esas herramientas.` and does not call the preview mutators. Sample, open, save, and move are unchanged.
