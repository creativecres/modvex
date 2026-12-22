import type { PatternDocument } from "../api";
import { flattenCubic, offsetClosedPolyline } from "../geometry";
import { SAMPLE_IDS } from "./ids";
import { pieceOutlinePoints } from "./outline";

const EMPTY_PAGE = 200;
const LABEL_WIDTH = 40;
const LABEL_HEIGHT = 20;

export interface LayoutOptions {
  /** Working width of the sheet in mm; a new row starts past this limit. */
  paperWidth: number;
  /** Fixed page height in mm, or null for a continuous roll. */
  paperHeight: number | null;
  margin: number;
  gap: number;
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  paperWidth: 900,
  paperHeight: null,
  margin: 20,
  gap: 24,
};

function sanitize(options: LayoutOptions): LayoutOptions {
  return {
    paperWidth: Math.max(50, options.paperWidth),
    paperHeight:
      options.paperHeight === null ? null : Math.max(50, options.paperHeight),
    margin: Math.min(100, Math.max(0, options.margin)),
    gap: Math.min(200, Math.max(0, options.gap)),
  };
}

const SAMPLE_CORNERS = [
  SAMPLE_IDS.centerHem,
  SAMPLE_IDS.waistQuarter,
  SAMPLE_IDS.sideHip,
  SAMPLE_IDS.sideArmhole,
  SAMPLE_IDS.shoulderTip,
  SAMPLE_IDS.centerNeck,
] as const;

export interface LayoutPlacement {
  /** Rotation in degrees; multiples of 90 are packed exactly. */
  rotation: number;
  /** Mirror the piece horizontally before rotating. */
  flip: boolean;
  /** Pinned sheet position in mm; when set the copy leaves the flow packing. */
  x?: number;
  y?: number;
}

/** Per-copy transform overrides, keyed `${pieceId}:${copyIndex}`. */
export type LayoutPlacements = Record<string, LayoutPlacement>;

export interface LayoutCopy {
  pieceId: string;
  copyIndex: number;
  name: string;
  rotation: number;
  flip: boolean;
  outline: string | null;
  /** Internal paths (dart legs, pocket lines) drawn inside the copy. */
  internal: string[];
  seam: string | null;
  /** Sheet-mm point lists for CAD export (DXF); same geometry as the strings. */
  outlinePoints: ModelPoint[] | null;
  seamPoints: ModelPoint[] | null;
  internalPoints: ModelPoint[][];
  notchPoints: ModelPoint[];
  grainline: { x1: number; y1: number; x2: number; y2: number } | null;
  /** Cell origin in sheet mm. */
  x: number;
  y: number;
  /** True when the copy is pinned to a manual position. */
  pinned: boolean;
  textX: number;
  textY: number;
  page: number;
}

export interface LayoutSheetData {
  width: number;
  height: number;
  pages: number;
  /** Fixed page size when a paper format is set; nulls for roll mode. */
  pageWidth: number | null;
  pageHeight: number | null;
  copies: LayoutCopy[];
  excluded: { id: string; name: string }[];
}

export interface ModelPoint {
  x: number;
  y: number;
}

export function outlinePointNames(document: PatternDocument, pieceId: string): string[] {
  if (!document.pieces.some((piece) => piece.id === pieceId)) return [];
  const names = new Map(document.construction_points.map((point) => [point.id, point.name]));
  if (pieceId === SAMPLE_IDS.piece) {
    return SAMPLE_CORNERS.flatMap((id) => {
      const name = names.get(id);
      return name === undefined ? [] : [name];
    });
  }
  const ids = walkedPointIds(document, pieceId);
  const open = closesOnFirst(ids) ? ids.slice(0, -1) : ids;
  return open.flatMap((id) => {
    const name = names.get(id);
    return name === undefined ? [] : [name];
  });
}

