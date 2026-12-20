# Piece properties and a dashed seam on the quarter front

The browser preview stores letter, quantity, visibility, lock, seam allowance, and seam visibility on each piece, draws the sample quarter front as a filled outline, and offsets that ring into a dashed orange seam. Positive distance is outward: a counter-clockwise loop uses the right normal, so the required 100 mm square at 10 mm lands near -10..110 instead of shrinking. Save and open stay on schema 1. Absent piece keys become the preview defaults, and a present key of the wrong type is rejected as malformed JSON. MODVEX has no `.git` directory, so this pass read the files named in `.agents/tasks/plan.md` and `.agents/tasks/verification.md` rather than a branch diff. The test and build suites were not re-run. That log records `npm test` (4 files, 43 passed, exit 0) and `npm run build` (`tsc -b && vite build`, exit 0).

Watch for: none of the reject conditions are present. The seam path is wired (confirmed), piece fields round-trip through `previewSave` / `previewOpen` (confirmed), a locked piece refuses the move with `La pieza está bloqueada.` and leaves the caller document unchanged (confirmed), and the new TypeScript does not copy Seamly2D, Ghidra, rea, or `docs/research` (confirmed: no matches under `src/`). One non-blocking note: a locked X/Y edit leaves the number field showing the rejected value until blur (confirmed).

**Verdict**: APPROVED

## High-level view

Piece metadata is optional on the shared `Piece`. The sample and a piece created for an empty document write all six keys. `previewSave` always emits them. `previewOpen` fills letter `""`, quantity `1`, visible, unlocked, `seam_mm` 10, and `show_seam` when a key is absent, and throws `El JSON del proyecto está mal formado.` when a present key has the wrong type. The Rust `Piece` is still only `id` and `name`, with no `deny_unknown_fields`, so a desktop open ignores the extra JSON. The inspector does not read seam fields when `isTauri()` is true.

`offsetClosedPolyline` drops a repeated closing point and returns nothing for fewer than three points, a zero-length edge, or a zero signed area. The miter is the intersection of the neighboring offset lines, or the outgoing normal when those lines are parallel, and a join farther than twice the absolute distance is pulled back to that length. The drawn loop is only the sample quarter front: hem, side, shoulder, sixteen samples of the reversed neck cubic, then the center hem again. Hiding that piece drops its fill, stroke, seam, segments, and curve. Construction points stay. Other pieces keep the seam fields and get no offset.

The browser inspector lists Ocultar or Ver, a lock button with `aria-pressed`, and the letter plus name as sibling buttons. The letter/name button selects the row. Nombre, Letra, Cantidad, Margen (mm), Ver margen, and Bloquear call `previewUpdatePiece` only outside Tauri. Lock runs inside `previewMove`, which drag, arrow nudge, and the X/Y fields already use. Desktop moves still call `moveConstructionPoint` and are not locked. The tool rail was not given grainline, label, notch, or layout actions.

Unit tests cover the offset, the outline close, the save/open defaults, and the lock. They do not mount the canvas or the inspector.

<details>
<summary>Issues (1)</summary>

1. **Locked X/Y field keeps the typed number** — non-blocking. `NumberField` commits during `onChange`, and `browserMove` swallows the lock error, so the input keeps the rejected value until blur. Snap the field back when `previewMove` throws, or commit only after the move is accepted.

</details>

<details>
<summary>Details</summary>

## Outward seam on the sample loop

`offsetClosedPolyline` in `src/geometry.ts` treats signed area `> 0` as counter-clockwise and offsets that winding with `(dy, -dx) / length`. The opposite winding uses `(-dy, dx) / length`. Negative distance therefore travels inward on the same normal. A null `lineIntersection` (parallel or coincident edges) falls back to the vertex plus the outgoing normal times the distance. The cap is `2 * Math.abs(distanceMm)`, measured from the vertex through the join, which is what keeps the thin triangle `(0,0), (20,0.5), (0,1)` at distance 10 inside the 20 mm bound the test requires.

`quarterFrontOutline` resolves center hem, waist quarter, side hip, side armhole, and shoulder tip, then samples the stored neck cubic backwards (shoulder tip, shoulder control, neck control, center neck) at `t = 1/16 .. 1`. The shoulder tip is not repeated. The center hem is appended again, so the ring closes on `(0, 0)`. A missing id returns `[]`. `pieceArtwork` maps that ring through `modelToSvg` into one filled `.sheet` path. Unless `show_seam === false`, it offsets `loop.slice(0, -1)` by `seam_mm ?? 10` and closes a second path. `.seam` is a 6/4 dashed `#ea580c` stroke with no fill. Both classes set `pointer-events: none`. `visible === false` on `SAMPLE_IDS.piece` returns no sheet and no seam, and `pieceHidden` skips that piece's segments and curves. Point markers are drawn for every construction point, hidden piece or not.

