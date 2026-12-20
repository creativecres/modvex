export function HistoryDialog({
  undoLabels,
  redoLabels,
  onUndo,
  onRedo,
  onClose,
}: {
  undoLabels: string[];
  redoLabels: string[];
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog history-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Historia"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Historia</h2>
        <div className="history-columns">
          <section>
            <h3>Se puede deshacer</h3>
            {undoLabels.length === 0 ? (
              <p className="history-empty">Sin acciones.</p>
            ) : (
              <ol className="history-list">
                {undoLabels.map((label, index) => (
                  <li key={`${index}-${label}`}>{label}</li>
                ))}
              </ol>
            )}
          </section>
          <section>
            <h3>Se puede rehacer</h3>
            {redoLabels.length === 0 ? (
              <p className="history-empty">Sin acciones.</p>
            ) : (
              <ol className="history-list">
                {redoLabels.map((label, index) => (
                  <li key={`${index}-${label}`}>{label}</li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <div className="dialog-actions">
          <button type="button" onClick={onUndo} disabled={undoLabels.length === 0}>
            Deshacer
          </button>
          <button type="button" onClick={onRedo} disabled={redoLabels.length === 0}>
            Rehacer
          </button>
          <button type="button" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
