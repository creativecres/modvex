import type {
  ConstructionPoint,
  CubicCurve,
  Increment,
  ObjectGroup,
  PatternDocument,
  Piece,
  StraightSegment,
} from "../api";
import { evaluateExpression } from "./formula";

/**
 * Seamly2D/Valentina file importer (.val patterns, .vit/.smis measurements).
 *
 * Coordinates: .val stores points in the file's unit with y DOWN and angles
 * counter-clockwise from +x. MODVEX is y-up; because our angle convention is
 * the mirror image of Qt's, degree values transfer unchanged and positions
 * convert with y_up = -y_down.
 *
 * The importer resolves every tool to literal coordinates at import time —
 * the .val model is the geometry, our model stores positions.
 */

export interface MeasurementsImport {
  /** Measurement key → millimetres. */
  values: Map<string, number>;
  unit: string;
}

export interface ValImportResult {
  document: PatternDocument;
  warnings: string[];
  stats: { points: number; segments: number; curves: number; pieces: number; increments: number };
}

/** Parse a .vit/.smis measurement file into name → mm. */
export function importMeasurementsXml(source: string): MeasurementsImport {
  const doc = parseXml(source);
  const root = doc.documentElement;
  if (!root || (root.tagName !== "vit" && root.tagName !== "smis" && root.tagName !== "vst")) {
    throw new Error("No es un archivo de medidas Seamly (se esperaba <vit>, <smis> o <vst>).");
  }
  const unit = textOf(root, "unit") ?? "cm";
  const factor = unitFactor(unit);
  const values = new Map<string, number>();
  for (const m of descendants(root, "m")) {
    const name = m.getAttribute("name");
    const value = Number(m.getAttribute("value"));
    if (name && Number.isFinite(value)) values.set(name, value * factor);
  }
  if (values.size === 0) throw new Error("El archivo no contiene medidas (<m name=… value=…>).");
  return { values, unit };
}

// ---------------------------------------------------------------------------

interface Ctx {
  unitFactor: number;
  warnings: string[];
  /** .val numeric id → imported MODVEX id. */
  objectIds: Map<string, string>;
  /** .val numeric id → position in MODVEX y-up mm. */
  positions: Map<string, { x: number; y: number }>;
  /** .val point name → .val numeric id (for Line_A_B / AngleLine_A_B). */
  names: Map<string, string>;
  /** Formula scope: measurements + #increments + line variables. */
  values: Map<string, number>;
  document: PatternDocument;
  /** modeling id → calculation object id, per draw block. */
  modeling: Map<string, string>;
}

const LENGTH_DIM = { length: 1, angle: 0 };

export function importValXml(source: string, seed?: ReadonlyMap<string, number>): ValImportResult {
  const doc = parseXml(source);
  const root = doc.documentElement;
  if (!root || root.tagName !== "pattern") {
    throw new Error("No es un patrón Seamly (se esperaba <pattern>).");
  }
  const unit = textOf(root, "unit") ?? "cm";
  const factor = unitFactor(unit);
  // Formula scope is in FILE units (a bare `length="5"` means 5cm in a cm file).
  const seedUnits = new Map<string, number>();
  if (seed) for (const [k, v] of seed) seedUnits.set(k, v / factor);
  const ctx: Ctx = {
    unitFactor: factor,
    warnings: [],
    objectIds: new Map(),
    positions: new Map(),
    names: new Map(),
    values: seedUnits,
    document: {
      schema_version: 1,
      id: crypto.randomUUID(),
      name: textOf(root, "pattern-name") || textOf(root, "patternName") || root.tagName,
      measurements: [],
      increments: [],
      construction_points: [],
      pieces: [],
      segments: [],
      curves: [],
      blocks: [],
      groups: [],
    },
    modeling: new Map(),
  };
  const label = textOf(root, "pattern-label") ?? textOf(root, "pattern-name");
  if (label) ctx.document.name = label;

  importIncrements(root, ctx);

  for (const draw of children(root, "draw")) {
    importDraw(draw, ctx);
  }
  // .val id → imported geometry for groups (created after all draws)
  for (const groupsEl of children(root, "groups")) {
    for (const g of children(groupsEl, "group")) importGroup(g, ctx);
  }
  const stats = {
    points: ctx.document.construction_points.length,
    segments: ctx.document.segments.length,
    curves: ctx.document.curves.length,
    pieces: ctx.document.pieces.length,
    increments: (ctx.document.increments ?? []).length,
  };
  if (stats.points === 0) {
    throw new Error("El .val no contiene puntos importables.");
  }
  return { document: ctx.document, warnings: ctx.warnings, stats };
}

// ---------------------------------------------------------------------------

function importDraw(draw: XmlLike, ctx: Ctx) {
  const blockId = crypto.randomUUID();
  ctx.document.blocks!.push({ id: blockId, name: draw.getAttribute("name") || "Bloque" });
  ctx.document.active_block = ctx.document.active_block ?? blockId;
  ctx.modeling = new Map();
  for (const calc of children(draw, "calculation")) {
    // Two passes: .val ids are a flat sequence and objects may reference
    // forward ids (a <line> can appear before the <point> it joins).
    const elements = Array.from(calc.children);
    const pass = (tags: string[]) =>
      elements.filter((el) => tags.includes(el.tagName));
    for (const el of pass(["point"])) importCalcObject(el, blockId, ctx);
    for (const el of pass(["spline", "arc", "elArc"])) importCalcObject(el, blockId, ctx);
    for (const el of pass(["line", "operation"])) importCalcObject(el, blockId, ctx);
    for (const el of elements.filter(
      (item) => !["point", "spline", "arc", "elArc", "line", "operation"].includes(item.tagName),
    )) {
      importCalcObject(el, blockId, ctx);
    }
  }
  for (const modeling of children(draw, "modeling")) {
    for (const el of Array.from(modeling.children)) {
      const id = el.getAttribute("id");
      const objectId = el.getAttribute("idObject");
      if (id && objectId) ctx.modeling.set(id, objectId);
    }
  }
  for (const details of children(draw, "details")) {
    for (const detail of children(details, "detail")) {
      importDetail(detail, blockId, ctx);
    }
  }
  for (const groupsEl of children(draw, "groups")) {
    for (const g of children(groupsEl, "group")) importGroup(g, ctx);
  }
}

