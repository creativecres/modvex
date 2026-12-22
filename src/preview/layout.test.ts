import { describe, expect, it } from "vitest";
import { SAMPLE_IDS } from "./ids";
import { autoNest, DEFAULT_LAYOUT, exportLayoutDxf, exportLayoutSvg, layoutSheet, outlinePointNames } from "./layout";
import { previewSample } from "./session";

function outlinePaths(svg: string): string[] {
  return [...svg.matchAll(/data-kind="outline" d="([^"]*)"/g)].map((match) => match[1] ?? "");
}

describe("outlinePointNames", () => {
  it("names the six quarter-front corners", () => {
    expect(outlinePointNames(previewSample().document!, SAMPLE_IDS.piece)).toEqual([
      "Centro del bajo",
      "Cuarto de cintura",
      "Cadera del costado",
      "Sisa del costado",
      "Punta del hombro",
      "Centro del cuello",
    ]);
  });
});

describe("exportLayoutSvg", () => {
  it("includes the piece name and an outline path", () => {
    const svg = exportLayoutSvg(previewSample().document!);
    expect(svg).toContain("Cuarto delantero");
    expect(svg).toContain("<path");
  });

  it("repeats a piece when quantity is 2 and separates the outlines", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 2;
    const svg = exportLayoutSvg(document);
    expect(svg.match(/Cuarto delantero/g)).toHaveLength(2);
    const paths = outlinePaths(svg);
    expect(paths).toHaveLength(2);
    expect(paths[0]).not.toBe(paths[1]);
  });

  it("omits a piece that is outside the layout", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.include_in_layout = false;
    expect(layoutSheet(document).excluded).toEqual([
      { id: SAMPLE_IDS.piece, name: "Cuarto delantero" },
    ]);
    expect(exportLayoutSvg(document)).not.toContain("<path");
  });
});

describe("placements", () => {
  it("swaps the copy extents when rotated 90 degrees", () => {
    const document = previewSample().document!;
    const key = `${SAMPLE_IDS.piece}:0`;
    const flat = layoutSheet(document);
    const rotated = layoutSheet(document, undefined, { [key]: { rotation: 90, flip: false } });
    const flatBounds = boundsOfPath(flat.copies[0]!.outline!);
    const rotatedBounds = boundsOfPath(rotated.copies[0]!.outline!);
    expect(Math.round(rotatedBounds.maxX - rotatedBounds.minX)).toBe(
      Math.round(flatBounds.maxY - flatBounds.minY),
    );
    expect(Math.round(rotatedBounds.maxY - rotatedBounds.minY)).toBe(
      Math.round(flatBounds.maxX - flatBounds.minX),
    );
    expect(rotated.copies[0]!.rotation).toBe(90);
  });

  it("mirrors the copy horizontally when flipped", () => {
    const document = previewSample().document!;
    const key = `${SAMPLE_IDS.piece}:0`;
    const flat = layoutSheet(document);
    const flipped = layoutSheet(document, undefined, { [key]: { rotation: 0, flip: true } });
    expect(flipped.copies[0]!.flip).toBe(true);
    expect(flipped.copies[0]!.outline).not.toBe(flat.copies[0]!.outline);
    const flatBounds = boundsOfPath(flat.copies[0]!.outline!);
    const flippedBounds = boundsOfPath(flipped.copies[0]!.outline!);
    expect(Math.round(flippedBounds.maxX - flippedBounds.minX)).toBe(
      Math.round(flatBounds.maxX - flatBounds.minX),
    );
  });

  it("pins a copy to a manual position outside the flow", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 2;
    const key = `${SAMPLE_IDS.piece}:1`;
    const sheet = layoutSheet(document, undefined, {
      [key]: { rotation: 0, flip: false, x: 400, y: 500 },
    });
    const pinned = sheet.copies.find((copy) => copy.pinned)!;
    expect(pinned.copyIndex).toBe(1);
    expect(pinned.x).toBe(400);
    expect(pinned.y).toBe(500);
    // The flow copy stays at the margin origin regardless of the pinned one.
    expect(sheet.copies.find((copy) => !copy.pinned)!.x).toBe(20);
  });

  it("auto-nests copies without overlaps and preserves flips", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 4;
    const key = `${SAMPLE_IDS.piece}:1`;
    const placements = autoNest(document, { paperWidth: 300, paperHeight: null, margin: 20, gap: 24 }, { [key]: { rotation: 0, flip: true } });
    expect(Object.keys(placements)).toHaveLength(4);
    expect(placements[key]!.flip).toBe(true);
    const sheet = layoutSheet(document, { paperWidth: 300, paperHeight: null, margin: 20, gap: 24 }, placements);
    const boxes = sheet.copies.map((copy) => boundsOfPath(copy.outline!));
    for (let a = 0; a < boxes.length; a += 1) {
      for (let b = a + 1; b < boxes.length; b += 1) {
        const r = boxes[a]!;
        const s = boxes[b]!;
        const overlap =
          r.minX < s.maxX - 0.01 && r.maxX > s.minX + 0.01 &&
          r.minY < s.maxY - 0.01 && r.maxY > s.minY + 0.01;
        expect(overlap).toBe(false);
      }
    }
    expect(Math.max(...boxes.map((b) => b.maxX))).toBeLessThanOrEqual(280.5);
  });

  it("draws the grainline on the copy", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.grainline = { x1: 0, y1: 0, x2: 0, y2: 100 };
    const svg = exportLayoutSvg(document);
    expect(svg).toContain('data-kind="grainline"');
    const sheet = layoutSheet(document);
    expect(sheet.copies[0]!.grainline).not.toBeNull();
  });
});

