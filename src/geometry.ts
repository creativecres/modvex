export const HIT_TOLERANCE_MM = 8;
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 20;
export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 620;
export const FIT_PADDING = 28;

export interface BoundsMm {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Viewport {
  scale: number;
  originX: number;
  originY: number;
}

export function distanceMm(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x1 - x2, y1 - y2);
}

/** Closest id inside the tolerance, or null. Ties keep the earlier point. */
export function nearestPointId(
  points: readonly { id: string; x: number; y: number }[],
  x: number,
  y: number,
  toleranceMm: number,
): string | null {
  let bestId: string | null = null;
  let bestDistance = toleranceMm;
  for (const point of points) {
    const distance = distanceMm(point.x, point.y, x, y);
    if (distance <= toleranceMm && (bestId === null || distance < bestDistance)) {
      bestId = point.id;
      bestDistance = distance;
    }
  }
  return bestId;
}

/** Centers model bounds in the fixed view. Spans are at least 1 mm. */
export function fitViewport(
  bounds: BoundsMm,
  viewWidth: number,
  viewHeight: number,
  padding: number,
): Viewport {
  const spanX = Math.max(bounds.maxX - bounds.minX, 1);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = Math.min(
    (viewWidth - 2 * padding) / spanX,
    (viewHeight - 2 * padding) / spanY,
  );
  return {
    scale,
    originX: (viewWidth - spanX * scale) / 2 - bounds.minX * scale,
    originY: (viewHeight - spanY * scale) / 2 + bounds.maxY * scale,
  };
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

const NON_FINITE = "El valor numérico no es finito.";

function assertFiniteNumbers(values: readonly number[]) {
  for (const value of values) {
    if (!Number.isFinite(value)) throw new Error(NON_FINITE);
  }
}

/** 0° is +X and 90° is +Y. Axis angles land on the axis exactly. */
export function pointAtDistanceAngle(
  x: number,
  y: number,
  distanceMm: number,
  angleDeg: number,
): { x: number; y: number } {
  assertFiniteNumbers([x, y, distanceMm, angleDeg]);
  const turn = ((angleDeg % 360) + 360) % 360;
  if (turn === 0) return { x: x + distanceMm, y };
  if (turn === 90) return { x, y: y + distanceMm };
  if (turn === 180) return { x: x - distanceMm, y };
  if (turn === 270) return { x, y: y - distanceMm };
  const radians = (angleDeg * Math.PI) / 180;
  return {
    x: x + distanceMm * Math.cos(radians),
    y: y + distanceMm * Math.sin(radians),
  };
}

/** From the first point toward the second. Past the length, the point keeps going. */
export function pointOnSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  distanceMm: number,
): { x: number; y: number } {
  assertFiniteNumbers([x1, y1, x2, y2, distanceMm]);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) throw new Error("El segmento no tiene longitud.");
  const scale = distanceMm / length;
  return { x: x1 + dx * scale, y: y1 + dy * scale };
}

export function midpoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number } {
  assertFiniteNumbers([x1, y1, x2, y2]);
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
}

/** Cubic Bézier point. Weights are (1-t)³, 3(1-t)²t, 3(1-t)t², and t³. */
export function cubicBernstein(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  assertFiniteNumbers([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, t]);
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x,
    y: w0 * p0.y + w1 * p1.y + w2 * p2.y + w3 * p3.y,
  };
}

/**
 * Outward miter offset of a closed loop. Positive distance grows the polygon.
 * A counter-clockwise loop uses the right normal; a clockwise loop uses the left.
 */
export function offsetClosedPolyline(
  points: { x: number; y: number }[],
  distanceMm: number,
): { x: number; y: number }[] {
  const numbers = [distanceMm];
  for (const point of points) numbers.push(point.x, point.y);
  assertFiniteNumbers(numbers);

  const ring = points.slice();
  if (ring.length > 1) {
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    if (first.x === last.x && first.y === last.y) ring.pop();
  }
  if (ring.length < 3) return [];

  const count = ring.length;
  const edges: { dx: number; dy: number; length: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const start = ring[index]!;
    const end = ring[(index + 1) % count]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return [];
    edges.push({ dx, dy, length });
  }

  let areaTwice = 0;
  for (let index = 0; index < count; index += 1) {
    const start = ring[index]!;
    const end = ring[(index + 1) % count]!;
    areaTwice += start.x * end.y - end.x * start.y;
  }
  if (areaTwice === 0) return [];
  const counterClockwise = areaTwice > 0;

  const outward = edges.map((edge) => {
    const nx = counterClockwise ? edge.dy / edge.length : -edge.dy / edge.length;
    const ny = counterClockwise ? -edge.dx / edge.length : edge.dx / edge.length;
    return { x: nx, y: ny };
  });

  const cap = 2 * Math.abs(distanceMm);
  const result: { x: number; y: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const previous = (index + count - 1) % count;
    const vertex = ring[index]!;
    const incoming = outward[previous]!;
    const outgoing = outward[index]!;
    const prevPoint = ring[previous]!;
    const nextPoint = ring[(index + 1) % count]!;
    const join = lineIntersection(
      {
        x: prevPoint.x + incoming.x * distanceMm,
        y: prevPoint.y + incoming.y * distanceMm,
      },
      {
        x: vertex.x + incoming.x * distanceMm,
        y: vertex.y + incoming.y * distanceMm,
      },
      {
        x: vertex.x + outgoing.x * distanceMm,
        y: vertex.y + outgoing.y * distanceMm,
      },
      {
        x: nextPoint.x + outgoing.x * distanceMm,
        y: nextPoint.y + outgoing.y * distanceMm,
      },
    ) ?? {
      x: vertex.x + outgoing.x * distanceMm,
      y: vertex.y + outgoing.y * distanceMm,
    };
    const vx = join.x - vertex.x;
    const vy = join.y - vertex.y;
    const length = Math.hypot(vx, vy);
    if (length > cap && length > 0) {
      const scale = cap / length;
      result.push({ x: vertex.x + vx * scale, y: vertex.y + vy * scale });
    } else {
      result.push(join);
    }
  }
  return result;
}

