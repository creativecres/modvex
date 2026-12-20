# Verification

Piece properties and dashed seam outline, against `.agents/tasks/plan.md`. No Rust edits. The logo was not redrawn. `npm run dev` and `npm run tauri dev` were not started or stopped. No git commit.

`.agents/tasks/review.json` was already present from the approved desktop pass (verdict APPROVED). Its notes are the formula lexer, dependency blocking, nesting depth, stale desktop moves, pointer focus, and two Rust tests. This plan says not to edit Rust and not to change desktop move behavior, so those notes were left as they stood.

## Commands

| Command | Result |
| --- | --- |
| `npm test` (`vitest run`) | Pass, exit 0. 4 files, 43 tests passed, 0 failed. |
| `npm run build` (`tsc -b && vite build`) | Pass, exit 0. |

Test files: `src/projection.test.ts` (2), `src/geometry.test.ts` (20), `src/preview/outline.test.ts` (1), `src/preview/session.test.ts` (20).

Covered here: outward offset of a 100 mm square at 10 mm for both windings (bounds about -10..110), empty offset below 3 points, sharp-miter cap, sample outline longer than 8 points and closed on center hem `(0, 0)`, sample piece letter `A` / quantity `1` / seam `10`, save-open keeps those fields, a name-only piece opens with the defaults, a locked piece refuses the move with `La pieza está bloqueada.` and an unlocked piece moves.

## Source paths

Created:

- `src/preview/outline.ts`
- `src/preview/outline.test.ts`

Modified:

- `src/api.ts`
- `src/geometry.ts`
- `src/geometry.test.ts`
- `src/preview/session.ts`
- `src/preview/session.test.ts`
- `src/components/PatternCanvas.tsx`
- `src/components/Inspector.tsx`
- `src/App.tsx`
- `src/styles.css`

`npm run build` refreshed `dist/`. Rust, Tauri commands, and `src/brand/modvex-mark.svg` were not edited.