function boundsOfPath(d: string): { minX: number; minY: number; maxX: number; maxY: number } {
  const nums = d.match(/-?\d+\.?\d*/g)!.map(Number);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let index = 0; index + 1 < nums.length; index += 2) {
    minX = Math.min(minX, nums[index]!);
    maxX = Math.max(maxX, nums[index]!);
    minY = Math.min(minY, nums[index + 1]!);
    maxY = Math.max(maxY, nums[index + 1]!);
  }
  return { minX, minY, maxX, maxY };
}

describe("layout options", () => {
  it("wraps to a second page when the fixed paper height is exceeded", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 6;
    const sheet = layoutSheet(document, {
      paperWidth: 300,
      paperHeight: 300,
      margin: 20,
      gap: 24,
    });
    expect(sheet.pages).toBeGreaterThan(1);
    expect(sheet.pageWidth).toBe(300);
    expect(sheet.pageHeight).toBe(300);
    expect(sheet.height).toBe(sheet.pages * 300);
    expect(sheet.copies.every((copy) => copy.page < sheet.pages)).toBe(true);
  });

  it("respects the sheet width when wrapping rows", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 4;
    const narrow = layoutSheet(document, {
      paperWidth: 300,
      paperHeight: null,
      margin: 20,
      gap: 24,
    });
    expect(narrow.pages).toBe(1);
    expect(narrow.width).toBeLessThanOrEqual(320);
    const wide = layoutSheet(document);
    expect(wide.height).toBeLessThanOrEqual(narrow.height);
  });

  it("draws a page outline per fixed-format sheet in the SVG", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 6;
    const svg = exportLayoutSvg(document, {
      paperWidth: 300,
      paperHeight: 300,
      margin: 20,
      gap: 24,
    });
    const pages = svg.match(/data-kind="page"/g) ?? [];
    expect(pages.length).toBeGreaterThan(1);
  });
});

