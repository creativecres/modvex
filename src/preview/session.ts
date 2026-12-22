import type {
  ConstructionPoint,
  CubicCurve,
  Diagnostic,
  DraftBlock,
  EvaluatedMeasurement,
  GradeDimension,
  GradeRule,
  GradeSelection,
  Increment,
  Measurement,
  MeasurementProfile,
  NotchKind,
  ObjectGroup,
  PatternDocument,
  Piece,
  StraightSegment,
  WorkspaceProjection,
} from "../api";
import { evaluateExpression } from "./formula";
import {
  distanceMm,
  distanceToPolyline,
  flattenCubic,
  lineIntersection,
  midpoint,
  nearestPolylineIntersection,
  perpendicularFoot,
  pointAlongPolyline,
  pointAtDistanceAngle,
  pointOnSegment,
  polylineLength,
} from "../geometry";
import { SAMPLE_IDS } from "./ids";

const MALFORMED = "El JSON del proyecto está mal formado.";
const FUTURE = "El proyecto usa un esquema futuro.";
const UNSUPPORTED = "El esquema del proyecto no es compatible.";
const MISSING_POINT = "Punto de construcción no disponible.";
const MISSING_PIECE = "La pieza no está disponible.";
const LOCKED_PIECE = "La pieza está bloqueada.";
const NON_FINITE = "El valor numérico no es finito.";
const BAD_COORDINATE = "Las coordenadas del proyecto no son válidas.";
const DUPLICATE = "Los identificadores del proyecto están repetidos.";
const UNRESOLVED = "El proyecto tiene una referencia sin resolver.";
const MISSING_WAIST = "La medida de cintura no está disponible.";
const MEASURE_NAME = "La medida necesita un nombre.";
const MEASURE_EXISTS = "La medida ya existe.";
const WAIST_LITERAL = "La cintura se actualiza con la medida de cintura.";
const MEASURE_MISSING = "La medida no está disponible.";
const EASE_FORMULA = "measurement.waist / 4 + cm(2)";
const FORMULA_MESSAGE = "La fórmula no se evalúa en la vista previa.";
const MAX_COORDINATE = 1e12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LENGTH = { length: 1, angle: 0 };

interface PieceDefaults {
  letter: string;
  quantity: number;
  visible: boolean;
  locked: boolean;
  seam_mm: number;
  seam_side: "exterior" | "interior";
  seam_join: "miter" | "bevel" | "round";
  show_seam: boolean;
  show_stitch: boolean;
  include_in_layout: boolean;
  forbid_flip: boolean;
  show_grainline: boolean;
  show_pattern_label: boolean;
  show_piece_label: boolean;
  grainline: { x1: number; y1: number; x2: number; y2: number } | null;
  notches: { id: string; point_id: string; kind: NotchKind }[];
  offset_x: number;
  offset_y: number;
}