```
cut line (.sheet)  -> filled polyline of the sample ring
seam (.seam)       -> same ring, outward miter, dashed, only if show_seam !== false
segments / curve   -> omitted when that piece's visible === false
points             -> always drawn
```

An empty offset leaves the fill and draws no seam. Pieces other than the sample id never build a loop, so their stored `seam_mm` does not move the orange stroke.

## Round trip and the desktop document

`savePiece` writes `letter`, `quantity`, `visible`, `locked`, `seam_mm`, and `show_seam`, using the same defaults as `parsePiece` when a value is missing in memory. `parsePiece` still requires `id` and `name`. `optionalString`, `optionalFinite`, and `optionalBoolean` apply the default only when the key is absent. A present letter that is not a string, a quantity or `seam_mm` that is not a finite number, or a flag that is not a boolean throws `El JSON del proyecto está mal formado.` The sample equality `previewOpen(saved).document` toEqual the in-memory document covers every sample field, not only letter, quantity, and `seam_mm`. A fixture with only `id` and `name` opens as letter `""`, quantity `1`, visible, unlocked, `seam_mm` 10, `show_seam` true. `ensurePiece` uses those same defaults for `Pieza 1`. Schema version stays 1.

`crates/modvex-core/src/pattern.rs` `Piece` is still `id` and `name` and does not set `deny_unknown_fields`. Serde's default is to ignore unknown keys, so opening a browser file on the desktop path does not fail on the new fields. The shell's desktop piece rows pass only `id` and `name`, and `seamEditing` is false, so the inspector never reads the optional fields there. `updatePiece` returns immediately when `isTauri()` is true. The canvas still calls the outline helper. Missing sample ids produce an empty loop, not a throw. `App.tsx` still imports `./brand/modvex-mark.svg`, and that file is not in the verification change list.

## Lock stops the browser move

`previewMove` throws `new Error("La pieza está bloqueada.")` before it writes coordinates. The caller's document stays unchanged. A point is locked when any segment or curve whose piece has `locked === true` references it, including `control_1_id` and `control_2_id`. `browserMove` stores `error.message` on the status line. Unlocking through `previewUpdatePiece` allows the next move.

The X/Y `NumberField` is the gap. It writes local text in `onChange` and calls `onCommit` for any finite parse. `onX` / `onY` go through `moveTo` to `browserMove`, which catches the lock error and does not change the point. The field's `value` prop is therefore unchanged, the focus effect does not reset `text`, and the input shows the rejected number until blur. The status line is still correct, and the model does not move. Arrow nudges do not have this stale-text path: they read `latestPoints`, and a failed browser move does not update that map.

Desktop drags never enter `previewMove`. They call `moveConstructionPoint`. The plan leaves that path unlocked because the Rust piece has no `locked` flag.

## What was executed

`.agents/tasks/verification.md` records 43 passing tests across `projection.test.ts` (2), `geometry.test.ts` (20), `outline.test.ts` (1), and `session.test.ts` (20), plus a clean production build. This pass did not re-run either command.

Not tested: a mounted `PatternCanvas` (the `.seam` path and the hidden-piece skip), a mounted inspector (the Spanish labels and the un-nested buttons), zero-length and zero-area offsets, and a live Tauri window. Those paths were read, not executed. No Seamly, Valentina, Ghidra, or rea identifier appears under `src/`. The offset and the Bernstein helper are short local functions. The root zips and `docs/research` were not opened.

</details>

<details>
<summary>Files</summary>

- `src/api.ts` — optional `letter`, `quantity`, `visible`, `locked`, `seam_mm`, `show_seam` on `Piece`
- `src/geometry.ts` — `cubicBernstein` and outward `offsetClosedPolyline`
- `src/geometry.test.ts` — both windings, short ring, miter cap, non-finite distance
- `src/preview/outline.ts` — closed quarter-front loop
- `src/preview/outline.test.ts` — length and center-hem close
- `src/preview/session.ts` — defaults, save/open, `previewUpdatePiece`, lock inside `previewMove`
- `src/preview/session.test.ts` — sample fields, old-file defaults, lock and unlock
- `src/components/PatternCanvas.tsx` — filled sheet and dashed seam, hidden pieces skip geometry
- `src/components/Inspector.tsx` — Spanish piece list and fields
- `src/App.tsx` — `seamEditing={!desktop}`, browser-only piece updates
- `src/styles.css` — `.sheet`, dashed `.seam`, selected `.piece-row` in the 18rem column

`src/brand/modvex-mark.svg` and `crates/modvex-core` are not in the verification change list. Rust `Piece` was read and still has only `id` and `name`. Full diff: there is no git repository, so there is no `git diff` to attach.

</details>
