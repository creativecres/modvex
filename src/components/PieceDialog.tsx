import type { PatternDocument, Piece } from "../api";
import { outlinePointNames } from "../preview/layout";
import type { PiecePatch } from "../preview/session";
import { NumberField } from "./NumberField";

interface PieceDialogProps {
  document: PatternDocument;
  piece: Piece;
  selectedPointId: string | null;
  grainlineDraft: boolean;
  onUpdate: (patch: PiecePatch) => void;
  onAddNotch: () => void;
  notchKind?: string;
  onNotchKind?: (kind: any) => void;
  onDrawGrainline: () => void;
}

export function PieceDialog({
  document,
  piece,
  selectedPointId,
  grainlineDraft,
  onUpdate,
  onAddNotch,
  onDrawGrainline,
}: PieceDialogProps) {
  const recorrido = outlinePointNames(document, piece.id);
  const pointNames = new Map(document.construction_points.map((point) => [point.id, point.name]));
  const notches = (piece.notches ?? []).flatMap((notch) => {
    const name = pointNames.get(notch.point_id);
    return name === undefined ? [] : [name];
  });
  const letter = piece.letter ?? "";
  const quantity = piece.quantity ?? 1;
  const seamMm = piece.seam_mm ?? 10;
  const internalIds = new Set(piece.internal_edge_ids ?? []);
  const edgeOptions = [
    ...document.segments.map((segment) => ({
      id: segment.id,
      label: `Línea ${segment.name ?? `${pointNames.get(segment.start_id) ?? "?"}–${pointNames.get(segment.end_id) ?? "?"}`}`,
    })),
    ...document.curves.map((curve) => ({
      id: curve.id,
      label: `Curva ${curve.name ?? `${pointNames.get(curve.start_id) ?? "?"}–${pointNames.get(curve.end_id) ?? "?"}`}`,
    })),
  ];
  const toggleInternal = (edgeId: string, checked: boolean) => {
    const next = checked
      ? [...internalIds, edgeId]
      : [...internalIds].filter((id) => id !== edgeId);
    onUpdate({ internal_edges: next });
  };
  return (
    <div className="piece-dialog">
      <section>
        <h2>Propiedades</h2>
        <label className="field">
          Nombre
          <input
            id="piece-name"
            type="text"
            aria-label="Nombre"
            value={piece.name}
            onChange={(event) => onUpdate({ name: event.target.value })}
          />
        </label>
        <label className="field">
          Letra
          <input
            type="text"
            aria-label="Letra"
            value={letter}
            onChange={(event) => onUpdate({ letter: event.target.value })}
          />
        </label>
        <NumberField
          key={`${piece.id}:quantity`}
          label="Cantidad"
          value={quantity}
          onCommit={(value) => onUpdate({ quantity: value })}
        />
      </section>
      <section>
        <h2>Recorrido</h2>
        {recorrido.length === 0 ? (
          <p>Sin recorrido</p>
        ) : (
          <ol>
            {recorrido.map((name, index) => <li key={`${name}:${index}`}>{name}</li>)}
          </ol>
        )}
      </section>
      <section>
        <h2>Margen</h2>
        <NumberField
          key={`${piece.id}:seam`}
          label="Ancho (mm)"
          value={seamMm}
          onCommit={(value) => onUpdate({ seam_mm: value })}
        />
        <label className="field">
          Lado
          <select
            aria-label="Lado del margen"
            value={piece.seam_side ?? "exterior"}
            onChange={(event) =>
              onUpdate({ seam_side: event.target.value as "exterior" | "interior" })
            }
          >
            <option value="exterior">Exterior</option>
            <option value="interior">Interior</option>
          </select>
        </label>
        <label className="field">
          Unión
          <select
            aria-label="Tipo de unión"
            value={piece.seam_join ?? "miter"}
            onChange={(event) =>
              onUpdate({ seam_join: event.target.value as "miter" | "bevel" | "round" })
            }
          >
            <option value="miter">Inglete</option>
            <option value="bevel">Bisel</option>
            <option value="round">Redonda</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={piece.show_stitch !== false}
            onChange={(event) => onUpdate({ show_stitch: event.target.checked })}
          />
          Mostrar costura
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={piece.show_seam !== false}
            onChange={(event) => onUpdate({ show_seam: event.target.checked })}
          />
          Mostrar margen
        </label>
      </section>
      <section>
        <h2>Etiquetas</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={piece.show_pattern_label !== false}
            onChange={(event) => onUpdate({ show_pattern_label: event.target.checked })}
          />
          Etiqueta del patrón
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={piece.show_piece_label !== false}
            onChange={(event) => onUpdate({ show_piece_label: event.target.checked })}
          />
          Etiqueta de la pieza
        </label>
      </section>
      <section>
        <h2>Hilo</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={piece.show_grainline !== false}
            onChange={(event) => onUpdate({ show_grainline: event.target.checked })}
          />
          Mostrar hilo
        </label>
        {piece.grainline ? (
          <p className="grainline-info">
            ({piece.grainline.x1.toFixed(1)}, {piece.grainline.y1.toFixed(1)}) → ({" "}
            {piece.grainline.x2.toFixed(1)}, {piece.grainline.y2.toFixed(1)})
          </p>
        ) : (
          <p className="grainline-info">Sin definir</p>
        )}
        <button type="button" onClick={onDrawGrainline} disabled={grainlineDraft}>
          {grainlineDraft ? "Marque dos puntos en el lienzo…" : "Dibujar hilo"}
        </button>
        {piece.grainline && (
          <button type="button" onClick={() => onUpdate({ grainline: null })}>
            Quitar hilo
          </button>
        )}
      </section>
      <section>
        <h2>Caminos internos</h2>
        {edgeOptions.length === 0 ? (
          <p className="piece-dialog-empty">No hay líneas ni curvas en el bloque.</p>
        ) : (
          <ul className="internal-edges">
            {edgeOptions.map((edge) => (
              <li key={edge.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={internalIds.has(edge.id)}
                    onChange={(event) => toggleInternal(edge.id, event.target.checked)}
                  />
                  {edge.label}
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2>Muescas</h2>
        <ul>
          {notches.map((name, index) => <li key={`${name}:${index}`}>{name}</li>)}
        </ul>
        <button type="button" disabled={selectedPointId === null} onClick={onAddNotch}>
          Añadir muesca
        </button>
      </section>
    </div>
  );
}