describe("layoutTiles and exportTiledPrintHtml", () => {
  it("tiles the sheet across printer pages row-major, covering the whole sheet", async () => {
    const { layoutTiles } = await import("./layout");
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 6;
    const sheet = layoutSheet(document, { paperWidth: 500, paperHeight: null, margin: 20, gap: 24 });
    const tile = { pageWidth: 100, pageHeight: 120, margin: 10 };
    const tiles = layoutTiles(sheet, tile);
    // printable area 80×100 — the grid must cover the sheet exactly
    const cols = Math.ceil(sheet.width / 80);
    const rows = Math.ceil(sheet.height / 100);
    expect(tiles.length).toBe(cols * rows);
    expect(tiles[0]).toMatchObject({ x: 0, y: 0, row: 0, col: 0, index: 0 });
    const last = tiles[tiles.length - 1]!;
    expect(last.x + last.w).toBeCloseTo(sheet.width, 6);
    expect(last.y + last.h).toBeCloseTo(sheet.height, 6);
    for (const t of tiles) {
      expect(t.w).toBeGreaterThan(0);
      expect(t.w).toBeLessThanOrEqual(80);
      expect(t.h).toBeLessThanOrEqual(100);
    }
  });

  it("emits one printable page per tile with a cropped viewBox", async () => {
    const { exportTiledPrintHtml } = await import("./layout");
    const document = previewSample().document!;
    const html = exportTiledPrintHtml(document, DEFAULT_LAYOUT, {}, { pageWidth: 100, pageHeight: 120, margin: 10 });
    const pages = html.match(/class="page"/g) ?? [];
    const sheet = layoutSheet(document, DEFAULT_LAYOUT, {});
    const expected = Math.max(1, Math.ceil(sheet.width / 80)) * Math.max(1, Math.ceil(sheet.height / 100));
    expect(pages.length).toBe(expected);
    expect(html).toContain("@page { size: 100mm 120mm");
    expect(html).toContain("Hoja 1/");
    const viewBoxes = [...html.matchAll(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/g)].map(m => m.slice(1).map(Number));
    for (const [x, y, w, h] of viewBoxes) {
      expect(w!).toBeLessThanOrEqual(80 + 1e-6);
      expect(x! + w!).toBeLessThanOrEqual(sheet.width + 1e-6);
      expect(y! + h!).toBeLessThanOrEqual(sheet.height + 1e-6);
    }
  });
});

describe("internal paths", () => {
  it("draws an internal segment inside the layout copy", () => {
    const document = structuredClone(previewSample().document!);
    const a = document.construction_points[0]!;
    const b = document.construction_points[1]!;
    const seam: any = { id: "internal-1", piece_id: null, start_id: a.id, end_id: b.id };
    document.segments.push(seam);
    document.pieces[0]!.internal_edge_ids = ["internal-1"];
    const sheet = layoutSheet(document);
    expect(sheet.copies[0]!.internal).toHaveLength(1);
    const svg = exportLayoutSvg(document);
    expect(svg).toContain('data-kind="internal"');
  });
});

describe("exportLayoutDxf", () => {
  it("emits AC1015 header, mm units, layers and a closed piece polyline", () => {
    const dxf = exportLayoutDxf(previewSample().document!);
    expect(dxf).toContain("$ACADVER\n1\nAC1015");
    expect(dxf).toContain("$INSUNITS\n70\n4");
    for (const layer of ["PIECE", "SEAM", "GRAIN", "NOTCH", "LABEL", "BORDER", "INTERNAL"]) {
      expect(dxf).toContain(`2\n${layer}\n`);
    }
    expect(dxf).toContain("8\nPIECE\n90\n");
    expect(dxf.endsWith("0\nEOF\n")).toBe(true);
    expect(dxf).toContain("Cuarto delantero");
  });

  it("emits one PIECE polyline per copy and flips Y around the sheet", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.quantity = 2;
    const dxf = exportLayoutDxf(document);
    const pieces = dxf.match(/0\nLWPOLYLINE\n8\nPIECE\n/g) ?? [];
    expect(pieces).toHaveLength(2);
    // Sheet y-down -> DXF y-up: all emitted coordinates stay inside 0..height.
    const height = layoutSheet(document).height;
    const ys = [...dxf.matchAll(/\n20\n(-?[\d.]+)\n/g)].map((m) => Number(m[1]));
    expect(ys.length).toBeGreaterThan(0);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(-0.01);
      expect(y).toBeLessThanOrEqual(height + 0.01);
    }
  });
});