export function layoutSheet(
  document: PatternDocument,
  options: LayoutOptions = DEFAULT_LAYOUT,
  placements: LayoutPlacements = {},
): LayoutSheetData {
  const { paperWidth, paperHeight, margin, gap } = sanitize(options);
  const excluded: { id: string; name: string }[] = [];
  const copies: LayoutCopy[] = [];
  let page = 0;
  let cursorX = margin;
  let cursorY = margin;
  let rowHeight = 0;
  let maxRight = 0;
  let maxBottom = 0;

  const pageTop = () => (paperHeight === null ? margin : page * paperHeight + margin);
  const pageBottom = () => (page + 1) * (paperHeight ?? 0) - margin;

  for (const piece of document.pieces) {
    if (piece.visible === false || piece.include_in_layout === false) {
      excluded.push({ id: piece.id, name: piece.name });
      continue;
    }
    const geometry = pieceGeometry(document, piece.id);
    const seamMm = piece.show_seam === false ? null : (piece.seam_mm ?? 10);
    const grainline = piece.show_grainline === false ? null : (piece.grainline ?? null);
    const count = Math.max(0, Math.trunc(piece.quantity ?? 1));
    for (let index = 0; index < count; index += 1) {
      const key = `${piece.id}:${index}`;
      const placement = placements[key];
      const rotation = placement?.rotation ?? 0;
      const flip = placement?.flip ?? false;
      const pinned = placement?.x !== undefined && placement?.y !== undefined;
      const transformed = transformGeometry(geometry, rotation, flip);
      const box = transformed.length < 2 ? null : boundsOf(transformed);
      const cellWidth = box ? box.maxX - box.minX : LABEL_WIDTH;
      const cellHeight = box ? box.maxY - box.minY : LABEL_HEIGHT;
      let cellX: number;
      let cellY: number;
      let cellPage: number;
      if (pinned) {
        cellX = placement!.x!;
        cellY = placement!.y!;
        cellPage = paperHeight === null ? 0 : Math.max(0, Math.floor(cellY / paperHeight));
      } else {
        if (cursorX + cellWidth > paperWidth - margin && cursorX !== margin) {
          cursorX = margin;
          cursorY += rowHeight + gap;
          rowHeight = 0;
        }
        if (
          paperHeight !== null &&
          cursorY + cellHeight > pageBottom() &&
          cursorY !== pageTop()
        ) {
          page += 1;
          cursorX = margin;
          cursorY = pageTop();
          rowHeight = 0;
        }
        cellX = cursorX;
        cellY = cursorY;
        cellPage = page;
      }
      const placed = box
        ? drawCell(transformed, box, seamMm, cellX, cellY)
        : { outline: null, seam: null, outlinePoints: null, seamPoints: null };
      const grain = box && grainline ? transformGrainline(grainline, box, cellX, cellY, rotation, flip) : null;
      const internal = box
        ? internalEdgePaths(document, piece.id, box, cellX, cellY, rotation, flip)
        : [];
      const notchPoints = box
        ? notchPositions(document, piece.id, box, cellX, cellY, rotation, flip)
        : [];
      copies.push({
        pieceId: piece.id,
        copyIndex: index,
        name: piece.name,
        rotation,
        flip,
        outline: placed.outline,
        seam: placed.seam,
        grainline: grain,
        internal: internal.map((path) => path.d),
        outlinePoints: placed.outlinePoints,
        seamPoints: placed.seamPoints,
        internalPoints: internal.map((path) => path.points),
        notchPoints,
        x: cellX,
        y: cellY,
        pinned,
        textX: cellX + 4,
        textY: cellY + 14,
        page: cellPage,
      });
      maxRight = Math.max(maxRight, cellX + cellWidth);
      maxBottom = Math.max(maxBottom, cellY + cellHeight);
      if (!pinned) {
        rowHeight = Math.max(rowHeight, cellHeight);
        cursorX += cellWidth + gap;
      }
    }
  }

  const pages =
    paperHeight === null
      ? 1
      : Math.max(page + 1, Math.ceil((maxBottom + margin) / paperHeight));
  const height =
    copies.length === 0
      ? paperHeight ?? EMPTY_PAGE
      : paperHeight === null
        ? maxBottom + margin
        : pages * paperHeight;
  return {
    width: copies.length === 0 ? (paperHeight === null ? EMPTY_PAGE : paperWidth) : maxRight + margin,
    height,
    pages,
    pageWidth: paperHeight === null ? null : paperWidth,
    pageHeight: paperHeight,
    copies,
    excluded,
  };
}

/**
 * Bottom-left auto-nesting: every copy is placed greedily at the lowest
 * free corner. Orientation candidates are the 8 compass rotations — for
 * each, the real transformed geometry supplies the bounding box, so a
 * diagonal piece can win a better corner. Existing flips are preserved
 * (and `forbid_flip` pieces never gain one); manual pinning is discarded
 * (the nest owns every position).
 */