function pieceDefaults(): PieceDefaults {
  return {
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
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function sampleDocument(): PatternDocument {
  const ease = SAMPLE_IDS.ease;
  const piece = SAMPLE_IDS.piece;
  return {
    schema_version: 1,
    id: SAMPLE_IDS.document,
    name: "Corpiño de ejemplo MODVEX",
    measurements: [
      {
        id: SAMPLE_IDS.waist,
        key: "waist",
        dimension: { ...LENGTH },
        source: { kind: "literal", value: 700 },
        grade: {
          kind: "linear",
          base_value: 700,
          axes: [{ dimension_id: SAMPLE_IDS.talla, base_value: 40, step: 2, increment: 20 }],
        },
      },
      {
        id: ease,
        key: "ease",
        dimension: { ...LENGTH },
        source: { kind: "formula", expression: EASE_FORMULA },
      },
    ],
    construction_points: [
      point(SAMPLE_IDS.waistQuarter, "Cuarto de cintura", 195, 0, ease),
      point(SAMPLE_IDS.centerHem, "Centro del bajo", 0, 0, null),
      point(SAMPLE_IDS.sideHip, "Cadera del costado", 198, 120, null),
      point(SAMPLE_IDS.sideArmhole, "Sisa del costado", 188, 240, null),
      point(SAMPLE_IDS.shoulderTip, "Punta del hombro", 126, 390, null),
      point(SAMPLE_IDS.centerNeck, "Centro del cuello", 0, 392, null),
      point(SAMPLE_IDS.neckControl, "Control de escote", 28, 430, null),
      point(SAMPLE_IDS.shoulderControl, "Control de hombro", 92, 428, null),
    ],
    pieces: [{
      id: piece,
      name: "Cuarto delantero",
      ...pieceDefaults(),
      letter: "A",
      grainline: { x1: 99, y1: 40, x2: 99, y2: 360 },
    }],
    segments: [
      segment(SAMPLE_IDS.hem, piece, SAMPLE_IDS.centerHem, SAMPLE_IDS.waistQuarter),
      segment(SAMPLE_IDS.sideLower, piece, SAMPLE_IDS.waistQuarter, SAMPLE_IDS.sideHip),
      segment(SAMPLE_IDS.sideUpper, piece, SAMPLE_IDS.sideHip, SAMPLE_IDS.sideArmhole),
      segment(SAMPLE_IDS.center, piece, SAMPLE_IDS.centerHem, SAMPLE_IDS.centerNeck),
      segment(SAMPLE_IDS.shoulderSide, piece, SAMPLE_IDS.shoulderTip, SAMPLE_IDS.sideArmhole),
    ],
    curves: [
      {
        id: SAMPLE_IDS.neckline,
        piece_id: piece,
        start_id: SAMPLE_IDS.centerNeck,
        control_1_id: SAMPLE_IDS.neckControl,
        control_2_id: SAMPLE_IDS.shoulderControl,
        end_id: SAMPLE_IDS.shoulderTip,
      },
    ],
    grade_dimensions: [
      {
        id: SAMPLE_IDS.talla,
        key: "talla",
        dimension: { ...LENGTH },
        base_value: 40,
        allowed_values: [36, 38, 40, 42, 44, 46],
        display_unit: "",
      },
    ],
    grade_selection: [],
  };
}

function point(
  id: string,
  name: string,
  x: number,
  y: number,
  xMeasurement: string | null,
): ConstructionPoint {
  return { id, name, point: { x, y }, x_measurement: xMeasurement, label_dx: null, label_dy: null };
}

function segment(id: string, pieceId: string, startId: string, endId: string): StraightSegment {
  return { id, piece_id: pieceId, start_id: startId, end_id: endId };
}

function ensureBlocks(document: PatternDocument): void {
  if (!document.blocks || document.blocks.length === 0) {
    document.blocks = [{ id: crypto.randomUUID(), name: "Bloque 1" }];
  }
  const ids = new Set(document.blocks.map((block) => block.id));
  if (!document.active_block || !ids.has(document.active_block)) {
    document.active_block = document.blocks[0].id;
  }
  const fallback = document.active_block;
  const stamp = (item: { block_id?: string | null }) => {
    if (!item.block_id || !ids.has(item.block_id)) item.block_id = fallback;
  };
  document.construction_points.forEach(stamp);
  document.segments.forEach(stamp);
  document.curves.forEach(stamp);
}

function project(document: PatternDocument): WorkspaceProjection {
  ensureBlocks(document);
  const evaluated = evaluatePreview(document);
  return {
    version: 1,
    document,
    diagnostics: evaluated.diagnostics,
    evaluated_measurements: evaluated.evaluated,
  };
}

/** Re-evaluates and repositions measurement-driven points (like Rust's apply-time refresh). */
function refreshDriven(document: PatternDocument) {
  refreshMeasurementDrivenPoints(document, evaluatePreview(document).evaluated);
}

/** Mirrors GradeRule::Linear: rule total when any axis is selected, else the literal. */
function gradedLiteral(document: PatternDocument, measurement: Measurement): number | null {
  if (measurement.source.kind !== "literal") return null;
  const rule = measurement.grade;
  if (!rule || rule.kind !== "linear") return measurement.source.value;
  let value = rule.base_value;
  let anySelected = false;
  for (const axis of rule.axes) {
    const selected = document.grade_selection?.find(
      (item) => item.dimension_id === axis.dimension_id,
    )?.value;
    if (selected === undefined || axis.step === 0) continue;
    anySelected = true;
    value += ((selected - axis.base_value) / axis.step) * axis.increment;
  }
  return anySelected ? value : measurement.source.value;
}

function evaluatePreview(document: PatternDocument): {
  diagnostics: Diagnostic[];
  evaluated: EvaluatedMeasurement[];
} {
  const diagnostics: Diagnostic[] = [];
  const evaluated: EvaluatedMeasurement[] = [];
  const waist = document.measurements.find(
    (measurement) => measurement.key === "waist" && measurement.source.kind === "literal",
  );
  const waistValue = waist ? gradedLiteral(document, waist) : null;
  for (const measurement of document.measurements) {
    if (measurement.source.kind === "literal") {
      evaluated.push({
        key: measurement.key,
        magnitude: gradedLiteral(document, measurement) ?? measurement.source.value,
        dimension: { length: measurement.dimension.length, angle: measurement.dimension.angle },
      });
      continue;
    }
    if (
      measurement.source.expression === EASE_FORMULA
      && waistValue !== null
      && Number.isFinite(waistValue)
    ) {
      evaluated.push({
        key: measurement.key,
        magnitude: waistValue / 4 + 20,
        dimension: { length: measurement.dimension.length, angle: measurement.dimension.angle },
      });
      continue;
    }
    diagnostics.push({
      code: "FORMULA_PREVIEW",
      severity: "warning",
      message: FORMULA_MESSAGE,
      subject: measurement.id,
    });
  }
  return { diagnostics, evaluated };
}

/**
 * Name → value map for tool-input formulas: evaluated measurement keys
 * (`waist`), increment keys (`#vertical_mark` and bare `vertical_mark`),
 * plus line lengths (`Line_A_B`, `Line_A_B`.angle) from construction
 * segments — the set Seamly2D exposes in tool dialogs.
 */
export function formulaValues(document: PatternDocument): Map<string, number> {
  const values = new Map<string, number>();
  for (const item of evaluatePreview(document).evaluated) {
    if (Number.isFinite(item.magnitude)) values.set(item.key, item.magnitude);
  }
  for (const increment of document.increments ?? []) {
    if (increment.source.kind === "literal" && Number.isFinite(increment.source.value)) {
      values.set(`#${increment.key}`, increment.source.value);
      values.set(increment.key, increment.source.value);
      continue;
    }
    if (increment.source.kind !== "formula") continue;
    const solved = evaluateExpression(increment.source.expression, values);
    if (solved !== null) {
      values.set(`#${increment.key}`, solved);
      values.set(increment.key, solved);
    }
  }
  const points = new Map(document.construction_points.map((p) => [p.id, p]));
  for (const segment of document.segments ?? []) {
    const first = points.get(segment.start_id);
    const second = points.get(segment.end_id);
    if (!first || !second) continue;
    const dx = second.point.x - first.point.x;
    const dy = second.point.y - first.point.y;
    values.set(
      `Line_${first.name}_${second.name}`.replaceAll(" ", "_"),
      Math.sqrt(dx * dx + dy * dy),
    );
    values.set(
      `AngleLine_${first.name}_${second.name}`.replaceAll(" ", "_"),
      (Math.atan2(-dy, dx) * 180) / Math.PI,
    );
  }
  return values;
}

/** Mirrors refresh_measurement_driven_points: x of linked points follows the graded value. */
function refreshMeasurementDrivenPoints(
  document: PatternDocument,
  evaluated: EvaluatedMeasurement[],
) {
  const byKey = new Map(evaluated.map((item) => [item.key, item.magnitude]));
  for (const point of document.construction_points) {
    if (!point.x_measurement) continue;
    const measurement = document.measurements.find((item) => item.id === point.x_measurement);
    if (!measurement) continue;
    const value = byKey.get(measurement.key);
    if (value !== undefined && Number.isFinite(value)) point.point.x = value;
  }
}

function assertCoordinate(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) {
    throw new Error(BAD_COORDINATE);
  }
}

function requirePoint(document: PatternDocument, id: string) {
  if (!document.construction_points.some((point) => point.id === id)) {
    throw new Error(MISSING_POINT);
  }
}

function ensurePiece(document: PatternDocument): string {
  const existing = document.pieces[0];
  if (existing) return existing.id;
  const id = crypto.randomUUID();
  document.pieces.push({
    id,
    name: "Pieza 1",
    ...pieceDefaults(),
  });
  return id;
}

function pieceLocksPoint(document: PatternDocument, pointId: string): boolean {
  const locked = new Set(
    document.pieces.filter((piece) => piece.locked === true).map((piece) => piece.id),
  );
  if (locked.size === 0) return false;
  for (const segment of document.segments) {
    if (locked.has(segment.piece_id) && (segment.start_id === pointId || segment.end_id === pointId)) {
      return true;
    }
  }
  for (const curve of document.curves) {
    if (
      locked.has(curve.piece_id)
      && (
        curve.start_id === pointId
        || curve.end_id === pointId
        || curve.control_1_id === pointId
        || curve.control_2_id === pointId
      )
    ) {
      return true;
    }
  }
  return false;
}

function nextPointName(points: readonly ConstructionPoint[]): string {
  let max = 0;
  for (const point of points) {
    const match = /^Punto (\d+)$/.exec(point.name);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `Punto ${max + 1}`;
}

function nextAName(points: readonly ConstructionPoint[]): string {
  const used = new Set<number>();
  for (const point of points) {
    const match = /^A(\d+)$/.exec(point.name);
    if (!match) continue;
    const value = Number(match[1]);
    if (value >= 1) used.add(value);
  }
  let number = 1;
  while (used.has(number)) number += 1;
  return `A${number}`;
}

function pointRecord(document: PatternDocument, id: string): ConstructionPoint {
  const found = document.construction_points.find((point) => point.id === id);
  if (!found) throw new Error(MISSING_POINT);
  return found;
}

function appendAPoint(document: PatternDocument, x: number, y: number): string {
  assertCoordinate(x);
  assertCoordinate(y);
  const id = crypto.randomUUID();
  document.construction_points.push({
    id,
    name: nextAName(document.construction_points),
    point: { x, y },
    x_measurement: null,
    label_dx: null,
    label_dy: null,
  });
  return id;
}

function appendSegmentBetween(document: PatternDocument, startId: string, endId: string) {
  document.segments.push({
    id: crypto.randomUUID(),
    piece_id: ensurePiece(document),
    start_id: startId,
    end_id: endId,
  });
}

function appendCurveBetween(
  document: PatternDocument,
  startId: string,
  control1Id: string,
  control2Id: string,
  endId: string,
) {
  document.curves.push({
    id: crypto.randomUUID(),
    piece_id: ensurePiece(document),
    start_id: startId,
    control_1_id: control1Id,
    control_2_id: control2Id,
    end_id: endId,
  });
}

export function previewSample(): WorkspaceProjection {
  return project(sampleDocument());
}

/** Blank document: one draft block and one empty piece (File > New). */
export function previewNewDocument(): WorkspaceProjection {
  const piece = crypto.randomUUID();
  const block = crypto.randomUUID();
  return project({
    schema_version: 1,
    id: crypto.randomUUID(),
    name: "Sin título",
    measurements: [],
    construction_points: [],
    pieces: [{ id: piece, name: "Pieza 1", ...pieceDefaults() }],
    segments: [],
    curves: [],
    blocks: [{ id: block, name: "Bloque 1" }],
    active_block: block,
  });
}

export function previewDeletePoint(document: PatternDocument, id: string): WorkspaceProjection {
  const next = clone(document);
  if (!next.construction_points.some((point) => point.id === id)) throw new Error(MISSING_POINT);
  if (pieceLocksPoint(next, id)) throw new Error(LOCKED_PIECE);
  const used = next.segments.some((segment) => segment.start_id === id || segment.end_id === id)
    || next.curves.some((curve) =>
      curve.start_id === id || curve.end_id === id
        || curve.control_1_id === id || curve.control_2_id === id)
    || next.pieces.some((piece) => piece.notches?.some((notch) => notch.point_id === id));
  if (used) throw new Error("El punto está en uso por un segmento, curva o muesca.");
  next.construction_points = next.construction_points.filter((point) => point.id !== id);
  removeFromGroups(next, id);
  return project(next);
}

export function previewDeleteSegment(document: PatternDocument, id: string): WorkspaceProjection {
  const next = clone(document);
  const segment = next.segments.find((item) => item.id === id);
  if (!segment) throw new Error("El segmento no existe.");
  if (next.pieces.find((piece) => piece.id === segment.piece_id)?.locked) {
    throw new Error(LOCKED_PIECE);
  }
  next.segments = next.segments.filter((item) => item.id !== id);
  removeFromGroups(next, id);
  return project(next);
}

export function previewDeleteCurve(document: PatternDocument, id: string): WorkspaceProjection {
  const next = clone(document);
  const curve = next.curves.find((item) => item.id === id);
  if (!curve) throw new Error("La curva no existe.");
  if (next.pieces.find((piece) => piece.id === curve.piece_id)?.locked) {
    throw new Error(LOCKED_PIECE);
  }
  next.curves = next.curves.filter((item) => item.id !== id);
  removeFromGroups(next, id);
  return project(next);
}

export function previewSetGradeDimensions(
  document: PatternDocument,
  dimensions: GradeDimension[],
): WorkspaceProjection {
  const next = clone(document);
  next.grade_dimensions = dimensions;
  return project(next);
}

export function previewSetGradeSelection(
  document: PatternDocument,
  selection: GradeSelection[],
): WorkspaceProjection {
  const next = clone(document);
  next.grade_selection = selection;
  refreshDriven(next);
  return project(next);
}

export function previewSetMeasurementGrade(
  document: PatternDocument,
  key: string,
  rule: GradeRule | null,
): WorkspaceProjection {
  const next = clone(document);
  const measurement = next.measurements.find((item) => item.key === key);
  if (!measurement) throw new Error("La medida no existe.");
  measurement.grade = rule;
  refreshDriven(next);
  return project(next);
}

/** Rebuilds a projection for an already-parsed document (used by undo). */
export function previewProjection(document: PatternDocument): WorkspaceProjection {
  return project(clone(document));
}

export function previewMove(
  document: PatternDocument,
  id: string,
  x: number,
  y: number,
): WorkspaceProjection {
  const next = clone(document);
  const point = next.construction_points.find((candidate) => candidate.id === id);
  if (!point) throw new Error(MISSING_POINT);
  if (pieceLocksPoint(next, id)) throw new Error(LOCKED_PIECE);
  assertCoordinate(x);
  assertCoordinate(y);
  point.point = { x, y };
  return project(next);
}

export function previewMovePointLabel(
  document: PatternDocument,
  id: string,
  dxMm: number | null,
  dyMm: number | null,
): WorkspaceProjection {
  const next = clone(document);
  const point = next.construction_points.find((candidate) => candidate.id === id);
  if (!point) throw new Error(MISSING_POINT);
  if (dxMm === null && dyMm === null) {
    point.label_dx = null;
    point.label_dy = null;
  } else if (dxMm !== null && dyMm !== null) {
    assertCoordinate(dxMm);
    assertCoordinate(dyMm);
    point.label_dx = dxMm;
    point.label_dy = dyMm;
  } else {
    throw new Error("Invalid label offset.");
  }
  return project(next);
}

export function previewRenamePoint(
  document: PatternDocument,
  id: string,
  name: string,
): WorkspaceProjection {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("The point name cannot be empty.");
  const next = clone(document);
  const point = next.construction_points.find((candidate) => candidate.id === id);
  if (!point) throw new Error(MISSING_POINT);
  if (pieceLocksPoint(next, id)) throw new Error(LOCKED_PIECE);
  point.name = trimmed;
  return project(next);
}

export function previewSetWaist(document: PatternDocument, waistMm: number): WorkspaceProjection {
  assertCoordinate(waistMm);
  const easeValue = waistMm / 4 + 20;
  assertCoordinate(easeValue);
  const next = clone(document);
  const waist = next.measurements.find((measurement) => measurement.key === "waist");
  if (!waist) throw new Error(MISSING_WAIST);
  waist.source = { kind: "literal", value: waistMm };
  refreshDriven(next);
  return project(next);
}

export function previewAddMeasurement(
  document: PatternDocument,
  name: string,
  valueMm: number,
): WorkspaceProjection {
  const next = clone(document);
  const key = name.trim();
  if (key === "") throw new Error(MEASURE_NAME);
  assertCoordinate(valueMm);
  if (next.measurements.some((measurement) => measurement.key === key)) {
    throw new Error(MEASURE_EXISTS);
  }
  next.measurements.push({
    id: crypto.randomUUID(),
    key,
    dimension: { ...LENGTH },
    source: { kind: "literal", value: valueMm },
  });
  return project(next);
}

export function previewSetLiteral(
  document: PatternDocument,
  key: string,
  valueMm: number,
): WorkspaceProjection {
  if (key === "waist") throw new Error(WAIST_LITERAL);
  const next = clone(document);
  const measurement = next.measurements.find((item) => item.key === key);
  if (!measurement || measurement.source.kind !== "literal") throw new Error(MEASURE_MISSING);
  assertCoordinate(valueMm);
  measurement.source = { kind: "literal", value: valueMm };
  refreshDriven(next);
  return project(next);
}

export function previewAddPoint(document: PatternDocument, x: number, y: number): WorkspaceProjection {
  assertCoordinate(x);
  assertCoordinate(y);
  const next = clone(document);
  ensurePiece(next);
  next.construction_points.push({
    id: crypto.randomUUID(),
    name: nextPointName(next.construction_points),
    point: { x, y },
    x_measurement: null,
  });
  return project(next);
}

export function previewAddSegment(
  document: PatternDocument,
  startId: string,
  endId: string,
): WorkspaceProjection {
  const next = clone(document);
  requirePoint(next, startId);
  requirePoint(next, endId);
  next.segments.push({
    id: crypto.randomUUID(),
    piece_id: ensurePiece(next),
    start_id: startId,
    end_id: endId,
  });
  return project(next);
}

export function previewAddCurve(
  document: PatternDocument,
  startId: string,
  control1Id: string,
  control2Id: string,
  endId: string,
): WorkspaceProjection {
  const next = clone(document);
  requirePoint(next, startId);
  requirePoint(next, control1Id);
  requirePoint(next, control2Id);
  requirePoint(next, endId);
  const curve: CubicCurve = {
    id: crypto.randomUUID(),
    piece_id: ensurePiece(next),
    start_id: startId,
    control_1_id: control1Id,
    control_2_id: control2Id,
    end_id: endId,
  };
  next.curves.push(curve);
  return project(next);
}

const PARALLEL = "Las líneas son paralelas.";

export function previewPointAtAngle(
  document: PatternDocument,
  originId: string,
  distanceMm: number,
  angleDeg: number,
): WorkspaceProjection {
  const origin = pointRecord(document, originId);
  const placed = pointAtDistanceAngle(origin.point.x, origin.point.y, distanceMm, angleDeg);
  const next = clone(document);
  const id = appendAPoint(next, placed.x, placed.y);
  appendSegmentBetween(next, originId, id);
  return project(next);
}

export function previewPointOnLine(
  document: PatternDocument,
  startId: string,
  endId: string,
  distanceMm: number,
): WorkspaceProjection {
  const start = pointRecord(document, startId);
  const end = pointRecord(document, endId);
  const placed = pointOnSegment(start.point.x, start.point.y, end.point.x, end.point.y, distanceMm);
  const next = clone(document);
  const id = appendAPoint(next, placed.x, placed.y);
  appendSegmentBetween(next, startId, id);
  return project(next);
}

export function previewMidpoint(
  document: PatternDocument,
  startId: string,
  endId: string,
): WorkspaceProjection {
  const start = pointRecord(document, startId);
  const end = pointRecord(document, endId);
  const placed = midpoint(start.point.x, start.point.y, end.point.x, end.point.y);
  const next = clone(document);
  appendAPoint(next, placed.x, placed.y);
  return project(next);
}

export function previewLineIntersection(
  document: PatternDocument,
  aId: string,
  bId: string,
  cId: string,
  dId: string,
): WorkspaceProjection {
  const a = pointRecord(document, aId);
  const b = pointRecord(document, bId);
  const c = pointRecord(document, cId);
  const d = pointRecord(document, dId);
  const placed = lineIntersection(a.point, b.point, c.point, d.point);
  if (!placed) throw new Error(PARALLEL);
  const next = clone(document);
  appendAPoint(next, placed.x, placed.y);
  return project(next);
}

export function previewIntersectXY(
  document: PatternDocument,
  firstId: string,
  secondId: string,
): WorkspaceProjection {
  const first = pointRecord(document, firstId);
  const second = pointRecord(document, secondId);
  const next = clone(document);
  appendAPoint(next, first.point.x, second.point.y);
  return project(next);
}

export function previewPointOnBisector(
  document: PatternDocument,
  firstId: string,
  centerId: string,
  secondId: string,
  lengthMm: number,
): WorkspaceProjection {
  const first = pointRecord(document, firstId).point;
  const center = pointRecord(document, centerId).point;
  const second = pointRecord(document, secondId).point;
  const ux = first.x - center.x;
  const uy = first.y - center.y;
  const vx = second.x - center.x;
  const vy = second.y - center.y;
  const ul = Math.hypot(ux, uy);
  const vl = Math.hypot(vx, vy);
  if (!(ul > 0) || !(vl > 0)) throw new Error("La bisectriz necesita tres puntos distintos.");
  const dx = ux / ul + vx / vl;
  const dy = uy / ul + vy / vl;
  const dl = Math.hypot(dx, dy);
  if (!(dl > 1e-9)) throw new Error("El ángulo es llano; la bisectriz no está definida.");
  const next = clone(document);
  appendAPoint(next, center.x + (dx / dl) * lengthMm, center.y + (dy / dl) * lengthMm);
  return project(next);
}

export function previewSymmetricPoint(
  document: PatternDocument,
  pointId: string,
  centerId: string,
): WorkspaceProjection {
  const source = pointRecord(document, pointId).point;
  const center = pointRecord(document, centerId).point;
  const next = clone(document);
  appendAPoint(next, 2 * center.x - source.x, 2 * center.y - source.y);
  return project(next);
}

export function previewTrianglePoint(
  document: PatternDocument,
  firstId: string,
  secondId: string,
  firstMm: number,
  secondMm: number,
): WorkspaceProjection {
  const a = pointRecord(document, firstId).point;
  const b = pointRecord(document, secondId).point;
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(d > 0)) throw new Error("Los puntos de la base deben ser distintos.");
  if (firstMm < 0 || secondMm < 0) throw new Error("Los catetos no pueden ser negativos.");
  if (d > firstMm + secondMm || d < Math.abs(firstMm - secondMm)) {
    throw new Error("No existe triángulo con esos catetos.");
  }
  const along = (firstMm * firstMm - secondMm * secondMm + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, firstMm * firstMm - along * along));
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  // Left side of the first→second direction, same as the core.
  const next = clone(document);
  appendAPoint(next, a.x + along * ux - height * uy, a.y + along * uy + height * ux);
  return project(next);
}

