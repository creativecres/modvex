import { describe, expect, it } from "vitest";
import { pieceOutlinePoints, quarterFrontOutline } from "./outline";
import {
  previewAddSegment,
  previewAssignSegmentToPiece,
  previewCreatePiece,
  previewSample,
} from "./session";

describe("quarterFrontOutline", () => {
  it("closes the sample quarter front on the center hem", () => {
    const outline = quarterFrontOutline(previewSample().document!);
    expect(outline.length).toBeGreaterThan(8);
    expect(outline[0]).toEqual(outline.at(-1));
    expect(outline[0]).toEqual({ x: 0, y: 0 });
    expect(outline.at(-1)).toEqual({ x: 0, y: 0 });
  });
});

describe("pieceOutlinePoints", () => {
  it("walks an undirected triangle of segments into a closed loop", () => {
    let projection = previewCreatePiece(previewSample().document!, "Tri", "");
    let document = projection.document!;
    const piece = document.pieces.find((item) => item.name === "Tri")!;
    const [a, b, c] = document.construction_points.slice(0, 3);
    const segIds: string[] = [];
    // Edges listed in reverse direction (b→a) to prove undirected traversal.
    for (const [from, to] of [
      [b, a],
      [b, c],
      [c, a],
    ] as const) {
      projection = previewAddSegment(document, from.id, to.id);
      document = projection.document!;
      segIds.push(document.segments.at(-1)!.id);
    }
    for (const id of segIds) {
      projection = previewAssignSegmentToPiece(document, id, piece.id);
      document = projection.document!;
    }
    const outline = pieceOutlinePoints(document, piece.id);
    expect(outline).toHaveLength(4);
    expect(outline[0]).toEqual(outline.at(-1));
  });

  it("rejects edges that do not form a simple closed loop", () => {
    let projection = previewCreatePiece(previewSample().document!, "Open", "");
    let document = projection.document!;
    const piece = document.pieces.find((item) => item.name === "Open")!;
    const [a, b] = document.construction_points.slice(0, 2);
    projection = previewAddSegment(document, a.id, b.id);
    document = projection.document!;
    projection = previewAssignSegmentToPiece(document, document.segments.at(-1)!.id, piece.id);
    document = projection.document!;
    expect(pieceOutlinePoints(document, piece.id)).toEqual([]);
  });
});
