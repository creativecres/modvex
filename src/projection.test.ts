import { describe, expect, it } from "vitest";
import { modelToSvg, svgToModel } from "./projection";

describe("modelToSvg", () => {
  it("inverts only the display Y axis", () => {
    expect(modelToSvg({ xMm: 10, yMm: 5 }, 2, { x: 1, y: 20 })).toEqual({ x: 21, y: 10 });
  });

  it("round-trips through svgToModel", () => {
    const model = { xMm: 10, yMm: 5 };
    const scale = 2;
    const origin = { x: 1, y: 20 };
    expect(svgToModel(modelToSvg(model, scale, origin), scale, origin)).toEqual(model);
  });
});
