import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import {
  createEmptyDocument,
  createSampleDocument,
  executeEdit,
  exportDxf,
  isTauri,
  moveConstructionPoint,
  openProject,
  redoEdit,
  saveProject,
  seamAllowance,
  undoEdit,
  type ConstructionPoint,
  type DxfExport,
  type EditCommand,
  type Increment,
  type NotchKind,
  type PatternDocument,
  type SeamAllowance,
  type WorkspaceProjection,
} from "./api";
import { Inspector, type ConstructionForm, type InspectorPiece } from "./components/Inspector";
import { ExportDialog, type ExportFormat } from "./components/ExportDialog";
import { GradePanel } from "./components/GradePanel";
import { LayoutDialog } from "./components/LayoutDialog";
import { LayoutSheet } from "./components/LayoutSheet";
import { PointPropertiesDialog } from "./components/PointPropertiesDialog";
import { ObjectMenu, type ObjectCommand, type ObjectKind } from "./components/ObjectMenu";
import { GroupDialog } from "./components/GroupDialog";
import { MeasuresPanel } from "./components/MeasuresPanel";
import { HistoryDialog } from "./components/HistoryDialog";
import { MenuBar, type Menu } from "./components/MenuBar";
import { Icon } from "./components/icons";
import { ObjectsPanel } from "./components/ObjectsPanel";
import { PatternCanvas, DEFAULT_DRAW_STYLE, DEFAULT_VIEW, type DrawStyle, type ViewOptions } from "./components/PatternCanvas";
import { PieceDialog } from "./components/PieceDialog";
import { PieceMenu, type PieceCommand } from "./components/PieceMenu";
import { ToolRail, draftProgress, toolLabel, type ToolId } from "./components/ToolRail";
import {
  FIT_PADDING,
  HIT_TOLERANCE_MM,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  clampScale,
  distanceMm,
  fitViewport,
  nearestPointId,
  type BoundsMm,
  type Viewport,
} from "./geometry";
import { svgToModel } from "./projection";
import markUrl from "./brand/modvex-mark.svg";
import {
  previewAddCurve,
  previewAddMeasurement,
  previewAddPoint,
  previewAddSegment,
  previewAssignCurveToPiece,
  previewAssignSegmentToPiece,
  previewCreateBlock,
  previewCreatePiece,
  previewDeleteBlock,
  previewRenameBlock,
  previewSetActiveBlock,
  previewDeleteIncrement,
  previewDeleteMeasurement,
  previewDuplicatePiece,
  previewSetMeasurementFormula,
  previewUpsertIncrement,
  previewCurveDistance,
  previewCurveIntersection,
  previewCurveLength,
  hiddenIds,
  previewCreateGroup,
  previewDeleteGroup,
  previewSetGroupMembers,
  previewSetGroupVisible,
  previewIntersectXY,
  previewLineIntersection,
  previewMidpoint,
  previewMirrorObjects,
  previewPointOnBisector,
  previewSymmetricPoint,
  previewTrianglePoint,
  previewPointAlongPerpendicular,
  previewCreateArc,
  previewCreateDart,
  previewCreateSpline,
  previewCreateEllipse,
  previewMove,
  previewMovePointLabel,
  previewRenamePoint,
  previewNewDocument,
  previewDeletePoint,
  previewDeleteSegment,
  previewDeleteCurve,
  previewSetGradeDimensions,
  previewSetGradeSelection,
  previewSetMeasurementGrade,
  previewMoveObjects,
  previewOpen,
  previewPerpendicularFoot,
  previewPointAlongCurve,
  previewPointAtAngle,
  previewPointOnLine,
  previewPointOnSegment,
  previewProjection,
  previewReorderPiece,
  previewRotateObjects,
  previewSample,
  previewSave,
  previewSetLiteral,
  previewSetWaist,
  previewUpdatePiece,
  previewAddNotch,
  previewDeletePiece,
  formulaValues,
} from "./preview/session";
import { evaluateExpression, formulaOrNumber } from "./preview/formula";
import { A4_TILE, autoNest, DEFAULT_LAYOUT, exportLayoutDxf, exportLayoutSvg, exportTiledPrintHtml, layoutSheet, type LayoutOptions, type LayoutPlacements, type TileOptions } from "./preview/layout";
import { measurementTableRows } from "./preview/measurements";
import { importMeasurementsXml, importValXml } from "./preview/valimport";
import { pieceOutlinePoints } from "./preview/outline";
import { switchMode, type WorkspaceMode } from "./workspace";

const BROWSER_STATUS =
  "Vista previa en navegador. El núcleo Rust actúa en la ventana de escritorio.";
const SAMPLE_BOUNDS: BoundsMm = { minX: 0, minY: 0, maxX: 198, maxY: 430 };
const HISTORY_LIMIT = 100;
const SNAP_MM = 5;

interface PointPosition {
  x: number;
  y: number;
}

interface QueuedMove {
  id: string;
  x: number;
  y: number;
  session: number;
}

function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "Command failed.";
}

function fileStem(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*]/g, "").trim();
  return cleaned || "modvex";
}

function downloadName(name: string): string {
  return `${fileStem(name)}.json`;
}

function mesaName(name: string): string {
  return `${fileStem(name)}-mesa.svg`;
}

/** Draft-mode view: objects of one draft block only (Seamly2D "Draft Block" pages). */
function filterToBlock(document: PatternDocument, blockId: string): PatternDocument {
  const inBlock = (item: { block_id?: string | null }) =>
    item.block_id == null || item.block_id === blockId;
  return {
    ...document,
    construction_points: document.construction_points.filter(inBlock),
    segments: document.segments.filter(inBlock),
    curves: document.curves.filter(inBlock),
  };
}

/** View-only filter: drops objects hidden by a group (model keeps them). */
function filterHidden(document: PatternDocument, hidden: Set<string>): PatternDocument {
  if (hidden.size === 0) return document;
  return {
    ...document,
    construction_points: document.construction_points.filter((p) => !hidden.has(p.id)),
    segments: document.segments.filter((s) => !hidden.has(s.id)),
    curves: document.curves.filter((c) => !hidden.has(c.id)),
  };
}

function boundsOf(document: PatternDocument | null): BoundsMm {
  const points = document?.construction_points ?? [];
  if (points.length === 0) return SAMPLE_BOUNDS;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.point.x);
    minY = Math.min(minY, point.point.y);
    maxX = Math.max(maxX, point.point.x);
    maxY = Math.max(maxY, point.point.y);
  }
  return { minX, minY, maxX, maxY };
}

function fitted(document: PatternDocument | null, viewW: number, viewH: number): Viewport {
  return fitViewport(boundsOf(document), viewW, viewH, FIT_PADDING);
}

/** Scale changes by the factor around the view center so the sheet stays in frame. */
function zoomAroundCenter(current: Viewport, factor: number, viewW: number, viewH: number): Viewport {
  const scale = clampScale(current.scale * factor);
  if (!(current.scale > 0) || scale === current.scale) return { ...current, scale };
  const centerX = viewW / 2;
  const centerY = viewH / 2;
  const xMm = (centerX - current.originX) / current.scale;
  const yMm = -(centerY - current.originY) / current.scale;
  return {
    scale,
    originX: centerX - xMm * scale,
    originY: centerY + yMm * scale,
  };
}

const PX_PER_MM = 96 / 25.4;

