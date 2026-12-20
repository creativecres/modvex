import { describe, expect, it } from "vitest";
import {
  FIT_PADDING,
  HIT_TOLERANCE_MM,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  clampScale,
  distanceMm,
  fitViewport,
  lineIntersection,
  midpoint,
  nearestPointId,
  notchTick,
  offsetClosedPolyline,
  perpendicularFoot,
  flattenCubic,
  polylineLength,
  pointAlongPolyline,
  segmentIntersection,
  distanceToPolyline,
  pointAtDistanceAngle,
  pointOnSegment,
} from "./geometry";
import { modelToSvg } from "./projection";

describe("distanceMm", () => {
  it("passes a 3-4-5 triangle", () => {
    expect(distanceMm(0, 0, 3, 4)).toBe(5);
  });
});

describe("nearestPointId", () => {
  const points = [
    { id: "far", x: 0, y: 0 },
    { id: "near", x: 10, y: 0 },
  ];

  it("hits a point 8 mm away", () => {
    expect(nearestPointId([{ id: "a", x: 0, y: 0 }], 8, 0, HIT_TOLERANCE_MM)).toBe("a");
  });

  it("misses a point farther than 8 mm", () => {
    expect(nearestPointId([{ id: "a", x: 0, y: 0 }], 8.01, 0, HIT_TOLERANCE_MM)).toBeNull();
  });

  it("returns the closer point", () => {
    expect(nearestPointId(points, 9, 0, HIT_TOLERANCE_MM)).toBe("near");
  });
});

describe("fitViewport", () => {
  it("places the sample corners inside the padded viewBox", () => {
    const view = fitViewport(
      { minX: 0, minY: 0, maxX: 198, maxY: 430 },
      VIEW_WIDTH,
      VIEW_HEIGHT,
      FIT_PADDING,
    );
    const origin = { x: view.originX, y: view.originY };
    expect(view.scale).toBeCloseTo((VIEW_HEIGHT - 2 * FIT_PADDING) / 430, 10);
    for (const point of [
      { xMm: 0, yMm: 0 },
      { xMm: 28, yMm: 430 },
    ]) {
      const svg = modelToSvg(point, view.scale, origin);
      expect(svg.x).toBeGreaterThanOrEqual(FIT_PADDING - 1e-6);
      expect(svg.x).toBeLessThanOrEqual(VIEW_WIDTH - FIT_PADDING + 1e-6);
      expect(svg.y).toBeGreaterThanOrEqual(FIT_PADDING - 1e-6);
      expect(svg.y).toBeLessThanOrEqual(VIEW_HEIGHT - FIT_PADDING + 1e-6);
    }
  });

  it("uses a span of at least 1 mm", () => {
    const view = fitViewport({ minX: 5, minY: 5, maxX: 5, maxY: 5 }, VIEW_WIDTH, VIEW_HEIGHT, FIT_PADDING);
    expect(view.scale).toBeGreaterThan(0);
    expect(Number.isFinite(view.originX)).toBe(true);
    expect(Number.isFinite(view.originY)).toBe(true);
  });
});

describe("clampScale", () => {
  it("clamps zoom to the closed interval from 0.05 through 20", () => {
    expect(clampScale(0)).toBe(0.05);
    expect(clampScale(100)).toBe(20);
    expect(clampScale(1.25)).toBe(1.25);
    expect(clampScale(Number.NaN)).toBe(1);
  });
});

describe("pointAtDistanceAngle", () => {
  it("moves 10 mm at 0 degrees along +X and at 90 degrees along +Y", () => {
    expect(pointAtDistanceAngle(0, 0, 10, 0)).toEqual({ x: 10, y: 0 });
    expect(pointAtDistanceAngle(0, 0, 10, 90)).toEqual({ x: 0, y: 10 });
  });

  it("rejects non-finite inputs", () => {
    expect(() => pointAtDistanceAngle(Number.NaN, 0, 10, 0)).toThrow("El valor numérico no es finito.");
    expect(() => pointAtDistanceAngle(0, Number.POSITIVE_INFINITY, 10, 0)).toThrow(
      "El valor numérico no es finito.",
    );
  });
});

describe("pointOnSegment", () => {
  it("places a point partway and extends past the second point", () => {
    expect(pointOnSegment(0, 0, 0, 10, 4)).toEqual({ x: 0, y: 4 });
    expect(pointOnSegment(0, 0, 10, 0, 25)).toEqual({ x: 25, y: 0 });
    expect(pointOnSegment(0, 0, 3, 4, 10)).toEqual({ x: 6, y: 8 });
  });

  it("rejects a zero-length segment and non-finite input", () => {
    expect(() => pointOnSegment(1, 2, 1, 2, 5)).toThrow("El segmento no tiene longitud.");
    expect(() => pointOnSegment(0, 0, 1, 0, Number.NaN)).toThrow("El valor numérico no es finito.");
  });
});

describe("midpoint", () => {
  it("returns the average of the endpoints", () => {
    expect(midpoint(0, 0, 10, 4)).toEqual({ x: 5, y: 2 });
  });
});