export function previewPointAlongPerpendicular(
  document: PatternDocument,
  firstId: string,
  secondId: string,
  pointId: string,
  lengthMm: number,
): WorkspaceProjection {
  const first = pointRecord(document, firstId).point;
  const second = pointRecord(document, secondId).point;
  const base = pointRecord(document, pointId).point;
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);
  if (!(length > 0)) throw new Error("La línea de referencia necesita dos puntos distintos.");
  const nx = -dy / length;
  const ny = dx / length;
  const next = clone(document);
  appendAPoint(next, base.x + nx * lengthMm, base.y + ny * lengthMm);
  return project(next);
}

export function previewCreateArc(
  document: PatternDocument,
  centerId: string,
  radiusMm: number,
  firstAngleDeg: number,
  secondAngleDeg: number,
): WorkspaceProjection {
  const center = pointRecord(document, centerId).point;
  if (!(radiusMm > 0) || !Number.isFinite(radiusMm)) {
    throw new Error("El radio del arco debe ser positivo.");
  }
  const sweep = secondAngleDeg - firstAngleDeg;
  if (sweep === 0 || Math.abs(sweep) > 360) {
    throw new Error("El barrido del arco debe ser distinto de cero y de 360° como máximo.");
  }
  const next = clone(document);
  const segments = Math.max(1, Math.ceil(Math.abs(sweep) / 90));
  const step = sweep / segments;
  const stepRad = (step * Math.PI) / 180;
  // Cubic approximation control distance: r * 4/3 * tan(Δ/4).
  const k = radiusMm * (4 / 3) * Math.tan(stepRad / 4);
  let previous: string | null = null;
  for (let index = 0; index < segments; index += 1) {
    const a0 = ((firstAngleDeg + step * index) * Math.PI) / 180;
    const a1 = a0 + stepRad;
    const p0 = { x: center.x + radiusMm * Math.cos(a0), y: center.y + radiusMm * Math.sin(a0) };
    const p3 = { x: center.x + radiusMm * Math.cos(a1), y: center.y + radiusMm * Math.sin(a1) };
    const c1 = { x: p0.x - k * Math.sin(a0), y: p0.y + k * Math.cos(a0) };
    const c2 = { x: p3.x + k * Math.sin(a1), y: p3.y - k * Math.cos(a1) };
    const start = previous ?? appendAPoint(next, p0.x, p0.y);
    const control1 = appendAPoint(next, c1.x, c1.y);
    const control2 = appendAPoint(next, c2.x, c2.y);
    const end = appendAPoint(next, p3.x, p3.y);
    previous = end;
    appendCurveBetween(next, start, control1, control2, end);
  }
  return project(next);
}

