import { useRef, useState, type KeyboardEvent } from "react";
import type { PatternDocument } from "../api";
import {
  DEFAULT_LAYOUT,
  layoutSheet,
  type LayoutOptions,
  type LayoutPlacement,
  type LayoutPlacements,
} from "../preview/layout";

interface DragState {
  key: string;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
}

export function LayoutSheet({
  document,
  options = DEFAULT_LAYOUT,
  placements = {},
  onPlacement,
  onNest,
  onPrintTiled,
}: {
  document: PatternDocument;
  options?: LayoutOptions;
  placements?: LayoutPlacements;
  onPlacement?: (key: string, placement: LayoutPlacement) => void;
  onNest?: () => void;
  onPrintTiled?: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sheet = layoutSheet(document, options, placements);
  const pages =
    sheet.pageHeight === null
      ? []
      : Array.from({ length: sheet.pages }, (_, index) => index);
  const selectedCopy = sheet.copies.find(
    (copy) => `${copy.pieceId}:${copy.copyIndex}` === selected,
  );
  const draggingCopy = sheet.copies.find(
    (copy) => `${copy.pieceId}:${copy.copyIndex}` === drag?.key,
  );
  const selectedPiece = selectedCopy
    ? document.pieces.find((piece) => piece.id === selectedCopy.pieceId)
    : undefined;
  const flipForbidden = selectedPiece?.forbid_flip === true;

  /** Sheet mm per client pixel along x (the svg preserves aspect). */
  function sheetScale(): number {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? sheet.width / rect.width : 1;
  }

  function commitRotation(next: number) {
    if (!selectedCopy) return;
    const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
    onPlacement?.(key, {
      rotation: next,
      flip: selectedCopy.flip,
      x: selectedCopy.pinned ? selectedCopy.x : undefined,
      y: selectedCopy.pinned ? selectedCopy.y : undefined,
    });
  }

  function commitFlip() {
    if (!selectedCopy) return;
    const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
    onPlacement?.(key, {
      rotation: selectedCopy.rotation,
      flip: !selectedCopy.flip,
      x: selectedCopy.pinned ? selectedCopy.x : undefined,
      y: selectedCopy.pinned ? selectedCopy.y : undefined,
    });
  }

  function commitFreeRotation(deg: number) {
    if (!selectedCopy || !Number.isFinite(deg)) return;
    const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
    onPlacement?.(key, {
      rotation: ((deg % 360) + 360) % 360,
      flip: selectedCopy.flip,
      x: selectedCopy.pinned ? selectedCopy.x : undefined,
      y: selectedCopy.pinned ? selectedCopy.y : undefined,
    });
  }

  /** Keep rotation/flip but return the copy to the flow packing. */
  function unpin() {
    if (!selectedCopy) return;
    const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
    onPlacement?.(key, { rotation: selectedCopy.rotation, flip: selectedCopy.flip });
  }

  /** Arrow-key nudge on the selected copy: 1 mm, Shift = 10 mm. */
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!selectedCopy) return;
    const step = event.shiftKey ? 10 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
    onPlacement?.(key, {
      rotation: selectedCopy.rotation,
      flip: selectedCopy.flip,
      x: Math.max(0, selectedCopy.x + d[0]),
      y: Math.max(0, selectedCopy.y + d[1]),
    });
  }

  return (
    <div className="layout-sheet" tabIndex={0} onKeyDown={onKeyDown}>
      <div className="layout-sheet-tools">
        <span className="layout-sheet-hint">
          {selectedCopy
            ? `${selectedCopy.name} — ${selectedCopy.rotation}°${selectedCopy.flip ? " espejo" : ""}${selectedCopy.pinned ? " fijada" : ""} · ←→↑↓ mueve`
            : "Clic para seleccionar · arrastra para colocar"}
        </span>
        <button
          type="button"
          disabled={!selectedCopy}
          onClick={() => commitRotation((selectedCopy!.rotation + 90) % 360)}
        >
          Rotar 90°
        </button>
        <label className="layout-rotation-field" title="Rotación libre en grados">
          <input
            type="number"
            aria-label="Rotación (grados)"
            disabled={!selectedCopy}
            value={selectedCopy?.rotation ?? 0}
            step={15}
            min={0}
            max={359}
            onChange={(event) => commitFreeRotation(Number(event.target.value))}
          />
          °
        </label>
        <button
          type="button"
          disabled={!selectedCopy || flipForbidden}
          onClick={commitFlip}
          title={flipForbidden ? "La pieza prohíbe voltearla (forbid_flip)" : "Voltear la copia seleccionada"}
        >
          Voltear
        </button>
        <button
          type="button"
          disabled={!selectedCopy?.pinned}
          onClick={unpin}
          title="Soltar la posición fijada (conserva rotación y volteo)"
        >
          Soltar
        </button>
        <button type="button" onClick={() => onNest?.()} title="Reordenar todas las copias minimizando espacio">
          Anidar
        </button>
        <button type="button" onClick={() => onPrintTiled?.()} title="Imprimir el tendido en hojas de impresora (mosaico)">
          Imprimir mosaico
        </button>
        <button
          type="button"
          disabled={!selectedCopy}
          onClick={() => {
            if (!selectedCopy) return;
            const key = `${selectedCopy.pieceId}:${selectedCopy.copyIndex}`;
            onPlacement?.(key, { rotation: 0, flip: false });
          }}
        >
          Restablecer
        </button>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${sheet.width} ${sheet.height}`}
        role="img"
        aria-label="Mesa de tendido"
        onClick={() => setSelected(null)}
        onPointerMove={(event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          const scale = sheetScale();
          const dx = (event.clientX - drag.startX) * scale;
          const dy = (event.clientY - drag.startY) * scale;
          if (!drag.moved && Math.hypot(dx, dy) < 2) return;
          setDrag({ ...drag, dx, dy, moved: true });
        }}
        onPointerUp={(event) => {
          if (!drag || event.pointerId !== drag.pointerId) return;
          if (drag.moved && draggingCopy) {
            onPlacement?.(drag.key, {
              rotation: draggingCopy.rotation,
              flip: draggingCopy.flip,
              x: Math.max(0, draggingCopy.x + drag.dx),
              y: Math.max(0, draggingCopy.y + drag.dy),
            });
          }
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <rect width={sheet.width} height={sheet.height} fill="white" />
        {pages.map((index) => (
          <rect
            key={`page-${index}`}
            className="layout-page"
            x={0}
            y={index * sheet.pageHeight!}
            width={sheet.pageWidth!}
            height={sheet.pageHeight!}
          />
        ))}
        {sheet.copies.map((copy) => {
          const key = `${copy.pieceId}:${copy.copyIndex}`;
          const active = selected === key;
          const moving = drag?.key === key && drag.moved;
          return (
            <g
              key={key}
              className={`layout-copy${active ? " selected" : ""}${moving ? " dragging" : ""}`}
              transform={moving ? `translate(${drag!.dx} ${drag!.dy})` : undefined}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                setDrag({
                  key,
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  dx: 0,
                  dy: 0,
                  moved: false,
                });
              }}
              onClick={(event) => {
                event.stopPropagation();
                if (drag?.moved) return;
                setSelected(active ? null : key);
              }}
            >
              {copy.outline && <path className="sheet" d={copy.outline} />}
              {copy.seam && <path className="seam" d={copy.seam} />}
              {copy.internal.map((d, index) => (
                <path key={`internal-${index}`} className="internal" d={d} />
              ))}
              {copy.grainline && (
                <line
                  className="grainline"
                  x1={copy.grainline.x1}
                  y1={copy.grainline.y1}
                  x2={copy.grainline.x2}
                  y2={copy.grainline.y2}
                />
              )}
              <text x={copy.textX} y={copy.textY}>{copy.name}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