/** Foot of the perpendicular from (px,py) onto the line through (sx,sy)-(ex,ey). */
export function perpendicularFoot(
  px: number,
  py: number,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
): { x: number; y: number } {
  assertFiniteNumbers([px, py, sx, sy, ex, ey]);
  const dx = ex - sx;
  const dy = ey - sy;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq <= 1e-12) throw new Error("La línea de referencia no tiene longitud.");
  const t = ((px - sx) * dx + (py - sy) * dy) / lengthSq;
  return { x: sx + t * dx, y: sy + t * dy };
}

export const FLATTEN_TOLERANCE_MM = 0.05;
const FLATTEN_MAX_DEPTH = 16;

type Vec2 = { x: number; y: number };

function cubicFlatEnough(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, tolerance: number): boolean {
  const chordX = p3.x - p0.x;
  const chordY = p3.y - p0.y;
  const chordLen = Math.hypot(chordX, chordY);
  const dist = (p: Vec2) =>
    chordLen <= Number.EPSILON
      ? Math.hypot(p.x - p0.x, p.y - p0.y)
      : Math.abs((p.x - p0.x) * chordY - (p.y - p0.y) * chordX) / chordLen;
  return Math.max(dist(p1), dist(p2)) <= tolerance;
}

function splitCubic(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2): [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2, Vec2, Vec2] {
  const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ab = mid(p0, p1);
  const bc = mid(p1, p2);
  const cd = mid(p2, p3);
  const abc = mid(ab, bc);
  const bcd = mid(bc, cd);
  const center = mid(abc, bcd);
  return [p0, ab, abc, center, center, bcd, cd, p3];
}

/** Adaptive flattening of a cubic Bézier into a polyline (mirrors the Rust core). */
export function flattenCubic(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  toleranceMm = FLATTEN_TOLERANCE_MM,
): Vec2[] {
  assertFiniteNumbers([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, toleranceMm]);
  const points: Vec2[] = [{ ...p0 }];
  const walk = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, depth: number) => {
    if (depth >= FLATTEN_MAX_DEPTH || cubicFlatEnough(a, b, c, d, toleranceMm)) {
      points.push({ ...d });
      return;
    }
    const [l0, l1, l2, l3, r0, r1, r2, r3] = splitCubic(a, b, c, d);
    walk(l0, l1, l2, l3, depth + 1);
    walk(r0, r1, r2, r3, depth + 1);
  };
  walk(p0, p1, p2, p3, 0);
  return points;
}

export function polylineLength(points: readonly Vec2[]): number {
  let length = 0;
  for (let index = 0; index + 1 < points.length; index += 1) {
    length += Math.hypot(points[index + 1]!.x - points[index]!.x, points[index + 1]!.y - points[index]!.y);
  }
  return length;
}

/** Point at `distanceMm` arc length along a flattened polyline. Throws past the end. */
export function pointAlongPolyline(points: readonly Vec2[], distanceMm: number): Vec2 {
  assertFiniteNumbers([distanceMm]);
  let remaining = distanceMm;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index]!;
    const b = points[index + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= segLen) {
      if (segLen <= 1e-9) return { x: a.x, y: a.y };
      const t = remaining / segLen;
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    }
    remaining -= segLen;
  }
  throw new Error("La distancia supera la longitud de la curva.");
}

/** Proper crossing point of segments AB and CD, or null when they do not cross. */
export function segmentIntersection(
  a: Vec2,
  b: Vec2,
  c: Vec2,
  d: Vec2,
): Vec2 | null {
  assertFiniteNumbers([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]);
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const denom = abx * cdy - aby * cdx;
  const scale = Math.hypot(abx, aby) * Math.hypot(cdx, cdy);
  if (!(scale > 0) || Math.abs(denom) <= 1e-12 * scale) return null;
  const t = ((c.x - a.x) * cdy - (c.y - a.y) * cdx) / denom;
  const u = ((c.x - a.x) * aby - (c.y - a.y) * abx) / denom;
  const eps = 1e-9;
  if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) return null;
  return { x: a.x + t * abx, y: a.y + t * aby };
}