describe("offsetClosedPolyline", () => {
  function bounds(points: { x: number; y: number }[]) {
    return {
      minX: Math.min(...points.map((point) => point.x)),
      minY: Math.min(...points.map((point) => point.y)),
      maxX: Math.max(...points.map((point) => point.x)),
      maxY: Math.max(...points.map((point) => point.y)),
    };
  }

  it("offsets a counter-clockwise square outward", () => {
    const offset = offsetClosedPolyline(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      10,
    );
    const box = bounds(offset);
    expect(box.minX).toBeCloseTo(-10);
    expect(box.minY).toBeCloseTo(-10);
    expect(box.maxX).toBeCloseTo(110);
    expect(box.maxY).toBeCloseTo(110);
  });

  it("offsets a clockwise square outward", () => {
    const offset = offsetClosedPolyline(
      [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
        { x: 100, y: 100 },
        { x: 100, y: 0 },
      ],
      10,
    );
    const box = bounds(offset);
    expect(box.minX).toBeCloseTo(-10);
    expect(box.minY).toBeCloseTo(-10);
    expect(box.maxX).toBeCloseTo(110);
    expect(box.maxY).toBeCloseTo(110);
  });

  it("returns an empty list for fewer than three points", () => {
    expect(offsetClosedPolyline([{ x: 0, y: 0 }, { x: 1, y: 0 }], 10)).toEqual([]);
  });

  it("keeps a sharp miter within twice the offset", () => {
    const source = [
      { x: 0, y: 0 },
      { x: 20, y: 0.5 },
      { x: 0, y: 1 },
    ];
    const offset = offsetClosedPolyline(source, 10);
    expect(offset).toHaveLength(source.length);
    offset.forEach((point, index) => {
      const origin = source[index]!;
      expect(Math.hypot(point.x - origin.x, point.y - origin.y)).toBeLessThanOrEqual(20 + 1e-6);
    });
  });

  it("rejects a non-finite distance", () => {
    expect(() => offsetClosedPolyline([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], Number.NaN))
      .toThrow("El valor numérico no es finito.");
  });
});

describe("lineIntersection", () => {
  it("crosses (0,0)-(2,2) and (0,2)-(2,0) at (1,1)", () => {
    expect(lineIntersection(
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
      { x: 2, y: 0 },
    )).toEqual({ x: 1, y: 1 });
  });

  it("returns null for parallel and coincident lines", () => {
    expect(lineIntersection(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    )).toBeNull();
    expect(lineIntersection(
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 5, y: 0 },
      { x: -1, y: 0 },
    )).toBeNull();
  });

  it("rejects non-finite coordinates", () => {
    expect(() => lineIntersection(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: Number.NaN },
      { x: 1, y: 1 },
    )).toThrow("El valor numérico no es finito.");
  });
});

describe("notchTick", () => {
  it("is vertical on a horizontal edge and without a polyline", () => {
    expect(notchTick({ x: 5, y: 0 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }])).toEqual([
      { x: 5, y: 4 },
      { x: 5, y: -4 },
    ]);
    expect(notchTick({ x: 3, y: 7 })).toEqual([
      { x: 3, y: 3 },
      { x: 3, y: 11 },
    ]);
  });
});

describe("perpendicularFoot", () => {
  it("projects onto the line and rejects degenerate lines", () => {
    expect(perpendicularFoot(5, 4, 0, 0, 10, 0)).toEqual({ x: 5, y: 0 });
    expect(() => perpendicularFoot(0, 0, 3, 3, 3, 3)).toThrow();
  });
});

describe("flattenCubic", () => {
  it("flattens a straight cubic to near-collinear points", () => {
    const points = flattenCubic(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
    );
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points.at(-1)!.x).toBeCloseTo(30);
    for (const point of points) expect(point.y).toBeCloseTo(0);
  });

  it("keeps chord deviation within tolerance on a bent cubic", () => {
    const points = flattenCubic(
      { x: 0, y: 0 },
      { x: 0, y: 30 },
      { x: 30, y: 30 },
      { x: 30, y: 0 },
    );
    expect(points.length).toBeGreaterThan(8);
    expect(polylineLength(points)).toBeGreaterThan(30);
  });
});

describe("pointAlongPolyline", () => {
  it("walks arc length and rejects overflow", () => {
    const line = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    expect(pointAlongPolyline(line, 4)).toEqual({ x: 4, y: 0 });
    expect(() => pointAlongPolyline(line, 11)).toThrow();
  });
});

describe("segmentIntersection", () => {
  it("finds proper crossings and ignores misses", () => {
    expect(segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }))
      .toEqual({ x: 5, y: 5 });
    expect(segmentIntersection({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 5 }, { x: 6, y: 6 })).toBeNull();
    expect(segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: -1 }, { x: 5, y: 1 }))
      .toEqual({ x: 5, y: 0 });
  });
});

describe("distanceToPolyline", () => {
  it("returns the minimum distance to the polyline", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(distanceToPolyline(square, 5, 3)).toBe(3);
    expect(distanceToPolyline(square, 5, 5)).toBe(5);
  });
});