function importCalcObject(el: XmlLike, blockId: string, ctx: Ctx) {
  switch (el.tagName) {
    case "point":
      importPoint(el, blockId, ctx);
      return;
    case "line":
      importLine(el, blockId, ctx);
      return;
    case "spline":
      importSpline(el, blockId, ctx);
      return;
    case "arc":
    case "elArc":
      importArc(el, el.tagName === "elArc", blockId, ctx);
      return;
    case "operation":
      importOperation(el, blockId, ctx);
      return;
    default:
      ctx.warnings.push(`Elemento <${el.tagName}> no reconocido — se omite.`);
  }
}

// ---------------------------------------------------------------------------
// Points

function importPoint(el: XmlLike, blockId: string, ctx: Ctx) {
  const type = el.getAttribute("type") ?? "single";
  if (type === "trueDarts") {
    importTrueDart(el, blockId, ctx);
    return;
  }
  const name = el.getAttribute("name") ?? "?";
  const pos = pointPosition(el, type, ctx);
  if (!pos) {
    ctx.warnings.push(`Punto ${name} (${type}) — no se pudo resolver, se omite.`);
    return;
  }
  const id = crypto.randomUUID();
  const valId = el.getAttribute("id")!;
  const u = ctx.unitFactor;
  const point: ConstructionPoint = {
    id,
    name,
    point: { x: pos.x, y: pos.y },
    x_measurement: null,
    block_id: blockId,
    label_dx: num(el, "mx") !== null ? num(el, "mx")! * u : null,
    label_dy: num(el, "my") !== null ? -num(el, "my")! * u : null,
  };
  ctx.document.construction_points.push(point);
  ctx.objectIds.set(valId, id);
  ctx.positions.set(valId, { x: pos.x, y: pos.y });
  ctx.names.set(name, valId);
}

function pointPosition(el: XmlLike, type: string, ctx: Ctx): { x: number; y: number } | null {
  const u = ctx.unitFactor;
  const get = (attr: string) => ctx.positions.get(el.getAttribute(attr) ?? "") ?? null;
  const evalPlain = (attr: string, currentLength?: number): number | null => {
    const raw = el.getAttribute(attr);
    if (raw === null) return null;
    const values = resolveLineVars(raw, ctx, currentLength);
    return evaluateExpression(raw, values);
  };
  /** Length/distance attribute: formula is in file units → mm. */
  const evalLen = (attr: string, currentLength?: number): number | null => {
    const v = evalPlain(attr, currentLength !== undefined ? currentLength / u : undefined);
    return v === null ? null : v * u;
  };

  switch (type) {
    case "single": {
      const x = num(el, "x");
      const y = num(el, "y");
      return x !== null && y !== null ? { x: x * u, y: -y * u } : null;
    }
    case "endLine": {
      const base = get("basePoint");
      const length = evalLen("length");
      const angle = evalPlain("angle") ?? 0;
      if (!base || length === null) return null;
      return polar(base, length, angle);
    }
    case "alongLine":
    case "alongSegment": {
      const first = get("firstPoint");
      const second = get("secondPoint");
      if (!first || !second) return null;
      const lineLen = dist(first, second);
      const length = evalLen("length", lineLen);
      if (length === null) return null;
      return toward(first, second, length);
    }
    case "normal": {
      const first = get("firstPoint");
      const second = get("secondPoint");
      const length = evalLen("length");
      const angle = evalPlain("angle") ?? 0;
      if (!first || !second || length === null) return null;
      // Qt normalVector: perpendicular through firstPoint, rotated by `angle`.
      const dirAngle = lineAngle(first, second) + 90 + angle;
      return polar(first, length, dirAngle);
    }
    case "bisector": {
      const first = get("firstPoint");
      const second = get("secondPoint");
      const third = get("thirdPoint");
      const length = evalLen("length");
      if (!first || !second || !third || length === null) return null;
      const a1 = lineAngle(second, first);
      const a2 = lineAngle(second, third);
      const bisect = bisectorAngle(a1, a2);
      return polar(second, length, bisect);
    }
    case "pointOfIntersection": {
      const first = get("firstPoint");
      const second = get("secondPoint");
      return first && second ? { x: first.x, y: second.y } : null;
    }
    case "lineIntersect": {
      const a1 = get("p1Line1");
      const a2 = get("p2Line1");
      const b1 = get("p1Line2");
      const b2 = get("p2Line2");
      return a1 && a2 && b1 && b2 ? lineIntersect(a1, a2, b1, b2) : null;
    }
    case "height": {
      const p1 = get("p1Line");
      const p2 = get("p2Line");
      const base = get("basePoint");
      return p1 && p2 && base ? closestOnLine(p1, p2, base) : null;
    }
    case "shoulder": {
      const p1 = get("p1Line");
      const p2 = get("p2Line");
      const shoulder = get("pShoulder");
      const length = evalLen("length");
      if (!p1 || !p2 || !shoulder || length === null || length <= 0) return p2;
      return shoulderPoint(p1, p2, shoulder, length);
    }
    case "triangle": {
      const a1 = get("axisP1");
      const a2 = get("axisP2");
      const first = get("firstPoint");
      const second = get("secondPoint");
      if (!a1 || !a2 || !first || !second) return null;
      return trianglePoint(a1, a2, first, second);
    }
    case "midpoint":
    case "middle": {
      const first = get("firstPoint") ?? get("basePoint");
      const second = get("secondPoint");
      if (!first || !second) return null;
      return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    }
    default:
      return null;
  }
}