export function previewCreateEllipse(
  document: PatternDocument,
  centerId: string,
  radiusXMm: number,
  radiusYMm: number,
  rotationDeg: number,
  firstAngleDeg: number,
  secondAngleDeg: number,
): WorkspaceProjection {
  const center = pointRecord(document, centerId).point;
  if (!(radiusXMm > 0 && radiusYMm > 0) || !Number.isFinite(radiusXMm) || !Number.isFinite(radiusYMm)) {
    throw new Error("Los radios de la elipse deben ser positivos.");
  }
  const sweep = secondAngleDeg - firstAngleDeg;
  if (sweep === 0 || Math.abs(sweep) > 360) {
    throw new Error("El barrido de la elipse debe ser distinto de cero y de 360° como máximo.");
  }
  const next = clone(document);
  const segments = Math.max(1, Math.ceil(Math.abs(sweep) / 90));
  const step = sweep / segments;
  const stepRad = (step * Math.PI) / 180;
  const k = (4 / 3) * Math.tan(stepRad / 4);
  const rot = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const evalAt = (t: number) => {
    const ux = radiusXMm * Math.cos(t);
    const uy = radiusYMm * Math.sin(t);
    const dux = -radiusXMm * Math.sin(t);
    const duy = radiusYMm * Math.cos(t);
    return {
      p: { x: center.x + ux * cosR - uy * sinR, y: center.y + ux * sinR + uy * cosR },
      d: { x: dux * cosR - duy * sinR, y: dux * sinR + duy * cosR },
    };
  };
  let previous: string | null = null;
  for (let index = 0; index < segments; index += 1) {
    const a0 = ((firstAngleDeg + step * index) * Math.PI) / 180;
    const a1 = a0 + stepRad;
    const { p: p0, d: d0 } = evalAt(a0);
    const { p: p3, d: d1 } = evalAt(a1);
    const c1 = { x: p0.x + k * d0.x, y: p0.y + k * d0.y };
    const c2 = { x: p3.x - k * d1.x, y: p3.y - k * d1.y };
    const start = previous ?? appendAPoint(next, p0.x, p0.y);
    const control1 = appendAPoint(next, c1.x, c1.y);
    const control2 = appendAPoint(next, c2.x, c2.y);
    const end = appendAPoint(next, p3.x, p3.y);
    previous = end;
    appendCurveBetween(next, start, control1, control2, end);
  }
  return project(next);
}

/**
 * Spline through N existing points (Catmull-Rom → cubic chain):
 * two generated control points per span, endpoints are the user's points.
 */
export function previewCreateSpline(
  document: PatternDocument,
  pointIds: string[],
): WorkspaceProjection {
  if (pointIds.length < 2) throw new Error("El spline necesita al menos dos puntos.");
  const pts = pointIds.map((id) => pointRecord(document, id).point);
  const next = clone(document);
  const n = pts.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = pts[Math.max(i - 1, 0)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(i + 2, n - 1)]!;
    const control1 = appendAPoint(next, p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6);
    const control2 = appendAPoint(next, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6);
    appendCurveBetween(next, pointIds[i]!, control1, control2, pointIds[i + 1]!);
  }
  return project(next);
}

export function previewCreateDart(
  document: PatternDocument,
  apexId: string,
  baseAId: string,
  baseBId: string,
): WorkspaceProjection {
  pointRecord(document, apexId);
  const baseA = pointRecord(document, baseAId).point;
  const baseB = pointRecord(document, baseBId).point;
  if (baseAId === baseBId || apexId === baseAId || apexId === baseBId) {
    throw new Error("Una pinza necesita tres puntos distintos: vértice y dos bases.");
  }
  const next = clone(document);
  appendSegmentBetween(next, apexId, baseAId);
  appendSegmentBetween(next, apexId, baseBId);
  const mid = appendAPoint(next, (baseA.x + baseB.x) / 2, (baseA.y + baseB.y) / 2);
  appendSegmentBetween(next, apexId, mid);
  return project(next);
}

function curveRecord(document: PatternDocument, id: string): CubicCurve {
  const found = document.curves.find((curve) => curve.id === id);
  if (!found) throw new Error("Curva no disponible.");
  return found;
}

function curveControlPoints(
  document: PatternDocument,
  curve: CubicCurve,
): { x: number; y: number }[] {
  return [
    pointRecord(document, curve.start_id).point,
    pointRecord(document, curve.control_1_id).point,
    pointRecord(document, curve.control_2_id).point,
    pointRecord(document, curve.end_id).point,
  ];
}

/** Flattened polyline of a curve — used by the canvas for curve picking. */
export function previewCurvePolyline(
  document: PatternDocument,
  curveId: string,
): { x: number; y: number }[] {
  const curve = curveRecord(document, curveId);
  const [p0, p1, p2, p3] = curveControlPoints(document, curve);
  return flattenCubic(p0, p1, p2, p3);
}

/** Approximate arc length of a curve in mm. */
export function previewCurveLength(document: PatternDocument, curveId: string): number {
  return polylineLength(previewCurvePolyline(document, curveId));
}

/** Distance from a model-space point to a curve — used for curve picking. */
export function previewCurveDistance(
  document: PatternDocument,
  curveId: string,
  x: number,
  y: number,
): number {
  return distanceToPolyline(previewCurvePolyline(document, curveId), x, y);
}

export function previewPerpendicularFoot(
  document: PatternDocument,
  pointId: string,
  lineStartId: string,
  lineEndId: string,
): WorkspaceProjection {
  const point = pointRecord(document, pointId);
  const start = pointRecord(document, lineStartId);
  const end = pointRecord(document, lineEndId);
  const placed = perpendicularFoot(
    point.point.x,
    point.point.y,
    start.point.x,
    start.point.y,
    end.point.x,
    end.point.y,
  );
  const next = clone(document);
  appendAPoint(next, placed.x, placed.y);
  return project(next);
}

export function previewPointOnSegment(
  document: PatternDocument,
  startId: string,
  endId: string,
  offsetMm: number,
): WorkspaceProjection {
  const start = pointRecord(document, startId);
  const end = pointRecord(document, endId);
  const length = distanceMm(start.point.x, start.point.y, end.point.x, end.point.y);
  const clamped = Math.min(Math.max(offsetMm, 0), length);
  const placed = pointOnSegment(start.point.x, start.point.y, end.point.x, end.point.y, clamped);
  const next = clone(document);
  const id = appendAPoint(next, placed.x, placed.y);
  appendSegmentBetween(next, startId, id);
  return project(next);
}

export function previewPointAlongCurve(
  document: PatternDocument,
  curveId: string,
  distanceMm: number,
): WorkspaceProjection {
  const curve = curveRecord(document, curveId);
  const [p0, p1, p2, p3] = curveControlPoints(document, curve);
  const placed = pointAlongPolyline(flattenCubic(p0, p1, p2, p3), distanceMm);
  const next = clone(document);
  appendAPoint(next, placed.x, placed.y);
  return project(next);
}

const NO_INTERSECTION = "Las curvas no se intersectan.";

export function previewCurveIntersection(
  document: PatternDocument,
  curveAId: string,
  curveBId: string,
  nearX: number,
  nearY: number,
): WorkspaceProjection {
  const curveA = curveRecord(document, curveAId);
  const curveB = curveRecord(document, curveBId);
  const [a0, a1, a2, a3] = curveControlPoints(document, curveA);
  const [b0, b1, b2, b3] = curveControlPoints(document, curveB);
  const placed = nearestPolylineIntersection(
    flattenCubic(a0, a1, a2, a3),
    flattenCubic(b0, b1, b2, b3),
    { x: nearX, y: nearY },
  );
  if (!placed) throw new Error(NO_INTERSECTION);
  const next = clone(document);
  appendAPoint(next, placed.x, placed.y);
  return project(next);
}

export function previewSetMeasurementFormula(
  document: PatternDocument,
  key: string,
  expression: string,
): WorkspaceProjection {
  const trimmed = expression.trim();
  if (trimmed === "") throw new Error("La fórmula no puede estar vacía.");
  const next = clone(document);
  const measurement = next.measurements.find((item) => item.key === key);
  if (!measurement) throw new Error(MEASURE_MISSING);
  measurement.source = { kind: "formula", expression: trimmed };
  refreshDriven(next);
  return project(next);
}

