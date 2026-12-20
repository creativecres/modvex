import type { KeyboardEvent, MouseEvent, PointerEvent, ReactElement, Ref } from "react";
import type { ConstructionPoint, PatternDocument, Piece, SeamAllowance } from "../api";
import { HIT_TOLERANCE_MM, VIEW_HEIGHT, VIEW_WIDTH, notchPolylines, offsetClosedPolyline } from "../geometry";
import { modelToSvg, type SvgPoint } from "../projection";
import { pieceOutlinePoints } from "../preview/outline";

export interface ViewOptions {
  seams: boolean;
  grainlines: boolean;
  labels: boolean;
  objectNames: boolean;
  controlPoints: boolean;
  grid: boolean;
}

export const DEFAULT_VIEW: ViewOptions = {
  seams: true,
  grainlines: true,
  labels: true,
  objectNames: true,
  controlPoints: true,
  grid: true,
};

/** Draft pen style, mirroring Seamly2D's second toolbar row. */
export interface DrawStyle {
  font: string;
  fontSize: number;
  color: string;
  lineStyle: "solid" | "dash" | "dot" | "dashdot";
  lineWidthMm: number;
}

export const DEFAULT_DRAW_STYLE: DrawStyle = {
  font: "Inter",
  fontSize: 11,
  color: "#1a1a1a",
  lineStyle: "solid",
  lineWidthMm: 0.8,
};

function dashArray(style: DrawStyle["lineStyle"], widthPx: number): string {
  const w = Math.max(0.6, widthPx);
  switch (style) {
    case "dash": return `${8 * w} ${4 * w}`;
    case "dot": return `${w} ${3 * w}`;
    case "dashdot": return `${8 * w} ${3 * w} ${w} ${3 * w}`;
    default: return "none";
  }
}

interface PatternCanvasProps {
  pattern: PatternDocument | null;
  selectedId: string | null;
  draftIds: readonly string[];
  scale: number;
  originX: number;
  originY: number;
  svgRef: Ref<SVGSVGElement>;
  seams?: Record<string, SeamAllowance | null>;
  view?: ViewOptions;
  /** Visible surface size in svg units (= css pixels); matches the measured element. */
  viewWidth?: number;
  viewHeight?: number;
  drawStyle?: DrawStyle;
  /** Piece-mode display offsets per piece id (model mm). */
  offsets?: Record<string, { x: number; y: number }>;
  /** Rubber-band rectangle in svg coordinates (zoom-area tool). */
  marquee?: { x: number; y: number; width: number; height: number } | null;
  /** Live label-drag overrides (mm), keyed by point id. */
  labelOffsets?: Map<string, { dx: number; dy: number }>;
  onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
  onContextMenu?: (event: MouseEvent<SVGSVGElement>) => void;
  onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (event: PointerEvent<SVGSVGElement>) => void;
  onPointPointerDown: (event: PointerEvent<SVGGElement>, id: string) => void;
  onPointPointerMove: (event: PointerEvent<SVGGElement>, id: string) => void;
  onPointPointerUp: (event: PointerEvent<SVGGElement>) => void;
  onLabelPointerDown?: (event: PointerEvent<SVGTextElement>, id: string) => void;
  onLabelPointerMove?: (event: PointerEvent<SVGTextElement>, id: string) => void;
  onLabelPointerUp?: (event: PointerEvent<SVGTextElement>, id: string) => void;
  onPointKeyDown: (event: KeyboardEvent<SVGGElement>, point: ConstructionPoint) => void;
  onPointDoubleClick?: (id: string) => void;
  onPieceContextMenu: (pieceId: string, clientX: number, clientY: number) => void;
  onPiecePointerDown?: (pieceId: string, event: PointerEvent<SVGPathElement>) => void;
}