/**
 * `.val` formulas reference line variables by point NAME (`Line_A_A1`). Since
 * names only exist for imported points, resolve lazily: scan the expression,
 * and add every Line_X_Y / AngleLine_X_Y the names table can resolve.
 */
function resolveLineVars(
  expression: string,
  ctx: Ctx,
  currentLength?: number,
): Map<string, number> {
  const values = new Map(ctx.values);
  if (currentLength !== undefined) values.set("CurrentLength", currentLength);
  for (const match of expression.matchAll(/(Line|AngleLine)_([A-Za-z0-9_]+?)_([A-Za-z0-9_]+)/g)) {
    const [key, kind, nameA, nameB] = match;
    const a = ctx.names.get(nameA!) && ctx.positions.get(ctx.names.get(nameA!)!)!;
    const b = ctx.names.get(nameB!) && ctx.positions.get(ctx.names.get(nameB!)!)!;
    if (!a || !b) continue;
    values.set(
      key,
      kind === "Line" ? dist(a, b) / ctx.unitFactor : lineAngle(a, b),
    );
  }
  return values;
}

// ---------------------------------------------------------------------------
// Operations (move / rotate / mirror) and true darts

function importOperation(el: XmlLike, blockId: string, ctx: Ctx) {
  const type = el.getAttribute("type") ?? "";
  const suffix = el.getAttribute("suffix") ?? "";
  const srcItems = children(children(el, "source")[0] ?? el, "item");
  const dstItems = children(children(el, "destination")[0] ?? el, "item");
  if (srcItems.length === 0 || dstItems.length === 0) {
    ctx.warnings.push(`Operación ${type} sin items — se omite.`);
    return;
  }
  const get = (attr: string) => ctx.positions.get(el.getAttribute(attr) ?? "") ?? null;
  const evalAttrOp = (attr: string) => {
    const raw = el.getAttribute(attr);
    return raw === null ? null : evaluateExpression(raw, resolveLineVars(raw, ctx));
  };
  const center = get("center");
  const angle = evalAttrOp("angle") ?? evalAttrOp("rotationAngle") ?? 0;
  const lengthUnits = evalAttrOp("length");
  const length = lengthUnits === null ? 0 : lengthUnits * ctx.unitFactor;
  const lineP1 = get("p1Line");
  const lineP2 = get("p2Line");
  const axisType = el.getAttribute("axisType") ?? "vertical";

  const transform = (p: { x: number; y: number }): { x: number; y: number } => {
    switch (type) {
      case "moving":
        return polar(p, length, angle);
      case "rotation": {
        if (!center) return p;
        const rad = (angle * Math.PI) / 180;
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        return {
          x: center.x + dx * Math.cos(rad) - dy * Math.sin(rad),
          y: center.y + dx * Math.sin(rad) + dy * Math.cos(rad),
        };
      }
      case "flippingByAxis": {
        if (!center) return p;
        return axisType.startsWith("h")
          ? { x: p.x, y: 2 * center.y - p.y }
          : { x: 2 * center.x - p.x, y: p.y };
      }
      case "flippingByLine": {
        if (!lineP1 || !lineP2) return p;
        return mirrorAcrossLine(p, lineP1, lineP2);
      }
      default:
        return p;
    }
  };
  if (!["moving", "rotation", "flippingByAxis", "flippingByLine"].includes(type)) {
    ctx.warnings.push(`Operación (${type}) no soportada en la importación — se omite.`);
    return;
  }

  // Destination items pair new .val ids with the source objects they clone
  // (destination.item@idObject is the NEW object id; source.item@idObject is
  // the pre-existing object being transformed).
  const dstToSrc = new Map<string, string>();
  dstItems.forEach((item, i) => {
    const dst = item.getAttribute("idObject");
    const src = srcItems[i]?.getAttribute("idObject");
    if (dst && src) dstToSrc.set(dst, src);
  });
  const srcIdOf = (i: number) => srcItems[i]?.getAttribute("idObject") ?? null;

  // Pass 1: cloned points.
  const dstPointIds = new Map<string, string>(); // dst .val id → MODVEX point id
  dstItems.forEach((item, i) => {
    const dstVal = item.getAttribute("idObject");
    const srcVal = srcIdOf(i);
    if (!dstVal || !srcVal) return;
    const srcPos = ctx.positions.get(srcVal);
    const srcModvex = ctx.objectIds.get(srcVal);
    const isPoint = srcModvex !== undefined
      && ctx.document.construction_points.some((p) => p.id === srcModvex);
    if (!srcPos || !isPoint) return;
    const srcName = ctx.document.construction_points.find((p) => p.id === srcModvex)?.name ?? "P";
    const u = ctx.unitFactor;
    const pos = transform(srcPos);
    const mx = item.getAttribute("mx");
    const my = item.getAttribute("my");
    const created = pushPoint(ctx.document, blockId, `${srcName}${suffix}`, pos);
    if (mx !== null || my !== null) {
      created.label_dx = Number(mx ?? 0) * u;
      created.label_dy = -Number(my ?? 0) * u;
    }
    ctx.positions.set(dstVal, pos);
    ctx.objectIds.set(dstVal, created.id);
    ctx.names.set(created.name, dstVal);
    dstPointIds.set(dstVal, created.id);
  });

  // Pass 2: cloned segments/curves whose endpoints were cloned above.
  dstItems.forEach((item, i) => {
    const srcVal = srcIdOf(i);
    const dstVal = item.getAttribute("idObject");
    if (!srcVal || !dstVal || dstPointIds.has(dstVal)) return;
    const srcModvex = ctx.objectIds.get(srcVal);
    const seg = ctx.document.segments.find((g) => g.id === srcModvex);
    if (seg) {
      const start = mappedDstId(seg.start_id, dstToSrc, dstPointIds, ctx);
      const end = mappedDstId(seg.end_id, dstToSrc, dstPointIds, ctx);
      if (start && end) {
        ctx.document.segments.push({
          id: crypto.randomUUID(),
          piece_id: seg.piece_id,
          start_id: start,
          end_id: end,
          block_id: blockId,
        });
        ctx.objectIds.set(dstVal, ctx.document.segments[ctx.document.segments.length - 1]!.id);
      }
      return;
    }
    const curve = ctx.document.curves.find((c) => c.id === srcModvex);
    if (curve) {
      const ids = [curve.start_id, curve.control_1_id, curve.control_2_id, curve.end_id]
        .map((pid) => mappedDstId(pid, dstToSrc, dstPointIds, ctx));
      if (ids.every((id) => id)) {
        const created: CubicCurve = {
          id: crypto.randomUUID(),
          piece_id: curve.piece_id,
          start_id: ids[0]!,
          control_1_id: ids[1]!,
          control_2_id: ids[2]!,
          end_id: ids[3]!,
          block_id: blockId,
        };
        ctx.document.curves.push(created);
        ctx.objectIds.set(dstVal, created.id);
      }
    }
  });
}

