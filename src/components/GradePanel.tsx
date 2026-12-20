import { useState } from "react";
import type { GradeDimension, GradeRule, GradeSelection } from "../api";
import { NumberField } from "./NumberField";

interface GradePanelProps {
  dimensions: GradeDimension[];
  selection: GradeSelection[];
  /** Literal measurements eligible for grade rules. */
  literals: { id: string; key: string; value: number; grade?: GradeRule | null }[];
  onSelect: (dimensionId: string, value: number) => void;
  onSetDimensions: (dimensions: GradeDimension[]) => void;
  onSetRule: (key: string, rule: GradeRule | null) => void;
}

function stepOf(dimension: GradeDimension): number {
  if (dimension.allowed_values.length < 2) return 1;
  const step = dimension.allowed_values[1]! - dimension.allowed_values[0]!;
  return step === 0 ? 1 : step;
}

function axisIncrement(rule: GradeRule | null | undefined, dimensionId: string): number | null {
  if (!rule || rule.kind !== "linear") return null;
  const axis = rule.axes.find((item) => item.dimension_id === dimensionId);
  return axis ? axis.increment : null;
}

export function GradePanel({
  dimensions,
  selection,
  literals,
  onSelect,
  onSetDimensions,
  onSetRule,
}: GradePanelProps) {
  const [adding, setAdding] = useState(false);
  const [key, setKey] = useState("talla");
  const [values, setValues] = useState("36,38,40,42,44,46");
  const [unit, setUnit] = useState("");

  const addDimension = () => {
    const allowed = values
      .split(/[,;\s]+/)
      .map((raw) => Number(raw))
      .filter((value) => Number.isFinite(value))
      .sort((a, b) => a - b);
    const name = key.trim();
    if (name === "" || allowed.length === 0) return;
    const base = allowed[Math.floor(allowed.length / 2)]!;
    onSetDimensions([
      ...dimensions,
      {
        id: crypto.randomUUID(),
        key: name,
        dimension: { length: 1, angle: 0 },
        base_value: base,
        allowed_values: allowed,
        display_unit: unit.trim(),
      },
    ]);
    setAdding(false);
  };

  const removeDimension = (id: string) => {
    onSetDimensions(dimensions.filter((dimension) => dimension.id !== id));
  };

  const commitRule = (key: string, baseValue: number, current: GradeRule | null | undefined, dimension: GradeDimension, raw: number | null) => {
    const axes = current?.kind === "linear" ? [...current.axes] : [];
    const index = axes.findIndex((axis) => axis.dimension_id === dimension.id);
    if (raw === null) {
      if (index >= 0) axes.splice(index, 1);
    } else {
      const axis = { dimension_id: dimension.id, base_value: dimension.base_value, step: stepOf(dimension), increment: raw };
      if (index >= 0) axes[index] = axis;
      else axes.push(axis);
    }
    if (axes.length === 0) onSetRule(key, null);
    else onSetRule(key, { kind: "linear", base_value: baseValue, axes });
  };

  return (
    <section className="grade-panel" aria-label="Tallas">
      <h2>Tallas</h2>
      {dimensions.map((dimension) => {
        const current = selection.find((item) => item.dimension_id === dimension.id)?.value
          ?? dimension.base_value;
        return (
          <div key={dimension.id} className="grade-dim">
            <label className="field">
              <span>{dimension.key}</span>
              <select
                value={current}
                onChange={(event) => onSelect(dimension.id, Number(event.target.value))}
              >
                {dimension.allowed_values.map((value) => (
                  <option key={value} value={value}>
                    {value} {dimension.display_unit}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="objects-delete"
              title={`Eliminar dimensión ${dimension.key}`}
              aria-label={`Eliminar dimensión ${dimension.key}`}
              onClick={() => removeDimension(dimension.id)}
            >
              ×
            </button>
          </div>
        );
      })}
      {adding ? (
        <div className="grade-add">
          <label className="field">
            Clave
            <input type="text" value={key} onChange={(event) => setKey(event.target.value)} />
          </label>
          <label className="field">
            Valores (separados por coma)
            <input type="text" value={values} onChange={(event) => setValues(event.target.value)} />
          </label>
          <label className="field">
            Unidad
            <input type="text" value={unit} onChange={(event) => setUnit(event.target.value)} />
          </label>
          <button type="button" onClick={addDimension}>Crear dimensión</button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)}>+ Dimensión de gradación</button>
      )}
      {dimensions.length > 0 && literals.length > 0 && (
        <>
          <h3>Reglas por talla (mm/paso)</h3>
          <table className="measures-table grade-rules">
            <thead>
              <tr>
                <th>Medida</th>
                {dimensions.map((dimension) => (
                  <th key={dimension.id}>{dimension.key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {literals.map((literal) => (
                <tr key={literal.id}>
                  <td>{literal.key}</td>
                  {dimensions.map((dimension) => (
                    <td key={dimension.id}>
                      <NumberField
                        label={`Δ ${literal.key} por paso de ${dimension.key}`}
                        value={axisIncrement(literal.grade, dimension.id) ?? 0}
                        onCommit={(value) =>
                          commitRule(literal.key, literal.value, literal.grade, dimension, value === 0 ? null : value)
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