export function PatternCanvas({
  pattern,
  selectedId,
  draftIds,
  scale,
  originX,
  originY,
  svgRef,
  seams,
  view = DEFAULT_VIEW,
  viewWidth = VIEW_WIDTH,
  viewHeight = VIEW_HEIGHT,
  drawStyle = DEFAULT_DRAW_STYLE,
  offsets,
  marquee,
  labelOffsets,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onContextMenu,
  onPointPointerDown,
  onPointPointerMove,
  onPointPointerUp,
  onLabelPointerDown,
  onLabelPointerMove,
  onLabelPointerUp,
  onPointKeyDown,
  onPointDoubleClick,
  onPieceContextMenu,
  onPiecePointerDown,
}: PatternCanvasProps) {
  const origin: SvgPoint = { x: originX, y: originY };
  const placed = (id: string): SvgPoint | null => {
    const point = pattern?.construction_points.find((item) => item.id === id);
    if (!point) return null;
    return modelToSvg({ xMm: point.point.x, yMm: point.point.y }, scale, origin);
  };
  const hitRadius = Math.max(8, HIT_TOLERANCE_MM * scale);
  const draft = new Set(draftIds);

  const widthPx = Math.max(0.5, drawStyle.lineWidthMm * scale);
  const penVars = {
    "--draw-color": drawStyle.color,
    "--draw-dash": dashArray(drawStyle.lineStyle, widthPx),
    "--draw-width": widthPx.toFixed(2),
    "--draw-font": drawStyle.font,
    "--draw-label": `${Math.max(6, drawStyle.fontSize * (96 / 72) * scale).toFixed(1)}px`,
  } as Record<string, string>;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      style={penVars}
      role="group"
      aria-label={pattern ? `Patrón ${pattern.name}` : "Patrón"}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <rect className="catch" x="0" y="0" width={viewWidth} height={viewHeight} fill="transparent" />
      {view.grid && <Grid scale={scale} originX={originX} originY={originY} viewWidth={viewWidth} viewHeight={viewHeight} />}
      {pattern?.pieces.map((piece) => (
        <PieceArt
          key={piece.id}
          pattern={pattern}
          piece={piece}
          scale={scale}
          origin={origin}
          placed={placed}
          seamAllowance={seams?.[piece.id] ?? null}
          view={view}
          offset={offsets?.[piece.id] ?? { x: 0, y: 0 }}
          onPieceContextMenu={onPieceContextMenu}
          onPiecePointerDown={onPiecePointerDown}
        />
      ))}
      {marquee && (
        <rect
          className="zoom-marquee"
          x={marquee.x}
          y={marquee.y}
          width={marquee.width}
          height={marquee.height}
        />
      )}
      {pattern?.construction_points.map((point) => {
        const position = placed(point.id);
        if (!position) return null;
        const selected = point.id === selectedId;
        const classes = ["marker", selected ? "selected" : "", draft.has(point.id) ? "draft" : ""]
          .filter(Boolean)
          .join(" ");
        return (
          <g
            key={point.id}
            className="point"
            role="button"
            tabIndex={0}
            focusable="true"
            aria-label={point.name}
            aria-pressed={selected}
            onPointerDown={(event) => onPointPointerDown(event, point.id)}
            onPointerMove={(event) => onPointPointerMove(event, point.id)}
            onPointerUp={onPointPointerUp}
            onPointerCancel={onPointPointerUp}
            onDoubleClick={() => onPointDoubleClick?.(point.id)}
            onKeyDown={(event) => onPointKeyDown(event, point)}
          >
            <circle className="hit" cx={position.x} cy={position.y} r={hitRadius} />
            <circle className={classes} cx={position.x} cy={position.y} r="6" />
            {view.objectNames && (() => {
              const override = labelOffsets?.get(point.id);
              const dxPx = (override?.dx ?? point.label_dx ?? 8 / scale) * scale;
              const dyPx = -(override?.dy ?? point.label_dy ?? 8 / scale) * scale;
              return (
                <text
                  className="point-label"
                  x={position.x + dxPx}
                  y={position.y + dyPx}
                  onPointerDown={(event) => onLabelPointerDown?.(event, point.id)}
                  onPointerMove={(event) => onLabelPointerMove?.(event, point.id)}
                  onPointerUp={(event) => onLabelPointerUp?.(event, point.id)}
                  onPointerCancel={(event) => onLabelPointerUp?.(event, point.id)}
                >
                  {point.name}
                </text>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
}

function PieceArt({
  pattern,
  piece,
  scale,
  origin,
  placed,
  seamAllowance,
  view,
  offset,
  onPieceContextMenu,
  onPiecePointerDown,
}: {
  pattern: PatternDocument;
  piece: Piece;
  scale: number;
  origin: SvgPoint;
  placed: (id: string) => SvgPoint | null;
  seamAllowance: SeamAllowance | null;
  view: ViewOptions;
  offset: { x: number; y: number };
  onPieceContextMenu: (pieceId: string, clientX: number, clientY: number) => void;
  onPiecePointerDown?: (pieceId: string, event: PointerEvent<SVGPathElement>) => void;
}) {
  if (piece.visible === false) return null;
  const project = (point: { x: number; y: number }) =>
    modelToSvg({ xMm: point.x + offset.x, yMm: point.y + offset.y }, scale, origin);
  const placedOff = (id: string): SvgPoint | null => {
    const point = placed(id);
    return point ? { x: point.x + offset.x * scale, y: point.y - offset.y * scale } : null;
  };
  const loop = pieceOutlinePoints(pattern, piece.id);
  const outline = loop.length > 0 ? closedSvgPath(loop, project) : null;
  const showStitch = piece.show_stitch !== false;
  const showSeam = piece.show_seam !== false && view.seams;
  let seam: string | null = null;
  let seamIsCore = false;
  if (showSeam) {
    if (seamAllowance && seamAllowance.vertices.length >= 3) {
      // Real allowance computed by the Rust seam engine (desktop).
      seam = closedSvgPath(
        seamAllowance.vertices.map((vertex) => vertex.point),
        project,
      );
      seamIsCore = seam !== null;
    } else if (loop.length > 0) {
      const offset = offsetClosedPolyline(loop.slice(0, -1), piece.seam_mm ?? 10);
      seam = offset.length >= 3 ? closedSvgPath(offset, project) : null;
    }
  }
  const grainline = piece.grainline;
  const showGrainline = grainline !== null && grainline !== undefined && piece.show_grainline !== false && view.grainlines;
  const bounds = loop.length > 0 ? boundsOf(loop) : boundsOf(memberPoints(pattern, piece.id));
  const showPatternLabel = piece.show_pattern_label !== false && view.labels;
  const showPieceLabel = piece.show_piece_label !== false && view.labels;
  const center = bounds
    ? project({ x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 })
    : null;
  const letter = piece.letter ?? "";
  const patternLabel = letter === "" ? pattern.name : `${letter} ${pattern.name}`;
  const pieceLabel = `${piece.name} × ${piece.quantity ?? 1}`;
  const notchPolyline = loop.length >= 2 ? loop : undefined;
  const grainStart = showGrainline && grainline ? project({ x: grainline.x1, y: grainline.y1 }) : null;
  const grainEnd = showGrainline && grainline ? project({ x: grainline.x2, y: grainline.y2 }) : null;
  const arrow = grainStart && grainEnd
    ? arrowPoints(grainStart.x, grainStart.y, grainEnd.x, grainEnd.y)
    : null;

  return (
    <g>
      {outline && (
        <path
          className="sheet"
          d={outline}
          onPointerDown={(event) => onPiecePointerDown?.(piece.id, event)}
          style={onPiecePointerDown ? { cursor: "move" } : undefined}
          onContextMenu={(event: MouseEvent<SVGPathElement>) => {
            event.preventDefault();
            event.stopPropagation();
            onPieceContextMenu(piece.id, event.clientX, event.clientY);
          }}
        />
      )}
      {outline && showStitch && <path className="stitch" d={outline} />}
      {seam && <path className={seamIsCore ? "seam seam-core" : "seam"} d={seam} />}
      {showStitch && pattern.segments.map((segment) => {
        if (segment.piece_id !== piece.id) return null;
        const start = placedOff(segment.start_id);
        const end = placedOff(segment.end_id);
        if (!start || !end) return null;
        return (
          <line
            key={segment.id}
            className="segment"
            x1={start.x}
            y1={start.y}
            x2={end.x}
            y2={end.y}
          />
        );
      })}
      {(piece.internal_edge_ids ?? []).map((edgeId) => {
        const segment = pattern.segments.find((item) => item.id === edgeId);
        if (segment) {
          const start = placedOff(segment.start_id);
          const end = placedOff(segment.end_id);
          if (!start || !end) return null;
          return (
            <line
              key={`internal-${edgeId}`}
              className="internal"
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
            />
          );
        }
        const curve = pattern.curves.find((item) => item.id === edgeId);
        if (curve) {
          const start = placedOff(curve.start_id);
          const control1 = placedOff(curve.control_1_id);
          const control2 = placedOff(curve.control_2_id);
          const end = placedOff(curve.end_id);
          if (!start || !control1 || !control2 || !end) return null;
          return (
            <path
              key={`internal-${edgeId}`}
              className="internal"
              d={`M ${start.x} ${start.y} C ${control1.x} ${control1.y} ${control2.x} ${control2.y} ${end.x} ${end.y}`}
            />
          );
        }
        return null;
      })}
      {pattern.curves.map((curve) => {
        if (curve.piece_id !== piece.id) return null;
        const start = placedOff(curve.start_id);
        const control1 = placedOff(curve.control_1_id);
        const control2 = placedOff(curve.control_2_id);
        const end = placedOff(curve.end_id);
        if (!start || !control1 || !control2 || !end) return null;
        return (
          <g key={curve.id}>
            {showStitch && (
              <path
                className="curve"
                d={`M ${start.x} ${start.y} C ${control1.x} ${control1.y} ${control2.x} ${control2.y} ${end.x} ${end.y}`}
              />
            )}
            {view.controlPoints && (
              <path
                className="control"
                d={`M ${start.x} ${start.y} L ${control1.x} ${control1.y} L ${control2.x} ${control2.y} L ${end.x} ${end.y}`}
              />
            )}
            {view.controlPoints && (
              <>
                <rect className="handle" x={control1.x - 3.5} y={control1.y - 3.5} width="7" height="7" />
                <rect className="handle" x={control2.x - 3.5} y={control2.y - 3.5} width="7" height="7" />
              </>
            )}
          </g>
        );
      })}
      {grainStart && grainEnd && (
        <>
          <line className="grainline" x1={grainStart.x} y1={grainStart.y} x2={grainEnd.x} y2={grainEnd.y} />
          {arrow && <polygon className="grainline" points={arrow} />}
        </>
      )}
      {center && showPatternLabel && (
        <text className="pattern-label" x={center.x} y={center.y}>{patternLabel}</text>
      )}
      {center && showPieceLabel && (
        <text className="piece-label" x={center.x} y={center.y + 16}>{pieceLabel}</text>
      )}
      {(piece.notches ?? []).map((notch) => {
        const point = pattern.construction_points.find((item) => item.id === notch.point_id);
        if (!point) return null;
        const d = notchPolylines(notch.kind ?? "slit", point.point, notchPolyline)
          .map((polyline) =>
            polyline
              .map((mm, index) => {
                const view = project(mm);
                return `${index === 0 ? "M" : "L"} ${view.x} ${view.y}`;
              })
              .join(" "),
          )
          .join(" ");
        return <path key={notch.id} className="notch" d={d} />;
      })}
    </g>
  );
}

function arrowPoints(x1: number, y1: number, x2: number, y2: number): string | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  const ux = dx / length;
  const uy = dy / length;
  const baseX = x2 - ux * 8;
  const baseY = y2 - uy * 8;
  const px = -uy * 3.5;
  const py = ux * 3.5;
  return `${x2},${y2} ${baseX + px},${baseY + py} ${baseX - px},${baseY - py}`;
}

function boundsOf(points: readonly { x: number; y: number }[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} | null {
  if (points.length === 0) return null;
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

function memberPoints(pattern: PatternDocument, pieceId: string): { x: number; y: number }[] {
  const ids = new Set<string>();
  for (const segment of pattern.segments) {
    if (segment.piece_id !== pieceId) continue;
    ids.add(segment.start_id);
    ids.add(segment.end_id);
  }
  for (const curve of pattern.curves) {
    if (curve.piece_id !== pieceId) continue;
    ids.add(curve.start_id);
    ids.add(curve.control_1_id);
    ids.add(curve.control_2_id);
    ids.add(curve.end_id);
  }
  const points: { x: number; y: number }[] = [];
  for (const id of ids) {
    const found = pattern.construction_points.find((point) => point.id === id);
    if (found) points.push(found.point);
  }
  return points;
}

function closedSvgPath(
  points: readonly { x: number; y: number }[],
  project: (point: { x: number; y: number }) => SvgPoint,
): string | null {
  if (points.length === 0) return null;
  const mapped = points.map(project);
  const start = mapped[0];
  if (!start) return null;
  return [
    `M ${start.x} ${start.y}`,
    ...mapped.slice(1).map((point) => `L ${point.x} ${point.y}`),
    "Z",
  ].join(" ");
}

function Grid({ scale, originX, originY, viewWidth, viewHeight }: {
  scale: number;
  originX: number;
  originY: number;
  viewWidth: number;
  viewHeight: number;
}) {
  if (!(scale > 0)) return null;
  const origin = { x: originX, y: originY };
  const minX = (0 - originX) / scale;
  const maxX = (viewWidth - originX) / scale;
  const maxY = originY / scale;
  const minY = (originY - viewHeight) / scale;
  const minor: ReactElement[] = [];
  const major: ReactElement[] = [];
  const minorStep = scale * 10 >= 5 ? 10 : 50;
  for (let index = Math.floor(minX / minorStep); index <= Math.ceil(maxX / minorStep); index += 1) {
    const x = index * minorStep;
    const top = modelToSvg({ xMm: x, yMm: maxY }, scale, origin);
    const bottom = modelToSvg({ xMm: x, yMm: minY }, scale, origin);
    const cls = x === 0 ? "axis" : x % 50 === 0 ? "major" : "minor";
    (cls === "minor" ? minor : major).push(
      <line className={cls} key={`x${index}`} x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} />,
    );
  }
  for (let index = Math.floor(minY / minorStep); index <= Math.ceil(maxY / minorStep); index += 1) {
    const y = index * minorStep;
    const left = modelToSvg({ xMm: minX, yMm: y }, scale, origin);
    const right = modelToSvg({ xMm: maxX, yMm: y }, scale, origin);
    const cls = y === 0 ? "axis" : y % 50 === 0 ? "major" : "minor";
    (cls === "minor" ? minor : major).push(
      <line className={cls} key={`y${index}`} x1={left.x} y1={left.y} x2={right.x} y2={right.y} />,
    );
  }
  return (
    <g className="grid">
      {minor}
      {major}
    </g>
  );
}