/** .val-id of the cloned point corresponding to a source point id. */
function mappedDstId(
  modvexId: string,
  dstToSrc: Map<string, string>,
  dstPointIds: Map<string, string>,
  ctx: Ctx,
): string | null {
  for (const [dstVal, srcVal] of dstToSrc) {
    if (ctx.objectIds.get(srcVal) === modvexId) return dstPointIds.get(dstVal) ?? null;
  }
  return null;
}

function mirrorAcrossLine(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-12;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  return { x: 2 * (a.x + t * dx) - p.x, y: 2 * (a.y + t * dy) - p.y };
}

/**
 * Seamly's true dart (VToolTrueDarts): dartP2 is the apex; rotates the baseline
 * ray by the dart mouth angle to find both corrected dart points.
 */
function importTrueDart(el: XmlLike, blockId: string, ctx: Ctx) {
  const bl1 = ctx.positions.get(el.getAttribute("baseLineP1") ?? "");
  const bl2 = ctx.positions.get(el.getAttribute("baseLineP2") ?? "");
  const d1 = ctx.positions.get(el.getAttribute("dartP1") ?? "");
  const d2 = ctx.positions.get(el.getAttribute("dartP2") ?? "");
  const d3 = ctx.positions.get(el.getAttribute("dartP3") ?? "");
  if (!bl1 || !bl2 || !d1 || !d2 || !d3) {
    ctx.warnings.push("Pinza real (trueDarts) con puntos no resueltos — se omite.");
    return;
  }
  const normDeg = (a: number) => ((a % 360) + 360) % 360;
  const degrees = normDeg(lineAngle(d2, d3) - lineAngle(d2, d1));
  const blAngle = lineAngle(d2, bl2) + degrees;
  const rayEnd = polar(d2, dist(d2, bl2) || 10, blAngle);
  const p1 = lineIntersect(bl1, rayEnd, d2, d1);
  if (!p1) {
    ctx.warnings.push("Pinza real (trueDarts) sin intersección — se omite.");
    return;
  }
  const p2 = polar(d2, dist(d2, p1), lineAngle(d2, p1) - degrees);
  const u = ctx.unitFactor;
  const mk = (nameAttr: string, mxAttr: string, myAttr: string, pos: { x: number; y: number }) => {
    const point: ConstructionPoint = {
      id: crypto.randomUUID(),
      name: el.getAttribute(nameAttr) ?? "D",
      point: { x: pos.x, y: pos.y },
      x_measurement: null,
      block_id: blockId,
      label_dx: num(el, mxAttr) !== null ? num(el, mxAttr)! * u : null,
      label_dy: num(el, myAttr) !== null ? -num(el, myAttr)! * u : null,
    };
    ctx.document.construction_points.push(point);
    return point;
  };
  const a = mk("name1", "mx1", "my1", p1);
  const b = mk("name2", "mx2", "my2", p2);
  const valId = el.getAttribute("id")!;
  ctx.objectIds.set(valId, a.id);
  ctx.positions.set(valId, p1);
  ctx.names.set(a.name, valId);
  ctx.names.set(b.name, valId);
  const p2id = el.getAttribute("point2");
  if (p2id) {
    ctx.objectIds.set(p2id, b.id);
    ctx.positions.set(p2id, p2);
  }
  // Dart legs become segments so the dart reads as a shape.
  const d2Id = ctx.objectIds.get(el.getAttribute("dartP2") ?? "");
  if (d2Id) {
    ctx.document.segments.push(
      { id: crypto.randomUUID(), piece_id: "", start_id: a.id, end_id: d2Id, block_id: blockId },
      { id: crypto.randomUUID(), piece_id: "", start_id: b.id, end_id: d2Id, block_id: blockId },
    );
  }
}

// ---------------------------------------------------------------------------
// Segments and curves

