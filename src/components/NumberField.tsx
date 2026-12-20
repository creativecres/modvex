import { useEffect, useRef, useState } from "react";

export function NumberField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  const format = (n: number) => String(Math.abs(n) < 1e-9 ? 0 : Math.round(n * 1000) / 1000);
  const [text, setText] = useState(() => format(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(format(value));
  }, [value]);
  return (
    <label className="field">
      {label}
      <input
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={label}
        value={text}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          setText(String(value));
        }}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next.trim() === "" || next === "-" || next === "." || next === "-.") return;
          const number = Number(next);
          if (Number.isFinite(number)) onCommit(number);
        }}
      />
    </label>
  );
}
