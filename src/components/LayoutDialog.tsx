import type { LayoutOptions } from "../preview/layout";
import { NumberField } from "./NumberField";

interface PaperPreset {
  label: string;
  width: number;
  height: number | null;
}

const PAPER_PRESETS: PaperPreset[] = [
  { label: "Rollo 900 mm", width: 900, height: null },
  { label: "A0", width: 841, height: 1189 },
  { label: "A1", width: 594, height: 841 },
  { label: "A2", width: 420, height: 594 },
  { label: "A3", width: 297, height: 420 },
  { label: "A4", width: 210, height: 297 },
];

function presetIndex(options: LayoutOptions): number {
  return PAPER_PRESETS.findIndex(
    (preset) => preset.width === options.paperWidth && preset.height === options.paperHeight,
  );
}

export function LayoutDialog({
  options,
  onChange,
  onClose,
}: {
  options: LayoutOptions;
  onChange: (options: LayoutOptions) => void;
  onClose: () => void;
}) {
  const preset = presetIndex(options);
  const orientation =
    options.paperHeight === null
      ? "roll"
      : options.paperWidth <= options.paperHeight
        ? "portrait"
        : "landscape";
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Ajustes de mesa"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Ajustes de mesa</h2>
        <label className="field">
          Papel
          <select
            aria-label="Papel"
            value={preset === -1 ? "custom" : String(preset)}
            onChange={(event) => {
              if (event.target.value === "custom") return;
              const next = PAPER_PRESETS[Number(event.target.value)]!;
              onChange({ ...options, paperWidth: next.width, paperHeight: next.height });
            }}
          >
            {PAPER_PRESETS.map((item, index) => (
              <option key={item.label} value={index}>
                {item.label}
                {item.height === null ? "" : ` (${item.width}×${item.height} mm)`}
              </option>
            ))}
            <option value="custom">Personalizado</option>
          </select>
        </label>
        <label className="field">
          Orientación
          <select
            aria-label="Orientación"
            value={orientation}
            disabled={options.paperHeight === null}
            onChange={(event) => {
              if (options.paperHeight === null) return;
              const landscape = event.target.value === "landscape";
              const wide = Math.max(options.paperWidth, options.paperHeight);
              const narrow = Math.min(options.paperWidth, options.paperHeight);
              onChange({
                ...options,
                paperWidth: landscape ? wide : narrow,
                paperHeight: landscape ? narrow : wide,
              });
            }}
          >
            <option value="portrait">Retrato</option>
            <option value="landscape">Apaisado</option>
            {options.paperHeight === null && <option value="roll">Rollo continuo</option>}
          </select>
        </label>
        <NumberField
          label="Ancho (mm)"
          value={options.paperWidth}
          onCommit={(value) => onChange({ ...options, paperWidth: value })}
        />
        {options.paperHeight === null ? (
          <p className="dialog-note">Rollo continuo: la mesa crece en altura.</p>
        ) : (
          <NumberField
            label="Alto (mm)"
            value={options.paperHeight}
            onCommit={(value) => onChange({ ...options, paperHeight: value })}
          />
        )}
        <NumberField
          label="Margen (mm)"
          value={options.margin}
          onCommit={(value) => onChange({ ...options, margin: value })}
        />
        <NumberField
          label="Separación (mm)"
          value={options.gap}
          onCommit={(value) => onChange({ ...options, gap: value })}
        />
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