function importLine(el: XmlLike, blockId: string, ctx: Ctx) {
  const first = ctx.objectIds.get(el.getAttribute("firstPoint") ?? "");
  const second = ctx.objectIds.get(el.getAttribute("secondPoint") ?? "");
  if (!first || !second) {
    ctx.warnings.push("Línea con puntos no resueltos — se omite.");
    return;
  }
  const seg: StraightSegment = {
    id: crypto.randomUUID(),
    piece_id: "",
    start_id: first,
    end_id: second,
    block_id: blockId,
  };
  ctx.document.segments.push(seg);
  ctx.objectIds.set(el.getAttribute("id")!, seg.id);
}

function importSpline(el: XmlLike, blockId: string, ctx: Ctx) {
  const type = el.getAttribute("type") ?? "";
  if (type === "cubicBezier" || el.getAttribute("point4")) {
    const ids = (["point1", "point2", "point3", "point4"] as const).map(
      (attr) => ctx.objectIds.get(el.getAttribute(attr) ?? ""),
    );
    if (ids.some((id) => !id)) {
      ctx.warnings.push("Curva cúbica con puntos no resueltos — se omite.");
      return;
    }
    const curve: CubicCurve = {
      id: crypto.randomUUID(),
      piece_id: "",
      start_id: ids[0]!,
      control_1_id: ids[1]!,
      control_2_id: ids[2]!,
      end_id: ids[3]!,
      block_id: blockId,
    };
    ctx.document.curves.push(curve);
    ctx.objectIds.set(el.getAttribute("id")!, curve.id);
    return;
  }
  // Spline path: pathPoint list with handle angle/length per node → cubic chain.
  const anchors = Array.from(el.querySelectorAll("pathPoint")).map((pp) => ({
    pointId: ctx.objectIds.get(pp.getAttribute("pSpline") ?? ""),
    angle1: evalAttr(pp, "angle1", ctx),
    angle2: evalAttr(pp, "angle2", ctx),
    length1: lenAttr(pp, "length1", ctx),
    length2: lenAttr(pp, "length2", ctx),
  }));
  if (anchors.length < 2 || anchors.some((a) => !a.pointId)) {
    ctx.warnings.push(`Spline (type=${type || "path"}) — no soportado o puntos sin resolver.`);
    return;
  }
  let firstCurve: CubicCurve | null = null;
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i]!;
    const b = anchors[i + 1]!;
    const pa = ctx.document.construction_points.find((p) => p.id === a.pointId)!.point;
    const pb = ctx.document.construction_points.find((p) => p.id === b.pointId)!.point;
    const c1Pos = a.angle2 !== null && a.length2 !== null
      ? polar(pa, a.length2, a.angle2)
      : { x: pa.x + (pb.x - pa.x) / 3, y: pa.y + (pb.y - pa.y) / 3 };
    const c2Pos = b.angle1 !== null && b.length1 !== null
      ? polar(pb, b.length1, b.angle1 + 180)
      : { x: pb.x - (pb.x - pa.x) / 3, y: pb.y - (pb.y - pa.y) / 3 };
    const c1 = pushPoint(ctx.document, blockId, `Spl_${el.getAttribute("id")}_${i}a`, c1Pos);
    const c2 = pushPoint(ctx.document, blockId, `Spl_${el.getAttribute("id")}_${i}b`, c2Pos);
    const curve: CubicCurve = {
      id: crypto.randomUUID(),
      piece_id: "",
      start_id: a.pointId!,
      control_1_id: c1.id,
      control_2_id: c2.id,
      end_id: b.pointId!,
      block_id: blockId,
    };
    ctx.document.curves.push(curve);
    if (!firstCurve) firstCurve = curve;
  }
  if (firstCurve) ctx.objectIds.set(el.getAttribute("id")!, firstCurve.id);
}

/** .val arc/elArc → cubic approximation with generated anchor/control points. */
function importArc(el: XmlLike, elliptical: boolean, blockId: string, ctx: Ctx) {
  const centerVal = ctx.positions.get(el.getAttribute("center") ?? "");
  if (!centerVal) {
    ctx.warnings.push(`Arco ${el.getAttribute("id")} — centro no resuelto, se omite.`);
    return;
  }
  const rx = lenAttr(el, elliptical ? "radius1" : "radius", ctx) ?? lenAttr(el, "radius", ctx);
  const ry = lenAttr(el, elliptical ? "radius2" : "radius", ctx) ?? rx;
  if (rx === null || ry === null || rx <= 0 || ry <= 0) {
    ctx.warnings.push(`Arco ${el.getAttribute("id")} — radio no evaluable, se omite.`);
    return;
  }
  const rotation = elliptical ? arcNumber(el, "rotationAngle", ctx) ?? 0 : 0;
  const a1 = arcNumber(el, "angle1", ctx) ?? 0;
  const a2 = arcNumber(el, "angle2", ctx) ?? 360;
  let sweep = a2 - a1;
  while (sweep <= 0) sweep += 360;
  const spans = Math.max(1, Math.ceil(sweep / 90));
  const base = el.getAttribute("id") ?? "arc";
  const rot = (rotation * Math.PI) / 180;
  const onArc = (t: number) => {
    const rad = (t * Math.PI) / 180;
    const ex = rx * Math.cos(rad);
    const ey = ry * Math.sin(rad);
    return {
      x: centerVal.x + ex * Math.cos(rot) - ey * Math.sin(rot),
      y: centerVal.y + ex * Math.sin(rot) + ey * Math.cos(rot),
    };
  };
  /** Derivative per DEGREE at parameter t (rotated ellipse tangent). */
  const tangent = (t: number) => {
    const rad = (t * Math.PI) / 180;
    const tx = -rx * Math.sin(rad) * (Math.PI / 180);
    const ty = ry * Math.cos(rad) * (Math.PI / 180);
    return {
      x: tx * Math.cos(rot) - ty * Math.sin(rot),
      y: tx * Math.sin(rot) + ty * Math.cos(rot),
    };
  };
  let prev = pushPoint(ctx.document, blockId, `Arc_${base}_0`, onArc(a1));
  let firstCurve: CubicCurve | null = null;
  for (let i = 1; i <= spans; i += 1) {
    const t0 = a1 + (sweep * (i - 1)) / spans;
    const t1 = a1 + (sweep * i) / spans;
    const delta = t1 - t0;
    const endPos = onArc(t1);
    const tanA = tangent(t0);
    const tanB = tangent(t1);
    const c1 = pushPoint(ctx.document, blockId, `Arc_${base}_${i}c1`, {
      x: prev.point.x + (tanA.x * delta) / 3,
      y: prev.point.y + (tanA.y * delta) / 3,
    });
    const c2 = pushPoint(ctx.document, blockId, `Arc_${base}_${i}c2`, {
      x: endPos.x - (tanB.x * delta) / 3,
      y: endPos.y - (tanB.y * delta) / 3,
    });
    const next = pushPoint(ctx.document, blockId, `Arc_${base}_${i}`, endPos);
    const curve: CubicCurve = {
      id: crypto.randomUUID(),
      piece_id: "",
      start_id: prev.id,
      control_1_id: c1.id,
      control_2_id: c2.id,
      end_id: next.id,
      block_id: blockId,
    };
    ctx.document.curves.push(curve);
    if (!firstCurve) firstCurve = curve;
    prev = next;
  }
  if (firstCurve) ctx.objectIds.set(el.getAttribute("id")!, firstCurve.id);
}