export function previewDeleteMeasurement(
  document: PatternDocument,
  key: string,
): WorkspaceProjection {
  const next = clone(document);
  const index = next.measurements.findIndex((item) => item.key === key);
  if (index < 0) throw new Error(MEASURE_MISSING);
  const [removed] = next.measurements.splice(index, 1);
  for (const point of next.construction_points) {
    if (point.x_measurement === removed!.id) point.x_measurement = null;
  }
  return project(next);
}

export function previewUpsertIncrement(
  document: PatternDocument,
  increment: Increment,
): WorkspaceProjection {
  const key = increment.key.trim();
  if (key === "") throw new Error("El incremento necesita un nombre.");
  const next = clone(document);
  const increments = next.increments ?? [];
  if (increments.some((item) => item.id !== increment.id && item.key === key)) {
    throw new Error("El incremento ya existe.");
  }
  const normalized: Increment = { ...increment, key };
  const index = increments.findIndex((item) => item.id === increment.id);
  if (index >= 0) {
    increments[index] = normalized;
  } else {
    increments.push(normalized);
  }
  next.increments = increments;
  return project(next);
}

export function previewDeleteIncrement(
  document: PatternDocument,
  id: string,
): WorkspaceProjection {
  const next = clone(document);
  const increments = next.increments ?? [];
  if (!increments.some((item) => item.id === id)) throw new Error("El incremento no está disponible.");
  next.increments = increments.filter((item) => item.id !== id);
  return project(next);
}

export function previewSave(document: PatternDocument): string {
  const value = {
    schema_version: document.schema_version,
    id: document.id,
    name: document.name,
    measurements: document.measurements.map(saveMeasurement),
    ...(document.increments !== undefined && document.increments.length > 0
      ? { increments: document.increments.map(saveIncrement) }
      : {}),
    construction_points: document.construction_points.map((item) => ({
      id: item.id,
      name: item.name,
      point: { x: item.point.x, y: item.point.y },
      x_measurement: item.x_measurement,
      block_id: item.block_id ?? null,
      ...(item.label_dx != null && item.label_dy != null
        ? { label_dx: item.label_dx, label_dy: item.label_dy }
        : {}),
    })),
    ...(document.blocks !== undefined && document.blocks.length > 0
      ? { blocks: document.blocks.map((block) => ({ id: block.id, name: block.name })) }
      : {}),
    ...(document.active_block !== undefined ? { active_block: document.active_block } : {}),
    ...(document.groups !== undefined && document.groups.length > 0
      ? { groups: document.groups }
      : {}),
    pieces: document.pieces.map(savePiece),
    segments: document.segments.map(saveSegment),
    curves: document.curves.map(saveCurve),
    ...(document.grade_dimensions !== undefined
      ? { grade_dimensions: document.grade_dimensions }
      : {}),
    ...(document.grade_selection !== undefined
      ? { grade_selection: document.grade_selection }
      : {}),
    ...(document.measurement_profiles !== undefined
      ? { measurement_profiles: document.measurement_profiles }
      : {}),
  };
  return JSON.stringify(value, null, 2);
}

function saveIncrement(increment: Increment) {
  return {
    id: increment.id,
    key: increment.key,
    dimension: { length: increment.dimension.length, angle: increment.dimension.angle },
    source: increment.source.kind === "literal"
      ? { kind: "literal" as const, value: increment.source.value }
      : { kind: "formula" as const, expression: increment.source.expression },
  };
}

function saveMeasurement(measurement: Measurement) {
  return {
    id: measurement.id,
    key: measurement.key,
    dimension: { length: measurement.dimension.length, angle: measurement.dimension.angle },
    source: measurement.source.kind === "literal"
      ? { kind: "literal" as const, value: measurement.source.value }
      : { kind: "formula" as const, expression: measurement.source.expression },
    ...(measurement.grade != null ? { grade: measurement.grade } : {}),
    ...(measurement.profile_id != null ? { profile_id: measurement.profile_id } : {}),
  };
}

export interface PiecePatch {
  name?: string;
  letter?: string;
  quantity?: number;
  visible?: boolean;
  locked?: boolean;
  seam_mm?: number;
  seam_side?: "exterior" | "interior";
  seam_join?: "miter" | "bevel" | "round";
  show_seam?: boolean;
  show_stitch?: boolean;
  include_in_layout?: boolean;
  forbid_flip?: boolean;
  show_grainline?: boolean;
  show_pattern_label?: boolean;
  show_piece_label?: boolean;
  grainline?: { x1: number; y1: number; x2: number; y2: number } | null;
  internal_edges?: string[];
  offset_x?: number;
  offset_y?: number;
}

export function previewUpdatePiece(
  document: PatternDocument,
  id: string,
  patch: PiecePatch,
): WorkspaceProjection {
  if (
    (patch.quantity !== undefined && !Number.isFinite(patch.quantity))
    || (patch.seam_mm !== undefined && !Number.isFinite(patch.seam_mm))
    || (patch.offset_x !== undefined && !Number.isFinite(patch.offset_x))
    || (patch.offset_y !== undefined && !Number.isFinite(patch.offset_y))
  ) {
    throw new Error(NON_FINITE);
  }
  const next = clone(document);
  const piece = next.pieces.find((item) => item.id === id);
  if (!piece) throw new Error(MISSING_PIECE);
  if (patch.name !== undefined) piece.name = patch.name;
  if (patch.letter !== undefined) piece.letter = patch.letter;
  if (patch.quantity !== undefined) piece.quantity = patch.quantity;
  if (patch.visible !== undefined) piece.visible = patch.visible;
  if (patch.locked !== undefined) piece.locked = patch.locked;
  if (patch.seam_mm !== undefined) piece.seam_mm = patch.seam_mm;
  if (patch.seam_side !== undefined) piece.seam_side = patch.seam_side;
  if (patch.seam_join !== undefined) piece.seam_join = patch.seam_join;
  if (patch.show_seam !== undefined) piece.show_seam = patch.show_seam;
  if (patch.show_stitch !== undefined) piece.show_stitch = patch.show_stitch;
  if (patch.include_in_layout !== undefined) piece.include_in_layout = patch.include_in_layout;
  if (patch.forbid_flip !== undefined) piece.forbid_flip = patch.forbid_flip;
  if (patch.show_grainline !== undefined) piece.show_grainline = patch.show_grainline;
  if (patch.show_pattern_label !== undefined) piece.show_pattern_label = patch.show_pattern_label;
  if (patch.show_piece_label !== undefined) piece.show_piece_label = patch.show_piece_label;
  if (patch.grainline !== undefined) piece.grainline = patch.grainline;
  if (patch.internal_edges !== undefined) {
    for (const edge of patch.internal_edges) {
      const known = next.segments.some((segment) => segment.id === edge)
        || next.curves.some((curve) => curve.id === edge);
      if (!known) throw new Error("Internal path references an unknown segment or curve.");
    }
    piece.internal_edge_ids = [...patch.internal_edges];
  }
  if (patch.offset_x !== undefined) piece.offset_x = patch.offset_x;
  if (patch.offset_y !== undefined) piece.offset_y = patch.offset_y;
  return project(next);
}

