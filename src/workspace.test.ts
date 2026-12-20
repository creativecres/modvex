import { describe, expect, it } from "vitest";
import { switchMode } from "./workspace";

describe("switchMode", () => {
  it("keeps the same document from draw through piece to layout", () => {
    const document = { name: "Corpiño de ejemplo MODVEX" };
    const piece = switchMode({ mode: "draw", document }, "piece");
    const layout = switchMode(piece, "layout");
    expect(piece.mode).toBe("piece");
    expect(piece.document).toBe(document);
    expect(layout.mode).toBe("layout");
    expect(layout.document).toBe(document);
  });
});
