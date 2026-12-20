import { useState } from "react";
import type { ConstructionPoint } from "../api";
import { NumberField } from "./NumberField";

/**
 * Seamly2D-style point properties: name, model position, and the label offset
 * (empty = automatic placement beside the point).
 */
export function PointPropertiesDialog({
  point,
  onApply,
  onClose,
}: {
  point: ConstructionPoint;
  onApply: (patch: {
    name: string;
    x_mm: number;
    y_mm: number;
    label_dx_mm: number | null;
    label_dy_mm: number | null;
  }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(point.name);
  const [x, setX] = useState(point.point.x);
  const [y, setY] = useState(point.point.y);
  const [labelAuto, setLabelAuto] = useState(
    point.label_dx === null || point.label_dx === undefined,
  );
  const [labelDx, setLabelDx] = useState(point.label_dx ?? 0);
  const [labelDy, setLabelDy] = useState(point.label_dy ?? 0);

  function apply() {
    onApply({
      name,
      x_mm: x,
      y_mm: y,
      label_dx_mm: labelAuto ? null : labelDx,
      label_dy_mm: labelAuto ? null : labelDy,
    });
    onClose();
  }

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Propiedades del punto"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Propiedades del punto</h2>
        <label className="field">
          Nombre
          <input
            aria-label="Nombre del punto"
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") apply();
            }}
          />
        </label>
        <div className="field-row">
          <NumberField label="X (mm)" value={x} onCommit={setX} />
          <NumberField label="Y (mm)" value={y} onCommit={setY} />
        </div>
        <fieldset className="dialog-fieldset">
          <legend>Etiqueta</legend>
          <label className="field field-inline">
            <input
              type="checkbox"
              checked={labelAuto}
              onChange={(event) => setLabelAuto(event.target.checked)}
            />
            Posición automática
          </label>
          {!labelAuto && (
            <div className="field-row">
              <NumberField label="Despl. X (mm)" value={labelDx} onCommit={setLabelDx} />
              <NumberField label="Despl. Y (mm)" value={labelDy} onCommit={setLabelDy} />
            </div>
          )}
        </fieldset>
        <div className="dialog-actions">
          <button type="button" className="btn-primary" onClick={apply}>
            Aplicar
          </button>
          <button type="button" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