function arcNumber(el: XmlLike, attr: string, ctx: Ctx): number | null {
  return plainNumber(el, attr, ctx);
}

function plainNumber(el: XmlLike, attr: string, ctx: Ctx): number | null {
  const raw = el.getAttribute(attr);
  if (raw === null) return null;
  const literal = Number(raw);
  if (Number.isFinite(literal)) return literal;
  return evaluateExpression(raw, resolveLineVars(raw, ctx));
}

/** Formula attribute in file units → mm. */
function lenAttr(el: XmlLike, attr: string, ctx: Ctx): number | null {
  const v = plainNumber(el, attr, ctx);
  return v === null ? null : v * ctx.unitFactor;
}

// ---------------------------------------------------------------------------
// Details (pattern pieces)

function importDetail(el: XmlLike, _blockId: string, ctx: Ctx) {
  const u = ctx.unitFactor;
  const piece: Piece = {
    id: crypto.randomUUID(),
    name: el.getAttribute("name") || "Pieza",
    letter: "",
    quantity: 1,
    visible: true,
    locked: false,
    seam_mm: num(el, "width") !== null ? num(el, "width")! * u : 10,
    seam_side: "exterior",
    seam_join: "miter",
    show_seam: (el.getAttribute("supplement") ?? "1") === "1" || (el.getAttribute("supplement") ?? "") === "true",
    show_stitch: true,
    include_in_layout: true,
    forbid_flip: el.getAttribute("forbidFlipping") === "true" || el.getAttribute("forbidFlipping") === "1",
    show_grainline: true,
    show_pattern_label: true,
    show_piece_label: true,
    grainline: null,
    notches: [],
    offset_x: num(el, "mx") !== null ? num(el, "mx")! * u : 0,
    offset_y: num(el, "my") !== null ? -num(el, "my")! * u : 0,
  };
  // Grainline is stored as a <data> child on newer files.
  for (const data of children(el, "data")) {
    if (data.getAttribute("type") === "grainline") {
      const x1 = num(data, "x1");
      const y1 = num(data, "y1");
      const x2 = num(data, "x2");
      const y2 = num(data, "y2");
      if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
        piece.grainline = { x1: x1 * u, y1: -y1 * u, x2: x2 * u, y2: -y2 * u };
      }
    }
  }
  const nodes = el.querySelectorAll("node");
  const walk: { pointId: string | null; curveId: string | null }[] = [];
  for (const node of Array.from(nodes)) {
    const modelingId = node.getAttribute("idObject") ?? "";
    const calcId = ctx.modeling.get(modelingId) ?? modelingId;
    const kind = node.getAttribute("type") ?? "";
    if (kind === "NodePoint") {
      walk.push({ pointId: ctx.objectIds.get(calcId) ?? null, curveId: null });
    } else {
      walk.push({ pointId: null, curveId: ctx.objectIds.get(calcId) ?? null });
    }
  }
  const closed = el.getAttribute("closed") !== "0";
  if (walk.length < 2) {
    ctx.warnings.push(`Pieza "${piece.name}" — menos de 2 nodos resueltos, se omite.`);
    return;
  }
  ctx.document.pieces.push(piece);
  ctx.objectIds.set(el.getAttribute("id")!, piece.id);
  buildPieceEdges(piece.id, walk, closed, ctx);
}

/**
 * Rebuild piece edges: consecutive NodePoints → segments; NodeSpline/NodeArc
 * nodes already reference an imported curve — retag it to the piece.
 */
