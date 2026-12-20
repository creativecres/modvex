import { describe, expect, it } from "vitest";
import { SAMPLE_IDS } from "./ids";
import {
  hiddenIds,
  previewAddCurve,
  previewAddMeasurement,
  previewAddNotch,
  previewAddPoint,
  previewAddSegment,
  previewCreateArc,
  previewCreateBlock,
  previewCreateGroup,
  previewCreateSpline,
  previewDeleteBlock,
  previewDeleteGroup,
  previewDeletePiece,
  previewLineIntersection,
  previewMidpoint,
  previewMirrorObjects,
  previewMove,
  previewMovePointLabel,
  previewSetGradeSelection,
  previewMoveObjects,
  previewOpen,
  previewPointAlongPerpendicular,
  previewPointAtAngle,
  previewPointOnBisector,
  previewPointOnLine,
  previewRenameBlock,
  previewReorderPiece,
  previewRotateObjects,
  previewSample,
  previewSave,
  previewSetActiveBlock,
  previewSetGroupMembers,
  previewSetGroupVisible,
  previewSetLiteral,
  previewSetWaist,
  previewSymmetricPoint,
  previewTrianglePoint,
  previewUpdatePiece,
} from "./session";

describe("previewSample", () => {
  const sample = previewSample();
  const document = sample.document!;

  it("builds the quarter-front sample", () => {
    expect(sample.version).toBe(1);
    expect(sample.diagnostics).toEqual([]);
    expect(document.id).toBe("0c790268-28e6-5665-8f45-799a11d2cc99");
    expect(document.name).toBe("Corpiño de ejemplo MODVEX");
    expect(document.pieces).toEqual([{
      id: SAMPLE_IDS.piece,
      name: "Cuarto delantero",
      letter: "A",
      quantity: 1,
      visible: true,
      locked: false,
      seam_mm: 10,
      seam_side: "exterior",
      seam_join: "miter",
      show_seam: true,
      show_stitch: true,
      include_in_layout: true,
      forbid_flip: false,
      show_grainline: true,
      show_pattern_label: true,
      show_piece_label: true,
      grainline: { x1: 99, y1: 40, x2: 99, y2: 360 },
      notches: [],
      offset_x: 0,
      offset_y: 0,
    }]);
    expect(document.construction_points).toHaveLength(8);
    expect(document.segments).toHaveLength(5);
    expect(document.curves).toHaveLength(1);
    expect(document.curves[0]?.id).toBe("3e07ec47-805f-5e54-93cf-698894f7aa45");
    expect(sample.evaluated_measurements).toEqual([
      { key: "waist", magnitude: 700, dimension: { length: 1, angle: 0 } },
      { key: "ease", magnitude: 195, dimension: { length: 1, angle: 0 } },
    ]);
    expect(document.construction_points[0]).toMatchObject({
      id: SAMPLE_IDS.waistQuarter,
      point: { x: 195, y: 0 },
      x_measurement: SAMPLE_IDS.ease,
    });
  });
});

describe("previewSetGradeSelection", () => {
  it("moves the measurement-driven point across sizes", () => {
    const document = previewSample().document!;
    expect(document.grade_dimensions?.[0]?.key).toBe("talla");
    const graded = previewSetGradeSelection(document, [
      { dimension_id: SAMPLE_IDS.talla, value: 46 },
    ]);
    // waist 700 + (46-40)/2*20 = 760 → ease 210
    const quarter = graded.document?.construction_points.find(
      (point) => point.id === SAMPLE_IDS.waistQuarter,
    );
    expect(quarter?.point.x).toBe(210);
    const ease = graded.evaluated_measurements.find((item) => item.key === "ease");
    expect(ease?.magnitude).toBe(210);
    const back = previewSetGradeSelection(graded.document!, [
      { dimension_id: SAMPLE_IDS.talla, value: 40 },
    ]);
    expect(back.document?.construction_points.find(
      (point) => point.id === SAMPLE_IDS.waistQuarter,
    )?.point.x).toBe(195);
  });
});

