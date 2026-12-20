import type { PatternDocument } from "../api";
import { cubicBernstein, flattenCubic } from "../geometry";
import { SAMPLE_IDS } from "./ids";

const NECK_SEGMENTS = 16;

/** Closed quarter-front loop. The neckline cubic is sampled from the shoulder back to center neck. */
export function quarterFrontOutline(document: PatternDocument): { x: number; y: number }[] {
  const byId = new Map(document.construction_points.map((point) => [point.id, point]));
  const ids = [
    SAMPLE_IDS.centerHem,
    SAMPLE_IDS.waistQuarter,
    SAMPLE_IDS.sideHip,
    SAMPLE_IDS.sideArmhole,
    SAMPLE_IDS.shoulderTip,
    SAMPLE_IDS.shoulderControl,
    SAMPLE_IDS.neckControl,
    SAMPLE_IDS.centerNeck,
  ];
  if (ids.some((id) => !byId.has(id))) return [];
  const at = (id: string) => {
    const point = byId.get(id)!;
    return { x: point.point.x, y: point.point.y };
  };
  const outline = [
    at(SAMPLE_IDS.centerHem),
    at(SAMPLE_IDS.waistQuarter),
    at(SAMPLE_IDS.sideHip),
    at(SAMPLE_IDS.sideArmhole),
    at(SAMPLE_IDS.shoulderTip),
  ];
  const shoulder = at(SAMPLE_IDS.shoulderTip);
  const shoulderControl = at(SAMPLE_IDS.shoulderControl);
  const neckControl = at(SAMPLE_IDS.neckControl);
  const centerNeck = at(SAMPLE_IDS.centerNeck);
  for (let step = 1; step <= NECK_SEGMENTS; step += 1) {
    outline.push(cubicBernstein(shoulder, shoulderControl, neckControl, centerNeck, step / NECK_SEGMENTS));
  }
  outline.push(at(SAMPLE_IDS.centerHem));
  return outline;
}

/**
 * Closed contour of any piece via undirected edge traversal — mirrors the
 * Rust `piece_contour` (every endpoint has degree 2, a single cycle, curves
 * flattened). Returns [] when the piece's edges do not form a simple loop.
 */
export function pieceOutlinePoints(
  document: PatternDocument,
  pieceId: string,
): { x: number; y: number }[] {
  if (pieceId === SAMPLE_IDS.piece) return quarterFrontOutline(document);
  const positions = new Map(document.construction_points.map((point) => [point.id, point.point]));
  const at = (id: string) => positions.get(id);

  interface Edge {
    a: string;
    b: string;
    polyline: { x: number; y: number }[];
  }
  const edges: Edge[] = [];
  for (const segment of document.segments) {
    if (segment.piece_id !== pieceId) continue;
    const a = at(segment.start_id);
    const b = at(segment.end_id);
    if (a && b) {
      edges.push({
        a: segment.start_id,
        b: segment.end_id,
        polyline: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }],
      });
    }
  }
  for (const curve of document.curves) {
    if (curve.piece_id !== pieceId) continue;
    const s = at(curve.start_id);
    const c1 = at(curve.control_1_id);
    const c2 = at(curve.control_2_id);
    const e = at(curve.end_id);
    if (s && c1 && c2 && e) {
      edges.push({ a: curve.start_id, b: curve.end_id, polyline: flattenCubic(s, c1, c2, e) });
    }
  }
  if (edges.length === 0) return [];

  const adjacency = new Map<string, number[]>();
  edges.forEach((edge, index) => {
    for (const id of [edge.a, edge.b]) {
      const list = adjacency.get(id) ?? [];
      list.push(index);
      adjacency.set(id, list);
    }
  });
  if (![...adjacency.values()].every((list) => list.length === 2)) return [];

  const firstVertex = edges[0]!.a;
  const firstPoint = at(firstVertex);
  if (!firstPoint) return [];
  const outline: { x: number; y: number }[] = [{ x: firstPoint.x, y: firstPoint.y }];
  let vertex = firstVertex;
  let previousEdge = -1;
  let used = 0;
  for (;;) {
    const edgeIndex = (adjacency.get(vertex) ?? []).find((index) => index !== previousEdge);
    if (edgeIndex === undefined) return [];
    const edge = edges[edgeIndex]!;
    const forward = edge.a === vertex;
    const polyline = forward ? edge.polyline : [...edge.polyline].reverse();
    for (const point of polyline.slice(1)) outline.push(point);
    vertex = forward ? edge.b : edge.a;
    previousEdge = edgeIndex;
    used += 1;
    if (vertex === firstVertex || used > edges.length) break;
  }
  return vertex === firstVertex && used === edges.length ? outline : [];
}
