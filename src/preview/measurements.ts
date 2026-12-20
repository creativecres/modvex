import type { EvaluatedMeasurement, PatternDocument } from "../api";

export interface MeasurementTableRow {
  id: string;
  key: string;
  expression: string | null;
  magnitude: number | null;
  kind: "waist" | "literal" | "formula";
}

export function measurementTableRows(
  document: PatternDocument,
  evaluated: readonly Pick<EvaluatedMeasurement, "key" | "magnitude">[],
): MeasurementTableRow[] {
  const magnitudes = new Map(evaluated.map((item) => [item.key, item.magnitude]));
  return document.measurements.map((measurement) => {
    const expression = measurement.source.kind === "formula" ? measurement.source.expression : null;
    const kind = measurement.source.kind === "formula"
      ? "formula"
      : measurement.key === "waist"
        ? "waist"
        : "literal";
    return {
      id: measurement.id,
      key: measurement.key,
      expression,
      magnitude: magnitudes.has(measurement.key) ? magnitudes.get(measurement.key)! : null,
      kind,
    };
  });
}