export function autoNest(
  document: PatternDocument,
  options: LayoutOptions = DEFAULT_LAYOUT,
  placements: LayoutPlacements = {},
): LayoutPlacements {
  const { paperWidth, paperHeight, margin, gap } = sanitize(options);
  const ROTATIONS = [0, 45, 90, 135, 180, 225, 270, 315];
  interface Cell {
    key: string;
    flip: boolean;
    /** Pre-computed bbox per rotation; deduped to unique sizes. */
    orientations: { rotation: number; w: number; h: number }[];
    area: number;
  }
  const cells: Cell[] = [];
  for (const piece of document.pieces) {
    if (piece.visible === false || piece.include_in_layout === false) continue;
    const geometry = pieceGeometry(document, piece.id);
    const count = Math.max(0, Math.trunc(piece.quantity ?? 1));
    const seen = new Set<string>();
    const orientations: { rotation: number; w: number; h: number }[] = [];
    for (const rotation of ROTATIONS) {
      const transformed = transformGeometry(geometry, rotation, false);
      const box = transformed.length < 2 ? null : boundsOf(transformed);
      const w = box ? box.maxX - box.minX : LABEL_WIDTH;
      const h = box ? box.maxY - box.minY : LABEL_HEIGHT;
      const sig = `${w.toFixed(1)}x${h.toFixed(1)}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      orientations.push({ rotation, w, h });
    }
    const box0 = geometry.length < 2 ? null : boundsOf(geometry);
    const area = box0 ? (box0.maxX - box0.minX) * (box0.maxY - box0.minY) : LABEL_WIDTH * LABEL_HEIGHT;
    for (let index = 0; index < count; index += 1) {
      const key = `${piece.id}:${index}`;
      cells.push({ key, flip: placements[key]?.flip ?? false, orientations, area });
    }
  }
  cells.sort((a, b) => b.area - a.area);

  interface Rect { x: number; y: number; w: number; h: number }
  const placed: Rect[] = [];
  const result: LayoutPlacements = {};
  const pageCount = () => Math.max(1, placed.length ? Math.ceil((Math.max(...placed.map((r) => r.y + r.h)) + margin) / (paperHeight ?? Infinity)) : 1);

  for (const cell of cells) {
    const candidates: { x: number; y: number }[] = [{ x: margin, y: margin }];
    if (paperHeight !== null) {
      for (let p = 1; p <= pageCount() + 1; p += 1) {
        candidates.push({ x: margin, y: p * paperHeight + margin });
      }
    }
    for (const rect of placed) {
      candidates.push({ x: rect.x + rect.w + gap, y: rect.y });
      candidates.push({ x: rect.x, y: rect.y + rect.h + gap });
      candidates.push({ x: rect.x + rect.w + gap, y: rect.y + rect.h + gap });
    }
    let best: { x: number; y: number; rotation: number; w: number; h: number; score: number } | null = null;
    for (const orientation of cell.orientations) {
      for (const spot of candidates) {
        if (spot.x + orientation.w > paperWidth - margin + 0.001) continue;
        if (
          paperHeight !== null &&
          Math.floor((spot.y - margin) / paperHeight) !== Math.floor((spot.y + orientation.h - margin - 0.001) / paperHeight)
        ) {
          continue; // would straddle a page break
        }
        const overlaps = placed.some(
          (rect) =>
            spot.x < rect.x + rect.w &&
            spot.x + orientation.w > rect.x &&
            spot.y < rect.y + rect.h &&
            spot.y + orientation.h > rect.y,
        );
        if (overlaps) continue;
        // Bottom-left wins; ties prefer axis-aligned orientations.
        const score =
          (spot.y + orientation.h) * 100000 + spot.x + (orientation.rotation % 90 === 0 ? 0 : 1);
        if (!best || score < best.score) {
          best = { x: spot.x, y: spot.y, rotation: orientation.rotation, w: orientation.w, h: orientation.h, score };
        }
      }
    }
    if (!best) {
      // Nothing fits — drop at the bottom of the sheet.
      const o = cell.orientations[0]!;
      best = {
        x: margin,
        y: placed.length ? Math.max(...placed.map((r) => r.y + r.h)) + gap : margin,
        rotation: o.rotation,
        w: o.w,
        h: o.h,
        score: Infinity,
      };
    }
    placed.push({ x: best.x, y: best.y, w: best.w, h: best.h });
    result[cell.key] = { rotation: best.rotation, flip: cell.flip, x: best.x, y: best.y };
  }
  return result;
}

export interface TileOptions {
  /** Printer page size in mm (e.g. A4 = 210×297). */
  pageWidth: number;
  pageHeight: number;
  /** Unprintable margin on every edge (printer margin), mm. */
  margin: number;
}

export const A4_TILE: TileOptions = { pageWidth: 210, pageHeight: 297, margin: 10 };

export interface SheetTile {
  /** Origin inside the composed sheet, mm. */
  x: number;
  y: number;
  /** Printable slice size, mm (last row/column may be partial). */
  w: number;
  h: number;
  row: number;
  col: number;
  index: number;
}

/**
 * Cuts the composed sheet into printer-sized tiles — the "Print as Tiled PDF"
 * workflow: the sheet may be bigger than the printer paper, so each printable
 * area (page minus margins) gets one tile, row-major from the top.
 */
export function layoutTiles(
  sheet: LayoutSheetData,
  tile: TileOptions = A4_TILE,
): SheetTile[] {
  const printableW = Math.max(10, tile.pageWidth - tile.margin * 2);
  const printableH = Math.max(10, tile.pageHeight - tile.margin * 2);
  const cols = Math.max(1, Math.ceil(sheet.width / printableW));
  const rows = Math.max(1, Math.ceil(sheet.height / printableH));
  const tiles: SheetTile[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = col * printableW;
      const y = row * printableH;
      tiles.push({
        x,
        y,
        w: Math.min(printableW, sheet.width - x),
        h: Math.min(printableH, sheet.height - y),
        row,
        col,
        index: tiles.length,
      });
    }
  }
  return tiles;
}

function sheetContentSvg(sheet: LayoutSheetData): string {
  const pageRects = sheet.pageHeight === null
    ? ""
    : Array.from({ length: sheet.pages }, (_, index) =>
        `<rect data-kind="page" x="0" y="${formatLength(index * sheet.pageHeight!)}" width="${formatLength(sheet.pageWidth!)}" height="${formatLength(sheet.pageHeight!)}" fill="none" stroke="#999" stroke-dasharray="4 2"/>`,
      ).join("");
  const groups = sheet.copies.map((copy) => {
    const parts = ["<g>"];
    if (copy.outline) parts.push(`<path data-kind="outline" d="${copy.outline}"/>`);
    for (const d of copy.internal) {
      parts.push(`<path data-kind="internal" d="${d}"/>`);
    }
    if (copy.seam) parts.push(`<path data-kind="seam" d="${copy.seam}"/>`);
    if (copy.grainline) {
      const g = copy.grainline;
      parts.push(`<line data-kind="grainline" x1="${formatLength(g.x1)}" y1="${formatLength(g.y1)}" x2="${formatLength(g.x2)}" y2="${formatLength(g.y2)}"/>`);
    }
    parts.push(`<text x="${formatLength(copy.textX)}" y="${formatLength(copy.textY)}">${escapeXml(copy.name)}</text>`);
    parts.push("</g>");
    return parts.join("");
  });
  return `${pageRects}${groups.join("")}`;
}

export function exportLayoutSvg(
  document: PatternDocument,
  options: LayoutOptions = DEFAULT_LAYOUT,
  placements: LayoutPlacements = {},
): string {
  const sheet = layoutSheet(document, options, placements);
  const width = formatLength(sheet.width);
  const height = formatLength(sheet.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="white"/>${sheetContentSvg(sheet)}</svg>`;
}

/**
 * Printable HTML for the tiled workflow: one page per tile, each SVG cropped
 * to its slice via viewBox and sized in real mm so it prints 1:1 inside the
 * printer margins. Crop border + tile label come with every page.
 */
export function exportTiledPrintHtml(
  document: PatternDocument,
  options: LayoutOptions = DEFAULT_LAYOUT,
  placements: LayoutPlacements = {},
  tile: TileOptions = A4_TILE,
): string {
  const sheet = layoutSheet(document, options, placements);
  const tiles = layoutTiles(sheet, tile);
  const content = sheetContentSvg(sheet);
  const printableW = tile.pageWidth - tile.margin * 2;
  const printableH = tile.pageHeight - tile.margin * 2;
  const pages = tiles.map((t) => {
    const x = formatLength(t.x);
    const y = formatLength(t.y);
    const w = formatLength(t.w);
    const h = formatLength(t.h);
    const label = `Hoja ${t.index + 1}/${tiles.length} — fila ${t.row + 1}, col ${t.col + 1}`;
    // Registration marks: small crosses near each tile corner for alignment.
    const m = 3;
    const len = 2;
    const marks = [
      [t.x + m, t.y + m],
      [t.x + t.w - m, t.y + m],
      [t.x + m, t.y + t.h - m],
      [t.x + t.w - m, t.y + t.h - m],
    ]
      .map(([cx, cy]) =>
        `<path data-kind="mark" d="M${formatLength(cx - len)} ${formatLength(cy)}H${formatLength(cx + len)}M${formatLength(cx)} ${formatLength(cy - len)}V${formatLength(cy + len)}"/>`,
      )
      .join("");
    return `<div class="page"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}mm" height="${h}mm"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white"/>${content}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="0.4" stroke-dasharray="2 2"/>${marks}<text x="${x}" y="${y}" dy="-1" font-size="3" fill="#333">${label}</text></svg></div>`;
  }).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>MODVEX — mosaico ${tiles.length} hoja(s)</title><style>
@page { size: ${tile.pageWidth}mm ${tile.pageHeight}mm; margin: ${tile.margin}mm; }
html, body { margin: 0; padding: 0; }
.page { page-break-after: always; width: ${printableW}mm; height: ${printableH}mm; overflow: hidden; }
.page:last-child { page-break-after: auto; }
svg { display: block; }
path[data-kind="outline"] { fill: none; stroke: #000; stroke-width: 0.5; }
path[data-kind="seam"] { fill: none; stroke: #000; stroke-width: 0.3; stroke-dasharray: 4 2; }
line[data-kind="grainline"] { stroke: #555; stroke-width: 0.3; stroke-dasharray: 6 3; }
path[data-kind="internal"] { fill: none; stroke: #06c; stroke-width: 0.3; stroke-dasharray: 4 2; }
path[data-kind="mark"] { fill: none; stroke: #000; stroke-width: 0.25; }
text { font: 4mm sans-serif; fill: #000; }
</style></head><body>${pages}</body></html>`;
}

/** DXF layers — mirrors crates/modvex-core/src/dxf.rs (AC1015, mm). */
const DXF_LAYERS: [string, number][] = [
  ["PIECE", 7],
  ["SEAM", 1],
  ["GRAIN", 3],
  ["NOTCH", 5],
  ["INTERNAL", 4],
  ["LABEL", 7],
  ["BORDER", 8],
];

function dxfNum(value: number): string {
  const v = Math.round(value * 100) / 100;
  return v === 0 ? "0.00" : v.toFixed(2);
}

/**
 * DXF (AC1015 ASCII) export of the composed sheet — the browser mirror of
 * `scene_to_dxf`. Sheet coordinates are emitted Y-up (CAD convention) by
 * flipping around the sheet height. Layers: PIECE outline, SEAM allowance,
 * INTERNAL paths, GRAIN line, NOTCH points, LABEL text, BORDER rect.
 */
export function exportLayoutDxf(
  document: PatternDocument,
  options: LayoutOptions = DEFAULT_LAYOUT,
  placements: LayoutPlacements = {},
): string {
  const sheet = layoutSheet(document, options, placements);
  const H = sheet.height;
  const fy = (y: number) => H - y;
  const out: string[] = [];

  out.push("0\nSECTION\n2\nHEADER\n");
  out.push("9\n$ACADVER\n1\nAC1015\n");
  out.push("9\n$INSUNITS\n70\n4\n"); // 4 = millimetres
  out.push("0\nENDSEC\n");

  out.push("0\nSECTION\n2\nTABLES\n");
  out.push(`0\nTABLE\n2\nLAYER\n70\n${DXF_LAYERS.length}\n`);
  for (const [name, color] of DXF_LAYERS) {
    out.push(`0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS\n`);
  }
  out.push("0\nENDTAB\n0\nENDSEC\n");

  out.push("0\nSECTION\n2\nENTITIES\n");
  const polyline = (layer: string, points: ModelPoint[], closed: boolean) => {
    out.push(
      `0\nLWPOLYLINE\n8\n${layer}\n90\n${points.length}\n70\n${closed ? 1 : 0}\n`,
    );
    for (const p of points) {
      out.push(`10\n${dxfNum(p.x)}\n20\n${dxfNum(fy(p.y))}\n`);
    }
  };
  polyline("BORDER", [
    { x: 0, y: 0 },
    { x: sheet.width, y: 0 },
    { x: sheet.width, y: sheet.height },
    { x: 0, y: sheet.height },
  ], true);
  for (const copy of sheet.copies) {
    if (copy.outlinePoints && copy.outlinePoints.length > 1) {
      polyline("PIECE", copy.outlinePoints, true);
    }
    if (copy.seamPoints && copy.seamPoints.length > 1) {
      polyline("SEAM", copy.seamPoints, true);
    }
    for (const path of copy.internalPoints) {
      if (path.length > 1) polyline("INTERNAL", path, false);
    }
    if (copy.grainline) {
      const g = copy.grainline;
      out.push(
        `0\nLINE\n8\nGRAIN\n10\n${dxfNum(g.x1)}\n20\n${dxfNum(fy(g.y1))}\n11\n${dxfNum(g.x2)}\n21\n${dxfNum(fy(g.y2))}\n`,
      );
    }
    for (const notch of copy.notchPoints) {
      out.push(`0\nPOINT\n8\nNOTCH\n10\n${dxfNum(notch.x)}\n20\n${dxfNum(fy(notch.y))}\n`);
    }
    const text = copy.name.replace(/[ -]/g, "");
    out.push(
      `0\nTEXT\n8\nLABEL\n10\n${dxfNum(copy.textX)}\n20\n${dxfNum(fy(copy.textY))}\n40\n${dxfNum(4)}\n1\n${text}\n`,
    );
  }
  out.push("0\nENDSEC\n0\nEOF\n");
  return out.join("");
}

function pieceGeometry(document: PatternDocument, pieceId: string): ModelPoint[] {
  return pieceOutlinePoints(document, pieceId);
}

/** Flip horizontally (negate x) then rotate; works for any angle, exact for multiples of 90. */
function transformGeometry(points: ModelPoint[], rotationDeg: number, flip: boolean): ModelPoint[] {
  const angle = ((rotationDeg % 360) + 360) % 360;
  if (angle === 0 && !flip) return points;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((point) => {
    const x = flip ? -point.x : point.x;
    return { x: x * cos - point.y * sin, y: x * sin + point.y * cos };
  });
}

function transformGrainline(
  line: { x1: number; y1: number; x2: number; y2: number },
  box: { minX: number; minY: number; maxX: number; maxY: number },
  originX: number,
  originY: number,
  rotationDeg: number,
  flip: boolean,
): { x1: number; y1: number; x2: number; y2: number } {
  const ends = transformGeometry(
    [
      { x: line.x1, y: line.y1 },
      { x: line.x2, y: line.y2 },
    ],
    rotationDeg,
    flip,
  );
  return {
    x1: originX + (ends[0]!.x - box.minX),
    y1: originY + (box.maxY - ends[0]!.y),
    x2: originX + (ends[1]!.x - box.minX),
    y2: originY + (box.maxY - ends[1]!.y),
  };
}

/** Segment and curve endpoints, first visit only, closed when the walk meets its start again. */
function walkedPointIds(document: PatternDocument, pieceId: string): string[] {
  const known = new Set(document.construction_points.map((point) => point.id));
  const sequence: string[] = [];
  const push = (id: string) => {
    if (known.has(id)) sequence.push(id);
  };
  for (const segment of document.segments) {
    if (segment.piece_id !== pieceId) continue;
    push(segment.start_id);
    push(segment.end_id);
  }
  for (const curve of document.curves) {
    if (curve.piece_id !== pieceId) continue;
    push(curve.start_id);
    push(curve.end_id);
  }
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const id of sequence) {
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  const first = unique[0];
  if (first && sequence.slice(1).includes(first)) unique.push(first);
  return unique;
}

function closesOnFirst(ids: string[]): boolean {
  return ids.length > 1 && ids[0] === ids[ids.length - 1];
}

function boundsOf(points: ModelPoint[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Notch positions on the sheet: each notch anchors a construction point. */
function notchPositions(
  document: PatternDocument,
  pieceId: string,
  box: { minX: number; minY: number; maxX: number; maxY: number },
  originX: number,
  originY: number,
  rotationDeg: number,
  flip: boolean,
): ModelPoint[] {
  const piece = document.pieces.find((item) => item.id === pieceId);
  const points = new Map(document.construction_points.map((point) => [point.id, point]));
  const out: ModelPoint[] = [];
  for (const notch of piece?.notches ?? []) {
    const anchor = points.get(notch.point_id);
    if (!anchor) continue;
    const placed = transformGeometry([{ x: anchor.point.x, y: anchor.point.y }], rotationDeg, flip)[0]!;
    out.push({ x: originX + (placed.x - box.minX), y: originY + (box.maxY - placed.y) });
  }
  return out;
}

function internalEdgePaths(
  document: PatternDocument,
  pieceId: string,
  box: { minX: number; minY: number; maxX: number; maxY: number },
  originX: number,
  originY: number,
  rotationDeg: number,
  flip: boolean,
): { d: string; points: ModelPoint[] }[] {
  const piece = document.pieces.find((item) => item.id === pieceId);
  const paths: { d: string; points: ModelPoint[] }[] = [];
  for (const edgeId of piece?.internal_edge_ids ?? []) {
    const segment = document.segments.find((item) => item.id === edgeId);
    const curve = segment ? undefined : document.curves.find((item) => item.id === edgeId);
    if (!segment && !curve) continue;
    let polyline: ModelPoint[] | null = null;
    if (segment) {
      const a = document.construction_points.find((point) => point.id === segment.start_id);
      const b = document.construction_points.find((point) => point.id === segment.end_id);
      if (a && b) polyline = [{ x: a.point.x, y: a.point.y }, { x: b.point.x, y: b.point.y }];
    } else if (curve) {
      const resolve = (id: string) => document.construction_points.find((point) => point.id === id);
      const start = resolve(curve.start_id);
      const control1 = resolve(curve.control_1_id);
      const control2 = resolve(curve.control_2_id);
      const end = resolve(curve.end_id);
      if (start && control1 && control2 && end) {
        polyline = flattenCubic(
          { x: start.point.x, y: start.point.y },
          { x: control1.point.x, y: control1.point.y },
          { x: control2.point.x, y: control2.point.y },
          { x: end.point.x, y: end.point.y },
        );
      }
    }
    if (!polyline || polyline.length < 2) continue;
    const placed = transformGeometry(polyline, rotationDeg, flip).map((point) => ({
      x: originX + (point.x - box.minX),
      y: originY + (box.maxY - point.y),
    }));
    paths.push({ d: commandPath(placed, false), points: placed });
  }
  return paths;
}

function drawCell(
  geometry: ModelPoint[],
  box: { minX: number; minY: number; maxX: number; maxY: number },
  seamMm: number | null,
  originX: number,
  originY: number,
): { outline: string | null; seam: string | null; outlinePoints: ModelPoint[] | null; seamPoints: ModelPoint[] | null } {
  const mapped = geometry.map((point) => ({
    x: originX + (point.x - box.minX),
    y: originY + (box.maxY - point.y),
  }));
  const closed = pathClosed(mapped);
  const outline = commandPath(mapped, closed);
  if (seamMm === null || !closed) {
    return { outline, seam: null, outlinePoints: mapped, seamPoints: null };
  }
  const source = samePoint(geometry[0]!, geometry[geometry.length - 1]!)
    ? geometry.slice(0, -1)
    : geometry;
  const offset = offsetClosedPolyline(source, seamMm);
  if (offset.length < 3) {
    return { outline, seam: null, outlinePoints: mapped, seamPoints: null };
  }
  const seamMapped = offset.map((point) => ({
    x: originX + (point.x - box.minX),
    y: originY + (box.maxY - point.y),
  }));
  return { outline, seam: commandPath(seamMapped, true), outlinePoints: mapped, seamPoints: seamMapped };
}

function pathClosed(points: ModelPoint[]): boolean {
  if (points.length < 2) return false;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return formatCoord(first.x) === formatCoord(last.x) && formatCoord(first.y) === formatCoord(last.y);
}

function samePoint(a: ModelPoint, b: ModelPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

function commandPath(points: ModelPoint[], closed: boolean): string {
  const commands = points.map((point, index) =>
    `${index === 0 ? "M" : "L"}${formatCoord(point.x)} ${formatCoord(point.y)}`,
  );
  if (closed) commands.push("Z");
  return commands.join(" ");
}

function formatCoord(value: number): string {
  return value.toFixed(3);
}

function formatLength(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
