# Piece menu verification

No `.agents/tasks/piece-menu-review.json` was present, so this was the first implementation pass. Rust, `src-tauri`, and `crates` were not edited. `npm run dev` and `npm run tauri dev` were not started. Seamly2D, Ghidra, REA zips, and `docs/research` were not opened. `src/brand/modvex-mark.svg` and `public/favicon.svg` were not redrawn. No commit. Schema stays 1.

## Commands

| Command | Working directory | Result |
| --- | --- | --- |
| `npm test` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Pass. Exit 0. Vitest 4.0.8. **Test Files 4 passed. Tests 48 passed.** `projection.test.ts` 2, `geometry.test.ts` 21, `preview/outline.test.ts` 1, `preview/session.test.ts` 24. |
| `npm run build` | `d:\WEB CREATIVECR\respaldo\MODVEX` | Pass. Exit 0. `tsc -b && vite build` produced `dist/index.html`, `dist/assets/modvex-mark-KHJyXRl4.svg`, `dist/assets/index-CXe72zJO.css`, `dist/assets/index-D1W5ER2O.js`. |

New tests, on top of the 43 that were already passing: 5. The two updated piece equalities (sample quarter front, name-only defaults) are not new tests.

- `notchTick`: a point on `(0,0)-(10,0)` is a vertical tick; no polyline returns `(x, y-4)` to `(x, y+4)`.
- Save/open round-trip: `show_stitch` and `show_grainline` false, `include_in_layout` false, `forbid_flip` true, both label flags false, grainline `{ x1: 1, y1: 2, x2: 3, y2: 4 }`, and one notch.
- `previewReorderPiece`: Subir swaps the first piece with the next, Bajar swaps it back; Subir on the last and Bajar on the first leave the order; a one-piece document stays one piece; an unknown id throws.
- `previewDeletePiece`: the sample piece, its five segments, and its curve are removed; eight construction points stay; a second piece's segment stays; an unknown id throws and the caller document is unchanged.
- `previewAddNotch`: a second call for the same point leaves `notches.length === 1` with the same id; another point appends; a missing point or piece throws.

## Changed files

- `src/api.ts` — optional piece fields `show_stitch`, `include_in_layout`, `forbid_flip`, `show_grainline`, `show_pattern_label`, `show_piece_label`, `grainline`, `notches`
- `src/preview/session.ts` — defaults, save/open, `previewUpdatePiece` booleans, `previewReorderPiece`, `previewDeletePiece`, `previewAddNotch`
- `src/preview/session.test.ts` — updated equalities and the four new session tests
- `src/geometry.ts` — `notchTick`
- `src/geometry.test.ts` — `notchTick` test
- `src/components/PatternCanvas.tsx` — one group per piece: sheet, stitch, seam, grainline, labels, notches; context menu on the sheet
- `src/components/PieceMenu.tsx` — Spanish piece menu
- `src/components/Inspector.tsx` — focus target, layout marker, `Añadir muesca`, `#piece-name`
- `src/App.tsx` — menu commands, notch button, layout flag on browser rows
- `src/styles.css` — `.stitch`, `.grainline`, `.notch`, `.pattern-label`, `.piece-label`, `.piece-menu`, `.layout-mark`
- `.agents/tasks/piece-menu-verification.md` — this note