function buildPieceEdges(
  pieceId: string,
  walk: { pointId: string | null; curveId: string | null }[],
  closed: boolean,
  ctx: Ctx,
) {
  const items = closed ? [...walk, walk[0]!] : walk;
  let prevPoint: string | null = null;
  for (const item of items) {
    if (item.curveId) {
      const curve = ctx.document.curves.find((c) => c.id === item.curveId);
      if (curve) {
        curve.piece_id = pieceId;
        // A curve edge may span a gap in the node walk — connect prev→curve if needed.
        if (prevPoint && prevPoint !== curve.start_id) {
          ctx.document.segments.push({
            id: crypto.randomUUID(),
            piece_id: pieceId,
            start_id: prevPoint,
            end_id: curve.start_id,
          });
        }
        prevPoint = curve.end_id;
      }
      continue;
    }
    if (item.pointId) {
      if (prevPoint && prevPoint !== item.pointId) {
        const exists = ctx.document.segments.some(
          (s) => s.piece_id === pieceId
            && ((s.start_id === prevPoint && s.end_id === item.pointId)
              || (s.start_id === item.pointId && s.end_id === prevPoint)),
        );
        if (!exists) {
          ctx.document.segments.push({
            id: crypto.randomUUID(),
            piece_id: pieceId,
            start_id: prevPoint,
            end_id: item.pointId,
          });
        }
      }
      prevPoint = item.pointId;
    }
  }
}

// ---------------------------------------------------------------------------
// Increments and groups

function importIncrements(root: XmlLike, ctx: Ctx) {
  for (const increments of children(root, "increments")) {
    for (const inc of children(increments, "increment")) {
      const key = inc.getAttribute("name") ?? inc.getAttribute("description");
      if (!key) continue;
      const formula = inc.getAttribute("formula");
      const literalUnits = Number(inc.textContent) || 0;
      const entry: Increment = {
        id: crypto.randomUUID(),
        key,
        dimension: { ...LENGTH_DIM },
        source: formula
          ? { kind: "formula", expression: formula }
          : { kind: "literal", value: literalUnits * ctx.unitFactor },
      };
      ctx.document.increments!.push(entry);
      const solved = evaluateExpression(
        formula ? formula : String(literalUnits),
        ctx.values,
      );
      if (solved !== null) {
        ctx.values.set(`#${key}`, solved);
        ctx.values.set(key, solved);
      }
    }
  }
}

function importGroup(el: XmlLike, ctx: Ctx) {
  const group: ObjectGroup = {
    id: crypto.randomUUID(),
    name: el.getAttribute("name") || "Grupo",
    visible: (el.getAttribute("visible") ?? "true") !== "false",
    point_ids: [],
    segment_ids: [],
    curve_ids: [],
  };
  for (const item of children(el, "item")) {
    const objectId = item.getAttribute("object") ?? item.getAttribute("tool");
    const mapped = objectId ? ctx.objectIds.get(objectId) : undefined;
    if (!mapped) continue;
    if (ctx.document.construction_points.some((p) => p.id === mapped)) group.point_ids!.push(mapped);
    else if (ctx.document.segments.some((s) => s.id === mapped)) group.segment_ids!.push(mapped);
    else if (ctx.document.curves.some((c) => c.id === mapped)) group.curve_ids!.push(mapped);
  }
  ctx.document.groups!.push(group);
}

// ---------------------------------------------------------------------------
// Geometry helpers (MODVEX y-up frame — same angle convention as the file)