describe("previewSetWaist", () => {
  it("recomputes ease as waist/4+20 and moves linked X", () => {
    const document = previewSample().document!;
    const updated = previewSetWaist(document, 800);
    const ease = updated.document?.measurements.find((item) => item.key === "ease");
    const waist = updated.document?.measurements.find((item) => item.key === "waist");
    const quarter = updated.document?.construction_points.find((item) => item.id === SAMPLE_IDS.waistQuarter);
    expect(updated.evaluated_measurements.find((item) => item.key === "ease")?.magnitude).toBe(220);
    expect(quarter?.point.x).toBe(220);
    expect(quarter?.point.y).toBe(0);
    expect(quarter?.x_measurement).toBe(SAMPLE_IDS.ease);
    expect(ease?.source).toEqual({ kind: "formula", expression: "measurement.waist / 4 + cm(2)" });
    expect(waist?.source).toEqual({ kind: "literal", value: 800 });
    expect(document.construction_points[0]?.point.x).toBe(195);
  });

  it("moves every point linked to the ease measurement", () => {
    const document = structuredClone(previewSample().document!);
    document.construction_points[1]!.x_measurement = SAMPLE_IDS.ease;
    const updated = previewSetWaist(document, 800);
    expect(updated.document?.construction_points[1]?.point).toEqual({ x: 220, y: 0 });
  });
});

describe("previewMove", () => {
  it("updates coordinates without clearing the measurement link", () => {
    const document = previewSample().document!;
    const moved = previewMove(document, SAMPLE_IDS.waistQuarter, 10, 4);
    expect(moved.document?.construction_points[0]).toMatchObject({
      point: { x: 10, y: 4 },
      x_measurement: SAMPLE_IDS.ease,
    });
    expect(document.construction_points[0]?.point).toEqual({ x: 195, y: 0 });
  });

  it("rejects an unknown point", () => {
    expect(() => previewMove(previewSample().document!, "00000000-0000-4000-8000-000000000000", 0, 0))
      .toThrow("Punto de construcción no disponible.");
  });

  it("moves and resets a point label offset", () => {
    const document = previewSample().document!;
    const moved = previewMovePointLabel(document, SAMPLE_IDS.centerHem, 12, -20);
    const point = moved.document?.construction_points.find((item) => item.id === SAMPLE_IDS.centerHem);
    expect(point?.label_dx).toBe(12);
    expect(point?.label_dy).toBe(-20);
    const reset = previewMovePointLabel(moved.document!, SAMPLE_IDS.centerHem, null, null);
    const cleared = reset.document?.construction_points.find((item) => item.id === SAMPLE_IDS.centerHem);
    expect(cleared?.label_dx).toBeNull();
    expect(cleared?.label_dy).toBeNull();
  });

  it("refuses to move a point or curve control of a locked piece", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.locked = true;
    expect(() => previewMove(document, SAMPLE_IDS.centerHem, 4, 5)).toThrow("La pieza está bloqueada.");
    expect(() => previewMove(document, SAMPLE_IDS.neckControl, 4, 5)).toThrow("La pieza está bloqueada.");
    expect(document.construction_points.find((point) => point.id === SAMPLE_IDS.centerHem)?.point).toEqual({
      x: 0,
      y: 0,
    });
    expect(document.construction_points.find((point) => point.id === SAMPLE_IDS.neckControl)?.point).toEqual({
      x: 28,
      y: 430,
    });
  });

  it("moves a point after the piece is unlocked", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0]!.locked = true;
    const unlocked = previewUpdatePiece(document, SAMPLE_IDS.piece, { locked: false });
    const moved = previewMove(unlocked.document!, SAMPLE_IDS.centerHem, 4, 5);
    expect(moved.document?.construction_points.find((point) => point.id === SAMPLE_IDS.centerHem)?.point).toEqual({
      x: 4,
      y: 5,
    });
  });
});

