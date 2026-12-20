import { useState } from "react";
import type { DxfExport } from "../api";

export type ExportFormat = "dxf" | "svg";

export function ExportDialog({
  dxfAvailable,
  result,
  onExport,
  onClose,
}: {
  dxfAvailable: boolean;
  result: DxfExport | null;
  onExport: (format: ExportFormat) => void;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>(dxfAvailable ? "dxf" : "svg");
  const warnings = result?.diagnostics.filter((d) => d.severity !== "error") ?? [];
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Exportar"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Exportar</h2>
        <label className="check">
          <input
            type="radio"
            name="export-format"
            checked={format === "dxf"}
            disabled={!dxfAvailable}
            onChange={() => setFormat("dxf")}
          />
          DXF de corte{!dxfAvailable && " (solo escritorio)"}
        </label>
        <label className="check">
          <input
            type="radio"
            name="export-format"
            checked={format === "svg"}
            onChange={() => setFormat("svg")}
          />
          Mesa de tendido (SVG)
        </label>
        {result && (
          <p className="dialog-note">
            Exportado: {result.copies} copia{result.copies === 1 ? "" : "s"}, hoja{" "}
            {result.sheet_width_mm.toFixed(0)}×{result.sheet_height_mm.toFixed(0)} mm.
            {warnings.length > 0 && ` ${warnings.length} aviso${warnings.length === 1 ? "" : "s"}.`}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" onClick={() => onExport(format)}>
            Exportar
          </button>
        </div>
      </div>
    </div>
  );
}
