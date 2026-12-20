import type { PatternDocument } from "../api";
import { Icon } from "./icons";

interface ObjectsPanelProps {
  document: PatternDocument | null;
  selectedPointId: string | null;
  selectedPieceId: string | null;
  onSelectPoint: (id: string) => void;
  onSelectPiece: (id: string) => void;
  onCreatePiece: () => void;
  onAssignEdge: (kind: "segment" | "curve", edgeId: string, pieceId: string) => void;
  onDeletePoint?: (id: string) => void;
  onDeleteEdge?: (kind: "segment" | "curve", id: string) => void;
  onCreateGroup?: () => void;
  onToggleGroup?: (id: string, visible: boolean) => void;
  onGroupMembers?: (id: string) => void;
  onDeleteGroup?: (id: string) => void;
}

/** Right-side dock listing document objects, like the Seamly2D objects panel. */
export function ObjectsPanel({
  document,
  selectedPointId,
  selectedPieceId,
  onSelectPoint,
  onSelectPiece,
  onCreatePiece,
  onAssignEdge,
  onDeletePoint,
  onDeleteEdge,
  onCreateGroup,
  onToggleGroup,
  onGroupMembers,
  onDeleteGroup,
}: ObjectsPanelProps) {
  if (!document) {
    return (
      <section className="objects-panel" aria-label="Objetos">
        <h2>Objetos</h2>
        <p>Sin documento.</p>
      </section>
    );
  }
  const pointName = new Map(document.construction_points.map((p) => [p.id, p.name]));
  const multiPiece = document.pieces.length > 1;
  const pieceName = new Map(document.pieces.map((piece) => [piece.id, piece.name]));
  const edgeRow = (
    kind: "segment" | "curve",
    edgeId: string,
    label: string,
    pieceId: string,
  ) => (
    <li key={edgeId} className="objects-edge">
      <span className="objects-edge-label">{label}</span>
      {onDeleteEdge && (
        <button
          type="button"
          className="objects-delete"
          title={kind === "segment" ? "Eliminar segmento" : "Eliminar curva"}
          aria-label={kind === "segment" ? "Eliminar segmento" : "Eliminar curva"}
          onClick={() => onDeleteEdge(kind, edgeId)}
        >
          ×
        </button>
      )}
      {multiPiece && (
        <select
          aria-label={`Pieza de ${label}`}
          value={pieceId}
          onChange={(event) => onAssignEdge(kind, edgeId, event.target.value)}
        >
          {document.pieces.map((piece) => (
            <option key={piece.id} value={piece.id}>
              {piece.name}
            </option>
          ))}
        </select>
      )}
      {!multiPiece && <span className="objects-edge-piece">{pieceName.get(pieceId) ?? ""}</span>}
    </li>
  );
  return (
    <section className="objects-panel" aria-label="Objetos">
      <h2>Objetos</h2>
      <details open>
        <summary>Piezas ({document.pieces.length})</summary>
        <ul>
          {document.pieces.map((piece) => (
            <li key={piece.id}>
              <button
                type="button"
                aria-pressed={selectedPieceId === piece.id}
                onClick={() => onSelectPiece(piece.id)}
              >
                {piece.name}
                {piece.visible === false ? " (oculta)" : ""}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="objects-new-piece" onClick={onCreatePiece}>
          + Pieza
        </button>
      </details>
      <details>
        <summary>Puntos ({document.construction_points.length})</summary>
        <ul>
          {document.construction_points.map((point) => (
            <li key={point.id} className="objects-point">
              <button
                type="button"
                aria-pressed={selectedPointId === point.id}
                onClick={() => onSelectPoint(point.id)}
              >
                {point.name}
              </button>
              {onDeletePoint && (
                <button
                  type="button"
                  className="objects-delete"
                  title="Eliminar punto"
                  aria-label={`Eliminar ${point.name}`}
                  onClick={() => onDeletePoint(point.id)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary>Grupos ({document.groups?.length ?? 0})</summary>
        <ul>
          {(document.groups ?? []).map((group) => {
            const members =
              (group.point_ids?.length ?? 0) +
              (group.segment_ids?.length ?? 0) +
              (group.curve_ids?.length ?? 0);
            return (
              <li key={group.id} className="objects-group">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={group.visible === false ? `Mostrar ${group.name}` : `Ocultar ${group.name}`}
                  title={group.visible === false ? "Mostrar" : "Ocultar"}
                  onClick={() => onToggleGroup?.(group.id, group.visible === false)}
                >
                  <Icon name={group.visible === false ? "eyeOff" : "eye"} />
                </button>
                <span className={`objects-group-name${group.visible === false ? " off" : ""}`}>
                  {group.name} ({members})
                </span>
                {onGroupMembers && (
                  <button
                    type="button"
                    className="objects-delete"
                    title="Editar miembros"
                    aria-label={`Miembros de ${group.name}`}
                    onClick={() => onGroupMembers(group.id)}
                  >
                    ✎
                  </button>
                )}
                {onDeleteGroup && (
                  <button
                    type="button"
                    className="objects-delete"
                    title="Eliminar grupo"
                    aria-label={`Eliminar ${group.name}`}
                    onClick={() => onDeleteGroup(group.id)}
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {onCreateGroup && (
          <button type="button" className="objects-new-piece" onClick={onCreateGroup}>
            + Grupo
          </button>
        )}
      </details>
      <details>
        <summary>Geometría</summary>
        <ul className="objects-counts">
          <li>Segmentos: {document.segments.length}</li>
          <li>Curvas: {document.curves.length}</li>
          <li>Medidas: {document.measurements.length}</li>
          <li>Incrementos: {document.increments?.length ?? 0}</li>
        </ul>
        {(document.segments.length > 0 || document.curves.length > 0) && (
          <ul>
            {document.segments.slice(0, 50).map((segment) =>
              edgeRow(
                "segment",
                segment.id,
                `${pointName.get(segment.start_id) ?? "?"} → ${pointName.get(segment.end_id) ?? "?"}`,
                segment.piece_id,
              ),
            )}
            {document.segments.length > 50 && <li>… y {document.segments.length - 50} segmentos más</li>}
            {document.curves.slice(0, 50).map((curve) =>
              edgeRow(
                "curve",
                curve.id,
                `${pointName.get(curve.start_id) ?? "?"} ⤵ ${pointName.get(curve.end_id) ?? "?"}`,
                curve.piece_id,
              ),
            )}
            {document.curves.length > 50 && <li>… y {document.curves.length - 50} curvas más</li>}
          </ul>
        )}
      </details>
    </section>
  );
}