function nextPieceName(pieces: readonly Piece[]): string {
  let highest = 0;
  for (const piece of pieces) {
    const match = /^Pieza (\d+)$/.exec(piece.name);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `Pieza ${highest + 1}`;
}

export function previewCreatePiece(
  document: PatternDocument,
  name: string,
  letter: string,
): WorkspaceProjection {
  const next = clone(document);
  const trimmed = name.trim();
  next.pieces.push({
    id: crypto.randomUUID(),
    ...pieceDefaults(),
    name: trimmed === "" ? nextPieceName(next.pieces) : trimmed,
    letter: letter.trim(),
  });
  return project(next);
}

export function previewDuplicatePiece(
  document: PatternDocument,
  pieceId: string,
): WorkspaceProjection {
  const next = clone(document);
  const source = next.pieces.find((piece) => piece.id === pieceId);
  if (!source) throw new Error(MISSING_PIECE);
  const copyId = crypto.randomUUID();
  next.pieces.push({
    ...source,
    id: copyId,
    name: `${source.name} (copia)`,
    offset_x: (source.offset_x ?? 0) + 40,
    notches: (source.notches ?? []).map((notch) => ({ id: crypto.randomUUID(), point_id: notch.point_id })),
  });
  for (const segment of next.segments.filter((item) => item.piece_id === pieceId)) {
    next.segments.push({ ...segment, id: crypto.randomUUID(), piece_id: copyId });
  }
  for (const curve of next.curves.filter((item) => item.piece_id === pieceId)) {
    next.curves.push({ ...curve, id: crypto.randomUUID(), piece_id: copyId });
  }
  return project(next);
}

export function previewCreateBlock(
  document: PatternDocument,
  name: string,
): WorkspaceProjection {
  const next = clone(document);
  ensureBlocks(next);
  const trimmed = name.trim();
  const id = crypto.randomUUID();
  next.blocks!.push({
    id,
    name: trimmed === "" ? `Bloque ${next.blocks!.length + 1}` : trimmed,
  });
  next.active_block = id;
  return project(next);
}

export function previewRenameBlock(
  document: PatternDocument,
  id: string,
  name: string,
): WorkspaceProjection {
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("El nombre del bloque no puede estar vacío.");
  const next = clone(document);
  const block = next.blocks?.find((item) => item.id === id);
  if (!block) throw new Error("El bloque no existe.");
  block.name = trimmed;
  return project(next);
}

export function previewDeleteBlock(
  document: PatternDocument,
  id: string,
): WorkspaceProjection {
  const next = clone(document);
  ensureBlocks(next);
  if (next.blocks!.length <= 1) throw new Error("No se puede eliminar el único bloque.");
  const inUse = next.construction_points.some((item) => item.block_id === id)
    || next.segments.some((item) => item.block_id === id)
    || next.curves.some((item) => item.block_id === id);
  if (inUse) throw new Error("El bloque aún contiene objetos de construcción.");
  if (!next.blocks!.some((item) => item.id === id)) throw new Error("El bloque no existe.");
  next.blocks = next.blocks!.filter((item) => item.id !== id);
  if (next.active_block === id) next.active_block = next.blocks[0]?.id ?? null;
  return project(next);
}

export function previewSetActiveBlock(
  document: PatternDocument,
  id: string,
): WorkspaceProjection {
  const next = clone(document);
  if (!next.blocks?.some((item) => item.id === id)) throw new Error("El bloque no existe.");
  next.active_block = id;
  return project(next);
}

/** Drops a deleted object from every group's member list. */
function removeFromGroups(document: PatternDocument, id: string): void {
  for (const group of document.groups ?? []) {
    group.point_ids = (group.point_ids ?? []).filter((member) => member !== id);
    group.segment_ids = (group.segment_ids ?? []).filter((member) => member !== id);
    group.curve_ids = (group.curve_ids ?? []).filter((member) => member !== id);
  }
  for (const piece of document.pieces) {
    piece.internal_edge_ids = (piece.internal_edge_ids ?? []).filter((member) => member !== id);
  }
}

/** Ids hidden by group visibility; objects in no group are always visible. */
export function hiddenIds(document: PatternDocument): Set<string> {
  const hidden = new Set<string>();
  for (const group of document.groups ?? []) {
    if (group.visible !== false) continue;
    for (const id of group.point_ids ?? []) hidden.add(id);
    for (const id of group.segment_ids ?? []) hidden.add(id);
    for (const id of group.curve_ids ?? []) hidden.add(id);
  }
  return hidden;
}

export function previewCreateGroup(
  document: PatternDocument,
  name: string,
): WorkspaceProjection {
  const next = clone(document);
  const trimmed = name.trim();
  next.groups = [
    ...(next.groups ?? []),
    {
      id: crypto.randomUUID(),
      name: trimmed === "" ? `Grupo ${(next.groups ?? []).length + 1}` : trimmed,
      visible: true,
      point_ids: [],
      segment_ids: [],
      curve_ids: [],
    },
  ];
  return project(next);
}

export function previewRenameGroup(
  document: PatternDocument,
  id: string,
  name: string,
): WorkspaceProjection {
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("El nombre del grupo no puede estar vacío.");
  const next = clone(document);
  const group = next.groups?.find((item) => item.id === id);
  if (!group) throw new Error("El grupo no existe.");
  group.name = trimmed;
  return project(next);
}

export function previewDeleteGroup(
  document: PatternDocument,
  id: string,
): WorkspaceProjection {
  const next = clone(document);
  if (!next.groups?.some((item) => item.id === id)) throw new Error("El grupo no existe.");
  next.groups = next.groups.filter((item) => item.id !== id);
  return project(next);
}

export function previewSetGroupVisible(
  document: PatternDocument,
  id: string,
  visible: boolean,
): WorkspaceProjection {
  const next = clone(document);
  const group = next.groups?.find((item) => item.id === id);
  if (!group) throw new Error("El grupo no existe.");
  group.visible = visible;
  return project(next);
}

export function previewSetGroupMembers(
  document: PatternDocument,
  id: string,
  pointIds: string[],
  segmentIds: string[],
  curveIds: string[],
): WorkspaceProjection {
  const next = clone(document);
  const group = next.groups?.find((item) => item.id === id);
  if (!group) throw new Error("El grupo no existe.");
  const points = new Set(next.construction_points.map((item) => item.id));
  const segments = new Set(next.segments.map((item) => item.id));
  const curves = new Set(next.curves.map((item) => item.id));
  if (pointIds.some((member) => !points.has(member))) throw new Error("Un punto miembro no existe.");
  if (segmentIds.some((member) => !segments.has(member))) throw new Error("Un segmento miembro no existe.");
  if (curveIds.some((member) => !curves.has(member))) throw new Error("Una curva miembro no existe.");
  group.point_ids = pointIds;
  group.segment_ids = segmentIds;
  group.curve_ids = curveIds;
  return project(next);
}

/** Clones selected objects with a transform — Seamly2D operations make copies.
 *  Edge endpoints are cloned automatically; clones keep piece/block/link. */
function cloneTransformed(
  document: PatternDocument,
  pointIds: string[],
  segmentIds: string[],
  curveIds: string[],
  transform: (x: number, y: number) => { x: number; y: number },
): PatternDocument {
  const next = clone(document);
  const selected = new Set(pointIds);
  const segments = segmentIds.map((id) => {
    const segment = next.segments.find((item) => item.id === id);
    if (!segment) throw new Error("El segmento no existe.");
    selected.add(segment.start_id);
    selected.add(segment.end_id);
    return segment;
  });
  const curves = curveIds.map((id) => {
    const curve = next.curves.find((item) => item.id === id);
    if (!curve) throw new Error("La curva no existe.");
    [curve.start_id, curve.control_1_id, curve.control_2_id, curve.end_id]
      .forEach((pointId) => selected.add(pointId));
    return curve;
  });
  if (selected.size === 0) throw new Error("Seleccione al menos un objeto de construcción.");
  const taken = new Set(next.construction_points.map((point) => point.name));
  const map = new Map<string, string>();
  for (const id of selected) {
    const source = next.construction_points.find((point) => point.id === id);
    if (!source) throw new Error("El punto de construcción no existe.");
    const { x, y } = transform(source.point.x, source.point.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e12 || Math.abs(y) > 1e12) {
      throw new Error("El punto transformado queda fuera de rango.");
    }
    let name = `${source.name}'`;
    while (taken.has(name)) name += "'";
    taken.add(name);
    const cloneId = crypto.randomUUID();
    next.construction_points.push({
      id: cloneId,
      name,
      point: { x, y },
      x_measurement: source.x_measurement,
      block_id: source.block_id ?? null,
      label_dx: source.label_dx ?? null,
      label_dy: source.label_dy ?? null,
    });
    map.set(id, cloneId);
  }
  for (const segment of segments) {
    next.segments.push({
      ...segment,
      id: crypto.randomUUID(),
      start_id: map.get(segment.start_id)!,
      end_id: map.get(segment.end_id)!,
    });
  }
  for (const curve of curves) {
    next.curves.push({
      ...curve,
      id: crypto.randomUUID(),
      start_id: map.get(curve.start_id)!,
      control_1_id: map.get(curve.control_1_id)!,
      control_2_id: map.get(curve.control_2_id)!,
      end_id: map.get(curve.end_id)!,
    });
  }
  return next;
}

function pointPosition(document: PatternDocument, id: string): { x: number; y: number } {
  const point = document.construction_points.find((item) => item.id === id);
  if (!point) throw new Error("El punto de construcción no existe.");
  return point.point;
}

export function previewMoveObjects(
  document: PatternDocument,
  pointIds: string[],
  segmentIds: string[],
  curveIds: string[],
  dxMm: number,
  dyMm: number,
): WorkspaceProjection {
  return project(
    cloneTransformed(document, pointIds, segmentIds, curveIds, (x, y) => ({
      x: x + dxMm,
      y: y + dyMm,
    })),
  );
}

export function previewRotateObjects(
  document: PatternDocument,
  pointIds: string[],
  segmentIds: string[],
  curveIds: string[],
  centerId: string,
  angleDeg: number,
): WorkspaceProjection {
  const center = pointPosition(document, centerId);
  const sin = Math.sin((angleDeg * Math.PI) / 180);
  const cos = Math.cos((angleDeg * Math.PI) / 180);
  return project(
    cloneTransformed(document, pointIds, segmentIds, curveIds, (x, y) => {
      const dx = x - center.x;
      const dy = y - center.y;
      return {
        x: center.x + dx * cos - dy * sin,
        y: center.y + dx * sin + dy * cos,
      };
    }),
  );
}

export function previewMirrorObjects(
  document: PatternDocument,
  pointIds: string[],
  segmentIds: string[],
  curveIds: string[],
  firstId: string,
  secondId: string,
): WorkspaceProjection {
  const a = pointPosition(document, firstId);
  const b = pointPosition(document, secondId);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dd = dx * dx + dy * dy;
  if (!(dd > 0)) throw new Error("El eje de simetría necesita dos puntos distintos.");
  return project(
    cloneTransformed(document, pointIds, segmentIds, curveIds, (x, y) => {
      const t = (2 * ((x - a.x) * dx + (y - a.y) * dy)) / dd;
      return { x: 2 * a.x + t * dx - x, y: 2 * a.y + t * dy - y };
    }),
  );
}

export function previewAssignSegmentToPiece(
  document: PatternDocument,
  segmentId: string,
  pieceId: string,
): WorkspaceProjection {
  const next = clone(document);
  if (!next.pieces.some((piece) => piece.id === pieceId)) throw new Error(MISSING_PIECE);
  const segment = next.segments.find((item) => item.id === segmentId);
  if (!segment) throw new Error("Segmento no disponible.");
  segment.piece_id = pieceId;
  return project(next);
}

export function previewAssignCurveToPiece(
  document: PatternDocument,
  curveId: string,
  pieceId: string,
): WorkspaceProjection {
  const next = clone(document);
  if (!next.pieces.some((piece) => piece.id === pieceId)) throw new Error(MISSING_PIECE);
  const curve = next.curves.find((item) => item.id === curveId);
  if (!curve) throw new Error("Curva no disponible.");
  curve.piece_id = pieceId;
  return project(next);
}

export function previewReorderPiece(
  document: PatternDocument,
  id: string,
  direction: "up" | "down",
): WorkspaceProjection {
  const next = clone(document);
  const index = next.pieces.findIndex((piece) => piece.id === id);
  if (index < 0) throw new Error(MISSING_PIECE);
  const target = direction === "up" ? index + 1 : index - 1;
  const swap = next.pieces[target];
  const current = next.pieces[index];
  if (swap && current) {
    next.pieces[index] = swap;
    next.pieces[target] = current;
  }
  return project(next);
}

export function previewDeletePiece(document: PatternDocument, id: string): WorkspaceProjection {
  const next = clone(document);
  const index = next.pieces.findIndex((piece) => piece.id === id);
  if (index < 0) throw new Error(MISSING_PIECE);
  next.pieces.splice(index, 1);
  const removedSegments = next.segments.filter((segment) => segment.piece_id === id).map((s) => s.id);
  const removedCurves = next.curves.filter((curve) => curve.piece_id === id).map((c) => c.id);
  next.segments = next.segments.filter((segment) => segment.piece_id !== id);
  next.curves = next.curves.filter((curve) => curve.piece_id !== id);
  for (const member of [...removedSegments, ...removedCurves]) removeFromGroups(next, member);
  return project(next);
}

export function previewAddNotch(
  document: PatternDocument,
  pieceId: string,
  pointId: string,
  kind?: NotchKind | null,
): WorkspaceProjection {
  const next = clone(document);
  const piece = next.pieces.find((item) => item.id === pieceId);
  if (!piece) throw new Error(MISSING_PIECE);
  if (!next.construction_points.some((point) => point.id === pointId)) throw new Error(MISSING_POINT);
  const notches = piece.notches ?? [];
  const existing = notches.find((notch) => notch.point_id === pointId);
  if (existing) {
    if (kind) existing.kind = kind;
  } else {
    piece.notches = [...notches, { id: crypto.randomUUID(), point_id: pointId, kind: kind ?? "slit" }];
  }
  return project(next);
}

function savePiece(piece: Piece) {
  const defaults = pieceDefaults();
  return {
    id: piece.id,
    name: piece.name,
    letter: piece.letter ?? defaults.letter,
    quantity: piece.quantity ?? defaults.quantity,
    visible: piece.visible ?? defaults.visible,
    locked: piece.locked ?? defaults.locked,
    seam_mm: piece.seam_mm ?? defaults.seam_mm,
    seam_side: piece.seam_side ?? defaults.seam_side,
    seam_join: piece.seam_join ?? defaults.seam_join,
    show_seam: piece.show_seam ?? defaults.show_seam,
    show_stitch: piece.show_stitch ?? defaults.show_stitch,
    include_in_layout: piece.include_in_layout ?? defaults.include_in_layout,
    forbid_flip: piece.forbid_flip ?? defaults.forbid_flip,
    show_grainline: piece.show_grainline ?? defaults.show_grainline,
    show_pattern_label: piece.show_pattern_label ?? defaults.show_pattern_label,
    show_piece_label: piece.show_piece_label ?? defaults.show_piece_label,
    grainline: piece.grainline
      ? {
          x1: piece.grainline.x1,
          y1: piece.grainline.y1,
          x2: piece.grainline.x2,
          y2: piece.grainline.y2,
        }
      : defaults.grainline,
    notches: (piece.notches ?? defaults.notches).map((notch) => ({
      id: notch.id,
      point_id: notch.point_id,
      kind: notch.kind ?? "slit",
    })),
    offset_x: piece.offset_x ?? defaults.offset_x,
    offset_y: piece.offset_y ?? defaults.offset_y,
  };
}

function saveSegment(segment: StraightSegment) {
  return {
    id: segment.id,
    piece_id: segment.piece_id,
    start_id: segment.start_id,
    end_id: segment.end_id,
    block_id: segment.block_id ?? null,
  };
}

function saveCurve(curve: CubicCurve) {
  return {
    id: curve.id,
    piece_id: curve.piece_id,
    start_id: curve.start_id,
    control_1_id: curve.control_1_id,
    control_2_id: curve.control_2_id,
    end_id: curve.end_id,
    block_id: curve.block_id ?? null,
  };
}

export function previewOpen(text: string): WorkspaceProjection {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(MALFORMED);
  }
  const record = asRecord(parsed);
  if (!("schema_version" in record) || typeof record.schema_version !== "number" || !Number.isInteger(record.schema_version)) {
    throw new Error(MALFORMED);
  }
  if (record.schema_version > 1) throw new Error(FUTURE);
  if (record.schema_version !== 1) throw new Error(UNSUPPORTED);
  return project(parseDocument(record));
}