interface Marquee {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Zoom percentage input: commits on Enter/blur, tracks the live value otherwise. */
function ZoomField({ value, onCommit }: { value: number; onCommit: (raw: string) => void }) {
  const [text, setText] = useState(`${value.toFixed(1)}%`);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(`${value.toFixed(1)}%`);
  }, [value]);
  return (
    <input
      className="zoom-field"
      type="text"
      aria-label="Zoom (%)"
      value={text}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        onCommit(text);
        setText(`${value.toFixed(1)}%`);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

export function App() {
  const desktop = isTauri();
  const [projection, setProjection] = useState<WorkspaceProjection | null>(() =>
    desktop ? null : previewSample(),
  );
  const [viewport, setViewport] = useState<Viewport>(() => fitted(projection?.document ?? null, VIEW_WIDTH, VIEW_HEIGHT));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [propertiesPointId, setPropertiesPointId] = useState<string | null>(null);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [pieceMenu, setPieceMenu] = useState<{ pieceId: string; x: number; y: number } | null>(null);
  const [objectMenu, setObjectMenu] = useState<{ kind: ObjectKind; id: string; x: number; y: number } | null>(null);
  const [piecePropsId, setPiecePropsId] = useState<string | null>(null);
  const [membersGroupId, setMembersGroupId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ kind: "inspector" | "name"; nonce: number } | null>(null);
  const [tool, setTool] = useState<ToolId>("select");
  const [mode, setMode] = useState<WorkspaceMode>("draw");
  const [measuresOpen, setMeasuresOpen] = useState(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  // Group-operation stage: pick objects → rotate center / mirror axis.
  const [opStage, setOpStage] = useState<"select" | "rotateCenter" | "mirrorAxis">("select");
  const axisIdsRef = useRef<string[]>([]);
  const [grainlineDraft, setGrainlineDraft] = useState(false);
  const [constructDistance, setConstructDistance] = useState(50);
  const [constructAngle, setConstructAngle] = useState(0);
  const [measuredMm, setMeasuredMm] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [labelOv, setLabelOv] = useState<Map<string, { dx: number; dy: number }>>(new Map());
  const labelDrag = useRef<{ id: string; startX: number; startY: number; baseDx: number; baseDy: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [seams, setSeams] = useState<Record<string, SeamAllowance | null>>({});
  const [seamIssues, setSeamIssues] = useState<string[]>([]);
  const [view, setView] = useState<ViewOptions>(DEFAULT_VIEW);
  const [cursorMm, setCursorMm] = useState<PointPosition | null>(null);
  const [layoutOpts, setLayoutOpts] = useState<LayoutOptions>(DEFAULT_LAYOUT);
  const [layoutPlacements, setLayoutPlacements] = useState<LayoutPlacements>({});
  const [layoutDialogOpen, setLayoutDialogOpen] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [dxfResult, setDxfResult] = useState<DxfExport | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toolRailVisible, setToolRailVisible] = useState(true);
  const [dockOpen, setDockOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth > 700,
  );
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const measuresCsvRef = useRef<HTMLInputElement | null>(null);
  const seamlyMeasuresRef = useRef<HTMLInputElement | null>(null);
  const seamlyPatternRef = useRef<HTMLInputElement | null>(null);
  const vChordRef = useRef(0);
  const latestPoints = useRef(new Map<string, PointPosition>());
  const patternRef = useRef<PatternDocument | null>(projection?.document ?? null);
  const viewportRef = useRef(viewport);
  const toolRef = useRef(tool);
  const draftRef = useRef<string[]>([]);
  const grainlinePointsRef = useRef<{ x: number; y: number }[]>([]);
  const queue = useRef<QueuedMove | null>(null);
  const pumping = useRef(false);
  const session = useRef(0);
  const panRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<Marquee | null>(null);
  const marqueeRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [pieceDrag, setPieceDrag] = useState<{ pieceId: string; dx: number; dy: number } | null>(null);
  const pieceDragRef = useRef<{
    pieceId: string;
    pointerId: number;
    lastX: number;
    lastY: number;
    dx: number;
    dy: number;
  } | null>(null);
  const zoomHistory = useRef<Viewport[]>([]);
  const [svgSize, setSvgSize] = useState({ w: VIEW_WIDTH, h: VIEW_HEIGHT });
  const measuredSizeRef = useRef(false);
  const [drawStyle, setDrawStyle] = useState<DrawStyle>(DEFAULT_DRAW_STYLE);
  const viewW = svgSize.w > 0 ? svgSize.w : VIEW_WIDTH;
  const viewH = svgSize.h > 0 ? svgSize.h : VIEW_HEIGHT;
  const focusNonce = useRef(0);
  const browserUndo = useRef<PatternDocument[]>([]);
  const browserRedo = useRef<PatternDocument[]>([]);
  const browserUndoLabels = useRef<string[]>([]);
  const browserRedoLabels = useRef<string[]>([]);
  const browserMoveAnchor = useRef<string | null>(null);
  const revisionRef = useRef<number | undefined>(undefined);
  viewportRef.current = viewport;
  toolRef.current = tool;
  const pattern = projection?.document ?? null;
  // Draft mode shows only the active draft block; piece/layout see everything.
  const displayDocument = useMemo(() => {
    if (!pattern || mode !== "draw") return pattern;
    const hidden = hiddenIds(pattern);
    const blocked = pattern.active_block ? filterToBlock(pattern, pattern.active_block) : pattern;
    return filterHidden(blocked, hidden);
  }, [pattern, mode]);

  function visibleInBlock<T extends { block_id?: string | null; id?: string }>(items: T[]): T[] {
    if (mode !== "draw") return items;
    const doc = patternRef.current;
    const block = doc?.active_block;
    const hidden = doc ? hiddenIds(doc) : new Set<string>();
    return items.filter(
      (item) =>
        (item.block_id == null || item.block_id === block) &&
        (item.id === undefined || !hidden.has(item.id)),
    );
  }

  function currentFitDoc(): PatternDocument | null {
    const doc = patternRef.current;
    if (!doc || mode !== "draw" || !doc.active_block) return doc;
    return filterToBlock(doc, doc.active_block);
  }

  function remember(document: PatternDocument | null) {
    const next = new Map<string, PointPosition>();
    for (const point of document?.construction_points ?? []) {
      next.set(point.id, { x: point.point.x, y: point.point.y });
    }
    latestPoints.current = next;
  }

  function applyProjection(next: WorkspaceProjection) {
    patternRef.current = next.document;
    revisionRef.current = next.revision;
    setProjection(next);
    setCommandError(null);
    setNotice(null);
    remember(next.document);
  }

  function clearBrowserHistory() {
    browserUndo.current = [];
    browserRedo.current = [];
    browserUndoLabels.current = [];
    browserRedoLabels.current = [];
    browserMoveAnchor.current = null;
  }

  function commitBrowser(
    next: WorkspaceProjection,
    movePointId: string | null = null,
    label = "Edición del documento",
  ) {
    const current = patternRef.current;
    if (current) {
      if (movePointId !== null && browserMoveAnchor.current === movePointId) {
        browserRedo.current = [];
        browserRedoLabels.current = [];
      } else {
        browserUndo.current.push(current);
        browserUndoLabels.current.push(label);
        if (browserUndo.current.length > HISTORY_LIMIT) {
          browserUndo.current.shift();
          browserUndoLabels.current.shift();
        }
        browserRedo.current = [];
        browserRedoLabels.current = [];
        browserMoveAnchor.current = movePointId;
      }
    }
    applyProjection(next);
  }

  async function runEdit(command: EditCommand): Promise<WorkspaceProjection | null> {
    try {
      const next = await executeEdit(command, revisionRef.current);
      applyProjection(next);
      return next;
    } catch (error) {
      setCommandError(errorText(error));
      return null;
    }
  }

  function browserUndoStep(): boolean {
    const previous = browserUndo.current.pop();
    const current = patternRef.current;
    if (!previous || !current) return false;
    browserMoveAnchor.current = null;
    browserRedo.current.push(current);
    browserRedoLabels.current.push(browserUndoLabels.current.pop() ?? "Edición del documento");
    applyProjection(previewProjection(previous));
    return true;
  }

  function browserRedoStep(): boolean {
    const next = browserRedo.current.pop();
    const current = patternRef.current;
    if (!next || !current) return false;
    browserMoveAnchor.current = null;
    browserUndo.current.push(current);
    browserUndoLabels.current.push(browserRedoLabels.current.pop() ?? "Edición del documento");
    applyProjection(previewProjection(next));
    return true;
  }

  async function undo() {
    if (isTauri()) {
      try {
        applyProjection(await undoEdit(revisionRef.current));
      } catch (error) {
        setCommandError(errorText(error));
      }
      return;
    }
    browserUndoStep();
  }

  async function redo() {
    if (isTauri()) {
      try {
        applyProjection(await redoEdit(revisionRef.current));
      } catch (error) {
        setCommandError(errorText(error));
      }
      return;
    }
    browserRedoStep();
  }

  function browserMove(id: string, xMm: number, yMm: number) {
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewMove(current, id, xMm, yMm), id);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function updatePiece(id: string, patch: Parameters<typeof previewUpdatePiece>[2]) {
    if (isTauri()) {
      void runEdit({ type: "update_piece", id, patch });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewUpdatePiece(current, id, patch));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function onPiecePointerDown(pieceId: string, event: PointerEvent<SVGPathElement>) {
    if (event.button !== 0) return;
    const piece = patternRef.current?.pieces.find((item) => item.id === pieceId);
    if (!piece || piece.locked) return;
    event.preventDefault();
    event.stopPropagation();
    pieceDragRef.current = {
      pieceId,
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      dx: 0,
      dy: 0,
    };
  }

  function onPieceContextMenu(pieceId: string, x: number, y: number) {
    setSelectedPieceId(pieceId);
    setPieceMenu({ pieceId, x, y });
  }

  function onCanvasContextMenu(event: MouseEvent<SVGSVGElement>) {
    event.preventDefault();
    const current = patternRef.current;
    if (!current) return;
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    const pointId = hitTest(current, model.x, model.y);
    const segmentId = pointId === null ? hitSegment(current, model.x, model.y) : null;
    const curveId = pointId === null && segmentId === null ? hitCurve(current, model.x, model.y) : null;
    const kind: ObjectKind | null = pointId !== null ? "point" : segmentId !== null ? "segment" : curveId !== null ? "curve" : null;
    const id = pointId ?? segmentId ?? curveId;
    if (kind === null || id === null) return;
    setSelectedId(id);
    setObjectMenu({ kind, id, x: event.clientX, y: event.clientY });
  }

  function onObjectCommand(command: ObjectCommand) {
    const menu = objectMenu;
    setObjectMenu(null);
    if (!menu) return;
    const current = patternRef.current;
    if (!current) return;
    if (command === "properties") {
      if (menu.kind === "point") {
        setPropertiesPointId(menu.id);
      } else {
        requestFocus("inspector");
      }
      return;
    }
    if (command === "delete") {
      if (menu.kind === "point") {
        deletePointById(menu.id);
      } else {
        deleteEdge(menu.kind, menu.id);
      }
      return;
    }
    if (command.startsWith("group:")) {
      const groupId = command.slice("group:".length);
      const group = current.groups?.find((item) => item.id === groupId);
      if (!group) return;
      const memberKey = menu.kind === "point" ? "point_ids" : menu.kind === "segment" ? "segment_ids" : "curve_ids";
      const members = {
        point_ids: [...(group.point_ids ?? [])],
        segment_ids: [...(group.segment_ids ?? [])],
        curve_ids: [...(group.curve_ids ?? [])],
      };
      const list = members[memberKey];
      const index = list.indexOf(menu.id);
      if (index >= 0) list.splice(index, 1);
      else list.push(menu.id);
      applyGroupMembers(groupId, members);
    }
  }

  function requestFocus(kind: "inspector" | "name") {
    focusNonce.current += 1;
    setFocusRequest({ kind, nonce: focusNonce.current });
  }

  function onPieceCommand(command: PieceCommand) {
    const menu = pieceMenu;
    setPieceMenu(null);
    if (!menu) return;
    const current = patternRef.current;
    if (!current) return;
    const piece = current.pieces.find((item) => item.id === menu.pieceId);
    if (!piece) return;
    try {
      if (command === "properties") {
        setPiecePropsId(piece.id);
        return;
      }
      if (command === "rename") {
        requestFocus("name");
        return;
      }
      if (command === "delete") {
        const accepted = window.confirm(
          `¿Eliminar la pieza "${piece.name}"? Sus líneas y curvas se quitan. Los puntos de construcción se conservan.`,
        );
        if (!accepted) return;
        if (isTauri()) {
          void runEdit({ type: "delete_piece", id: piece.id });
          return;
        }
        commitBrowser(previewDeletePiece(current, piece.id));
        return;
      }
      if (command === "raise" || command === "lower") {
        const up = command === "raise";
        if (isTauri()) {
          void runEdit({ type: "reorder_piece", id: piece.id, up });
          return;
        }
        commitBrowser(previewReorderPiece(current, piece.id, up ? "up" : "down"));
        return;
      }
      const patch = command === "lock"
        ? { locked: piece.locked !== true }
        : command === "layout"
          ? { include_in_layout: piece.include_in_layout === false }
          : command === "flip"
            ? { forbid_flip: piece.forbid_flip !== true }
            : command === "stitch"
              ? { show_stitch: piece.show_stitch === false }
              : command === "seam"
                ? { show_seam: piece.show_seam === false }
                : command === "grainline"
                  ? { show_grainline: piece.show_grainline === false }
                  : command === "pattern-label"
                    ? { show_pattern_label: piece.show_pattern_label === false }
                    : { show_piece_label: piece.show_piece_label === false };
      updatePiece(piece.id, patch);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function addGrainlinePoint(x: number, y: number) {
    const pieceId = resolvedPieceId;
    if (!pieceId || !patternRef.current) {
      setGrainlineDraft(false);
      grainlinePointsRef.current = [];
      return;
    }
    const points = [...grainlinePointsRef.current, { x, y }];
    if (points.length < 2) {
      grainlinePointsRef.current = points;
      setNotice("Hilo: marque el segundo punto.");
      return;
    }
    const [start, end] = points;
    grainlinePointsRef.current = [];
    setGrainlineDraft(false);
    setNotice(null);
    updatePiece(pieceId, {
      grainline: { x1: start.x, y1: start.y, x2: end.x, y2: end.y },
    });
  }

  function createPiece() {
    if (isTauri()) {
      void runEdit({ type: "create_piece", name: "", letter: "" }).then((next) => {
        const created = next?.document?.pieces.at(-1);
        if (created) {
          setSelectedPieceId(created.id);
          setSelectedId(null);
          if (mode === "draw") onSwitchMode("piece");
        }
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      const next = previewCreatePiece(current, "", "");
      commitBrowser(next);
      const created = next.document?.pieces.at(-1);
      if (created) {
        setSelectedPieceId(created.id);
        setSelectedId(null);
        if (mode === "draw") onSwitchMode("piece");
      }
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function assignEdge(kind: "segment" | "curve", edgeId: string, pieceId: string) {
    if (isTauri()) {
      void runEdit(
        kind === "segment"
          ? { type: "assign_segment_to_piece", segment_id: edgeId, piece_id: pieceId }
          : { type: "assign_curve_to_piece", curve_id: edgeId, piece_id: pieceId },
      );
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      const next = kind === "segment"
        ? previewAssignSegmentToPiece(current, edgeId, pieceId)
        : previewAssignCurveToPiece(current, edgeId, pieceId);
      commitBrowser(next);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  const [notchKind, setNotchKind] = useState<NotchKind>("slit");

  function addNotch() {
    const current = patternRef.current;
    if (!current || selectedId === null) return;
    const pieceId = current.pieces.some((piece) => piece.id === selectedPieceId)
      ? selectedPieceId
      : current.pieces[0]?.id;
    if (!pieceId) return;
    if (isTauri()) {
      void runEdit({ type: "add_notch", piece_id: pieceId, point_id: selectedId, kind: notchKind });
      return;
    }
    try {
      commitBrowser(previewAddNotch(current, pieceId, selectedId, notchKind));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  async function queueMove(id: string, xMm: number, yMm: number) {
    const token = session.current;
    latestPoints.current.set(id, { x: xMm, y: yMm });
    queue.current = { id, x: xMm, y: yMm, session: token };
    if (pumping.current) return;
    pumping.current = true;
    try {
      for (;;) {
        const next = queue.current;
        if (!next) break;
        queue.current = null;
        try {
          const result = await moveConstructionPoint(next.id, next.x, next.y);
          if (next.session === session.current) applyProjection(result);
        } catch (error) {
          if (next.session === session.current) {
            setCommandError(errorText(error));
            if (queue.current === null) remember(patternRef.current);
          }
        }
      }
    } finally {
      pumping.current = false;
      const pending = queue.current;
      if (pending) void queueMove(pending.id, pending.x, pending.y);
    }
  }

  function moveTo(id: string, xMm: number, yMm: number) {
    if (!isTauri()) {
      browserMove(id, xMm, yMm);
      return;
    }
    void queueMove(id, xMm, yMm);
  }

  useEffect(() => {
    remember(patternRef.current);
    if (!isTauri()) return;
    const token = session.current;
    createSampleDocument()
      .then((result) => {
        if (token !== session.current) return;
        applyProjection(result);
        if (result.document) setViewport(fitted(result.document, viewW, viewH));
      })
      .catch((error: unknown) => {
        if (token === session.current) setCommandError(errorText(error));
      });
  }, []);

  // Desktop: compute the real seam allowance per piece through the Rust core.
  // Failures surface as diagnostics in the status bar; the browser preview
  // keeps its own approximate offset.
  useEffect(() => {
    if (!desktop || !pattern) {
      setSeams({});
      setSeamIssues([]);
      return;
    }
    const pieces = pattern.pieces.filter(
      (piece) =>
        piece.visible !== false &&
        (pattern.segments.some((item) => item.piece_id === piece.id) ||
          pattern.curves.some((item) => item.piece_id === piece.id)),
    );
    if (pieces.length === 0) {
      setSeams({});
      setSeamIssues([]);
      return;
    }
    let cancelled = false;
    void Promise.all(
      pieces.map(async (piece) => {
        try {
          const result = await seamAllowance(
            piece.id,
            piece.seam_side ?? "exterior",
            piece.seam_mm ?? 10,
            piece.seam_join ?? "miter",
            0.5,
          );
          return [piece.id, result] as const;
        } catch {
          return [piece.id, null] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, SeamAllowance | null> = {};
      const issues: string[] = [];
      for (const [id, result] of entries) {
        if (result?.allowance) {
          next[id] = result.allowance;
        } else {
          next[id] = null;
          const piece = pieces.find((item) => item.id === id);
          const codes = (result?.diagnostics ?? []).map((item) => item.code).join(", ");
          issues.push(`${piece?.name ?? id}: ${codes || "sin curva de costura"}`);
        }
      }
      setSeams(next);
      setSeamIssues(issues);
    });
    return () => {
      cancelled = true;
    };
  }, [pattern, desktop]);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.key === "Escape" && !typing) {
        // Cancel the in-progress draft, selection, grainline pick, and piece menu.
        draftRef.current = [];
        setDraftIds([]);
        setGrainlineDraft(false);
        grainlinePointsRef.current = [];
        setSelectedId(null);
        setPieceMenu(null);
        setMeasuredMm(null);
        setLayoutDialogOpen(false);
        setExportDialogOpen(false);
        marqueeRef.current = null;
        setMarquee(null);
        pieceDragRef.current = null;
        setPieceDrag(null);
        setOpStage("select");
        axisIdsRef.current = [];
        if (toolRef.current === "zoomArea") chooseTool("select");
        event.preventDefault();
        return;
      }
      if (typing) return;
      if (event.key === "Enter") {
        const activeTool = toolRef.current;
        if (
          (activeTool === "opMove" || activeTool === "opRotate" || activeTool === "opMirror")
          && opStage === "select"
        ) {
          event.preventDefault();
          finishOperationSelection();
          return;
        }
        if (activeTool === "spline") {
          event.preventDefault();
          finishSpline();
          return;
        }
      }
      const key = event.key.toLowerCase();

      if (event.key === "F2" && mode === "draw") {
        event.preventDefault();
        renameActiveBlock();
        return;
      }
      if (event.key === "Delete" && mode === "draw") {
        event.preventDefault();
        if (selectedId) deleteSelectedPoint();
        return;
      }
      if (key === "enter" && (event.ctrlKey || event.metaKey)) {
        if (selected) {
          event.preventDefault();
          setPropertiesPointId(selected.id);
        }
        return;
      }

      // V-chords (Seamly2D view toggles): V then W/C/S/G/L/A/N.
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        if (vChordRef.current !== 0) {
          vChordRef.current = 0;
          const chord: Record<string, keyof ViewOptions> = {
            c: "controlPoints",
            s: "seams",
            g: "grainlines",
            l: "labels",
            a: "grid",
            n: "objectNames",
          };
          const targetView = chord[key];
          if (targetView) {
            event.preventDefault();
            toggleView(targetView);
          }
          return;
        }
        if (key === "v") {
          vChordRef.current = Date.now();
          window.setTimeout(() => {
            if (vChordRef.current !== 0 && Date.now() - vChordRef.current >= 1400) vChordRef.current = 0;
          }, 1500);
          return;
        }
        if (event.shiftKey) {
          const upper = event.key.toUpperCase();
          if (upper === "D") { onSwitchMode("draw"); return; }
          if (upper === "P") { onSwitchMode("piece"); return; }
          if (upper === "L") { onSwitchMode("layout"); return; }
        } else if (key === "p") {
          chooseTool("pan");
          return;
        }
      }

      if (!(event.ctrlKey || event.metaKey)) return;
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        void undo();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        void redo();
      } else if (key === "s") {
        event.preventDefault();
        void onSave();
      } else if (key === "o") {
        event.preventDefault();
        fileRef.current?.click();
      } else if (key === "d") {
        event.preventDefault();
        duplicateSelectedPiece();
      } else if (key === "e") {
        event.preventDefault();
        exportMeasuresCsv();
      } else if (key === "t" || key === "m") {
        event.preventDefault();
        setMeasuresOpen((open) => !open);
      } else if (key === "h") {
        event.preventDefault();
        setHistoryOpen(true);
      } else if (key === "a") {
        event.preventDefault();
        chooseTool("zoomArea");
      } else if (key === "+" || key === "=") {
        event.preventDefault();
        applyZoom(zoomAroundCenter(viewportRef.current, 1.25, viewW, viewH));
      } else if (key === "-") {
        event.preventDefault();
        applyZoom(zoomAroundCenter(viewportRef.current, 1 / 1.25, viewW, viewH));
      } else if (key === "0") {
        event.preventDefault();
        zoomOneToOne();
      } else if (key === "9") {
        event.preventDefault();
        applyZoom(fitted(currentFitDoc(), viewW, viewH));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        zoomPrevious();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        zoomSelected();
      } else if (event.key === "PageUp") {
        event.preventDefault();
        cycleBlock(-1);
      } else if (event.key === "PageDown") {
        event.preventDefault();
        cycleBlock(1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Wheel zoom at the cursor + canvas pixel width for the zoom% combo.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const local = clientToSvgLocal(event.clientX, event.clientY);
      if (local) zoomAtLocal(local, event.deltaY < 0 ? 1.2 : 1 / 1.2, false);
    };
    const observer = new ResizeObserver(() => {
      const rect = svg.getBoundingClientRect();
      const w = rect.width || VIEW_WIDTH;
      const h = rect.height || VIEW_HEIGHT;
      if (!measuredSizeRef.current) {
        // First real measurement: the viewport was fitted in VIEW_WIDTH units —
        // rescale it into pixel units so the rendered view does not jump.
        measuredSizeRef.current = true;
        const factor = w / VIEW_WIDTH;
        if (Number.isFinite(factor) && factor > 0 && factor !== 1) {
          setViewport((current) => ({
            scale: current.scale * factor,
            originX: current.originX * factor,
            originY: current.originY * factor,
          }));
        }
      }
      setSvgSize({ w, h });
    });
    observer.observe(svg);
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      svg.removeEventListener("wheel", onWheel);
    };
  }, [pattern === null]);

  function resetInteraction() {
    setSelectedId(null);
    draftRef.current = [];
    setDraftIds([]);
    setMeasuredMm(null);
    setDragging(false);
    panRef.current = null;
  }

  async function loadSample() {
    session.current += 1;
    const token = session.current;
    queue.current = null;
    resetInteraction();
    setLayoutPlacements({});
    if (!isTauri()) {
      clearBrowserHistory();
      const next = previewSample();
      applyProjection(next);
      setViewport(fitted(next.document, viewW, viewH));
      return;
    }
    try {
      const next = await createSampleDocument();
      if (token !== session.current) return;
      applyProjection(next);
      if (next.document) setViewport(fitted(next.document, viewW, viewH));
    } catch (error) {
      if (token === session.current) setCommandError(errorText(error));
    }
  }

  async function loadEmpty() {
    session.current += 1;
    const token = session.current;
    queue.current = null;
    resetInteraction();
    setLayoutPlacements({});
    if (!isTauri()) {
      clearBrowserHistory();
      const next = previewNewDocument();
      applyProjection(next);
      setViewport(fitted(next.document, viewW, viewH));
      return;
    }
    try {
      const next = await createEmptyDocument();
      if (token !== session.current) return;
      applyProjection(next);
      if (next.document) setViewport(fitted(next.document, viewW, viewH));
    } catch (error) {
      if (token === session.current) setCommandError(errorText(error));
    }
  }

  /** Deletes a construction point (guarded server-side if it is in use). */
  function deletePointById(id: string) {
    if (isTauri()) {
      void runEdit({ type: "delete_point", id }).then((next) => {
        if (next && selectedId === id) setSelectedId(null);
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewDeletePoint(current, id), null, "Eliminar punto");
      if (selectedId === id) setSelectedId(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  /** Deletes the currently selected construction point (Supr). */
  function deleteSelectedPoint() {
    if (toolRef.current !== "select" || !selectedId) return;
    deletePointById(selectedId);
  }

  /** Applies the point-properties dialog: rename, move, label offset. */
  function applyPointProperties(
    id: string,
    patch: {
      name: string;
      x_mm: number;
      y_mm: number;
      label_dx_mm: number | null;
      label_dy_mm: number | null;
    },
  ) {
    const current = patternRef.current;
    const point = current?.construction_points.find((item) => item.id === id);
    if (!current || !point) return;
    const renamed = patch.name.trim() !== "" && patch.name !== point.name;
    const moved = patch.x_mm !== point.point.x || patch.y_mm !== point.point.y;
    const oldDx = point.label_dx ?? null;
    const oldDy = point.label_dy ?? null;
    const labeled = patch.label_dx_mm !== oldDx || patch.label_dy_mm !== oldDy;
    if (isTauri()) {
      void (async () => {
        if (renamed) await runEdit({ type: "rename_point", id, name: patch.name });
        if (moved) await runEdit({ type: "move_point", id, x_mm: patch.x_mm, y_mm: patch.y_mm });
        if (labeled)
          await runEdit({
            type: "move_point_label",
            id,
            label_dx_mm: patch.label_dx_mm,
            label_dy_mm: patch.label_dy_mm,
          });
      })();
      return;
    }
    try {
      let next: WorkspaceProjection | null = null;
      let doc = current;
      if (renamed) {
        next = previewRenamePoint(doc, id, patch.name);
        doc = next.document!;
      }
      if (moved) {
        next = previewMove(doc, id, patch.x_mm, patch.y_mm);
        doc = next.document!;
      }
      if (labeled) {
        next = previewMovePointLabel(doc, id, patch.label_dx_mm, patch.label_dy_mm);
      }
      if (next) commitBrowser(next, null, "Propiedades del punto");
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  /** Deletes a segment or curve from the Objects panel. */
  function deleteEdge(kind: "segment" | "curve", id: string) {
    if (isTauri()) {
      void runEdit({ type: kind === "segment" ? "delete_segment" : "delete_curve", id });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      const result = kind === "segment"
        ? previewDeleteSegment(current, id)
        : previewDeleteCurve(current, id);
      commitBrowser(result, null, kind === "segment" ? "Eliminar segmento" : "Eliminar curva");
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  async function onOpenFile(file: File) {
    const contents = await file.text();
    session.current += 1;
    const token = session.current;
    queue.current = null;
    setLayoutPlacements({});
    if (!isTauri()) {
      try {
        clearBrowserHistory();
        const next = previewOpen(contents);
        if (token !== session.current) return;
        applyProjection(next);
        resetInteraction();
        if (next.document) setViewport(fitted(next.document, viewW, viewH));
      } catch (error) {
        if (token === session.current) setCommandError(errorText(error));
      }
      return;
    }
    try {
      const next = await openProject(contents);
      if (token !== session.current) return;
      applyProjection(next);
      resetInteraction();
      if (next.document) setViewport(fitted(next.document, viewW, viewH));
    } catch (error) {
      if (token === session.current) setCommandError(errorText(error));
    }
  }

  async function onSave() {
    try {
      const json = isTauri() ? await saveProject() : previewSave(requireDocument());
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName(patternRef.current?.name ?? "modvex");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function downloadBlob(contents: string, mime: string, filename: string) {
    const url = URL.createObjectURL(new Blob([contents], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function duplicateSelectedPiece() {
    const current = patternRef.current;
    if (!current || current.pieces.length === 0) return;
    const id = current.pieces.some((piece) => piece.id === selectedPieceId)
      ? selectedPieceId!
      : current.pieces[0].id;
    if (isTauri()) {
      void runEdit({ type: "duplicate_piece", id });
    } else {
      commitBrowser(previewDuplicatePiece(current, id), null, "Duplicar pieza");
    }
  }

  function resetBlockContext() {
    draftRef.current = [];
    setDraftIds([]);
    setSelectedId(null);
    setOpStage("select");
    axisIdsRef.current = [];
  }

  function blockEdit(
    command: EditCommand,
    preview: (doc: PatternDocument) => WorkspaceProjection,
    label: string,
  ) {
    if (isTauri()) {
      void runEdit(command).then((next) => {
        if (next) resetBlockContext();
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(preview(current), null, label);
      resetBlockContext();
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function setActiveBlock(id: string) {
    if (patternRef.current?.active_block === id) return;
    if (isTauri()) {
      void runEdit({ type: "set_active_block", id }).then((next) => {
        if (next) resetBlockContext();
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      // View switch, not an edit — no undo step, same as the Rust workspace.
      applyProjection(previewSetActiveBlock(current, id));
      resetBlockContext();
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function createGroup() {
    const name = window.prompt(
      "Nombre del grupo",
      `Grupo ${(pattern?.groups?.length ?? 0) + 1}`,
    );
    if (name === null) return;
    if (isTauri()) {
      void runEdit({ type: "create_group", name });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewCreateGroup(current, name), null, "Crear grupo");
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function toggleGroup(id: string, visible: boolean) {
    if (isTauri()) {
      void runEdit({ type: "set_group_visible", id, visible });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewSetGroupVisible(current, id, visible), null, "Visibilidad del grupo");
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function deleteGroup(id: string) {
    if (isTauri()) {
      void runEdit({ type: "delete_group", id });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewDeleteGroup(current, id), null, "Eliminar grupo");
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function applyGroupMembers(
    id: string,
    members: { point_ids: string[]; segment_ids: string[]; curve_ids: string[] },
  ) {
    if (isTauri()) {
      void runEdit({ type: "set_group_members", id, ...members });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(
        previewSetGroupMembers(current, id, members.point_ids, members.segment_ids, members.curve_ids),
        null,
        "Miembros del grupo",
      );
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function createBlock() {
    const count = patternRef.current?.blocks?.length ?? 0;
    const name = window.prompt("Nombre del bloque de borrador", `Bloque ${count + 1}`);
    if (name === null) return;
    blockEdit({ type: "create_block", name }, (doc) => previewCreateBlock(doc, name), "Crear bloque de borrador");
  }

  function renameActiveBlock() {
    const doc = patternRef.current;
    const active = doc?.blocks?.find((block) => block.id === doc.active_block);
    if (!active) return;
    const name = window.prompt("Nombre del bloque de borrador", active.name);
    if (name === null) return;
    blockEdit(
      { type: "rename_block", id: active.id, name },
      (doc) => previewRenameBlock(doc, active.id, name),
      "Renombrar bloque",
    );
  }

  function deleteActiveBlock() {
    const doc = patternRef.current;
    const active = doc?.blocks?.find((block) => block.id === doc.active_block);
    if (!active) return;
    if (!window.confirm(`¿Eliminar el bloque "${active.name}"?`)) return;
    blockEdit(
      { type: "delete_block", id: active.id },
      (doc) => previewDeleteBlock(doc, active.id),
      "Eliminar bloque",
    );
  }

  function cycleBlock(direction: 1 | -1) {
    const doc = patternRef.current;
    const blocks = doc?.blocks ?? [];
    if (!doc || blocks.length < 2) return;
    const index = blocks.findIndex((block) => block.id === doc.active_block);
    const next = blocks[(index + direction + blocks.length) % blocks.length];
    if (next) setActiveBlock(next.id);
  }

  function exportMeasuresCsv() {
    const doc = patternRef.current;
    if (!doc) return;
    const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const evaluated = new Map(
      (projection?.evaluated_measurements ?? []).map((row) => [row.key, row.magnitude]),
    );
    const rows = ["nombre;formula;valor_mm"];
    for (const measurement of doc.measurements) {
      const formula = measurement.source.kind === "literal"
        ? String(measurement.source.value)
        : measurement.source.expression;
      const value = evaluated.get(measurement.key);
      rows.push(`${measurement.key};${esc(formula)};${value ?? ""}`);
    }
    for (const increment of doc.increments ?? []) {
      const formula = increment.source.kind === "literal"
        ? String(increment.source.value)
        : increment.source.expression;
      rows.push(`increment.${increment.key};${esc(formula)};`);
    }
    downloadBlob(rows.join("\r\n"), "text/csv", `${doc.name}-variables.csv`);
  }

  async function importMeasuresCsv(file: File) {
    const text = await file.text();
    const doc = patternRef.current;
    if (!doc) return;
    const parsed: { key: string; value: number }[] = [];
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const [rawKey, rawValue] = trimmed.split(/[;,\t]/);
      const key = rawKey?.trim().replace(/^measurement\./, "");
      const value = Number(String(rawValue ?? "").replace(",", ".").trim());
      if (!key || key === "nombre" || !Number.isFinite(value)) continue;
      parsed.push({ key, value });
    }
    if (parsed.length === 0) {
      setCommandError("El CSV no contiene filas nombre;valor válidas.");
      return;
    }
    const known = new Set(doc.measurements.map((measurement) => measurement.key));
    if (isTauri()) {
      for (const row of parsed) {
        await runEdit(
          known.has(row.key)
            ? { type: "set_measurement_literal", key: row.key, value_mm: row.value }
            : { type: "add_measurement", key: row.key, value_mm: row.value },
        );
      }
      return;
    }
    let working = doc;
    for (const row of parsed) {
      try {
        working = (known.has(row.key)
          ? previewSetLiteral(working, row.key, row.value)
          : previewAddMeasurement(working, row.key, row.value)
        ).document ?? working;
      } catch {
        // Skip rows the document rejects (duplicate keys, bad names).
      }
    }
    commitBrowser(previewProjection(working), null, "Importar medidas");
  }

  /** SeamlyME file (.vit/.smis) → measurement literals, same merge as the CSV path. */
  async function importSeamlyMeasures(file: File) {
    const doc = patternRef.current;
    if (!doc) return;
    try {
      const { values, unit } = importMeasurementsXml(await file.text());
      const known = new Set(doc.measurements.map((measurement) => measurement.key));
      if (isTauri()) {
        for (const [key, value] of values) {
          await runEdit(
            known.has(key)
              ? { type: "set_measurement_literal", key, value_mm: value }
              : { type: "add_measurement", key, value_mm: value },
          );
        }
      } else {
        let working = doc;
        for (const [key, value] of values) {
          try {
            working = (known.has(key)
              ? previewSetLiteral(working, key, value)
              : previewAddMeasurement(working, key, value)
            ).document ?? working;
          } catch {
            // Skip rows the document rejects.
          }
        }
        commitBrowser(previewProjection(working), null, "Importar medidas Seamly");
      }
      setNotice(`${values.size} medidas importadas (${unit}).`);
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  /** Seamly2D pattern (.val) → converted document. Import its .vit first so formulas resolve. */
  async function importSeamlyPattern(file: File) {
    try {
      const seed = patternRef.current ? formulaValues(patternRef.current) : undefined;
      const result = importValXml(await file.text(), seed);
      if (isTauri()) {
        setNotice("Importar .val está disponible en la vista previa de navegador por ahora.");
        return;
      }
      session.current += 1;
      clearBrowserHistory();
      applyProjection(previewProjection(result.document));
      resetInteraction();
      setLayoutPlacements({});
      setViewport(fitted(result.document, viewW, viewH));
      const { points, segments, curves, pieces, increments } = result.stats;
      const warningText = result.warnings.length
        ? ` · ${result.warnings.length} aviso(s): ${result.warnings.slice(0, 2).join(" · ")}${result.warnings.length > 2 ? "…" : ""}`
        : "";
      setNotice(
        `Patrón importado: ${points} puntos, ${segments} líneas, ${curves} curvas, ${pieces} piezas, ${increments} variables.${warningText}`,
      );
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  async function onExportDxf() {
    try {
      if (isTauri()) {
        const result = await exportDxf({
          sheet_width_mm: layoutOpts.paperWidth,
          margin_mm: layoutOpts.margin,
          gap_mm: layoutOpts.gap,
        });
        setDxfResult(result);
        if (result.dxf === null) {
          setCommandError("Exportación DXF rechazada por el núcleo.");
          return;
        }
        downloadBlob(
          result.dxf,
          "application/dxf",
          `${patternRef.current?.name ?? "modvex"}-corte.dxf`,
        );
      } else {
        const dxf = exportLayoutDxf(requireDocument(), layoutOpts, layoutPlacements);
        downloadBlob(
          dxf,
          "application/dxf",
          `${patternRef.current?.name ?? "modvex"}-corte.dxf`,
        );
      }
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function onExportFormat(format: ExportFormat) {
    if (format === "dxf") {
      void onExportDxf();
    } else {
      onExportMesa();
    }
  }

  /** Seamly's "Print as Tiled PDF": split the sheet across printer pages. */
  function onPrintTiled() {
    try {
      const raw = window.prompt(
        "Papel de impresora (mm): ancho x alto — A4 = 210x297, Carta = 216x279, A3 = 297x420",
        "210x297",
      );
      if (raw === null) return;
      const match = raw.replace(",", ".").match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
      if (!match) {
        setCommandError("Tamaño inválido — escriba ancho x alto en mm (p. ej. 210x297).");
        return;
      }
      const tile: TileOptions = {
        pageWidth: Number(match[1]),
        pageHeight: Number(match[2]),
        margin: A4_TILE.margin,
      };
      const html = exportTiledPrintHtml(requireDocument(), layoutOpts, layoutPlacements, tile);
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(html);
        win.document.close();
      } else {
        const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "modvex-mosaico.html";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      }
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function onExportMesa() {
    try {
      const svg = exportLayoutSvg(requireDocument(), layoutOpts, layoutPlacements);
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = mesaName(patternRef.current?.name ?? "modvex");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setCommandError(null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function onSwitchMode(next: WorkspaceMode) {
    const switched = switchMode({ mode, document: patternRef.current }, next);
    setMode(switched.mode);
    setPieceMenu(null);
    setGrainlineDraft(false);
    grainlinePointsRef.current = [];
    if (next === "piece" || next === "layout") chooseTool("select");
  }

  function commitWaist(value: number) {
    if (isTauri()) {
      void runEdit({ type: "set_measurement_literal", key: "waist", value_mm: value });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewSetWaist(current, value));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function commitLiteral(key: string, value: number) {
    if (isTauri()) {
      void runEdit({ type: "set_measurement_literal", key, value_mm: value });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewSetLiteral(current, key, value));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function addMeasurement(name: string, valueMm: number) {
    if (isTauri()) {
      void runEdit({ type: "add_measurement", key: name, value_mm: valueMm });
      return;
    }
    const current = patternRef.current;
    if (!current) throw new Error("No hay un patrón abierto.");
    commitBrowser(previewAddMeasurement(current, name, valueMm));
  }

  function setMeasurementFormula(key: string, expression: string) {
    if (isTauri()) {
      void runEdit({ type: "set_measurement_formula", key, expression });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewSetMeasurementFormula(current, key, expression));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function deleteMeasurement(key: string) {
    if (isTauri()) {
      void runEdit({ type: "delete_measurement", key });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewDeleteMeasurement(current, key));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function upsertIncrement(increment: Increment) {
    if (isTauri()) {
      void runEdit({ type: "upsert_increment", increment });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewUpsertIncrement(current, increment));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function deleteIncrement(id: string) {
    if (isTauri()) {
      void runEdit({ type: "delete_increment", id });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      commitBrowser(previewDeleteIncrement(current, id));
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function requireDocument(): PatternDocument {
    const current = patternRef.current;
    if (!current) throw new Error("No hay un patrón abierto.");
    return current;
  }

  function chooseTool(next: ToolId) {
    setTool(next);
    draftRef.current = [];
    setDraftIds([]);
    setConstructDistance(50);
    setConstructAngle(0);
    setNotice(null);
    setDragging(false);
    panRef.current = null;
    setOpStage("select");
    axisIdsRef.current = [];
  }

  function clientToModel(clientX: number, clientY: number): PointPosition | null {
    const local = clientToSvgLocal(clientX, clientY);
    if (!local) return null;
    const current = viewportRef.current;
    const model = svgToModel(local, current.scale, { x: current.originX, y: current.originY });
    return { x: model.xMm, y: model.yMm };
  }

  function clientToSvgLocal(clientX: number, clientY: number): { x: number; y: number } | null {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const local = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: local.x, y: local.y };
  }

  /** Zoom keeping the svg-local anchor fixed under the cursor. */
  function zoomAtLocal(local: { x: number; y: number }, factor: number, record = true) {
    const current = viewportRef.current;
    const scale = clampScale(current.scale * factor);
    if (!(current.scale > 0) || scale === current.scale) return;
    const xMm = (local.x - current.originX) / current.scale;
    const yMm = -(local.y - current.originY) / current.scale;
    applyZoom(
      {
        scale,
        originX: local.x - xMm * scale,
        originY: local.y + yMm * scale,
      },
      record,
    );
  }

  function applyZoom(next: Viewport, record = true) {
    if (record) zoomHistory.current.push(viewportRef.current);
    setViewport(next);
  }

  function zoomPrevious() {
    const previous = zoomHistory.current.pop();
    if (previous) setViewport(previous);
  }

  function zoomOneToOne() {
    applyZoom({ ...viewportRef.current, scale: PX_PER_MM });
  }

  function zoomSelected() {
    const document = patternRef.current;
    const point = document?.construction_points.find((item) => item.id === selectedId);
    if (!document || !point) {
      applyZoom(fitted(document, viewW, viewH));
      return;
    }
    const piece = document.pieces.find((item) =>
      document.segments.some(
        (s) => s.piece_id === item.id && (s.start_id === point.id || s.end_id === point.id),
      ) ||
      document.curves.some(
        (c) => c.piece_id === item.id && (c.start_id === point.id || c.end_id === point.id),
      ),
    );
    if (piece) {
      const loop = pieceOutlinePoints(document, piece.id);
      if (loop.length > 0) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of loop) {
          minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
        }
        applyZoom(fitViewport({ minX, minY, maxX, maxY }, viewW, viewH, FIT_PADDING));
        return;
      }
    }
    const pad = 80;
    applyZoom(
      fitViewport(
        { minX: point.point.x - pad, minY: point.point.y - pad, maxX: point.point.x + pad, maxY: point.point.y + pad },
        viewW,
        viewH,
        FIT_PADDING,
      ),
    );
  }

  function zoomPercent(): number {
    return (viewport.scale / PX_PER_MM) * 100;
  }

  function commitZoomPercent(raw: string) {
    const value = Number(raw.replace("%", "").trim());
    if (!Number.isFinite(value) || value <= 0) return;
    applyZoom({ ...viewportRef.current, scale: clampScale((value / 100) * PX_PER_MM) });
  }

  /** Larger hit radius on touchscreens (coarse pointers). */
  function hitTolerance(): number {
    const coarse = typeof window !== "undefined"
      && window.matchMedia?.("(pointer: coarse)").matches;
    return HIT_TOLERANCE_MM * (coarse ? 1.8 : 1);
  }

  function hitTest(document: PatternDocument, x: number, y: number): string | null {
    return nearestPointId(
      visibleInBlock(document.construction_points).map((point) => ({
        id: point.id,
        x: point.point.x,
        y: point.point.y,
      })),
      x,
      y,
      hitTolerance(),
    );
  }

  function hitCurve(document: PatternDocument, x: number, y: number): string | null {
    let bestId: string | null = null;
    let bestDistance = hitTolerance();
    for (const curve of visibleInBlock(document.curves)) {
      const distance = previewCurveDistance(document, curve.id, x, y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestId = curve.id;
      }
    }
    return bestId;
  }

  function hitSegment(document: PatternDocument, x: number, y: number): string | null {
    const points = new Map(
      visibleInBlock(document.construction_points).map((point) => [point.id, point.point]),
    );
    let bestId: string | null = null;
    let bestDistance = hitTolerance();
    for (const segment of visibleInBlock(document.segments)) {
      const a = points.get(segment.start_id);
      const b = points.get(segment.end_id);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSq = dx * dx + dy * dy;
      const t = lengthSq === 0
        ? 0
        : Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / lengthSq));
      const distance = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
      if (distance < bestDistance) {
        bestDistance = distance;
        bestId = segment.id;
      }
    }
    return bestId;
  }

  function handleCanvasModel(x: number, y: number) {
    if (grainlineDraft) {
      addGrainlinePoint(x, y);
      return;
    }
    const active = toolRef.current;
    if (active === "point") {
      void addPointAt(x, y);
      return;
    }
    if (active === "line" || active === "curve") {
      void addAnchor(active, x, y);
      return;
    }
    if (active === "measure") measureAt(x, y);
    if (
      active === "angle" || active === "onLine" || active === "midpoint" || active === "intersection"
      || active === "perpendicular" || active === "onSegment" || active === "bisector"
      || active === "symmetric" || active === "triangle" || active === "shoulder" || active === "arc"
      || active === "ellipse" || active === "dart" || active === "intersectXY"
    ) {
      void addConstructionClick(active, x, y);
      return;
    }
    if (active === "alongCurve" || active === "curveIntersection") {
      void addCurveToolClick(active, x, y);
      return;
    }
    if (active === "opMove" || active === "opRotate" || active === "opMirror") {
      handleOperationClick(active, x, y);
      return;
    }
    if (active === "spline") {
      handleSplineClick(x, y);
    }
  }

  async function addPointAt(x: number, y: number) {
    const current = patternRef.current;
    if (!current) return;
    const hit = hitTest(current, x, y);
    if (hit) {
      setSelectedId(hit);
      setNotice(null);
      return;
    }
    if (isTauri()) {
      const next = await runEdit({ type: "add_point", x_mm: x, y_mm: y });
      setSelectedId(next?.document?.construction_points.at(-1)?.id ?? null);
      return;
    }
    try {
      const next = previewAddPoint(current, x, y);
      commitBrowser(next);
      setSelectedId(next.document?.construction_points.at(-1)?.id ?? null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  async function addAnchor(kind: "line" | "curve", x: number, y: number) {
    const current = patternRef.current;
    if (!current) return;
    const needed = kind === "line" ? 2 : 4;
    try {
      let working = current;
      let id = hitTest(working, x, y);
      if (!id) {
        if (isTauri()) {
          const added = await runEdit({ type: "add_point", x_mm: x, y_mm: y });
          if (!added?.document) return;
          working = added.document;
          id = working.construction_points.at(-1)?.id ?? null;
        } else {
          const added = previewAddPoint(working, x, y);
          working = added.document ?? working;
          id = working.construction_points.at(-1)?.id ?? null;
          commitBrowser(added);
        }
      }
      if (!id) return;
      const ids = [...draftRef.current, id];
      if (ids.length < needed) {
        draftRef.current = ids;
        setDraftIds(ids);
        setSelectedId(id);
        setNotice(null);
        return;
      }
      if (isTauri()) {
        const command: EditCommand = kind === "line"
          ? { type: "add_segment", start_id: ids[0]!, end_id: ids[1]! }
          : {
              type: "add_curve",
              start_id: ids[0]!,
              control_1_id: ids[1]!,
              control_2_id: ids[2]!,
              end_id: ids[3]!,
            };
        await runEdit(command);
      } else {
        const next = kind === "line"
          ? previewAddSegment(working, ids[0]!, ids[1]!)
          : previewAddCurve(working, ids[0]!, ids[1]!, ids[2]!, ids[3]!);
        commitBrowser(next);
      }
      draftRef.current = [];
      setDraftIds([]);
      setSelectedId(id);
    } catch (error) {
      setCommandError(errorText(error));
      draftRef.current = [];
      setDraftIds([]);
    }
  }

  function measureAt(x: number, y: number) {
    const current = patternRef.current;
    if (!current) return;
    const hit = hitTest(current, x, y);
    if (!hit) {
      setNotice("Seleccione un punto de construcción.");
      return;
    }
    const ids = [...draftRef.current, hit];
    if (ids.length < 2) {
      draftRef.current = ids;
      setDraftIds(ids);
      setSelectedId(hit);
      setNotice(null);
      return;
    }
    const start = current.construction_points.find((point) => point.id === ids[0]);
    const end = current.construction_points.find((point) => point.id === ids[1]);
    if (start && end) {
      setMeasuredMm(distanceMm(start.point.x, start.point.y, end.point.x, end.point.y));
    }
    draftRef.current = [];
    setDraftIds([]);
    setSelectedId(hit);
    setNotice(null);
  }

  type OperationTool = "opMove" | "opRotate" | "opMirror";

  function operationSelection(): { point_ids: string[]; segment_ids: string[]; curve_ids: string[] } {
    const doc = patternRef.current;
    const selected = new Set(draftRef.current);
    return {
      point_ids: doc?.construction_points.filter((point) => selected.has(point.id)).map((p) => p.id) ?? [],
      segment_ids: doc?.segments.filter((item) => selected.has(item.id)).map((s) => s.id) ?? [],
      curve_ids: doc?.curves.filter((item) => selected.has(item.id)).map((c) => c.id) ?? [],
    };
  }

  function resetOperation() {
    draftRef.current = [];
    setDraftIds([]);
    axisIdsRef.current = [];
    setOpStage("select");
  }

  /** Selection stage finished (Enter): move goes straight to dx/dy, the
   *  others wait for a center point or the two axis points. */
  function finishOperationSelection() {
    if (draftRef.current.length === 0) {
      setNotice("Seleccione puntos, líneas o curvas primero.");
      return;
    }
    if (toolRef.current === "opMove") {
      const raw = window.prompt("Desplazamiento dx, dy (mm; fórmulas permitidas)", "40, 0");
      if (raw === null) return;
      const [dx, dy] = raw.split(/[;,]/).map(
        (part) => formulaOrNumber(part, promptFormulaValues()),
      );
      if (dx === null || dy === null || dx === undefined || dy === undefined) {
        setCommandError("Desplazamiento inválido — escriba dx, dy en mm (fórmulas permitidas).");
        return;
      }
      runOperation("move", { dx, dy });
      return;
    }
    if (toolRef.current === "opRotate") {
      setOpStage("rotateCenter");
      setNotice("Rotar: haga clic en el punto centro de rotación.");
      return;
    }
    if (toolRef.current === "opMirror") {
      axisIdsRef.current = [];
      setOpStage("mirrorAxis");
      setNotice("Reflejar: marque el primer punto del eje de simetría.");
    }
  }

  function runOperation(
    kind: "move" | "rotate" | "mirror",
    params: { dx?: number; dy?: number; centerId?: string; angleDeg?: number; firstId?: string; secondId?: string },
  ) {
    const ids = operationSelection();
    if (isTauri()) {
      const command: EditCommand = kind === "move"
        ? { type: "move_objects", ...ids, dx_mm: params.dx ?? 0, dy_mm: params.dy ?? 0 }
        : kind === "rotate"
          ? { type: "rotate_objects", ...ids, center_id: params.centerId!, angle_deg: params.angleDeg ?? 0 }
          : { type: "mirror_objects", ...ids, first_id: params.firstId!, second_id: params.secondId! };
      void runEdit(command).then((next) => {
        if (next) resetOperation();
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      const next = kind === "move"
        ? previewMoveObjects(current, ids.point_ids, ids.segment_ids, ids.curve_ids, params.dx ?? 0, params.dy ?? 0)
        : kind === "rotate"
          ? previewRotateObjects(current, ids.point_ids, ids.segment_ids, ids.curve_ids, params.centerId!, params.angleDeg ?? 0)
          : previewMirrorObjects(current, ids.point_ids, ids.segment_ids, ids.curve_ids, params.firstId!, params.secondId!);
      const label = kind === "move" ? "Mover copia de objetos" : kind === "rotate" ? "Rotar copia de objetos" : "Reflejar copia de objetos";
      commitBrowser(next, null, label);
      resetOperation();
    } catch (error) {
      setCommandError(errorText(error));
      resetOperation();
    }
  }

  /** Spline tool: points accumulate in click order; Enter builds the curve chain. */
  function handleSplineClick(x: number, y: number) {
    const current = patternRef.current;
    if (!current) return;
    const id = hitTest(current, x, y);
    if (!id) {
      setNotice(`Spline: ${draftRef.current.length} punto(s) — Enter cierra, Escape cancela.`);
      return;
    }
    if (draftRef.current[draftRef.current.length - 1] === id) {
      finishSpline();
      return;
    }
    const ids = [...draftRef.current, id];
    draftRef.current = ids;
    setDraftIds(ids);
    setSelectedId(id);
    setNotice(`Spline: ${ids.length} punto(s) — Enter cierra la curva, Escape cancela.`);
  }

  function finishSpline() {
    const ids = draftRef.current;
    if (ids.length < 2) {
      setNotice("Spline: marque al menos dos puntos.");
      return;
    }
    if (isTauri()) {
      void runEdit({ type: "create_spline", point_ids: ids }).then((next) => {
        if (next) {
          draftRef.current = [];
          setDraftIds([]);
        }
      });
      return;
    }
    const current = patternRef.current;
    if (!current) return;
    try {
      const next = previewCreateSpline(current, ids);
      commitBrowser(next, null, "Crear spline");
      draftRef.current = [];
      setDraftIds([]);
    } catch (error) {
      setCommandError(errorText(error));
      draftRef.current = [];
      setDraftIds([]);
    }
  }

  function handleOperationClick(tool: OperationTool, x: number, y: number) {
    const current = patternRef.current;
    if (!current) return;
    if (opStage === "rotateCenter") {
      const center = hitTest(current, x, y);
      if (!center) {
        setNotice("Rotar: el centro debe ser un punto de construcción.");
        return;
      }
      const raw = window.prompt("Ángulo de rotación (grados; fórmulas permitidas)", "90");
      if (raw === null) return;
      const angle = formulaOrNumber(raw, promptFormulaValues());
      if (angle === null) {
        setCommandError("Ángulo inválido o fórmula no reconocida.");
        return;
      }
      runOperation("rotate", { centerId: center, angleDeg: angle });
      return;
    }
    if (opStage === "mirrorAxis") {
      const axisPoint = hitTest(current, x, y);
      if (!axisPoint) {
        setNotice("Reflejar: el eje se define con dos puntos.");
        return;
      }
      const ids = [...axisIdsRef.current, axisPoint];
      axisIdsRef.current = ids;
      if (ids.length < 2) {
        setNotice("Reflejar: marque el segundo punto del eje.");
        return;
      }
      axisIdsRef.current = [];
      runOperation("mirror", { firstId: ids[0]!, secondId: ids[1]! });
      return;
    }
    // Selection stage: points, segments and curves accumulate.
    const id = hitTest(current, x, y) ?? hitSegment(current, x, y) ?? hitCurve(current, x, y);
    if (!id) {
      setNotice(`${toolLabel(tool)}: seleccione objetos; Enter confirma.`);
      return;
    }
    if (draftRef.current.includes(id)) {
      setNotice(`${toolLabel(tool)}: el objeto ya está seleccionado (${draftRef.current.length}).`);
      return;
    }
    const ids = [...draftRef.current, id];
    draftRef.current = ids;
    setDraftIds(ids);
    setNotice(`${toolLabel(tool)}: ${ids.length} objeto(s); Enter confirma, Escape cancela.`);
  }

  /** Formula context for prompts and tool fields: document names + CurrentLength. */
  function promptFormulaValues(contextLength?: number | null): Map<string, number> {
    const doc = patternRef.current;
    const values = doc ? formulaValues(doc) : new Map<string, number>();
    if (contextLength !== null && contextLength !== undefined && Number.isFinite(contextLength)) {
      values.set("CurrentLength", contextLength);
    }
    return values;
  }

  async function addConstructionClick(
    kind: "angle" | "onLine" | "midpoint" | "intersection" | "intersectXY" | "perpendicular" | "onSegment"
      | "bisector" | "symmetric" | "triangle" | "shoulder" | "arc" | "ellipse" | "dart",
    x: number,
    y: number,
  ) {
    const current = patternRef.current;
    if (!current) return;
    const hit = hitTest(current, x, y);
    if (!hit) {
      setNotice("Seleccione un punto de construcción.");
      return;
    }
    const needed = kind === "angle" || kind === "arc" || kind === "ellipse" ? 1
      : kind === "intersection" ? 4
      : kind === "perpendicular" || kind === "bisector" || kind === "shoulder" || kind === "dart" ? 3
      : 2;
    const restart = (kind === "angle" || kind === "onLine" || kind === "onSegment") && draftRef.current.length >= needed;
    const ids = [...(restart ? [] : draftRef.current), hit];
    setSelectedId(hit);
    setCommandError(null);
    setNotice(null);
    if (ids.length < needed) {
      const hint: Partial<Record<typeof kind, string[]>> = {
        bisector: ["Bisectriz: marque el vértice del ángulo.", "Bisectriz: marque el punto del otro lado."],
        symmetric: ["Simétrico: marque el centro de simetría."],
        triangle: ["Triángulo: marque el segundo punto de la base."],
        shoulder: ["Perpendicular: marque el segundo punto de la línea.", "Perpendicular: marque el punto base (hombro)."],
        dart: ["Pinza: marque el primer punto de la boca.", "Pinza: marque el segundo punto de la boca."],
        intersectXY: ["Intersección XY: marque el punto para la horizontal."],
      };
      draftRef.current = ids;
      setDraftIds(ids);
      const step = hint[kind]?.[ids.length - 1];
      if (step) setNotice(step);
      return;
    }
    if (kind === "angle" || kind === "onLine" || kind === "onSegment") {
      if (kind === "onLine" || kind === "onSegment") {
        const start = current.construction_points.find((point) => point.id === ids[0]);
        const end = current.construction_points.find((point) => point.id === ids[1]);
        if (start && end) {
          setConstructDistance(distanceMm(start.point.x, start.point.y, end.point.x, end.point.y) / 2);
        }
      } else {
        setConstructDistance(50);
        setConstructAngle(0);
      }
      draftRef.current = ids;
      setDraftIds(ids);
      return;
    }
    const evaluatePrompt = (raw: string): number | null => {
      const value = formulaOrNumber(raw, promptFormulaValues());
      if (value === null) setCommandError(`Fórmula no reconocida: ${raw.trim()}`);
      return value;
    };
    const promptNumber = (label: string, fallback: string): number | null => {
      const raw = window.prompt(label, fallback);
      if (raw === null) return null;
      return evaluatePrompt(raw);
    };
    const promptPair = (label: string, fallback: string): [number, number] | null => {
      const raw = window.prompt(label, fallback);
      if (raw === null) return null;
      const parts = raw.split(/[;]/).map((part) => part.trim());
      if (parts.length !== 2) {
        setCommandError("Escriba dos valores separados por ';'.");
        return null;
      }
      const [a, b] = parts.map(evaluatePrompt);
      return a === null || b === null ? null : [a, b];
    };
    const cancelDraft = () => {
      draftRef.current = [];
      setDraftIds([]);
    };
    let command: EditCommand;
    let previewFn: (doc: PatternDocument) => WorkspaceProjection;
    if (kind === "midpoint") {
      command = { type: "midpoint", start_id: ids[0]!, end_id: ids[1]! };
      previewFn = (doc) => previewMidpoint(doc, ids[0]!, ids[1]!);
    } else if (kind === "perpendicular") {
      command = {
        type: "perpendicular_foot",
        point_id: ids[0]!,
        line_start_id: ids[1]!,
        line_end_id: ids[2]!,
      };
      previewFn = (doc) => previewPerpendicularFoot(doc, ids[0]!, ids[1]!, ids[2]!);
    } else if (kind === "bisector") {
      const length = promptNumber("Distancia desde el vértice (mm)", "40");
      if (length === null) { cancelDraft(); return; }
      command = {
        type: "point_on_bisector",
        first_id: ids[0]!,
        center_id: ids[1]!,
        second_id: ids[2]!,
        length_mm: length,
      };
      previewFn = (doc) => previewPointOnBisector(doc, ids[0]!, ids[1]!, ids[2]!, length);
    } else if (kind === "symmetric") {
      command = { type: "symmetric_point", point_id: ids[0]!, center_id: ids[1]! };
      previewFn = (doc) => previewSymmetricPoint(doc, ids[0]!, ids[1]!);
    } else if (kind === "triangle") {
      const legs = promptPair("Cateto desde el primer punto; desde el segundo (mm)", "50; 50");
      if (legs === null) { cancelDraft(); return; }
      command = {
        type: "triangle_point",
        first_id: ids[0]!,
        second_id: ids[1]!,
        first_mm: legs[0],
        second_mm: legs[1],
      };
      previewFn = (doc) => previewTrianglePoint(doc, ids[0]!, ids[1]!, legs[0], legs[1]);
    } else if (kind === "shoulder") {
      const length = promptNumber("Distancia sobre la perpendicular (mm; negativo = otro lado)", "30");
      if (length === null) { cancelDraft(); return; }
      command = {
        type: "point_along_perpendicular",
        first_id: ids[0]!,
        second_id: ids[1]!,
        point_id: ids[2]!,
        length_mm: length,
      };
      previewFn = (doc) => previewPointAlongPerpendicular(doc, ids[0]!, ids[1]!, ids[2]!, length);
    } else if (kind === "arc") {
      const radius = promptNumber("Radio del arco (mm)", "50");
      if (radius === null) { cancelDraft(); return; }
      const angles = promptPair("Ángulo inicial; ángulo final (grados)", "0; 90");
      if (angles === null) { cancelDraft(); return; }
      command = {
        type: "create_arc",
        center_id: ids[0]!,
        radius_mm: radius,
        first_angle_deg: angles[0],
        second_angle_deg: angles[1],
      };
      previewFn = (doc) => previewCreateArc(doc, ids[0]!, radius, angles[0], angles[1]);
    } else if (kind === "ellipse") {
      const radii = promptPair("Radio X; Radio Y (mm)", "60; 40");
      if (radii === null) { cancelDraft(); return; }
      const rotation = promptNumber("Rotación del eje (grados)", "0");
      if (rotation === null) { cancelDraft(); return; }
      const angles = promptPair("Ángulo inicial; ángulo final (grados; 0;360 = elipse completa)", "0; 360");
      if (angles === null) { cancelDraft(); return; }
      command = {
        type: "create_ellipse",
        center_id: ids[0]!,
        radius_x_mm: radii[0],
        radius_y_mm: radii[1],
        rotation_deg: rotation,
        first_angle_deg: angles[0],
        second_angle_deg: angles[1],
      };
      previewFn = (doc) =>
        previewCreateEllipse(doc, ids[0]!, radii[0], radii[1], rotation, angles[0], angles[1]);
    } else if (kind === "intersectXY") {
      command = { type: "intersect_xy", first_id: ids[0]!, second_id: ids[1]! };
      previewFn = (doc) => previewIntersectXY(doc, ids[0]!, ids[1]!);
    } else if (kind === "dart") {
      command = { type: "create_dart", apex_id: ids[0]!, base_a_id: ids[1]!, base_b_id: ids[2]! };
      previewFn = (doc) => previewCreateDart(doc, ids[0]!, ids[1]!, ids[2]!);
    } else {
      command = {
        type: "line_intersection",
        a_id: ids[0]!,
        b_id: ids[1]!,
        c_id: ids[2]!,
        d_id: ids[3]!,
      };
      previewFn = (doc) => previewLineIntersection(doc, ids[0]!, ids[1]!, ids[2]!, ids[3]!);
    }
    if (isTauri()) {
      const next = await runEdit(command);
      draftRef.current = [];
      setDraftIds([]);
      setSelectedId(next?.document?.construction_points.at(-1)?.id ?? hit);
      return;
    }
    try {
      const next = previewFn(current);
      commitBrowser(next);
      draftRef.current = [];
      setDraftIds([]);
      setSelectedId(next.document?.construction_points.at(-1)?.id ?? hit);
    } catch (error) {
      setCommandError(errorText(error));
      draftRef.current = [];
      setDraftIds([]);
    }
  }

  async function addCurveToolClick(
    kind: "alongCurve" | "curveIntersection",
    x: number,
    y: number,
  ) {
    const current = patternRef.current;
    if (!current) return;
    if (kind === "alongCurve") {
      const curveId = hitCurve(current, x, y);
      if (!curveId) {
        setNotice("Seleccione una curva.");
        return;
      }
      draftRef.current = [curveId];
      setDraftIds([curveId]);
      setSelectedId(null);
      setCommandError(null);
      setNotice(null);
      try {
        setConstructDistance(Math.max(previewCurveLength(current, curveId) / 2, 1));
      } catch {
        setConstructDistance(50);
      }
      return;
    }
    if (draftRef.current.length < 2) {
      const curveId = hitCurve(current, x, y);
      if (!curveId) {
        setNotice("Seleccione una curva.");
        return;
      }
      if (draftRef.current.includes(curveId)) {
        setNotice("Elija una curva distinta.");
        return;
      }
      const ids = [...draftRef.current, curveId];
      draftRef.current = ids;
      setDraftIds(ids);
      setSelectedId(null);
      setCommandError(null);
      setNotice(null);
      return;
    }
    const near = { x, y };
    const ids = draftRef.current;
    setCommandError(null);
    setNotice(null);
    if (isTauri()) {
      const next = await runEdit({
        type: "curve_intersection",
        curve_a_id: ids[0]!,
        curve_b_id: ids[1]!,
        near_x_mm: near.x,
        near_y_mm: near.y,
      });
      draftRef.current = [];
      setDraftIds([]);
      setSelectedId(next?.document?.construction_points.at(-1)?.id ?? null);
      return;
    }
    try {
      const next = previewCurveIntersection(current, ids[0]!, ids[1]!, near.x, near.y);
      commitBrowser(next);
      draftRef.current = [];
      setDraftIds([]);
      setSelectedId(next.document?.construction_points.at(-1)?.id ?? null);
    } catch (error) {
      setCommandError(errorText(error));
      draftRef.current = [];
      setDraftIds([]);
    }
  }

  async function createConstructionPoint() {
    const current = patternRef.current;
    if (!current) return;
    const ids = draftRef.current;
    const active = toolRef.current;
    const needed = active === "onLine" || active === "onSegment" ? 2 : 1;
    if (ids.length < needed || ids.some((id) => !id)) return;
    if (isTauri()) {
      const command: EditCommand = active === "onLine"
        ? {
            type: "point_on_line",
            start_id: ids[0] ?? "",
            end_id: ids[1] ?? "",
            distance_mm: constructDistance,
          }
        : active === "onSegment"
          ? {
              type: "point_on_segment",
              start_id: ids[0] ?? "",
              end_id: ids[1] ?? "",
              distance_mm: constructDistance,
            }
          : active === "alongCurve"
            ? {
                type: "point_along_curve",
                curve_id: ids[0] ?? "",
                distance_mm: constructDistance,
              }
            : {
                type: "point_at_angle",
                origin_id: ids[0] ?? "",
                distance_mm: constructDistance,
                angle_deg: constructAngle,
              };
      const next = await runEdit(command);
      draftRef.current = [];
      setDraftIds([]);
      setConstructDistance(50);
      setConstructAngle(0);
      setSelectedId(next?.document?.construction_points.at(-1)?.id ?? null);
      return;
    }
    try {
      const next = active === "onLine"
        ? previewPointOnLine(current, ids[0] ?? "", ids[1] ?? "", constructDistance)
        : active === "onSegment"
          ? previewPointOnSegment(current, ids[0] ?? "", ids[1] ?? "", constructDistance)
          : active === "alongCurve"
            ? previewPointAlongCurve(current, ids[0] ?? "", constructDistance)
            : previewPointAtAngle(current, ids[0] ?? "", constructDistance, constructAngle);
      commitBrowser(next);
      draftRef.current = [];
      setDraftIds([]);
      setConstructDistance(50);
      setConstructAngle(0);
      setSelectedId(next.document?.construction_points.at(-1)?.id ?? null);
    } catch (error) {
      setCommandError(errorText(error));
    }
  }

  function beginPan(event: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    svg.setPointerCapture(event.pointerId);
    panRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function panBy(dx: number, dy: number) {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return;
    const inverse = matrix.inverse();
    const start = new DOMPoint(0, 0).matrixTransform(inverse);
    const end = new DOMPoint(dx, dy).matrixTransform(inverse);
    const shiftX = end.x - start.x;
    const shiftY = end.y - start.y;
    setViewport((current) => ({
      ...current,
      originX: current.originX + shiftX,
      originY: current.originY + shiftY,
    }));
  }

  function onSvgPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button === 1) {
      // Middle-button pan, like Seamly2D's canvas.
      event.preventDefault();
      beginPan(event);
      return;
    }
    if (toolRef.current === "pan") {
      event.preventDefault();
      beginPan(event);
      return;
    }
    if (toolRef.current === "zoomArea") {
      const local = clientToSvgLocal(event.clientX, event.clientY);
      if (!local) return;
      event.preventDefault();
      svgRef.current?.setPointerCapture(event.pointerId);
      marqueeRef.current = { pointerId: event.pointerId, x: local.x, y: local.y };
      setMarquee({ x: local.x, y: local.y, width: 0, height: 0 });
      return;
    }
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    if (toolRef.current === "select") {
      setSelectedId(null);
      return;
    }
    handleCanvasModel(model.x, model.y);
  }

  function onSvgPointerMove(event: PointerEvent<SVGSVGElement>) {
    const model = clientToModel(event.clientX, event.clientY);
    setCursorMm(model ? { x: model.x, y: model.y } : null);
    const drag = pieceDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const svg = svgRef.current;
      const matrix = svg?.getScreenCTM();
      if (svg && matrix) {
        const inverse = matrix.inverse();
        const a = new DOMPoint(0, 0).matrixTransform(inverse);
        const b = new DOMPoint(event.clientX - drag.lastX, event.clientY - drag.lastY).matrixTransform(inverse);
        const scale = viewportRef.current.scale;
        drag.dx += (b.x - a.x) / scale;
        drag.dy -= (b.y - a.y) / scale;
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        setPieceDrag({ pieceId: drag.pieceId, dx: drag.dx, dy: drag.dy });
      }
      return;
    }
    const rect = marqueeRef.current;
    if (rect && rect.pointerId === event.pointerId) {
      const local = clientToSvgLocal(event.clientX, event.clientY);
      if (!local) return;
      setMarquee({
        x: Math.min(rect.x, local.x),
        y: Math.min(rect.y, local.y),
        width: Math.abs(local.x - rect.x),
        height: Math.abs(local.y - rect.y),
      });
      return;
    }
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const dx = event.clientX - pan.x;
    const dy = event.clientY - pan.y;
    pan.x = event.clientX;
    pan.y = event.clientY;
    panBy(dx, dy);
  }

  function onSvgPointerUp(event: PointerEvent<SVGSVGElement>) {
    const drag = pieceDragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      pieceDragRef.current = null;
      setPieceDrag(null);
      const piece = patternRef.current?.pieces.find((item) => item.id === drag.pieceId);
      if (piece) {
        const moved = Math.hypot(drag.dx, drag.dy) > 0.5;
        if (moved) {
          updatePiece(drag.pieceId, {
            offset_x: (piece.offset_x ?? 0) + drag.dx,
            offset_y: (piece.offset_y ?? 0) + drag.dy,
          });
        } else {
          setSelectedPieceId(drag.pieceId);
        }
      }
      return;
    }
    const rect = marqueeRef.current;
    if (rect && rect.pointerId === event.pointerId) {
      marqueeRef.current = null;
      setMarquee(null);
      chooseTool("select");
      const local = clientToSvgLocal(event.clientX, event.clientY);
      if (local) {
        const v = viewportRef.current;
        const toModel = (lx: number, ly: number) => ({
          x: (lx - v.originX) / v.scale,
          y: -(ly - v.originY) / v.scale,
        });
        const p1 = toModel(rect.x, rect.y);
        const p2 = toModel(local.x, local.y);
        const bounds: BoundsMm = {
          minX: Math.min(p1.x, p2.x),
          minY: Math.min(p1.y, p2.y),
          maxX: Math.max(p1.x, p2.x),
          maxY: Math.max(p1.y, p2.y),
        };
        if (bounds.maxX - bounds.minX > 1 && bounds.maxY - bounds.minY > 1) {
          applyZoom(fitViewport(bounds, viewW, viewH, FIT_PADDING));
        }
      }
      return;
    }
    if (panRef.current?.pointerId === event.pointerId) panRef.current = null;
  }

  function onPointPointerDown(event: PointerEvent<SVGGElement>, id: string) {
    if (toolRef.current === "pan") return;
    event.preventDefault();
    event.stopPropagation();
    if (toolRef.current === "select") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setSelectedId(id);
      setDragging(true);
      return;
    }
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    handleCanvasModel(model.x, model.y);
  }

  /** Snaps a model-space candidate to the nearest other construction point. */
  function snapCandidate(xMm: number, yMm: number, excludeId: string): PointPosition {
    const document = patternRef.current;
    if (!document) return { x: xMm, y: yMm };
    let best: { x: number; y: number; d: number } | null = null;
    for (const point of document.construction_points) {
      if (point.id === excludeId) continue;
      const d = Math.hypot(point.point.x - xMm, point.point.y - yMm);
      if (d <= SNAP_MM && (best === null || d < best.d)) {
        best = { x: point.point.x, y: point.point.y, d };
      }
    }
    return best ? { x: best.x, y: best.y } : { x: xMm, y: yMm };
  }

  function onPointPointerMove(event: PointerEvent<SVGGElement>, id: string) {
    if (!dragging || selectedId !== id || toolRef.current !== "select") return;
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    const snapped = snapCandidate(model.x, model.y, id);
    moveTo(id, snapped.x, snapped.y);
  }

  function onLabelPointerDown(event: PointerEvent<SVGTextElement>, id: string) {
    if (toolRef.current !== "select") return;
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    event.preventDefault();
    event.stopPropagation();
    const point = patternRef.current?.construction_points.find((item) => item.id === id);
    if (!point) return;
    const fallback = 8 / Math.max(viewportRef.current.scale, 0.001);
    labelDrag.current = {
      id,
      startX: model.x,
      startY: model.y,
      baseDx: labelOv.get(id)?.dx ?? point.label_dx ?? fallback,
      baseDy: labelOv.get(id)?.dy ?? point.label_dy ?? fallback,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onLabelPointerMove(event: PointerEvent<SVGTextElement>, id: string) {
    const drag = labelDrag.current;
    if (!drag || drag.id !== id) return;
    const model = clientToModel(event.clientX, event.clientY);
    if (!model) return;
    setLabelOv((prev) => {
      const next = new Map(prev);
      next.set(id, {
        dx: drag.baseDx + (model.x - drag.startX),
        dy: drag.baseDy + (model.y - drag.startY),
      });
      return next;
    });
  }

  function onLabelPointerUp(event: PointerEvent<SVGTextElement>, id: string) {
    const drag = labelDrag.current;
    if (!drag || drag.id !== id) return;
    labelDrag.current = null;
    const offset = labelOv.get(id);
    if (!offset) return;
    if (isTauri()) {
      void runEdit({ type: "move_point_label", id, label_dx_mm: offset.dx, label_dy_mm: offset.dy });
    } else {
      const current = patternRef.current;
      if (current) {
        commitBrowser(
          previewMovePointLabel(current, id, offset.dx, offset.dy),
          null,
          "Mover etiqueta de punto",
        );
      }
    }
    setLabelOv((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }

  function onPointKeyDown(event: KeyboardEvent<SVGGElement>, point: ConstructionPoint) {
    if (toolRef.current !== "select") return;
    const step = event.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = step;
    else if (event.key === "ArrowDown") dy = -step;
    else return;
    event.preventDefault();
    setSelectedId(point.id);
    const current = latestPoints.current.get(point.id) ?? { x: point.point.x, y: point.point.y };
    moveTo(point.id, current.x + dx, current.y + dy);
  }

  const selected = pattern?.construction_points.find((point) => point.id === selectedId) ?? null;
  const propertiesPoint =
    pattern?.construction_points.find((point) => point.id === propertiesPointId) ?? null;
  const propsPiece = pattern?.pieces.find((piece) => piece.id === piecePropsId) ?? null;
  const membersGroup = pattern?.groups?.find((group) => group.id === membersGroupId) ?? null;
  const pieceRows: InspectorPiece[] = (pattern?.pieces ?? []).map((piece) => ({
    id: piece.id,
    name: piece.name,
    letter: piece.letter,
    quantity: piece.quantity,
    visible: piece.visible,
    locked: piece.locked,
    seamMm: piece.seam_mm,
    showSeam: piece.show_seam,
    includeInLayout: piece.include_in_layout,
  }));
  const resolvedPieceId = pieceRows.some((piece) => piece.id === selectedPieceId)
    ? selectedPieceId
    : (pieceRows[0]?.id ?? null);
  const openPiece = pieceMenu
    ? pattern?.pieces.find((piece) => piece.id === pieceMenu.pieceId) ?? null
    : null;
  const dialogPiece = pattern?.pieces.find((piece) => piece.id === resolvedPieceId) ?? null;
  const pieceOffsets =
    mode === "piece" && pattern
      ? Object.fromEntries(
          pattern.pieces.map((piece) => [
            piece.id,
            {
              x: (piece.offset_x ?? 0) + (pieceDrag?.pieceId === piece.id ? pieceDrag.dx : 0),
              y: (piece.offset_y ?? 0) + (pieceDrag?.pieceId === piece.id ? pieceDrag.dy : 0),
            },
          ]),
        )
      : undefined;
  const excluded = mode === "layout" && pattern ? layoutSheet(pattern, layoutOpts).excluded : [];
  const diagnostics = projection?.diagnostics ?? [];
  const draftLabel = draftProgress(tool, draftIds.length);
  /** Seamly's `CurrentLength`: length of the picked line/curve in On Line / Along Curve. */
  function toolCurrentLength(): number | null {
    const doc = patternRef.current;
    if (!doc) return null;
    if ((tool === "onLine" || tool === "onSegment") && draftIds.length >= 2) {
      const a = doc.construction_points.find((point) => point.id === draftIds[0]);
      const b = doc.construction_points.find((point) => point.id === draftIds[1]);
      return a && b ? distanceMm(a.point.x, a.point.y, b.point.x, b.point.y) : null;
    }
    if (tool === "alongCurve" && draftIds.length >= 1) {
      return previewCurveLength(doc, draftIds[0]!);
    }
    return null;
  }
  const evaluateFormula = (expression: string) =>
    evaluateExpression(expression, promptFormulaValues(toolCurrentLength()));
  const construction: ConstructionForm | null = tool === "angle" && draftIds.length >= 1
      ? {
          formKey: draftIds.join(":"),
          distanceMm: constructDistance,
          angleDeg: constructAngle,
          onDistance: setConstructDistance,
          onAngle: setConstructAngle,
          onCreate: createConstructionPoint,
          evaluate: evaluateFormula,
        }
      : (tool === "onLine" || tool === "onSegment") && draftIds.length >= 2
        ? {
            formKey: draftIds.join(":"),
            distanceMm: constructDistance,
            angleDeg: null,
            onDistance: setConstructDistance,
            onAngle: setConstructAngle,
            onCreate: createConstructionPoint,
            evaluate: evaluateFormula,
          }
        : tool === "alongCurve" && draftIds.length >= 1
          ? {
              formKey: draftIds.join(":"),
              distanceMm: constructDistance,
              angleDeg: null,
              onDistance: setConstructDistance,
              onAngle: setConstructAngle,
              onCreate: createConstructionPoint,
              evaluate: evaluateFormula,
            }
          : null;
  const status = [
    pattern ? (diagnostics.length > 0 ? "El patrón tiene diagnósticos." : "Patrón válido.") : null,
    `Herramienta: ${toolLabel(tool)}.`,
    draftLabel,
    desktop ? null : BROWSER_STATUS,
    notice,
    commandError,
  ].filter((part): part is string => Boolean(part)).join(" ");

  function toggleView(key: keyof ViewOptions) {
    setView((current) => ({ ...current, [key]: !current[key] }));
  }

  const menus: Menu[] = [
    {
      label: "Archivo",
      items: [
        { label: "Nuevo patrón", onSelect: () => void loadEmpty() },
        { label: "Nuevo ejemplo", onSelect: () => void loadSample() },
        { label: "Abrir…", shortcut: "Ctrl+O", onSelect: () => fileRef.current?.click() },
        { label: "Guardar", shortcut: "Ctrl+S", onSelect: () => void onSave() },
        { label: "", separator: true },
        { label: "Exportar…", onSelect: () => setExportDialogOpen(true), disabled: !pattern },
        { label: "Exportar variables a CSV", shortcut: "Ctrl+E", onSelect: exportMeasuresCsv, disabled: !pattern },
        { label: "", separator: true },
        { label: "Importar patrón Seamly (.val)…", onSelect: () => seamlyPatternRef.current?.click() },
        { label: "", separator: true },
        { label: "Volver a la landing", onSelect: () => { window.location.href = "/"; } },
      ],
    },
    {
      label: "Editar",
      items: [
        { label: "Deshacer", shortcut: "Ctrl+Z", onSelect: () => void undo() },
        { label: "Rehacer", shortcut: "Ctrl+Y", onSelect: () => void redo() },
        { label: "", separator: true },
        {
          label: "Duplicar pieza de patrón",
          shortcut: "Ctrl+D",
          onSelect: duplicateSelectedPiece,
          disabled: !pattern || pattern.pieces.length === 0,
        },
        {
          label: "Propiedades del punto…",
          shortcut: "Ctrl+Enter",
          onSelect: () => selected && setPropertiesPointId(selected.id),
          disabled: !selected,
        },
        {
          label: "Eliminar objeto seleccionado",
          shortcut: "Supr",
          onSelect: deleteSelectedPoint,
          disabled: !selectedId,
        },
        { label: "", separator: true },
        {
          label: "Anterior bloque de borrador",
          shortcut: "Ctrl+Re Pág",
          onSelect: () => cycleBlock(-1),
          disabled: (pattern?.blocks?.length ?? 0) < 2,
        },
        {
          label: "Próximo bloque de borrador",
          shortcut: "Ctrl+Av Pág",
          onSelect: () => cycleBlock(1),
          disabled: (pattern?.blocks?.length ?? 0) < 2,
        },
      ],
    },
    {
      label: "Vista",
      items: [
        { label: "Borrador", shortcut: "Mayús+D", checked: mode === "draw", onSelect: () => onSwitchMode("draw") },
        { label: "Pieza", shortcut: "Mayús+P", checked: mode === "piece", onSelect: () => onSwitchMode("piece") },
        { label: "Maquetación", shortcut: "Mayús+L", checked: mode === "layout", onSelect: () => onSwitchMode("layout") },
        { label: "", separator: true },
        { label: "Acercar", shortcut: "Ctrl++", onSelect: () => applyZoom(zoomAroundCenter(viewportRef.current, 1.25, viewW, viewH)) },
        { label: "Alejar", shortcut: "Ctrl+-", onSelect: () => applyZoom(zoomAroundCenter(viewportRef.current, 1 / 1.25, viewW, viewH)) },
        { label: "Zoom 100%", shortcut: "Ctrl+0", onSelect: zoomOneToOne },
        { label: "Ajustar todo", shortcut: "Ctrl+9", onSelect: () => applyZoom(fitted(currentFitDoc(), viewW, viewH)) },
        { label: "Previo", shortcut: "Ctrl+←", onSelect: zoomPrevious },
        { label: "Seleccionado", shortcut: "Ctrl+→", onSelect: zoomSelected, disabled: !selectedId },
        { label: "Área", shortcut: "Ctrl+A", onSelect: () => chooseTool("zoomArea") },
        { label: "Mano", shortcut: "P", onSelect: () => chooseTool("pan") },
        { label: "", separator: true },
        { label: "Nombres de puntos", shortcut: "V,N", checked: view.objectNames, onSelect: () => toggleView("objectNames") },
        { label: "Puntos de control de curvas", shortcut: "V,C", checked: view.controlPoints, onSelect: () => toggleView("controlPoints") },
        { label: "Márgenes de costura", shortcut: "V,S", checked: view.seams, onSelect: () => toggleView("seams") },
        { label: "Dirección del hilo", shortcut: "V,G", checked: view.grainlines, onSelect: () => toggleView("grainlines") },
        { label: "Etiquetas", shortcut: "V,L", checked: view.labels, onSelect: () => toggleView("labels") },
        { label: "Cuadrícula", shortcut: "V,A", checked: view.grid, onSelect: () => toggleView("grid") },
        { label: "", separator: true },
        { label: "Medidas", shortcut: "Ctrl+T", checked: measuresOpen, onSelect: () => setMeasuresOpen((open) => !open) },
        { label: "Caja de Herramientas", checked: toolRailVisible, onSelect: () => setToolRailVisible((visible) => !visible) },
        { label: "Panel lateral", checked: dockOpen, onSelect: () => setDockOpen((open) => !open) },
      ],
    },
    {
      label: "Herramientas",
      items: [
        { label: "Punto", onSelect: () => chooseTool("point") },
        { label: "Distancia y ángulo", onSelect: () => chooseTool("angle") },
        { label: "Sobre línea", onSelect: () => chooseTool("onLine") },
        { label: "Punto medio", onSelect: () => chooseTool("midpoint") },
        { label: "Intersección", onSelect: () => chooseTool("intersection") },
        { label: "Intersección XY", onSelect: () => chooseTool("intersectXY") },
        { label: "Perpendicular", onSelect: () => chooseTool("perpendicular") },
        { label: "Sobre segmento", onSelect: () => chooseTool("onSegment") },
        { label: "Bisectriz", onSelect: () => chooseTool("bisector") },
        { label: "Punto simétrico", onSelect: () => chooseTool("symmetric") },
        { label: "Triángulo", onSelect: () => chooseTool("triangle") },
        { label: "Perpendicular a distancia", onSelect: () => chooseTool("shoulder") },
        { label: "", separator: true },
        { label: "Línea", onSelect: () => chooseTool("line") },
        { label: "Curva", onSelect: () => chooseTool("curve") },
        { label: "Spline", onSelect: () => chooseTool("spline") },
        { label: "Sobre curva", onSelect: () => chooseTool("alongCurve") },
        { label: "Intersección de curvas", onSelect: () => chooseTool("curveIntersection") },
        { label: "Arco", onSelect: () => chooseTool("arc") },
        { label: "Elipse", onSelect: () => chooseTool("ellipse") },
        { label: "", separator: true },
        { label: "Pinza (vértice + dos bases)", onSelect: () => chooseTool("dart") },
        { label: "", separator: true },
        { label: "Mover objetos (copia)", onSelect: () => chooseTool("opMove") },
        { label: "Rotar objetos (copia)", onSelect: () => chooseTool("opRotate") },
        { label: "Reflejar objetos (copia)", onSelect: () => chooseTool("opMirror") },
        { label: "", separator: true },
        { label: "Medir", onSelect: () => chooseTool("measure") },
        { label: "Zoom área", onSelect: () => chooseTool("zoomArea") },
        { label: "Mano", onSelect: () => chooseTool("pan") },
        { label: "", separator: true },
        { label: "Nuevo bloque de borrador…", onSelect: createBlock, disabled: !pattern },
        { label: "Nuevo grupo de objetos…", onSelect: createGroup, disabled: !pattern },
        { label: "Renombrar bloque de borrador…", shortcut: "F2", onSelect: renameActiveBlock, disabled: mode !== "draw" },
        {
          label: "Eliminar bloque de borrador",
          shortcut: "Supr",
          onSelect: deleteActiveBlock,
          disabled: mode !== "draw" || (pattern?.blocks?.length ?? 0) < 2,
        },
        { label: "", separator: true },
        { label: "Ajustes de mesa…", onSelect: () => setLayoutDialogOpen(true), disabled: mode !== "layout" },
      ],
    },
    {
      label: "Medidas",
      items: [
        { label: "Editar medidas actuales", shortcut: "Ctrl+T", onSelect: () => setMeasuresOpen(true) },
        { label: "Cargar medidas individuales…", onSelect: () => measuresCsvRef.current?.click() },
        { label: "Importar SeamlyME (.vit/.smis)…", onSelect: () => seamlyMeasuresRef.current?.click() },
        { label: "", separator: true },
        { label: "Tabla de variables", shortcut: "Ctrl+T", onSelect: () => setMeasuresOpen(true) },
        { label: "Exportar variables a CSV", shortcut: "Ctrl+E", onSelect: exportMeasuresCsv, disabled: !pattern },
      ],
    },
    {
      label: "Historia",
      items: [
        { label: "Historia", shortcut: "Ctrl+H", onSelect: () => setHistoryOpen(true) },
      ],
    },
    {
      label: "Utilidades",
      items: [
        {
          label: "Información del documento",
          onSelect: () => {
            const doc = patternRef.current;
            if (!doc) return;
            window.alert(
              `${doc.name}\n\n` +
              `Puntos: ${doc.construction_points.length}\n` +
              `Segmentos: ${doc.segments.length}\n` +
              `Curvas: ${doc.curves.length}\n` +
              `Piezas: ${doc.pieces.length}\n` +
              `Medidas: ${doc.measurements.length}\n` +
              `Incrementos: ${(doc.increments ?? []).length}\n` +
              `Diagnósticos: ${projection?.diagnostics.length ?? 0}`,
            );
          },
          disabled: !pattern,
        },
        {
          label: "Diagnósticos del documento",
          onSelect: () => {
            const diagnostics = projection?.diagnostics ?? [];
            window.alert(
              diagnostics.length === 0
                ? "Documento válido. Sin diagnósticos."
                : diagnostics
                    .map((item) => `[${item.severity}] ${item.code}: ${item.message}`)
                    .join("\n"),
            );
          },
          disabled: !pattern,
        },
      ],
    },
    {
      label: "Ayuda",
      items: [
        {
          label: "Acerca de MODVEX",
          onSelect: () =>
            window.alert(
              "MODVEX 0.1.0 — Estudio de patronaje paramétrico.\nEsquema de documento v1. Sin telemetría; los datos son locales.",
            ),
        },
      ],
    },
  ];

  return (
    <div className="shell">
      <MenuBar menus={menus} />
      <header className="toolbar">
        <div className="toolbar-row">
        <h1 className="brand" aria-label="MODVEX">
          <a className="brand-link" href="/" title="Volver a la landing de MODVEX">
            <img className="brand-mark" src={markUrl} alt="" />
            <span className="brand-word">MODVEX</span>
          </a>
        </h1>
        <span className="brand-sep" aria-hidden="true">/</span>
        <p className="document-name">{pattern?.name ?? "Sin patrón"}</p>
        <div className="tb-group" role="group" aria-label="Archivo">
          <button type="button" className="icon-btn" title="Nuevo patrón" aria-label="Nuevo patrón" onClick={() => void loadEmpty()}><Icon name="fileNew" /></button>
          <button type="button" className="icon-btn" title="Abrir patrón (Ctrl+O)" aria-label="Abrir patrón" onClick={() => fileRef.current?.click()}><Icon name="fileOpen" /></button>
          <button type="button" className="icon-btn" title="Guardar patrón (Ctrl+S)" aria-label="Guardar patrón" onClick={() => void onSave()}><Icon name="fileSave" /></button>
        </div>
        <div className="mode-switch tb-group" role="group" aria-label="Modo">
          <button type="button" aria-pressed={mode === "draw"} onClick={() => onSwitchMode("draw")}>Dibujo</button>
          <button type="button" aria-pressed={mode === "piece"} onClick={() => onSwitchMode("piece")}>Pieza</button>
          <button type="button" aria-pressed={mode === "layout"} onClick={() => onSwitchMode("layout")}>Mesa</button>
        </div>
        {(pattern?.blocks?.length ?? 0) > 0 && (
          <div className="tb-group block-tools" role="group" aria-label="Bloque de borrador">
            <select
              aria-label="Bloque de borrador"
              title="Bloque de borrador activo (Ctrl+Re Pág / Ctrl+Av Pág)"
              value={pattern!.active_block ?? ""}
              disabled={mode !== "draw"}
              onChange={(event) => setActiveBlock(event.target.value)}
            >
              {(pattern!.blocks ?? []).map((block) => (
                <option key={block.id} value={block.id}>{block.name}</option>
              ))}
            </select>
            <button
              type="button"
              className="icon-btn"
              title="Nuevo bloque de borrador"
              aria-label="Nuevo bloque de borrador"
              onClick={createBlock}
            >
              <Icon name="add" />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Renombrar bloque (F2)"
              aria-label="Renombrar bloque"
              disabled={mode !== "draw"}
              onClick={renameActiveBlock}
            >
              <Icon name="rename" />
            </button>
          </div>
        )}
        <div className="tb-group" role="group" aria-label="Historial">
          <button type="button" className="icon-btn" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" onClick={() => void undo()}><Icon name="undo" /></button>
          <button type="button" className="icon-btn" title="Rehacer (Ctrl+Y)" aria-label="Rehacer" onClick={() => void redo()}><Icon name="redo" /></button>
        </div>
        <div className="tb-group zoom-tools" role="group" aria-label="Zoom">
          <ZoomField value={zoomPercent()} onCommit={commitZoomPercent} />
          <button type="button" className="icon-btn" aria-label="Acercar" title="Acercar (Ctrl++)" onClick={() => applyZoom(zoomAroundCenter(viewport, 1.25, viewW, viewH))}><Icon name="zoomIn" /></button>
          <button type="button" className="icon-btn" aria-label="Alejar" title="Alejar (Ctrl+-)" onClick={() => applyZoom(zoomAroundCenter(viewport, 1 / 1.25, viewW, viewH))}><Icon name="zoomOut" /></button>
          <button type="button" className="icon-btn zoom-1to1" title="Tamaño real, 1 mm = 1 px (Ctrl+0)" aria-label="Tamaño real" onClick={zoomOneToOne}>1:1</button>
          <button type="button" className="icon-btn" title="Ajustar todo (Ctrl+9)" aria-label="Ajustar todo" onClick={() => applyZoom(fitted(currentFitDoc(), viewW, viewH))}><Icon name="zoomFit" /></button>
          <button type="button" className="icon-btn" title="Zoom anterior (Ctrl+←)" aria-label="Zoom anterior" disabled={zoomHistory.current.length === 0} onClick={zoomPrevious}><Icon name="zoomPrev" /></button>
          <button type="button" className="icon-btn" title="Zoom a la selección (Ctrl+→)" aria-label="Zoom a la selección" disabled={!selectedId} onClick={zoomSelected}><Icon name="zoomSelect" /></button>
          <button
            type="button"
            className="icon-btn"
            aria-pressed={tool === "zoomArea"}
            title="Zoom por área (Ctrl+A)"
            aria-label="Zoom por área"
            onClick={() => chooseTool("zoomArea")}
          >
            <Icon name="zoomArea" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-pressed={tool === "pan"}
            title="Mano (P, o botón central)"
            aria-label="Mano"
            onClick={() => chooseTool("pan")}
          >
            <Icon name="pan" />
          </button>
        </div>
        </div>
        <div className="toolbar-row">
        <div className="tb-group format-tools" role="group" aria-label="Formato del dibujo">
          <span className="format-label">Fuente:</span>
          <select
            aria-label="Fuente"
            title="Fuente de las etiquetas"
            value={drawStyle.font}
            onChange={(event) => setDrawStyle((s) => ({ ...s, font: event.target.value }))}
          >
            {["Inter", "Segoe UI", "Arial", "Times New Roman", "Courier New", "Verdana"].map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <select
            aria-label="Tamaño de fuente"
            title="Tamaño de fuente (pt)"
            value={drawStyle.fontSize}
            onChange={(event) => setDrawStyle((s) => ({ ...s, fontSize: Number(event.target.value) }))}
          >
            {[7, 9, 11, 14, 18, 24, 32].map((pt) => (
              <option key={pt} value={pt}>{pt}</option>
            ))}
          </select>
          <span className="format-label">Pluma:</span>
          <select
            aria-label="Color de trazo"
            title="Color de trazo"
            className="pen-color"
            style={{ color: drawStyle.color }}
            value={drawStyle.color}
            onChange={(event) => setDrawStyle((s) => ({ ...s, color: event.target.value }))}
          >
            {[["#1a1a1a", "Negro"], ["#1d4ed8", "Azul"], ["#b91c1c", "Rojo"], ["#15803d", "Verde"], ["#6d28d9", "Violeta"], ["#b45309", "Marrón"]].map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
          <span className="format-label">Trazo:</span>
          <select
            aria-label="Estilo de línea"
            title="Estilo de línea"
            value={drawStyle.lineStyle}
            onChange={(event) => setDrawStyle((s) => ({ ...s, lineStyle: event.target.value as DrawStyle["lineStyle"] }))}
          >
            <option value="solid">Sólida</option>
            <option value="dash">Guiones</option>
            <option value="dot">Puntos</option>
            <option value="dashdot">Guion-punto</option>
          </select>
          <span className="format-label">Grosor:</span>
          <select
            aria-label="Grosor de línea"
            title="Grosor de línea"
            value={drawStyle.lineWidthMm}
            onChange={(event) => setDrawStyle((s) => ({ ...s, lineWidthMm: Number(event.target.value) }))}
          >
            {[0.35, 0.5, 0.8, 1.0, 1.2, 1.5, 2.0].map((mm) => (
              <option key={mm} value={mm}>{mm.toFixed(2)}mm</option>
            ))}
          </select>
        </div>
        <div className="tb-group toolbar-actions" role="group" aria-label="Paneles">
          <button
            type="button"
            aria-pressed={measuresOpen}
            onClick={() => setMeasuresOpen((open) => !open)}
          >
            Medidas
          </button>
          <button
            type="button"
            className="dock-toggle"
            aria-pressed={dockOpen}
            onClick={() => setDockOpen((open) => !open)}
          >
            Panel
          </button>
          {mode === "layout" && (
            <button type="button" onClick={() => setLayoutDialogOpen(true)}>Ajustes de mesa</button>
          )}
          <button type="button" className="btn-primary" onClick={() => setExportDialogOpen(true)} disabled={!pattern}>Exportar…</button>
          <input
            ref={fileRef}
            className="file-input"
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void onOpenFile(file);
            }}
          />
          <input
            ref={measuresCsvRef}
            className="file-input"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importMeasuresCsv(file);
            }}
          />
          <input
            ref={seamlyMeasuresRef}
            className="file-input"
            type="file"
            accept=".vit,.smis,.vst"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importSeamlyMeasures(file);
            }}
          />
          <input
            ref={seamlyPatternRef}
            className="file-input"
            type="file"
            accept=".val"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importSeamlyPattern(file);
            }}
          />
        </div>
        </div>
      </header>
      <div className={`workspace${mode === "draw" && toolRailVisible ? "" : " no-rail"}${dockOpen ? "" : " no-dock"}`}>
        {mode === "draw" && toolRailVisible && <ToolRail active={tool} onChange={chooseTool} />}
        {mode === "layout" ? (
          <main className="canvas layout-workspace">
            {pattern ? (
              <LayoutSheet
                document={pattern}
                options={layoutOpts}
                placements={layoutPlacements}
                onNest={() => {
                  const current = patternRef.current;
                  if (current) setLayoutPlacements(autoNest(current, layoutOpts, layoutPlacements));
                }}
                onPrintTiled={onPrintTiled}
                onPlacement={(key, placement) =>
                  setLayoutPlacements((current) => {
                    const next = { ...current };
                    if (placement.rotation === 0 && !placement.flip && placement.x === undefined)
                      delete next[key];
                    else next[key] = placement;
                    return next;
                  })
                }
              />
            ) : (
              <p>Sin patrón</p>
            )}
          </main>
        ) : (
          <main className="canvas" data-tool={tool}>
            <PatternCanvas
              pattern={displayDocument}
              selectedId={selectedId}
              draftIds={draftIds}
              scale={viewport.scale}
              originX={viewport.originX}
              originY={viewport.originY}
              svgRef={svgRef}
              seams={seams}
              view={view}
              viewWidth={viewW}
              viewHeight={viewH}
              drawStyle={drawStyle}
              offsets={pieceOffsets}
              marquee={marquee}
              onPointerDown={onSvgPointerDown}
              onContextMenu={onCanvasContextMenu}
              onPointerMove={onSvgPointerMove}
              onPointerUp={onSvgPointerUp}
              labelOffsets={labelOv}
              onLabelPointerDown={onLabelPointerDown}
              onLabelPointerMove={onLabelPointerMove}
              onLabelPointerUp={onLabelPointerUp}
              onPointPointerDown={onPointPointerDown}
              onPointPointerMove={onPointPointerMove}
              onPointPointerUp={() => setDragging(false)}
              onPointKeyDown={onPointKeyDown}
              onPointDoubleClick={(id) => setPropertiesPointId(id)}
              onPieceContextMenu={onPieceContextMenu}
              onPiecePointerDown={mode === "piece" ? onPiecePointerDown : undefined}
            />
          </main>
        )}
        <aside className={dockOpen ? "right-dock open" : "right-dock"}>
          <ObjectsPanel
            document={displayDocument}
            selectedPointId={selectedId}
            selectedPieceId={resolvedPieceId}
            onSelectPoint={(id) => {
              setSelectedId(id);
              setSelectedPieceId(null);
            }}
            onSelectPiece={(id) => {
              setSelectedPieceId(id);
              setSelectedId(null);
              if (mode === "draw") onSwitchMode("piece");
            }}
            onCreatePiece={createPiece}
            onAssignEdge={assignEdge}
            onDeletePoint={deletePointById}
            onDeleteEdge={deleteEdge}
            onCreateGroup={createGroup}
            onToggleGroup={toggleGroup}
            onGroupMembers={setMembersGroupId}
            onDeleteGroup={deleteGroup}
          />
          <Inspector
          pieces={pieceRows}
          selectedPieceId={resolvedPieceId}
          seamEditing
          mode={mode}
          selectedId={selected?.id ?? null}
          selectedName={selected?.name ?? null}
          x={selected?.point.x ?? null}
          y={selected?.point.y ?? null}
          distanceMm={measuredMm}
          draftLabel={draftLabel}
          construction={construction}
          onSelectPiece={setSelectedPieceId}
          onUpdatePiece={updatePiece}
          onAddNotch={addNotch}
          notchKind={notchKind}
          onNotchKind={setNotchKind}
          focusRequest={focusRequest}
          onX={(value) => {
            if (selected) moveTo(selected.id, value, selected.point.y);
          }}
          onY={(value) => {
            if (selected) moveTo(selected.id, selected.point.x, value);
          }}
        >
          {measuresOpen && (
            <>
              <MeasuresPanel
                rows={pattern ? measurementTableRows(pattern, projection?.evaluated_measurements ?? []) : []}
                increments={pattern?.increments ?? []}
                editable
                onWaist={commitWaist}
                onLiteral={commitLiteral}
                onAdd={addMeasurement}
                onFormula={setMeasurementFormula}
                onDelete={deleteMeasurement}
                onUpsertIncrement={upsertIncrement}
                onDeleteIncrement={deleteIncrement}
                onError={setCommandError}
              />
              {pattern && (
                <GradePanel
                  dimensions={pattern.grade_dimensions ?? []}
                  selection={pattern.grade_selection ?? []}
                  literals={pattern.measurements
                    .filter((measurement) => measurement.source.kind === "literal")
                    .map((measurement) => ({
                      id: measurement.id,
                      key: measurement.key,
                      value: measurement.source.kind === "literal" ? measurement.source.value : 0,
                      grade: measurement.grade ?? null,
                    }))}
                  onSelect={(dimensionId, value) => {
                    const dimensions = pattern.grade_dimensions ?? [];
                    const current = pattern.grade_selection ?? [];
                    const selection = dimensions.map((dimension) => ({
                      dimension_id: dimension.id,
                      value: dimension.id === dimensionId
                        ? value
                        : current.find((item) => item.dimension_id === dimension.id)?.value
                          ?? dimension.base_value,
                    }));
                    if (isTauri()) void runEdit({ type: "set_grade_selection", selection });
                    else commitBrowser(previewSetGradeSelection(pattern, selection), null, "Selección de talla");
                  }}
                  onSetDimensions={(dimensions) => {
                    if (isTauri()) void runEdit({ type: "set_grade_dimensions", dimensions });
                    else commitBrowser(previewSetGradeDimensions(pattern, dimensions), null, "Dimensiones de gradación");
                  }}
                  onSetRule={(key, rule) => {
                    if (isTauri()) void runEdit({ type: "set_measurement_grade", key, rule });
                    else commitBrowser(previewSetMeasurementGrade(pattern, key, rule), null, "Regla de gradación");
                  }}
                />
              )}
            </>
          )}
          {mode === "piece" && dialogPiece && pattern && (
            <PieceDialog
              document={pattern}
              piece={dialogPiece}
              selectedPointId={selected?.id ?? null}
              grainlineDraft={grainlineDraft}
              onUpdate={(patch) => updatePiece(dialogPiece.id, patch)}
              onAddNotch={addNotch}
          notchKind={notchKind}
          onNotchKind={setNotchKind}
              onDrawGrainline={() => {
                grainlinePointsRef.current = [];
                setGrainlineDraft(true);
                setNotice("Hilo: marque el primer punto en el lienzo.");
              }}
            />
          )}
          {mode === "layout" && (
            <>
              <h2>Excluidas</h2>
              {excluded.length === 0 ? (
                <p>Ninguna pieza excluida.</p>
              ) : (
                <ul>
                  {excluded.map((item) => <li key={item.id}>{item.name}</li>)}
                </ul>
              )}
            </>
          )}
          </Inspector>
        </aside>
      </div>
      {openPiece && pieceMenu && (
        <PieceMenu
          piece={openPiece}
          x={pieceMenu.x}
          y={pieceMenu.y}
          onCommand={onPieceCommand}
          onClose={() => setPieceMenu(null)}
        />
      )}
      {piecePropsId && propsPiece && pattern && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setPiecePropsId(null)}>
          <div
            className="dialog piece-props-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Propiedades de la pieza"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Propiedades de la pieza</h2>
            <PieceDialog
              document={pattern}
              piece={propsPiece}
              selectedPointId={selected?.id ?? null}
              grainlineDraft={grainlineDraft}
              onUpdate={(patch) => updatePiece(propsPiece.id, patch)}
              onAddNotch={addNotch}
              notchKind={notchKind}
              onNotchKind={setNotchKind}
              onDrawGrainline={() => {
                grainlinePointsRef.current = [];
                setGrainlineDraft(true);
                setPiecePropsId(null);
                setNotice("Hilo: marque el primer punto en el lienzo.");
              }}
            />
            <div className="dialog-actions">
              <button type="button" onClick={() => setPiecePropsId(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      {membersGroupId && membersGroup && pattern && (
        <GroupDialog
          document={pattern}
          group={membersGroup}
          onApply={(members) => {
            applyGroupMembers(membersGroup.id, members);
            setMembersGroupId(null);
          }}
          onClose={() => setMembersGroupId(null)}
        />
      )}
      {objectMenu && pattern && (
        <ObjectMenu
          kind={objectMenu.kind}
          groups={(pattern.groups ?? []).map((group) => ({
            id: group.id,
            name: group.name,
            member:
              (objectMenu.kind === "point" && (group.point_ids ?? []).includes(objectMenu.id))
              || (objectMenu.kind === "segment" && (group.segment_ids ?? []).includes(objectMenu.id))
              || (objectMenu.kind === "curve" && (group.curve_ids ?? []).includes(objectMenu.id)),
          }))}
          x={objectMenu.x}
          y={objectMenu.y}
          onCommand={onObjectCommand}
          onClose={() => setObjectMenu(null)}
        />
      )}
      {propertiesPointId && propertiesPoint && (
        <PointPropertiesDialog
          point={propertiesPoint}
          onApply={(patch) => applyPointProperties(propertiesPoint.id, patch)}
          onClose={() => setPropertiesPointId(null)}
        />
      )}
      {layoutDialogOpen && (
        <LayoutDialog
          options={layoutOpts}
          onChange={setLayoutOpts}
          onClose={() => setLayoutDialogOpen(false)}
        />
      )}
      {exportDialogOpen && (
        <ExportDialog
          dxfAvailable={isTauri()}
          result={dxfResult}
          onExport={(format) => {
            onExportFormat(format);
            if (format === "svg") setExportDialogOpen(false);
          }}
          onClose={() => setExportDialogOpen(false)}
        />
      )}
      {historyOpen && (
        <HistoryDialog
          undoLabels={
            isTauri() ? (projection?.undo_labels ?? []) : [...browserUndoLabels.current]
          }
          redoLabels={
            isTauri() ? (projection?.redo_labels ?? []) : [...browserRedoLabels.current].reverse()
          }
          onUndo={() => void undo()}
          onRedo={() => void redo()}
          onClose={() => setHistoryOpen(false)}
        />
      )}
      <footer className="statusbar" aria-live="polite">
        <div className="status-fields">
          <span className="status-field">{mode === "draw" ? "Dibujo" : mode === "piece" ? "Pieza" : "Mesa"}</span>
          <span className="status-field">{toolLabel(tool)}</span>
          {cursorMm && (
            <span className="status-field">
              x {cursorMm.x.toFixed(1)} · y {cursorMm.y.toFixed(1)} mm
            </span>
          )}
          <span className="status-field">zoom ×{viewport.scale.toFixed(2)}</span>
        </div>
        <p className="status-msg">{status}</p>
        {diagnostics.length > 0 && (
          <ul className="diagnostics">
            {diagnostics.map((diagnostic, index) => (
              <li key={`${diagnostic.code}-${diagnostic.subject ?? "document"}-${index}`}>
                {diagnostic.code}: {diagnostic.message}
              </li>
            ))}
          </ul>
        )}
        {seamIssues.length > 0 && (
          <p className="diagnostics">{seamIssues.join(" · ")}</p>
        )}
      </footer>
    </div>
  );
}
