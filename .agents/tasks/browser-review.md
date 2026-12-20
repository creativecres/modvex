# Browser preview of the quarter-front sheet

A plain browser at port 1420 now mounts the quarter-front sample from a local preview session instead of waiting on Tauri. `isTauri()` is false there (`globalThis.isTauri` is unset), so the first render calls `previewSample()` and fits the sheet; the desktop-shell error string is gone. The same shell still sends sample, move, open, and save through the existing invoke commands when that flag is true, and Punto, Línea, and Curva refuse to mutate the Rust document. Save writes the serde field order from `Document` in `crates/modvex-core/src/pattern.rs`, including null `x_measurement` and the internally tagged measurement source. MODVEX is not a git repository, so this pass read the working tree rather than a diff. The coder's `npm test` (21 passed) and `npm run build` evidence was not re-run. One spot-check confirmed all 18 hardcoded sample ids are UUID v5 of the Rust keys under namespace `f3c6d75a-a111-5da5-9261-6411a9022dce`.

Watch for: nothing that blocks the browser session, the Tauri invoke gate, or a sample save parsing through `JsonProjectStore`.

**Verdict**: APPROVED

## High-level view

The browser document lives entirely in `src/preview/session.ts`. Mount, Nuevo ejemplo, move, open, save, and waist edits call that module only after `isTauri()` is false. The Tauri effect returns before `createSampleDocument()`, and the move queue stays on the invoke path. In the desktop webview, Punto, Línea, and Curva set `El núcleo de escritorio no guarda puntos, líneas ni curvas nuevas. Use la vista previa del navegador para esas herramientas.` and return without calling `previewAddPoint`, `previewAddSegment`, or `previewAddCurve`.

The sheet is not "whatever segments exist." The filled path is the fixed quarter-front loop (center hem, waist quarter, side hip, side armhole, shoulder tip) plus the neckline cubic reversed (shoulder control, neck control, center neck) and closed. Straight segments and the forward cubic are stroked on top. Extra user segments and curves are stroked, with a dashed control polygon and square handles, and are not added to the fill. Point labels use the stored name. The status line always contains the exact sentence `Vista previa en navegador. El núcleo Rust actúa en la ventana de escritorio.` along with validity and the tool name.

Ease is not a parser. Only `measurement.waist / 4 + cm(2)` is shown as `waist / 4 + 20`, and a waist edit moves every point whose `x_measurement` is that ease id. Any other formula is stored verbatim, left out of `evaluated_measurements`, and reported as `FORMULA_PREVIEW`. `previewSave` builds one object in Rust field order and pretty-prints with two-space indent. `previewOpen` throws on malformed JSON, schema other than 1, bad UUIDs, non-finite coordinates outside `1e12`, duplicate ids, and dangling references, and the shell does not replace the open document when that throw happens.

<details>
<summary>Issues (0)</summary>

No blocking issues.

</details>

<details>
<summary>Details</summary>

### Preview session beside the invoke gate

`App` reads `isTauri` once per render for the status sentence and calls it again at each command. Both see the same flag: `@tauri-apps/api` 2.9 `isTauri()` is `!!(globalThis || window).isTauri`, which the plain browser does not set and the Tauri webview does. Initial state is the interesting split.

```tsx
const [projection, setProjection] = useState<WorkspaceProjection | null>(() =>
  desktop ? null : previewSample(),
);
const [viewport, setViewport] = useState<Viewport>(() => fitted(projection?.document ?? null));
```

The second initializer runs after `projection` is assigned, so the first browser paint already has the sample. `viewBox` stays `0 0 360 620`.

```
browser (isTauri false)                desktop (isTauri true)
previewSample on first paint           createSampleDocument via invoke
previewMove / Open / Save / SetWaist   move queue, openProject, saveProject
Punto / Línea / Curva mutate preview   those three tools set DESKTOP_DRAW_LIMIT
Medir, Mano, zoom, Ajustar             same view tools, no core
```

`src/preview/session.ts` does not call `invoke`, and nothing under `src-tauri` imports `preview/`.

### Closed sheet versus stored geometry

The stored neckline runs center neck → neck control → shoulder control → shoulder tip. A closed fill that walks up the side and then along that cubic would retrace the curve backwards, so the fill issues the cubic in reverse and `Z` returns along the center. That matches the stroked curve. The fill bails out unless every sample id is present, which is true for this sample because those ids are the Rust v5 keys. Grid, fill, labels, and the control polygon are `pointer-events: none`; clicks land on the catch rect or a point.

### Save shape the Rust opener accepts

`JsonProjectStore::open` deserializes `Document` after the schema check. `previewSave` emits the same key order serde uses: document `schema_version`, `id`, `name`, `measurements`, `construction_points`, `pieces`, `segments`, `curves`; measurement `id`, `key`, `dimension` (`length`, `angle`), `source` with `kind` `literal` or `formula`; point `id`, `name`, `point` (`x`, `y`), `x_measurement` (null when unset, not omitted). Option fields are not `#[serde(default)]` on points, so the explicit null is required. Pieces, segments, and curves are defaulted on read and still written. Whole-number magnitudes stringify as `700` rather than serde_json's `700.0`; the Rust opener accepts both for `f64`. A structural `previewOpen` failure throws before `applyProjection`, so the previous document stays on screen.

</details>

<details>
<summary>Files</summary>

- `index.html` — document language `es`.
- `src/App.tsx` — browser session on mount, Spanish toolbar and status, tool routing, invoke only behind `isTauri()`.
- `src/styles.css` — paper sheet, 50 mm grid, teal fill, dashed handles, left tool rail, inspector.
- `src/geometry.ts` — `distanceMm`, `nearestPointId`, `fitViewport`, `clampScale`.
- `src/geometry.test.ts` — 3-4-5 distance, 8 mm hit and miss, sample fit.
- `src/preview/ids.ts` — hardcoded UUID v5 sample ids.
- `src/preview/session.ts` — sample, move, waist, add, open, save.
- `src/preview/session.test.ts` — sample shape, waist 800 → ease 220, save round-trip, schema errors, formula diagnostic.
- `src/components/PatternCanvas.tsx` — grid, filled loop, strokes, labels, handles.
- `src/components/ToolRail.tsx` — Seleccionar, Punto, Línea, Curva, Medir, Mano.
- `src/components/Inspector.tsx` — piece name, X/Y, measures, distance.
- `.agents/tasks/browser-verification.md` — coder's test and build note.

`package.json` has no new dependencies. `crates/`, `src-tauri/`, and `docs/` were not part of this pass. No diff is available: `git -C MODVEX` reports that this folder is not a git repository.

</details>
