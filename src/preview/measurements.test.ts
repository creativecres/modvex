import { describe, expect, it } from "vitest";
import { SAMPLE_IDS } from "./ids";
import { measurementTableRows } from "./measurements";
import { previewSample } from "./session";

describe("measurementTableRows", () => {
  it("lists the sample waist literal and the ease formula", () => {
    const sample = previewSample();
    expect(measurementTableRows(sample.document!, sample.evaluated_measurements)).toEqual([
      {
        id: SAMPLE_IDS.waist,
        key: "waist",
        expression: null,
        magnitude: 700,
        kind: "waist",
      },
      {
        id: SAMPLE_IDS.ease,
        key: "ease",
        expression: "measurement.waist / 4 + cm(2)",
        magnitude: 195,
        kind: "formula",
      },
    ]);
  });
});
