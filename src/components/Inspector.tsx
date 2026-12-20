import { useEffect, useRef, type ReactNode } from "react";
import type { NotchKind } from "../api";
import type { PiecePatch } from "../preview/session";
import type { WorkspaceMode } from "../workspace";
import { NumberField } from "./NumberField";
import { FormulaField } from "./FormulaField";
import { Icon } from "./icons";

export interface InspectorPiece {
  id: string;
  name: string;
  letter?: string;
  quantity?: number;
  visible?: boolean;
  locked?: boolean;
  seamMm?: number;
  showSeam?: boolean;
  includeInLayout?: boolean;
}

interface InspectorProps {
  pieces: InspectorPiece[];
  selectedPieceId: string | null;
  seamEditing: boolean;
  mode: WorkspaceMode;
  selectedId: string | null;
  selectedName: string | null;
  x: number | null;
  y: number | null;
  distanceMm: number | null;
  draftLabel: string | null;
  construction: ConstructionForm | null;
  onSelectPiece: (id: string) => void;
  onUpdatePiece: (id: string, patch: PiecePatch) => void;
  onAddNotch: () => void;
  notchKind: NotchKind;
  onNotchKind: (kind: NotchKind) => void;
  focusRequest: { kind: "inspector" | "name"; nonce: number } | null;
  onX: (value: number) => void;
  onY: (value: number) => void;
  children?: ReactNode;
}

export interface ConstructionForm {
  formKey: string;
  distanceMm: number;
  angleDeg: number | null;
  onDistance: (value: number) => void;
  onAngle: (value: number) => void;
  onCreate: () => void;
  evaluate: (expression: string) => number | null;
}

export function formatMagnitude(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(3);
}