function polar(from: { x: number; y: number }, length: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: from.x + length * Math.cos(rad), y: from.y + length * Math.sin(rad) };
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function unit(v: { x: number; y: number }) {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

function toward(a: { x: number; y: number }, b: { x: number; y: number }, length: number) {
  const len = dist(a, b) || 1;
  return { x: a.x + ((b.x - a.x) / len) * length, y: a.y + ((b.y - a.y) / len) * length };
}

function lineAngle(a: { x: number; y: number }, b: { x: number; y: number }) {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** Angle bisector direction at the vertex between rays to a1 and a2 degrees. */
function bisectorAngle(a1: number, a2: number) {
  let diff = ((a2 - a1) % 360 + 360) % 360;
  if (diff > 180) diff -= 360;
  return a1 + diff / 2;
}

function lineIntersect(
  a1: { x: number; y: number },
  a2: { x: number; y: number },
  b1: { x: number; y: number },
  b2: { x: number; y: number },
): { x: number; y: number } | null {
  const d = (a2.x - a1.x) * (b2.y - b1.y) - (a2.y - a1.y) * (b2.x - b1.x);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((b1.x - a1.x) * (b2.y - b1.y) - (b1.y - a1.y) * (b2.x - b1.x)) / d;
  return { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y) };
}

function closestOnLine(
  a: { x: number; y: number },
  b: { x: number; y: number },
  p: { x: number; y: number },
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return { x: a.x, y: a.y };
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Circle(shoulder, length) ∩ ray p1→p2 — pick the hit beyond p2. */
function shoulderPoint(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  shoulder: { x: number; y: number },
  length: number,
) {
  const dir = unit({ x: p2.x - p1.x, y: p2.y - p1.y });
  const rel = { x: p1.x - shoulder.x, y: p1.y - shoulder.y };
  const b = 2 * (rel.x * dir.x + rel.y * dir.y);
  const c = rel.x * rel.x + rel.y * rel.y - length * length;
  const disc = b * b - 4 * c;
  if (disc < 0) return { x: p2.x, y: p2.y };
  const root = Math.sqrt(disc);
  const tP2 = dist(p1, p2);
  const candidates = [(-b + root) / 2, (-b - root) / 2].filter((t) => t > 1e-9);
  candidates.sort((tA, tB) => tA - tB);
  const beyond = candidates.find((t) => t > tP2);
  const t = beyond ?? candidates[candidates.length - 1];
  if (t === undefined) return { x: p2.x, y: p2.y };
  return { x: p1.x + dir.x * t, y: p1.y + dir.y * t };
}

/** Right-triangle apex on the axis: axis ∩ circle with diameter(first,second). */
function trianglePoint(
  axisP1: { x: number; y: number },
  axisP2: { x: number; y: number },
  first: { x: number; y: number },
  second: { x: number; y: number },
) {
  const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
  const r = dist(first, second) / 2;
  const dir = unit({ x: axisP2.x - axisP1.x, y: axisP2.y - axisP1.y });
  const rel = { x: axisP1.x - center.x, y: axisP1.y - center.y };
  const b = 2 * (rel.x * dir.x + rel.y * dir.y);
  const c = rel.x * rel.x + rel.y * rel.y - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return lineIntersect(axisP1, axisP2, first, second);
  const root = Math.sqrt(disc);
  const candidates = [(-b + root) / 2, (-b - root) / 2].sort((tA, tB) => tA - tB);
  const t = candidates.find((v) => v > 1e-9) ?? candidates[candidates.length - 1]!;
  return { x: axisP1.x + dir.x * t, y: axisP1.y + dir.y * t };
}

function pushPoint(
  doc: PatternDocument,
  blockId: string,
  name: string,
  pos: { x: number; y: number },
): ConstructionPoint {
  const point: ConstructionPoint = {
    id: crypto.randomUUID(),
    name,
    point: { x: pos.x, y: pos.y },
    x_measurement: null,
    block_id: blockId,
  };
  doc.construction_points.push(point);
  return point;
}

function evalAttr(el: XmlLike, attr: string, ctx: Ctx): number | null {
  const raw = el.getAttribute(attr);
  return raw === null ? null : evaluateExpression(raw, resolveLineVars(raw, ctx));
}

// ---------------------------------------------------------------------------
// XML helpers

interface XmlLike {
  tagName: string;
  textContent: string | null;
  getAttribute(name: string): string | null;
  children: ArrayLike<XmlLike> | Element[];
  querySelectorAll(selector: string): ArrayLike<XmlLike> | NodeListOf<Element>;
}

interface XmlDocLike {
  documentElement: XmlLike;
  querySelectorAll(selector: string): ArrayLike<XmlLike> | NodeListOf<Element>;
}

function parseXml(source: string): XmlDocLike {
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(source, "text/xml");
    const err = doc.querySelector("parsererror");
    if (err) throw new Error("XML mal formado: " + (err.textContent ?? "").slice(0, 120));
    return doc;
  }
  return miniParse(source);
}

/** Minimal XML reader — enough for .val/.vit (elements, attributes, text). */
function miniParse(source: string) {
  class MiniElement implements XmlLike {
    tagName: string;
    attributes = new Map<string, string>();
    childList: MiniElement[] = [];
    text = "";
    constructor(tag: string) {
      this.tagName = tag;
    }
    get children() {
      return this.childList;
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }
    get textContent() {
      return this.text || null;
    }
    querySelectorAll(selector: string): MiniElement[] {
      const wanted = selector.split(">").map((s) => s.trim());
      const out: MiniElement[] = [];
      const visit = (el: MiniElement) => {
        for (const child of el.childList) {
          const matches = wanted.length === 1
            ? child.tagName === wanted[0]
            : child.tagName === wanted[wanted.length - 1];
          if (matches) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    }
  }

  const root = new MiniElement("#document");
  const stack: MiniElement[] = [root];
  let i = 0;
  const text = source
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  while (i < text.length) {
    if (text[i] !== "<") {
      const end = text.indexOf("<", i);
      const chunk = decodeEntities(text.slice(i, end === -1 ? text.length : end));
      stack[stack.length - 1]!.text += chunk;
      i = end === -1 ? text.length : end;
      continue;
    }
    if (text[i + 1] === "/") {
      const end = text.indexOf(">", i);
      stack.pop();
      i = end + 1;
      continue;
    }
    const end = findTagEnd(text, i);
    const inside = text.slice(i + 1, end).trim();
    const selfClose = inside.endsWith("/");
    const body = selfClose ? inside.slice(0, -1).trim() : inside;
    const spaceIdx = body.search(/[\s]/);
    const tag = spaceIdx === -1 ? body : body.slice(0, spaceIdx);
    const attrText = spaceIdx === -1 ? "" : body.slice(spaceIdx);
    const el = new MiniElement(tag);
    for (const match of attrText.matchAll(/([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*"([^"]*)"/g)) {
      el.attributes.set(match[1]!, decodeEntities(match[2]!));
    }
    stack[stack.length - 1]!.childList.push(el);
    if (!selfClose) stack.push(el);
    i = end + 1;
  }
  const documentElement = root.childList[0];
  if (!documentElement) throw new Error("XML mal formado: sin elemento raíz.");
  return {
    documentElement,
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
  };
}

function findTagEnd(text: string, start: number): number {
  let inQuote = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ">" && !inQuote) return i;
  }
  return text.length;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function children(el: XmlLike, tag: string): XmlLike[] {
  return Array.from(el.children).filter((child) => child.tagName === tag);
}

function descendants(el: XmlLike, tag: string): XmlLike[] {
  const out: XmlLike[] = [];
  for (const child of Array.from(el.children)) {
    if (child.tagName === tag) out.push(child);
    out.push(...descendants(child, tag));
  }
  return out;
}

function textOf(el: XmlLike, tag: string): string | null {
  const child = children(el, tag)[0];
  const text = child?.textContent?.trim();
  return text || null;
}

function num(el: XmlLike, attr: string): number | null {
  const raw = el.getAttribute(attr);
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function unitFactor(unit: string): number {
  switch (unit.trim().toLowerCase()) {
    case "mm": return 1;
    case "cm": return 10;
    case "inch":
    case "in": return 25.4;
    default: return 10;
  }
}
