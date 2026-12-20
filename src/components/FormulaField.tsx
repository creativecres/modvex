import { useEffect, useRef, useState } from "react";

/**
 * Text field that accepts a number or a formula (`waist/4`, `#vertical_mark`,
 * `CurrentLength/2`). Commits on Enter or blur via the `evaluate` callback;
 * expressions that fail to resolve are flagged and not committed.
 */
export function FormulaField({
  label,
  value,
  onCommit,
  evaluate,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  evaluate: (expression: string) => number | null;
}) {
  const format = (n: number) => String(Math.abs(n) < 1e-9 ? 0 : Math.round(n * 1000) / 1000);
  const [text, setText] = useState(() => format(value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) {
      setText(format(value));
      setInvalid(false);
    }
  }, [value]);
  const commit = (raw: string) => {
    if (raw.trim() === "") return;
    const result = evaluate(raw);
    if (result === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onCommit(result);
  };
  return (
    <label className={`field formula${invalid ? " invalid" : ""}`}>
      {label}
      <input
        type="text"
        aria-label={label}
        value={text}
        title={invalid ? "Fórmula no reconocida" : "Número o fórmula: waist/4, #var, CurrentLength/2"}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          commit(text);
          setText(format(value));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(text);
        }}
        onChange={(event) => {
          setText(event.target.value);
          setInvalid(false);
        }}
      />
    </label>
  );
}