function parseDocument(record: Record<string, unknown>): PatternDocument {
  const seen = new Set<string>();
  const claim = (id: string) => {
    if (seen.has(id)) throw new Error(DUPLICATE);
    seen.add(id);
    return id;
  };
  const measurements = requiredArray(record, "measurements").map((item) => parseMeasurement(item, claim));
  const increments = optionalArray(record, "increments").map((item) => parseIncrement(item, claim));
  const constructionPoints = requiredArray(record, "construction_points").map((item) => parsePoint(item, claim));
  const pieces = optionalArray(record, "pieces").map((item) => parsePiece(item, claim));
  const segments = optionalArray(record, "segments").map((item) => parseSegment(item, claim));
  const curves = optionalArray(record, "curves").map((item) => parseCurve(item, claim));
  const keys = new Set<string>();
  for (const measurement of measurements) {
    if (keys.has(measurement.key)) throw new Error(DUPLICATE);
    keys.add(measurement.key);
  }
  const measurementIds = new Set(measurements.map((item) => item.id));
  const pointIds = new Set(constructionPoints.map((item) => item.id));
  const pieceIds = new Set(pieces.map((item) => item.id));
  for (const item of constructionPoints) {
    if (item.x_measurement && !measurementIds.has(item.x_measurement)) throw new Error(UNRESOLVED);
  }
  for (const item of segments) {
    if (!pieceIds.has(item.piece_id)) throw new Error(UNRESOLVED);
    if (!pointIds.has(item.start_id) || !pointIds.has(item.end_id)) throw new Error(UNRESOLVED);
  }
  for (const item of curves) {
    if (!pieceIds.has(item.piece_id)) throw new Error(UNRESOLVED);
    for (const id of [item.start_id, item.control_1_id, item.control_2_id, item.end_id]) {
      if (!pointIds.has(id)) throw new Error(UNRESOLVED);
    }
  }
  for (const piece of pieces) {
    const notchPoints = new Set<string>();
    for (const notch of piece.notches ?? []) {
      if (!pointIds.has(notch.point_id)) throw new Error(UNRESOLVED);
      if (notchPoints.has(notch.point_id)) throw new Error(DUPLICATE);
      notchPoints.add(notch.point_id);
    }
  }
  return {
    schema_version: 1,
    id: asUuid(record.id),
    name: asString(record.name),
    measurements,
    ...(increments.length > 0 ? { increments } : {}),
    construction_points: constructionPoints,
    pieces,
    segments,
    curves,
    ...(record.grade_dimensions !== undefined
      ? { grade_dimensions: parseGradeDimensions(record.grade_dimensions) }
      : {}),
    ...(record.grade_selection !== undefined
      ? { grade_selection: parseGradeSelection(record.grade_selection) }
      : {}),
    ...(record.measurement_profiles !== undefined
      ? { measurement_profiles: parseProfiles(record.measurement_profiles) }
      : {}),
    ...(record.blocks !== undefined ? { blocks: parseBlocks(record.blocks) } : {}),
    ...(record.active_block !== undefined
      ? { active_block: record.active_block === null ? null : asUuid(record.active_block) }
      : {}),
    ...(record.groups !== undefined ? { groups: parseGroups(record.groups) } : {}),
  };
}

function parseGroups(value: unknown): ObjectGroup[] {
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value.map((item) => {
    const record = asRecord(item);
    const members = (key: string) =>
      record[key] === undefined
        ? []
        : Array.isArray(record[key])
          ? (record[key] as unknown[]).map(asUuid)
          : (() => { throw new Error(MALFORMED); })();
    return {
      id: asUuid(record.id),
      name: asString(record.name),
      visible: record.visible !== false,
      point_ids: members("point_ids"),
      segment_ids: members("segment_ids"),
      curve_ids: members("curve_ids"),
    };
  });
}

function parseBlocks(value: unknown): DraftBlock[] {
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value.map((item) => {
    const record = asRecord(item);
    return { id: asUuid(record.id), name: asString(record.name) };
  });
}

function parseGradeDimensions(value: unknown): GradeDimension[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value.map((item) => {
    const record = asRecord(item);
    if (!Array.isArray(record.allowed_values)) throw new Error(MALFORMED);
    return {
      id: asUuid(record.id),
      key: asString(record.key),
      dimension: parseDimension(record.dimension),
      base_value: asFinite(record.base_value),
      allowed_values: record.allowed_values.map(asFinite),
      display_unit: typeof record.display_unit === "string" ? record.display_unit : "mm",
    };
  });
}

function parseGradeSelection(value: unknown): GradeSelection[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value.map((item) => {
    const record = asRecord(item);
    return {
      dimension_id: asUuid(record.dimension_id),
      value: asFinite(record.value),
    };
  });
}

