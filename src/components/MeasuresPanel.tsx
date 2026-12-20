import { useEffect, useRef, useState } from "react";
import type { Increment } from "../api";
import type { MeasurementTableRow } from "../preview/measurements";
import { formatMagnitude } from "./Inspector";
import { NumberField } from "./NumberField";

interface MeasuresPanelProps {
  rows: MeasurementTableRow[];
  increments: Increment[];
  editable: boolean;
  onWaist: (value: number) => void;
  onLiteral: (key: string, value: number) => void;
  onAdd: (name: string, valueMm: number) => void;
  onFormula: (key: string, expression: string) => void;
  onDelete: (key: string) => void;
  onUpsertIncrement: (increment: Increment) => void;
  onDeleteIncrement: (id: string) => void;
  onError: (message: string) => void;
}

function magnitudeText(magnitude: number | null): string {
  if (typeof magnitude !== "number") return "—";
  return `${formatMagnitude(magnitude)} mm`;
}

/** Text input that commits on Enter or blur and resets to the prop value on blur. */
function TextCommit({
  label,
  value,
  listId,
  onCommit,
}: {
  label: string;
  value: string;
  listId?: string;
  onCommit: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  const commit = () => {
    const trimmed = text.trim();
    if (trimmed !== "" && trimmed !== value) onCommit(trimmed);
    else setText(value);
  };
  return (
    <label className="field">
      {label}
      <input
        type="text"
        aria-label={label}
        list={listId}
        value={text}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onChange={(event) => setText(event.target.value)}
      />
    </label>
  );
}

function parseDefinition(raw: string): Increment["source"] | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const number = Number(trimmed);
  if (Number.isFinite(number)) return { kind: "literal", value: number };
  return { kind: "formula", expression: trimmed };
}

function definitionText(increment: Increment): string {
  return increment.source.kind === "literal"
    ? formatMagnitude(increment.source.value)
    : increment.source.expression;
}

function IncrementRow({
  increment,
  onUpsert,
  onDelete,
}: {
  increment: Increment;
  onUpsert: (increment: Increment) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <tr>
      <td>{increment.key}</td>
      <td>
        <TextCommit
          label={`Definición de ${increment.key}`}
          value={definitionText(increment)}
          onCommit={(raw) => {
            const source = parseDefinition(raw);
            if (source) onUpsert({ ...increment, source });
          }}
        />
      </td>
      <td>
        <button
          type="button"
          aria-label={`Eliminar incremento ${increment.key}`}
          onClick={() => onDelete(increment.id)}
        >
          ×
        </button>
      </td>
    </tr>
  );
}

export function MeasuresPanel({
  rows,
  increments,
  editable,
  onWaist,
  onLiteral,
  onAdd,
  onFormula,
  onDelete,
  onUpsertIncrement,
  onDeleteIncrement,
  onError,
}: MeasuresPanelProps) {
  const [draftName, setDraftName] = useState("");
  const [draftValue, setDraftValue] = useState("");
  const [incName, setIncName] = useState("");
  const [incDef, setIncDef] = useState("");
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const visibleRows = needle === ""
    ? rows
    : rows.filter((row) => row.key.toLowerCase().includes(needle));
  const formulaSuggestions = [
    ...rows.map((row) => `measurement.${row.key}`),
    ...increments.map((increment) => `increment.${increment.key}`),
  ];
  return (
    <section>
      <h2>Medidas</h2>
      <datalist id="measure-formula-symbols">
        {formulaSuggestions.map((symbol) => (
          <option key={symbol} value={symbol} />
        ))}
      </datalist>
      <label className="field measure-filter">
        Filtrar
        <input
          type="search"
          aria-label="Filtrar medidas"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </label>
      <table className="measures-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Fórmula</th>
            <th>Valor (mm)</th>
            {editable && <th aria-label="Acciones" />}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row) => (
            <tr key={row.id}>
              <td>{row.key}</td>
              <td>
                {editable && row.expression !== null ? (
                  <TextCommit
                    label={`Fórmula de ${row.key}`}
                    value={row.expression}
                    listId="measure-formula-symbols"
                    onCommit={(expression) => onFormula(row.key, expression)}
                  />
                ) : (
                  row.expression ?? "—"
                )}
              </td>
              <td>
                {editable && row.kind === "waist" && row.magnitude !== null ? (
                  <NumberField label="Cintura (mm)" value={row.magnitude} onCommit={onWaist} />
                ) : editable && row.kind === "literal" && row.magnitude !== null ? (
                  <NumberField
                    label="Valor (mm)"
                    value={row.magnitude}
                    onCommit={(value) => onLiteral(row.key, value)}
                  />
                ) : (
                  magnitudeText(row.magnitude)
                )}
              </td>
              {editable && (
                <td>
                  <button
                    type="button"
                    aria-label={`Eliminar medida ${row.key}`}
                    onClick={() => onDelete(row.key)}
                  >
                    ×
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {editable && (
        <form
          className="measure-add"
          onSubmit={(event) => {
            event.preventDefault();
            const name = draftName.trim();
            const raw = draftValue.trim();
            const value = Number(raw);
            if (name === "" || raw === "" || !Number.isFinite(value)) {
              onError(name === "" ? "La medida necesita un nombre." : "El valor numérico no es finito.");
              return;
            }
            try {
              onAdd(name, value);
              setDraftName("");
              setDraftValue("");
            } catch (error) {
              onError(error instanceof Error ? error.message : "Command failed.");
            }
          }}
        >
          <label className="field">
            Nombre
            <input
              type="text"
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
            />
          </label>
          <label className="field">
            Valor (mm)
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={draftValue}
              onChange={(event) => setDraftValue(event.target.value)}
            />
          </label>
          <button type="submit">Añadir medida</button>
        </form>
      )}
      {editable && (
        <section className="increments">
          <h3>Incrementos</h3>
          <table className="measures-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Definición</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {increments.map((increment) => (
                <IncrementRow
                  key={increment.id}
                  increment={increment}
                  onUpsert={onUpsertIncrement}
                  onDelete={onDeleteIncrement}
                />
              ))}
              {increments.length === 0 && (
                <tr>
                  <td colSpan={3}>Sin incrementos.</td>
                </tr>
              )}
            </tbody>
          </table>
          <form
            className="measure-add"
            onSubmit={(event) => {
              event.preventDefault();
              const name = incName.trim();
              const source = parseDefinition(incDef);
              if (name === "" || !source) {
                onError("El incremento necesita un nombre y una definición.");
                return;
              }
              onUpsertIncrement({
                id: crypto.randomUUID(),
                key: name,
                dimension: { length: 1, angle: 0 },
                source,
              });
              setIncName("");
              setIncDef("");
            }}
          >
            <label className="field">
              Nombre
              <input
                type="text"
                value={incName}
                onChange={(event) => setIncName(event.target.value)}
              />
            </label>
            <label className="field">
              Valor o fórmula
              <input
                type="text"
                value={incDef}
                onChange={(event) => setIncDef(event.target.value)}
              />
            </label>
            <button type="submit">Añadir incremento</button>
          </form>
        </section>
      )}
    </section>
  );
}