describe("previewSave and previewOpen", () => {
  it("round-trips the sample document", () => {
    const document = previewSample().document!;
    const saved = previewSave(document);
    const parsed = JSON.parse(saved) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([
      "schema_version",
      "id",
      "name",
      "measurements",
      "construction_points",
      "blocks",
      "active_block",
      "pieces",
      "segments",
      "curves",
      "grade_dimensions",
      "grade_selection",
    ]);
    expect(saved).toContain('"x_measurement": null');
    expect(saved).toContain('"expression": "measurement.waist / 4 + cm(2)"');
    expect(saved).toContain('\n  "schema_version": 1');
    expect(previewOpen(saved).document).toEqual(document);
    const piece = previewOpen(saved).document?.pieces[0];
    expect(piece?.letter).toBe("A");
    expect(piece?.quantity).toBe(1);
    expect(piece?.seam_mm).toBe(10);
  });

  it("manages draft blocks end to end", () => {
    const document = previewSample().document!;
    // Migration stamped every sample object on the default block.
    const block = document.blocks?.[0];
    expect(block?.name).toBe("Bloque 1");
    expect(document.active_block).toBe(block?.id);
    expect(document.construction_points.every((point) => point.block_id === block?.id)).toBe(true);

    // A new block becomes active and collects new objects.
    const created = previewCreateBlock(document, "Espalda").document!;
    const second = created.blocks![1]!;
    expect(created.active_block).toBe(second.id);
    const moved = previewSetActiveBlock(created, second.id).document!;
    const added = previewAddPoint(moved, 400, 40).document!;
    const fresh = added.construction_points.at(-1)!;
    expect(fresh.block_id).toBe(second.id);

    // Rename + guard rails.
    const renamed = previewRenameBlock(added, second.id, "Delantero").document!;
    expect(renamed.blocks![1]!.name).toBe("Delantero");
    expect(() => previewRenameBlock(added, second.id, "  ")).toThrow();

    // Cannot delete the block that holds the new point; deleting an empty one works.
    expect(() => previewDeleteBlock(renamed, second.id)).toThrow("construcción");
    const third = previewCreateBlock(renamed, "Extra").document!;
    const empty = third.blocks!.at(-1)!;
    const trimmed = previewDeleteBlock(third, empty.id).document!;
    expect(trimmed.blocks).toHaveLength(2);
    // "Extra" was active; deleting it falls back to the first block.
    expect(trimmed.active_block).toBe(trimmed.blocks![0]!.id);
  });

  it("clones objects on move, rotate, and mirror", () => {
    const document = previewSample().document!;
    const segment = document.segments[0]!;
    const points = document.construction_points.length;

    // Move: picking a segment clones its endpoints automatically.
    const moved = previewMoveObjects(document, [], [segment.id], [], 50, -20).document!;
    expect(moved.construction_points).toHaveLength(points + 2);
    expect(moved.segments).toHaveLength(document.segments.length + 1);
    const start = moved.construction_points.find((p) => p.id === segment.start_id)!;
    const cloneSeg = moved.segments.at(-1)!;
    const cloneStart = moved.construction_points.find((p) => p.id === cloneSeg.start_id)!;
    expect(cloneStart.point.x).toBeCloseTo(start.point.x + 50);
    expect(cloneStart.point.y).toBeCloseTo(start.point.y - 20);
    expect(cloneStart.name).toBe(`${start.name}'`);
    expect(cloneSeg.block_id).toBe(segment.block_id);
    expect(() => previewMoveObjects(document, [], [], [], 0, 0)).toThrow("construcción");

    // Rotate a point 90° around another.
    const doc2 = previewAddPoint(previewSample().document!, 0, 0).document!;
    const center = doc2.construction_points.at(-1)!.id;
    const target = doc2.construction_points[0]!.id;
    const rotated = previewRotateObjects(doc2, [target], [], [], center, 90).document!;
    const rp = rotated.construction_points.at(-1)!;
    const c = rotated.construction_points.find((p) => p.id === center)!.point;
    const o = rotated.construction_points.find((p) => p.id === target)!.point;
    const angle = Math.atan2(rp.point.y - c.y, rp.point.x - c.x) - Math.atan2(o.y - c.y, o.x - c.x);
    expect(Math.abs(Math.sin(angle))).toBeCloseTo(1, 5);

    // Mirror across the x axis (two axis points).
    const mirrored = previewMirrorObjects(
      rotated,
      [rp.id],
      [],
      [],
      center, // axis through center…
      doc2.construction_points.find((p) => p.id !== center && Math.abs(p.point.y - c.y) < 1e-9)?.id
        ?? rp.id,
    ).document!;
    expect(mirrored.construction_points).toHaveLength(rotated.construction_points.length + 1);
  });

  it("builds bisector, symmetric, triangle, shoulder points and an arc", () => {
    let document = previewSample().document!;
    // Helper base: origin + east + north points.
    document = previewAddPoint(document, 500, 500).document!;
    const origin = document.construction_points.at(-1)!.id;
    document = previewAddPoint(document, 510, 500).document!;
    const east = document.construction_points.at(-1)!.id;
    document = previewAddPoint(document, 500, 510).document!;
    const north = document.construction_points.at(-1)!.id;

    // Bisector of the right angle at the origin, √2·10 mm out → (510, 510).
    const bisected = previewPointOnBisector(document, east, origin, north, Math.SQRT2 * 10)
      .document!.construction_points.at(-1)!;
    expect(bisected.point.x).toBeCloseTo(510, 6);
    expect(bisected.point.y).toBeCloseTo(510, 6);
    expect(() => previewPointOnBisector(document, east, east, north, 10)).toThrow("distintos");

    // Symmetric of east through the origin.
    const mirrored = previewSymmetricPoint(document, east, origin)
      .document!.construction_points.at(-1)!;
    expect(mirrored.point.x).toBeCloseTo(490, 6);
    expect(mirrored.point.y).toBeCloseTo(500, 6);

    // Triangle apex on the left of origin→east with legs 10.
    const apex = previewTrianglePoint(document, origin, east, 10, 10)
      .document!.construction_points.at(-1)!;
    expect(apex.point.x).toBeCloseTo(505, 6);
    expect(apex.point.y).toBeCloseTo(500 + Math.sqrt(75), 6);
    expect(() => previewTrianglePoint(document, origin, east, 100, 1)).toThrow("triángulo");

    // Shoulder: +5 mm along the perpendicular to origin→east through north.
    const shoulder = previewPointAlongPerpendicular(document, origin, east, north, 5)
      .document!.construction_points.at(-1)!;
    expect(shoulder.point.x).toBeCloseTo(500, 6);
    expect(shoulder.point.y).toBeCloseTo(515, 6);

    // 180° arc → two chained cubics with endpoints on the circle.
    const arced = previewCreateArc(document, origin, 50, 0, 180).document!;
    expect(arced.curves.length - document.curves.length).toBe(2);
    const newCurves = arced.curves.slice(document.curves.length);
    expect(newCurves[1]!.start_id).toBe(newCurves[0]!.end_id);
    for (const curve of newCurves) {
      for (const id of [curve.start_id, curve.end_id]) {
        const p = arced.construction_points.find((item) => item.id === id)!.point;
        expect(Math.hypot(p.x - 500, p.y - 500)).toBeCloseTo(50, 4);
      }
    }
    expect(() => previewCreateArc(document, origin, -1, 0, 90)).toThrow("positivo");
    expect(() => previewCreateArc(document, origin, 50, 0, 0)).toThrow("barrido");
  });

  it("rejects malformed JSON and a future schema", () => {
    expect(() => previewOpen("{")).toThrow("El JSON del proyecto está mal formado.");
    expect(() => previewOpen('{"schema_version":2}')).toThrow("El proyecto usa un esquema futuro.");
    expect(() => previewOpen('{"schema_version":0}')).toThrow("El esquema del proyecto no es compatible.");
  });

  it("keeps an unknown formula verbatim and reports it", () => {
    const document = structuredClone(previewSample().document!);
    document.measurements.push({
      id: "11111111-1111-4111-8111-111111111111",
      key: "custom",
      dimension: { length: 1, angle: 0 },
      source: { kind: "formula", expression: "measurement.waist / 2" },
    });
    const opened = previewOpen(previewSave(document));
    expect(opened.document?.measurements.find((item) => item.key === "custom")?.source).toEqual({
      kind: "formula",
      expression: "measurement.waist / 2",
    });
    expect(opened.evaluated_measurements.map((item) => item.key)).toEqual(["waist", "ease"]);
    expect(opened.diagnostics).toContainEqual({
      code: "FORMULA_PREVIEW",
      severity: "warning",
      message: "La fórmula no se evalúa en la vista previa.",
      subject: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("rejects coordinates outside 1e12 and a missing link field", () => {
    const parsed = JSON.parse(previewSave(previewSample().document!)) as {
      construction_points: { point: { x: number }; x_measurement?: string | null }[];
    };
    parsed.construction_points[0]!.point.x = 1e12 + 1;
    expect(() => previewOpen(JSON.stringify(parsed))).toThrow("Las coordenadas del proyecto no son válidas.");
    parsed.construction_points[0]!.point.x = 1e12;
    expect(previewOpen(JSON.stringify(parsed)).document?.construction_points[0]?.point.x).toBe(1e12);
    delete parsed.construction_points[0]!.x_measurement;
    expect(() => previewOpen(JSON.stringify(parsed))).toThrow("El JSON del proyecto está mal formado.");
  });

  it("defaults a name-only piece and rejects a mistyped seam field", () => {
    const base = {
      schema_version: 1,
      id: SAMPLE_IDS.document,
      name: "viejo",
      measurements: [],
      construction_points: [],
      pieces: [{ id: SAMPLE_IDS.piece, name: "Solo nombre" }],
    };
    expect(previewOpen(JSON.stringify(base)).document?.pieces[0]).toEqual({
      id: SAMPLE_IDS.piece,
      name: "Solo nombre",
      letter: "",
      quantity: 1,
      visible: true,
      locked: false,
      seam_mm: 10,
      seam_side: "exterior",
      seam_join: "miter",
      show_seam: true,
      show_stitch: true,
      include_in_layout: true,
      forbid_flip: false,
      show_grainline: true,
      show_pattern_label: true,
      show_piece_label: true,
      grainline: null,
      notches: [],
      offset_x: 0,
      offset_y: 0,
    });
    expect(() => previewOpen(JSON.stringify({
      ...base,
      pieces: [{ id: SAMPLE_IDS.piece, name: "Solo nombre", letter: 1 }],
    }))).toThrow("El JSON del proyecto está mal formado.");
    expect(() => previewOpen(JSON.stringify({
      ...base,
      pieces: [{ id: SAMPLE_IDS.piece, name: "Solo nombre", quantity: "1" }],
    }))).toThrow("El JSON del proyecto está mal formado.");
    expect(() => previewOpen(JSON.stringify({
      ...base,
      pieces: [{ id: SAMPLE_IDS.piece, name: "Solo nombre", visible: "si" }],
    }))).toThrow("El JSON del proyecto está mal formado.");
  });

  it("round-trips stitch, grainline, labels, layout, and a notch", () => {
    const document = structuredClone(previewSample().document!);
    document.pieces[0] = {
      ...document.pieces[0]!,
      show_stitch: false,
      show_grainline: false,
      include_in_layout: false,
      forbid_flip: true,
      show_pattern_label: false,
      show_piece_label: false,
      grainline: { x1: 1, y1: 2, x2: 3, y2: 4 },
      notches: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", point_id: SAMPLE_IDS.centerHem, kind: "slit" }],
    };
    expect(previewOpen(previewSave(document)).document).toEqual(document);
  });
});

describe("previewUpdatePiece", () => {
  it("rejects a non-finite margin and an unknown piece", () => {
    const document = previewSample().document!;
    expect(() => previewUpdatePiece(document, SAMPLE_IDS.piece, { seam_mm: Number.NaN }))
      .toThrow("El valor numérico no es finito.");
    expect(() => previewUpdatePiece(document, SAMPLE_IDS.piece, { quantity: Number.POSITIVE_INFINITY }))
      .toThrow("El valor numérico no es finito.");
    expect(() => previewUpdatePiece(document, "00000000-0000-4000-8000-000000000099", { name: "Otra" }))
      .toThrow("La pieza no está disponible.");
    expect(document.pieces[0]?.seam_mm).toBe(10);
    expect(document.pieces[0]?.name).toBe("Cuarto delantero");
  });
});

describe("preview geometry commands", () => {
  const document = previewSample().document!;

  it("adds a point, segment, and curve on the quarter-front piece", () => {
    const withPoint = previewAddPoint(document, 10, 20);
    expect(withPoint.document?.construction_points).toHaveLength(9);
    expect(withPoint.document?.pieces).toEqual(document.pieces);
    expect(withPoint.document?.construction_points.at(-1)).toMatchObject({
      name: "Punto 1",
      point: { x: 10, y: 20 },
      x_measurement: null,
    });
    expect(withPoint.document?.construction_points.at(-1)?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    const again = previewAddPoint(withPoint.document!, 3, 4);
    expect(again.document?.construction_points.at(-1)?.name).toBe("Punto 2");

    const start = document.construction_points[1]!.id;
    const end = document.construction_points[2]!.id;
    const withSegment = previewAddSegment(document, start, end);
    expect(withSegment.document?.segments).toHaveLength(6);
    expect(withSegment.document?.segments.at(-1)?.piece_id).toBe(SAMPLE_IDS.piece);

    const withCurve = previewAddCurve(document, start, end, start, end);
    expect(withCurve.document?.curves).toHaveLength(2);
    expect(withCurve.document?.curves.at(-1)?.piece_id).toBe(SAMPLE_IDS.piece);
    expect(document.segments).toHaveLength(5);
    expect(document.curves).toHaveLength(1);
  });

  it("creates Pieza 1 when the document has no piece", () => {
    const opened = previewOpen(JSON.stringify({
      schema_version: 1,
      id: SAMPLE_IDS.document,
      name: "vacio",
      measurements: [],
      construction_points: [],
    }));
    expect(opened.document).toMatchObject({ pieces: [], segments: [], curves: [] });
    const added = previewAddPoint(opened.document!, 4, 5);
    expect(added.document?.pieces[0]).toMatchObject({
      name: "Pieza 1",
      letter: "",
      quantity: 1,
      seam_mm: 10,
    });
    const pieceId = added.document?.pieces[0]?.id;
    const pointId = added.document?.construction_points[0]?.id ?? "";
    const withSegment = previewAddSegment(added.document!, pointId, pointId);
    expect(withSegment.document?.segments[0]?.piece_id).toBe(pieceId);
  });

  it("rejects a segment that does not use construction points", () => {
    expect(() => previewAddSegment(document, "missing", document.construction_points[0]!.id))
      .toThrow("Punto de construcción no disponible.");
    expect(() => previewAddCurve(
      document,
      document.construction_points[0]!.id,
      "missing",
      document.construction_points[1]!.id,
      document.construction_points[2]!.id,
    )).toThrow("Punto de construcción no disponible.");
  });
});

describe("preview construction points", () => {
  const document = previewSample().document!;

  it("creates an A-point and a segment at a distance and angle", () => {
    const updated = previewPointAtAngle(document, SAMPLE_IDS.centerHem, 10, 0);
    const created = updated.document?.construction_points.at(-1);
    expect(updated.document?.construction_points).toHaveLength(9);
    expect(created).toMatchObject({
      name: "A1",
      point: { x: 10, y: 0 },
      x_measurement: null,
    });
    expect(updated.document?.segments).toHaveLength(6);
    expect(updated.document?.segments.at(-1)).toMatchObject({
      piece_id: SAMPLE_IDS.piece,
      start_id: SAMPLE_IDS.centerHem,
      end_id: created?.id,
    });
    expect(updated.document?.construction_points.slice(0, 8).map((point) => point.name)).toEqual(
      document.construction_points.map((point) => point.name),
    );
    expect(document.construction_points).toHaveLength(8);
    expect(document.segments).toHaveLength(5);
  });

  it("does not add a point when the lines are parallel", () => {
    const withPoint = previewAddPoint(document, 0, 120);
    const working = withPoint.document!;
    const beforePoints = working.construction_points.length;
    const beforeSegments = working.segments.length;
    expect(() => previewLineIntersection(
      working,
      SAMPLE_IDS.centerHem,
      SAMPLE_IDS.waistQuarter,
      SAMPLE_IDS.sideHip,
      working.construction_points.at(-1)!.id,
    )).toThrow("Las líneas son paralelas.");
    expect(working.construction_points).toHaveLength(beforePoints);
    expect(working.segments).toHaveLength(beforeSegments);
    expect(working.construction_points.at(-1)?.name).toBe("Punto 1");
  });

  it("extends a point along a line and names the next free A-number", () => {
    const renamed = structuredClone(document);
    renamed.construction_points[0]!.name = "A2";
    const withEnd = previewAddPoint(renamed, 10, 0);
    const endId = withEnd.document?.construction_points.at(-1)?.id ?? "";
    const updated = previewPointOnLine(withEnd.document!, SAMPLE_IDS.centerHem, endId, 25);
    expect(updated.document?.construction_points.at(-1)).toMatchObject({
      name: "A1",
      point: { x: 25, y: 0 },
    });
    expect(updated.document?.construction_points[0]?.name).toBe("A2");
    expect(updated.document?.segments).toHaveLength(6);
    expect(updated.document?.segments.at(-1)?.start_id).toBe(SAMPLE_IDS.centerHem);
    const again = previewMidpoint(updated.document!, SAMPLE_IDS.centerHem, SAMPLE_IDS.waistQuarter);
    expect(again.document?.construction_points.at(-1)).toMatchObject({
      name: "A3",
      point: { x: 97.5, y: 0 },
    });
    expect(again.document?.segments).toHaveLength(updated.document!.segments.length);
  });

  it("adds only the intersection point", () => {
    let working = document;
    working = previewAddPoint(working, 2, 2).document!;
    working = previewAddPoint(working, 0, 2).document!;
    working = previewAddPoint(working, 2, 0).document!;
    const added = working.construction_points;
    const updated = previewLineIntersection(
      working,
      SAMPLE_IDS.centerHem,
      added.at(-3)!.id,
      added.at(-2)!.id,
      added.at(-1)!.id,
    );
    expect(updated.document?.construction_points.at(-1)).toMatchObject({
      name: "A1",
      point: { x: 1, y: 1 },
    });
    expect(updated.document?.construction_points).toHaveLength(working.construction_points.length + 1);
    expect(updated.document?.segments).toHaveLength(working.segments.length);
  });
});

describe("previewReorderPiece", () => {
  it("moves a piece up and down, and leaves an edge or a single piece in place", () => {
    const document = structuredClone(previewSample().document!);
    const second = "22222222-2222-4222-8222-222222222222";
    document.pieces.push({ id: second, name: "Espalda" });
    const raised = previewReorderPiece(document, SAMPLE_IDS.piece, "up");
    expect(raised.document?.pieces.map((piece) => piece.id)).toEqual([second, SAMPLE_IDS.piece]);
    const lowered = previewReorderPiece(raised.document!, SAMPLE_IDS.piece, "down");
    expect(lowered.document?.pieces.map((piece) => piece.id)).toEqual([SAMPLE_IDS.piece, second]);
    expect(previewReorderPiece(document, second, "up").document?.pieces.map((piece) => piece.id))
      .toEqual([SAMPLE_IDS.piece, second]);
    expect(previewReorderPiece(document, SAMPLE_IDS.piece, "down").document?.pieces.map((piece) => piece.id))
      .toEqual([SAMPLE_IDS.piece, second]);
    const single = previewSample().document!;
    expect(previewReorderPiece(single, SAMPLE_IDS.piece, "up").document?.pieces).toHaveLength(1);
    expect(previewReorderPiece(single, SAMPLE_IDS.piece, "down").document?.pieces.map((piece) => piece.id))
      .toEqual([SAMPLE_IDS.piece]);
    expect(() => previewReorderPiece(single, "00000000-0000-4000-8000-000000000099", "up"))
      .toThrow("La pieza no está disponible.");
    expect(document.pieces.map((piece) => piece.id)).toEqual([SAMPLE_IDS.piece, second]);
  });
});

describe("previewDeletePiece", () => {
  it("removes the piece and its lines and keeps construction points", () => {
    const document = structuredClone(previewSample().document!);
    const second = "22222222-2222-4222-8222-222222222222";
    const segmentId = "33333333-3333-4333-8333-333333333333";
    document.pieces.push({ id: second, name: "Otra" });
    document.segments.push({
      id: segmentId,
      piece_id: second,
      start_id: SAMPLE_IDS.centerHem,
      end_id: SAMPLE_IDS.sideHip,
    });
    const before = structuredClone(document);
    const deleted = previewDeletePiece(document, SAMPLE_IDS.piece);
    expect(deleted.document?.pieces.map((piece) => piece.id)).toEqual([second]);
    expect(deleted.document?.segments.map((segment) => segment.id)).toEqual([segmentId]);
    expect(deleted.document?.curves).toEqual([]);
    expect(deleted.document?.construction_points).toHaveLength(8);
    expect(document).toEqual(before);
    expect(() => previewDeletePiece(document, "00000000-0000-4000-8000-000000000099"))
      .toThrow("La pieza no está disponible.");
    expect(document).toEqual(before);
  });
});

describe("previewAddMeasurement", () => {
  it("adds a literal measurement and round-trips it", () => {
    const document = previewSample().document!;
    const added = previewAddMeasurement(document, "pecho", 900);
    expect(added.evaluated_measurements.find((item) => item.key === "ease")?.magnitude).toBe(195);
    expect(added.document?.measurements.find((item) => item.key === "waist")?.source).toEqual({
      kind: "literal",
      value: 700,
    });
    const opened = previewOpen(previewSave(added.document!));
    expect(opened.document?.measurements.find((item) => item.key === "pecho")?.source).toEqual({
      kind: "literal",
      value: 900,
    });
  });

  it("rejects a duplicate measurement name without changing the caller", () => {
    const added = previewAddMeasurement(previewSample().document!, "pecho", 900).document!;
    const before = structuredClone(added);
    expect(() => previewAddMeasurement(added, "pecho", 910)).toThrow("La medida ya existe.");
    expect(added).toEqual(before);
  });

  it("rejects an empty measurement name", () => {
    const document = previewSample().document!;
    expect(() => previewAddMeasurement(document, "   ", 900)).toThrow("La medida necesita un nombre.");
    expect(document.measurements.map((item) => item.key)).toEqual(["waist", "ease"]);
  });
});

describe("previewSetLiteral", () => {
  it("updates another literal and refuses the waist key", () => {
    const document = previewSample().document!;
    const added = previewAddMeasurement(document, "pecho", 900).document!;
    const updated = previewSetLiteral(added, "pecho", 910);
    expect(updated.evaluated_measurements.find((item) => item.key === "ease")?.magnitude).toBe(195);
    expect(updated.document?.construction_points.find((point) => point.id === SAMPLE_IDS.waistQuarter)?.point.x)
      .toBe(195);
    const opened = previewOpen(previewSave(updated.document!));
    expect(opened.document?.measurements.find((item) => item.key === "pecho")?.source).toEqual({
      kind: "literal",
      value: 910,
    });
    expect(() => previewSetLiteral(document, "waist", 100)).toThrow(
      "La cintura se actualiza con la medida de cintura.",
    );
    expect(document.measurements.find((item) => item.key === "waist")?.source).toEqual({
      kind: "literal",
      value: 700,
    });
  });
});

describe("previewAddNotch", () => {
  it("does not append a second notch on the same point", () => {
    const document = previewSample().document!;
    const first = previewAddNotch(document, SAMPLE_IDS.piece, SAMPLE_IDS.centerHem);
    const second = previewAddNotch(first.document!, SAMPLE_IDS.piece, SAMPLE_IDS.centerHem);
    expect(second.document?.pieces[0]?.notches).toHaveLength(1);
    expect(second.document?.pieces[0]?.notches?.[0]?.id).toBe(first.document?.pieces[0]?.notches?.[0]?.id);
    expect(second.document?.pieces[0]?.notches?.[0]?.point_id).toBe(SAMPLE_IDS.centerHem);
    const third = previewAddNotch(second.document!, SAMPLE_IDS.piece, SAMPLE_IDS.centerNeck);
    expect(third.document?.pieces[0]?.notches).toHaveLength(2);
    expect(() => previewAddNotch(document, SAMPLE_IDS.piece, "00000000-0000-4000-8000-000000000099"))
      .toThrow("Punto de construcción no disponible.");
    expect(() => previewAddNotch(document, "00000000-0000-4000-8000-000000000088", SAMPLE_IDS.centerHem))
      .toThrow("La pieza no está disponible.");
    expect(document.pieces[0]?.notches).toEqual([]);
  });
});

describe("object groups", () => {
  it("hides members when the group is hidden and forgets deleted objects", () => {
    const document = previewSample().document!;
    const pointId = SAMPLE_IDS.centerHem;
    const withGroup = previewCreateGroup(document, "Grid").document!;
    const group = withGroup.groups![0]!;
    const membered = previewSetGroupMembers(withGroup, group.id, [pointId], [], []).document!;
    expect(hiddenIds(membered).has(pointId)).toBe(false);
    const hidden = previewSetGroupVisible(membered, group.id, false).document!;
    expect(hiddenIds(hidden).has(pointId)).toBe(true);
    const shown = previewDeleteGroup(hidden, group.id).document!;
    expect(hiddenIds(shown).has(pointId)).toBe(false);
    expect(() =>
      previewSetGroupMembers(shown, group.id, [pointId], [], []),
    ).toThrow("El grupo no existe.");
  });

  it("round-trips groups through save/open", () => {
    const document = previewCreateGroup(previewSample().document!, "Front").document!;
    const restored = previewOpen(previewSave(document)).document!;
    expect(restored.groups?.[0]?.name).toBe("Front");
    expect(restored.groups?.[0]?.visible).toBe(true);
  });
});

describe("previewCreateSpline", () => {
  it("chains cubics through the clicked points", () => {
    const document = previewSample().document!;
    const ids = [SAMPLE_IDS.centerHem, SAMPLE_IDS.waistQuarter, SAMPLE_IDS.sideHip];
    const next = previewCreateSpline(document, ids).document!;
    expect(next.curves.length).toBe(document.curves.length + 2);
    expect(next.construction_points.length).toBe(document.construction_points.length + 4);
    const [first, second] = next.curves.slice(-2);
    expect(first.start_id).toBe(ids[0]);
    expect(first.end_id).toBe(ids[1]);
    expect(second.start_id).toBe(ids[1]);
    expect(second.end_id).toBe(ids[2]);
    expect(() => previewCreateSpline(document, [ids[0]!])).toThrow("al menos dos puntos");
  });
});