/** Intersection between two flattened curves, nearest to `near`. Null when disjoint. */
export function nearestPolylineIntersection(
  polyA: readonly Vec2[],
  polyB: readonly Vec2[],
  near: Vec2,
): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i + 1 < polyA.length; i += 1) {
    for (let j = 0; j + 1 < polyB.length; j += 1) {
      const hit = segmentIntersection(polyA[i]!, polyA[i + 1]!, polyB[j]!, polyB[j + 1]!);
      if (!hit) continue;
      const d = Math.hypot(hit.x - near.x, hit.y - near.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = hit;
      }
    }
  }
  return best;
}

/** Minimum distance from (x,y) to a polyline — used for curve picking. */
export function distanceToPolyline(points: readonly Vec2[], x: number, y: number): number {
  assertFiniteNumbers([x, y]);
  let best = Infinity;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index]!;
    const b = points[index + 1]!;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSq = abx * abx + aby * aby;
    const t = lengthSq <= 0
      ? 0
      : Math.min(1, Math.max(0, ((x - a.x) * abx + (y - a.y) * aby) / lengthSq));
    best = Math.min(best, Math.hypot(x - (a.x + t * abx), y - (a.y + t * aby)));
  }
  return best;
}

/** Intersection of the infinite lines through AB and CD. Null if parallel or coincident. */
export function lineIntersection(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  d: { x: number; y: number },
): { x: number; y: number } | null {
  assertFiniteNumbers([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]);
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const denom = abx * cdy - aby * cdx;
  const scale = Math.hypot(abx, aby) * Math.hypot(cdx, cdy);
  if (!(scale > 0) || Math.abs(denom) <= 1e-12 * scale) return null;
  const t = ((c.x - a.x) * cdy - (c.y - a.y) * cdx) / denom;
  return { x: a.x + t * abx, y: a.y + t * aby };
}

/**
 * 8 mm tick through a point. With a polyline, it follows the left normal of the
 * nearest edge. Without one, or when that edge has no length, it is vertical.
 */
export function notchTick(
  point: { x: number; y: number },
  polyline?: readonly { x: number; y: number }[],
): [{ x: number; y: number }, { x: number; y: number }] {
  const vertical = (): [{ x: number; y: number }, { x: number; y: number }] => [
    { x: point.x, y: point.y - 4 },
    { x: point.x, y: point.y + 4 },
  ];
  if (!polyline || polyline.length < 2) return vertical();

  let bestDistance = Infinity;
  let bestDx = 0;
  let bestDy = 0;
  let bestLength = 0;
  for (let index = 0; index < polyline.length - 1; index += 1) {
    const start = polyline[index]!;
    const end = polyline[index + 1]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    let distance: number;
    if (lengthSquared === 0) {
      distance = Math.hypot(point.x - start.x, point.y - start.y);
    } else {
      const t = Math.min(
        1,
        Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
      );
      distance = Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
    }
    if (distance < bestDistance) {
      bestDistance = distance;
      bestDx = dx;
      bestDy = dy;
      bestLength = Math.sqrt(lengthSquared);
    }
  }
  if (bestLength === 0) return vertical();
  const nx = -bestDy / bestLength;
  const ny = bestDx / bestLength;
  return [
    { x: point.x + nx * 4, y: point.y + ny * 4 },
    { x: point.x - nx * 4, y: point.y - ny * 4 },
  ];
}

/** Unit edge normal at a notch point (arbitrary but consistent sign). */
function notchNormal(
  point: { x: number; y: number },
  polyline?: readonly { x: number; y: number }[],
): { x: number; y: number } {
  const [a, b] = notchTick(point, polyline);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

/** Polylines (in model mm) drawing a notch of the given kind: slit | t | u | v. */
export function notchPolylines(
  kind: string,
  point: { x: number; y: number },
  polyline?: readonly { x: number; y: number }[],
): { x: number; y: number }[][] {
  const n = notchNormal(point, polyline);
  const px = -n.y;
  const py = n.x;
  const at = (along: number, side: number) => ({
    x: point.x + n.x * along + px * side,
    y: point.y + n.y * along + py * side,
  });
  switch (kind) {
    case "t": {
      // Stem outward plus a perpendicular cap at the far end.
      const tip = at(7, 0);
      return [
        [at(-4, 0), tip],
        [
          { x: tip.x + px * 3, y: tip.y + py * 3 },
          { x: tip.x - px * 3, y: tip.y - py * 3 },
        ],
      ];
    }
    case "u": {
      // Semicircle bulging outward — sampled so any normal works.
      const samples = 8;
      const arc: { x: number; y: number }[] = [];
      for (let index = 0; index <= samples; index += 1) {
        const theta = Math.PI - (Math.PI * index) / samples;
        arc.push(at(5 * Math.sin(theta), 3 * Math.cos(theta)));
      }
      return [arc];
    }
    case "v":
      // Open V pointing outward.
      return [
        [at(0, -3), at(7, 0)],
        [at(7, 0), at(0, 3)],
      ];
    default:
      return [[at(-4, 0), at(4, 0)]];
  }
}