function parseGradeRule(value: unknown): GradeRule {
  const record = asRecord(value);
  if (record.kind === "linear") {
    if (!Array.isArray(record.axes)) throw new Error(MALFORMED);
    return {
      kind: "linear",
      base_value: asFinite(record.base_value),
      axes: record.axes.map((item) => {
        const axis = asRecord(item);
        return {
          dimension_id: asUuid(axis.dimension_id),
          base_value: asFinite(axis.base_value),
          step: asFinite(axis.step),
          increment: asFinite(axis.increment),
        };
      }),
    };
  }
  if (record.kind === "grid") {
    const table = asRecord(record.table);
    if (!Array.isArray(table.axes) || !Array.isArray(table.values)) throw new Error(MALFORMED);
    return {
      kind: "grid",
      table: {
        axes: table.axes.map(asUuid),
        values: table.values.map((row) => {
          if (!Array.isArray(row)) throw new Error(MALFORMED);
          return row.map(asFinite);
        }),
      },
    };
  }
  throw new Error(MALFORMED);
}

function parseProfiles(value: unknown): MeasurementProfile[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value.map((item) => {
    const record = asRecord(item);
    const classification = record.classification === "known" ? "known" : "custom";
    return {
      id: asUuid(record.id),
      name: asString(record.name),
      subject_label: typeof record.subject_label === "string" ? record.subject_label : null,
      notes: typeof record.notes === "string" ? record.notes : null,
      provenance: typeof record.provenance === "string" ? record.provenance : "manual",
      classification,
      display_unit: typeof record.display_unit === "string" ? record.display_unit : "mm",
    };
  });
}

function parseMeasurement(value: unknown, claim: (id: string) => string): Measurement {
  const record = asRecord(value);
  const source = asRecord(record.source);
  let parsed: Measurement["source"];
  if (source.kind === "literal") parsed = { kind: "literal", value: asFinite(source.value) };
  else if (source.kind === "formula") parsed = { kind: "formula", expression: asString(source.expression) };
  else throw new Error(MALFORMED);
  const grade = record.grade === undefined || record.grade === null
    ? undefined
    : parseGradeRule(record.grade);
  const profileId = record.profile_id === undefined || record.profile_id === null
    ? undefined
    : asUuid(record.profile_id);
  return {
    id: claim(asUuid(record.id)),
    key: asString(record.key),
    dimension: parseDimension(record.dimension),
    source: parsed,
    ...(grade !== undefined ? { grade } : {}),
    ...(profileId !== undefined ? { profile_id: profileId } : {}),
  };
}

function parseIncrement(value: unknown, claim: (id: string) => string): Increment {
  const record = asRecord(value);
  const source = asRecord(record.source);
  let parsed: Increment["source"];
  if (source.kind === "literal") parsed = { kind: "literal", value: asFinite(source.value) };
  else if (source.kind === "formula") parsed = { kind: "formula", expression: asString(source.expression) };
  else throw new Error(MALFORMED);
  return {
    id: claim(asUuid(record.id)),
    key: asString(record.key),
    dimension: parseDimension(record.dimension),
    source: parsed,
  };
}

function parsePoint(value: unknown, claim: (id: string) => string): ConstructionPoint {
  const record = asRecord(value);
  if (!("x_measurement" in record)) throw new Error(MALFORMED);
  const position = asRecord(record.point);
  return {
    id: claim(asUuid(record.id)),
    name: asString(record.name),
    point: { x: asCoordinate(position.x), y: asCoordinate(position.y) },
    x_measurement: record.x_measurement === null ? null : asUuid(record.x_measurement),
    block_id: record.block_id === null || record.block_id === undefined
      ? null
      : asUuid(record.block_id),
    label_dx: optionalNullableFinite(record, "label_dx"),
    label_dy: optionalNullableFinite(record, "label_dy"),
  };
}

function optionalNullableFinite(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (value === undefined || value === null) return null;
  return asFinite(value);
}

function parsePiece(value: unknown, claim: (id: string) => string): Piece {
  const record = asRecord(value);
  const defaults = pieceDefaults();
  return {
    id: claim(asUuid(record.id)),
    name: asString(record.name),
    letter: optionalString(record, "letter", defaults.letter),
    quantity: optionalFinite(record, "quantity", defaults.quantity),
    visible: optionalBoolean(record, "visible", defaults.visible),
    locked: optionalBoolean(record, "locked", defaults.locked),
    seam_mm: optionalFinite(record, "seam_mm", defaults.seam_mm),
    seam_side: optionalEnum(record, "seam_side", defaults.seam_side, ["exterior", "interior"]) as "exterior" | "interior",
    seam_join: optionalEnum(record, "seam_join", defaults.seam_join, ["miter", "bevel", "round"]) as "miter" | "bevel" | "round",
    show_seam: optionalBoolean(record, "show_seam", defaults.show_seam),
    show_stitch: optionalBoolean(record, "show_stitch", defaults.show_stitch),
    include_in_layout: optionalBoolean(record, "include_in_layout", defaults.include_in_layout),
    forbid_flip: optionalBoolean(record, "forbid_flip", defaults.forbid_flip),
    show_grainline: optionalBoolean(record, "show_grainline", defaults.show_grainline),
    show_pattern_label: optionalBoolean(record, "show_pattern_label", defaults.show_pattern_label),
    show_piece_label: optionalBoolean(record, "show_piece_label", defaults.show_piece_label),
    grainline: parseGrainline(record),
    notches: parseNotches(record, claim),
    offset_x: optionalFinite(record, "offset_x", defaults.offset_x),
    offset_y: optionalFinite(record, "offset_y", defaults.offset_y),
  };
}

function parseGrainline(record: Record<string, unknown>): PieceDefaults["grainline"] {
  if (!("grainline" in record) || record.grainline === null) return null;
  const value = asRecord(record.grainline);
  return {
    x1: asCoordinate(value.x1),
    y1: asCoordinate(value.y1),
    x2: asCoordinate(value.x2),
    y2: asCoordinate(value.y2),
  };
}

const NOTCH_KINDS: NotchKind[] = ["slit", "t", "u", "v"];
function parseNotchKind(value: unknown): NotchKind {
  if (value === undefined) return "slit";
  if (typeof value === "string" && NOTCH_KINDS.includes(value as NotchKind)) return value as NotchKind;
  throw new Error(MALFORMED);
}

function parseNotches(
  record: Record<string, unknown>,
  claim: (id: string) => string,
): PieceDefaults["notches"] {
  if (!("notches" in record)) return [];
  if (!Array.isArray(record.notches)) throw new Error(MALFORMED);
  return record.notches.map((item) => {
    const notch = asRecord(item);
    return {
      id: claim(asUuid(notch.id)),
      point_id: asUuid(notch.point_id),
      kind: parseNotchKind(notch.kind),
    };
  });
}

function optionalString(record: Record<string, unknown>, key: string, fallback: string): string {
  if (!(key in record)) return fallback;
  return asString(record[key]);
}

function optionalFinite(record: Record<string, unknown>, key: string, fallback: number): number {
  if (!(key in record)) return fallback;
  return asFinite(record[key]);
}

function optionalBoolean(record: Record<string, unknown>, key: string, fallback: boolean): boolean {
  if (!(key in record)) return fallback;
  const value = record[key];
  if (typeof value !== "boolean") throw new Error(MALFORMED);
  return value;
}

function optionalEnum<T extends string>(
  record: Record<string, unknown>,
  key: string,
  fallback: T,
  allowed: readonly T[],
): T {
  if (!(key in record)) return fallback;
  const value = record[key];
  if (typeof value !== "string" || !allowed.includes(value as T)) throw new Error(MALFORMED);
  return value as T;
}

function parseSegment(value: unknown, claim: (id: string) => string): StraightSegment {
  const record = asRecord(value);
  return {
    id: claim(asUuid(record.id)),
    piece_id: asUuid(record.piece_id),
    start_id: asUuid(record.start_id),
    end_id: asUuid(record.end_id),
    block_id: record.block_id === null || record.block_id === undefined
      ? null
      : asUuid(record.block_id),
  };
}

function parseCurve(value: unknown, claim: (id: string) => string): CubicCurve {
  const record = asRecord(value);
  return {
    id: claim(asUuid(record.id)),
    piece_id: asUuid(record.piece_id),
    start_id: asUuid(record.start_id),
    control_1_id: asUuid(record.control_1_id),
    control_2_id: asUuid(record.control_2_id),
    end_id: asUuid(record.end_id),
    block_id: record.block_id === null || record.block_id === undefined
      ? null
      : asUuid(record.block_id),
  };
}

function parseDimension(value: unknown): { length: number; angle: number } {
  const record = asRecord(value);
  return { length: asSmallInt(record.length), angle: asSmallInt(record.angle) };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(MALFORMED);
  return value as Record<string, unknown>;
}

function requiredArray(record: Record<string, unknown>, key: string): unknown[] {
  if (!(key in record) || !Array.isArray(record[key])) throw new Error(MALFORMED);
  return record[key] as unknown[];
}

function optionalArray(record: Record<string, unknown>, key: string): unknown[] {
  if (!(key in record)) return [];
  if (!Array.isArray(record[key])) throw new Error(MALFORMED);
  return record[key] as unknown[];
}

function asString(value: unknown): string {
  if (typeof value !== "string") throw new Error(MALFORMED);
  return value;
}

function asUuid(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(MALFORMED);
  return value.toLowerCase();
}

function asFinite(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(MALFORMED);
  return value;
}

function asCoordinate(value: unknown): number {
  const number = asFinite(value);
  if (Math.abs(number) > MAX_COORDINATE) throw new Error(BAD_COORDINATE);
  return number;
}

function asSmallInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < -128 || value > 127) {
    throw new Error(MALFORMED);
  }
  return value;
}