export function Inspector({
  pieces,
  selectedPieceId,
  seamEditing,
  mode,
  selectedId,
  selectedName,
  x,
  y,
  distanceMm,
  draftLabel,
  construction,
  onSelectPiece,
  onUpdatePiece,
  onAddNotch,
  notchKind,
  onNotchKind,
  focusRequest,
  onX,
  onY,
  children,
}: InspectorProps) {
  const selectedPiece = pieces.find((piece) => piece.id === selectedPieceId) ?? null;
  const asideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.kind === "name") {
      const field = document.getElementById("piece-name");
      if (field instanceof HTMLInputElement) {
        field.focus();
        field.select();
      }
      return;
    }
    asideRef.current?.focus();
  }, [focusRequest]);
  return (
    <aside ref={asideRef} className="inspector" tabIndex={-1}>
      <h2>Pieza</h2>
      {pieces.length === 0 ? (
        <p>Sin pieza</p>
      ) : seamEditing ? (
        <ul className="piece-lines">
          {pieces.map((piece) => {
            const shown = piece.visible !== false;
            const locked = piece.locked === true;
            const selected = piece.id === selectedPieceId;
            const letter = piece.letter ?? "";
            const label = letter === "" ? piece.name : `${letter} ${piece.name}`;
            return (
              <li key={piece.id} className={`piece-line${selected ? " selected" : ""}`}>
                <button
                  type="button"
                  className="icon-btn"
                  title={shown ? "Ocultar pieza" : "Mostrar pieza"}
                  aria-label={shown ? "Ocultar pieza" : "Mostrar pieza"}
                  onClick={() => onUpdatePiece(piece.id, { visible: !shown })}
                >
                  <Icon name={shown ? "eye" : "eyeOff"} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={locked ? "Desbloquear pieza" : "Bloquear pieza"}
                  aria-label={locked ? "Desbloquear pieza" : "Bloquear pieza"}
                  aria-pressed={locked}
                  onClick={() => onUpdatePiece(piece.id, { locked: !locked })}
                >
                  <Icon name={locked ? "lock" : "unlock"} />
                </button>
                <button
                  type="button"
                  className="piece-line-name"
                  title={label}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelectPiece(piece.id)}
                >
                  {label}
                </button>
                <span
                  className="piece-line-flag"
                  title={piece.includeInLayout === false ? "Fuera del tendido" : "Incluida en el tendido"}
                >
                  {piece.includeInLayout !== false ? "Tendido" : "Fuera"}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul>
          {pieces.map((piece) => <li key={piece.id}>{piece.name}</li>)}
        </ul>
      )}
      {children}
      {mode === "draw" && (
        <>
          <h2>Selección {selectedId !== null && <span className="badge">Punto</span>}</h2>
          {selectedName !== null && selectedId !== null && x !== null && y !== null ? (
            <>
              <label className="field">
                Punto
                <input type="text" readOnly value={selectedName} aria-label="Punto seleccionado" />
              </label>
              <div className="field-pair">
                <NumberField key={`${selectedId}:x`} label="X (mm)" value={x} onCommit={onX} />
                <NumberField key={`${selectedId}:y`} label="Y (mm)" value={y} onCommit={onY} />
              </div>
            </>
          ) : (
            <p>Seleccione un punto de construcción.</p>
          )}
          <p className="hint">Las flechas mueven el punto 1 mm. Mayús mueve 10 mm.</p>
          {draftLabel && <p>{draftLabel}</p>}
          {construction && (
            <form
              className="construction"
              onSubmit={(event) => {
                event.preventDefault();
                construction.onCreate();
              }}
            >
              <h2>Construcción</h2>
              <FormulaField
                key={`${construction.formKey}:distance`}
                label="Distancia (mm o fórmula)"
                value={construction.distanceMm}
                onCommit={construction.onDistance}
                evaluate={construction.evaluate}
              />
              {construction.angleDeg !== null && (
                <FormulaField
                  key={`${construction.formKey}:angle`}
                  label="Ángulo (° o fórmula)"
                  value={construction.angleDeg}
                  onCommit={construction.onAngle}
                  evaluate={construction.evaluate}
                />
              )}
              <button type="submit">Crear punto</button>
            </form>
          )}
          {distanceMm !== null && <p>Distancia: {formatMagnitude(distanceMm)} mm</p>}
          {seamEditing && selectedPiece && (
            <PieceFields piece={selectedPiece} onUpdatePiece={onUpdatePiece} />
          )}
          {seamEditing && (
            <div className="notch-tools">
              <select
                aria-label="Tipo de muesca"
                title="Tipo de muesca"
                value={notchKind}
                onChange={(event) => onNotchKind(event.target.value as NotchKind)}
              >
                <option value="slit">Corte recto</option>
                <option value="t">T</option>
                <option value="u">U</option>
                <option value="v">V</option>
              </select>
              <button type="button" disabled={selectedId === null} onClick={onAddNotch}>
                Añadir muesca
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}

function PieceFields({
  piece,
  onUpdatePiece,
}: {
  piece: InspectorPiece;
  onUpdatePiece: (id: string, patch: PiecePatch) => void;
}) {
  const letter = piece.letter ?? "";
  const quantity = piece.quantity ?? 1;
  const seamMm = piece.seamMm ?? 10;
  const showSeam = piece.showSeam !== false;
  const locked = piece.locked === true;
  return (
    <>
      <label className="field">
        Nombre
        <input
          id="piece-name"
          type="text"
          aria-label="Nombre"
          value={piece.name}
          onChange={(event) => onUpdatePiece(piece.id, { name: event.target.value })}
        />
      </label>
      <label className="field">
        Letra
        <input
          type="text"
          aria-label="Letra"
          value={letter}
          onChange={(event) => onUpdatePiece(piece.id, { letter: event.target.value })}
        />
      </label>
      <NumberField
        key={`${piece.id}:quantity`}
        label="Cantidad"
        value={quantity}
        onCommit={(value) => onUpdatePiece(piece.id, { quantity: value })}
      />
      <NumberField
        key={`${piece.id}:seam`}
        label="Margen (mm)"
        value={seamMm}
        onCommit={(value) => onUpdatePiece(piece.id, { seam_mm: value })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={showSeam}
          onChange={(event) => onUpdatePiece(piece.id, { show_seam: event.target.checked })}
        />
        Ver margen
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={locked}
          onChange={(event) => onUpdatePiece(piece.id, { locked: event.target.checked })}
        />
        Bloquear
      </label>
      <label className="field">
        Tendido
        <select
          aria-label="Tendido"
          value={piece.includeInLayout === false ? "fuera" : "tendido"}
          onChange={(event) =>
            onUpdatePiece(piece.id, { include_in_layout: event.target.value === "tendido" })
          }
        >
          <option value="tendido">Tendido</option>
          <option value="fuera">Fuera del tendido</option>
        </select>
      </label>
    </>
  );
}
