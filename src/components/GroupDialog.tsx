import { useState } from "react";
import type { ObjectGroup, PatternDocument } from "../api";

/**
 * Seamly2D-style group membership editor: check every object that belongs
 * to the group. Objects can live in several groups at once.
 */
export function GroupDialog({
  document,
  group,
  onApply,
  onClose,
}: {
  document: PatternDocument;
  group: ObjectGroup;
  onApply: (members: { point_ids: string[]; segment_ids: string[]; curve_ids: string[] }) => void;
  onClose: () => void;
}) {
  const [points, setPoints] = useState<Set<string>>(new Set(group.point_ids ?? []));
  const [segments, setSegments] = useState<Set<string>>(new Set(group.segment_ids ?? []));
  const [curves, setCurves] = useState<Set<string>>(new Set(group.curve_ids ?? []));
  const pointName = new Map(document.construction_points.map((p) => [p.id, p.name]));

  const toggle = (set: Set<string>, id: string, apply: (next: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    apply(next);
  };

  const row = (
    set: Set<string>,
    apply: (next: Set<string>) => void,
    id: string,
    label: string,
  ) => (
    <li key={id}>
      <label className="field-inline">
        <input
          type="checkbox"
          checked={set.has(id)}
          onChange={() => toggle(set, id, apply)}
        />
        {label}
      </label>
    </li>
  );

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog piece-props-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Miembros de ${group.name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Grupo: {group.name}</h2>
        <p className="dialog-note">
          Los miembros se ocultan/muestran juntos. Un objeto puede estar en varios grupos.
        </p>
        <details open className="group-section">
          <summary>Puntos ({points.size}/{document.construction_points.length})</summary>
          <ul className="group-members">
            {document.construction_points.map((point) =>
              row(points, setPoints, point.id, point.name),
            )}
          </ul>
        </details>
        <details className="group-section">
          <summary>Segmentos ({segments.size}/{document.segments.length})</summary>
          <ul className="group-members">
            {document.segments.map((segment) =>
              row(
                segments,
                setSegments,
                segment.id,
                `${pointName.get(segment.start_id) ?? "?"} → ${pointName.get(segment.end_id) ?? "?"}`,
              ),
            )}
          </ul>
        </details>
        <details className="group-section">
          <summary>Curvas ({curves.size}/{document.curves.length})</summary>
          <ul className="group-members">
            {document.curves.map((curve) =>
              row(
                curves,
                setCurves,
                curve.id,
                `${pointName.get(curve.start_id) ?? "?"} ⤵ ${pointName.get(curve.end_id) ?? "?"}`,
              ),
            )}
          </ul>
        </details>
        <div className="dialog-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              onApply({
                point_ids: [...points],
                segment_ids: [...segments],
                curve_ids: [...curves],
              })
            }
          >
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
