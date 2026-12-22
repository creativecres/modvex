import { describe, expect, it } from "vitest";
import { evaluateExpression, formulaOrNumber } from "./formula";
import { formulaValues, previewSample } from "./session";

const values = new Map<string, number>([
  ["waist", 700],
  ["#vertical_mark", 80],
  ["vertical_mark", 80],
  ["CurrentLength", 100],
]);

describe("evaluateExpression", () => {
  it("parses arithmetic, references and functions", () => {
    expect(evaluateExpression("waist/4", values)).toBe(175);
    expect(evaluateExpression("#vertical_mark", values)).toBe(80);
    expect(evaluateExpression("CurrentLength/2", values)).toBe(50);
    expect(evaluateExpression("waist/4 - 2*10 + (5)", values)).toBeCloseTo(160);
    expect(evaluateExpression("sqrt(144) + max(1, 3)", values)).toBe(15);
    expect(evaluateExpression("-waist/10", values)).toBe(-70);
  });
  it("rejects unknown names and bad syntax", () => {
    expect(evaluateExpression("nope/2", values)).toBeNull();
    expect(evaluateExpression("waist +", values)).toBeNull();
    expect(evaluateExpression("waist/0", values)).toBeNull();
  });
  it("formulaOrNumber falls back to plain numbers and commas", () => {
    expect(formulaOrNumber("42.5", values)).toBe(42.5);
    expect(formulaOrNumber("3,5", values)).toBe(3.5);
    expect(formulaOrNumber("waist/4", values)).toBe(175);
  });
});

describe("formulaValues", () => {
  it("exposes measurement keys, #increments and Line_ variables", () => {
    const doc = previewSample().document!;
    const map = formulaValues(doc);
    expect(map.get("waist")).toBe(700);
    expect(map.get("ease")).toBeGreaterThan(0);
    const keys = [...map.keys()];
    expect(keys.some((k) => k.startsWith("Line_") || k.startsWith("AngleLine_"))).toBe(true);
  });
});
