import { describe, expect, it } from "vitest";
import { importMeasurementsXml, importValXml } from "./valimport";

const VIT = `<?xml version="1.0"?>
<vit>
  <version>0.4.0</version>
  <unit>cm</unit>
  <body-measurements>
    <m name="waist_circ" value="72"/>
    <m name="hip_circ" value="97"/>
    <m name="waist_to_hip_side" value="21"/>
  </body-measurements>
</vit>`;

// Real Seamly2D file shape (issue_256.val from the Seamly2D test suite).
const ISSUE_256 = `<?xml version='1.0' encoding='UTF-8'?>
<pattern>
    <version>0.2.2</version>
    <unit>cm</unit>
    <measurements>issue_256_correct.smis</measurements>
    <increments/>
    <draw name="Pattern piece 1">
        <calculation>
            <point type="single" x="1.34938" y="1.24354" id="1" name="A" mx="0.132292" my="0.264583"/>
            <point type="endLine" typeLine="hair" id="2" name="A1" basePoint="1" mx="0.175422" lineColor="black" angle="0" my="0.27896" length="height_scapula/10"/>
            <point type="endLine" typeLine="hair" id="3" name="A2" basePoint="1" mx="0.132292" lineColor="black" angle="269.719" my="0.264583" length="Line_A_A1"/>
            <line typeLine="hair" id="5" firstPoint="3" secondPoint="4" lineColor="black"/>
            <line typeLine="hair" id="6" firstPoint="2" secondPoint="4" lineColor="black"/>
            <point type="pointOfIntersection" id="4" name="A3" firstPoint="2" secondPoint="3" mx="0.132292" my="0.264583"/>
        </calculation>
        <modeling>
            <point type="modeling" id="7" idObject="1" mx="0.0264587" my="0.291041"/>
            <point type="modeling" id="8" idObject="2" mx="-1.85208" my="0.264583"/>
            <point type="modeling" id="9" idObject="4" mx="-2.03729" my="-1.71979"/>
            <point type="modeling" id="10" idObject="3" mx="0.47625" my="-1.95792"/>
            <point type="modeling" id="11" idObject="1" mx="0.0264587" my="0.291041"/>
        </modeling>
        <details>
            <detail closed="1" id="12" name="Detail" supplement="1" width="1" mx="0.185208" my="-0.079375">
                <node type="NodePoint" nodeType="Contour" idObject="7" mx="0" my="0"/>
                <node type="NodePoint" nodeType="Contour" idObject="8" mx="0" my="0"/>
                <node type="NodePoint" nodeType="Contour" idObject="9" mx="0" my="0"/>
                <node type="NodePoint" nodeType="Contour" idObject="10" mx="0" my="0"/>
                <node type="NodePoint" nodeType="Contour" idObject="11" mx="0" my="0"/>
            </detail>
        </details>
    </draw>
</pattern>`;

const FORMULA_VAL = `<?xml version="1.0"?>
<pattern>
  <version>0.7.0</version>
  <unit>cm</unit>
  <increments>
    <increment name="vertical_mark" formula="8"/>
    <increment name="offset" formula="1.5"/>
  </increments>
  <draw name="Bloque base">
    <calculation>
      <point type="single" x="0" y="0" id="1" name="A"/>
      <point type="endLine" id="2" name="A1" basePoint="1" length="waist_circ/4" angle="0"/>
      <point type="endLine" id="3" name="A2" basePoint="1" length="waist_to_hip_side" angle="270"/>
      <point type="pointOfIntersection" id="4" name="A3" firstPoint="2" secondPoint="3"/>
      <point type="alongLine" id="5" name="A4" firstPoint="1" secondPoint="2" length="CurrentLength/2"/>
      <point type="normal" id="6" name="A5" firstPoint="4" secondPoint="5" length="#offset*10"/>
      <line id="7" firstPoint="1" secondPoint="2"/>
    </calculation>
    <modeling/>
    <details/>
  </draw>
</pattern>`;

describe("importMeasurementsXml", () => {
  it("parses .vit measurements to millimetres", () => {
    const { values, unit } = importMeasurementsXml(VIT);
    expect(unit).toBe("cm");
    expect(values.get("waist_circ")).toBe(720);
    expect(values.get("hip_circ")).toBe(970);
    expect(values.get("waist_to_hip_side")).toBe(210);
  });
  it("rejects non-measurement files", () => {
    expect(() => importMeasurementsXml(ISSUE_256)).toThrow(/medidas Seamly/);
  });
});

describe("importValXml", () => {
  it("imports the real Seamly .val: points, lines and the piece", () => {
    const seed = new Map([["height_scapula", 400]]);
    const { document, warnings, stats } = importValXml(ISSUE_256, seed);
    expect(stats.points).toBe(4);
    expect(stats.pieces).toBe(1);
    const a = document.construction_points.find((p) => p.name === "A")!;
    expect(a.point.x).toBeCloseTo(13.4938, 3);
    expect(a.point.y).toBeCloseTo(-12.4354, 3);
    // A1 = A + 40mm at angle 0 (height_scapula/10 = 40)
    const a1 = document.construction_points.find((p) => p.name === "A1")!;
    expect(a1.point.x).toBeCloseTo(a.point.x + 40, 3);
    expect(a1.point.y).toBeCloseTo(a.point.y, 3);
    // A3 (pointOfIntersection) = (A1.x, A2.y)
    const a2 = document.construction_points.find((p) => p.name === "A2")!;
    const a3 = document.construction_points.find((p) => p.name === "A3")!;
    expect(a3.point.x).toBeCloseTo(a1.point.x, 6);
    expect(a3.point.y).toBeCloseTo(a2.point.y, 6);
    // detail → piece with seam = 1cm → 10mm
    const piece = document.pieces[0]!;
    expect(piece.name).toBe("Detail");
    expect(piece.seam_mm).toBeCloseTo(10, 3);
    expect(warnings).toEqual([]);
  });

  it("evaluates measurement, increment, Line_ and CurrentLength formulas", () => {
    const seed = new Map([
      ["waist_circ", 720],
      ["waist_to_hip_side", 210],
    ]);
    const { document } = importValXml(FORMULA_VAL, seed);
    const byName = (n: string) => document.construction_points.find((p) => p.name === n)!.point;
    expect(byName("A1").x).toBeCloseTo(180, 3); // waist_circ/4 = 180mm
    expect(byName("A2").y).toBeCloseTo(-210, 3); // angle 270 → down
    expect(byName("A3").x).toBeCloseTo(180, 3);
    expect(byName("A3").y).toBeCloseTo(-210, 3);
    expect(byName("A4").x).toBeCloseTo(90, 3); // CurrentLength/2 of line A-A1
    // A5 = A3 + 150mm along the +90° normal of line A3→A4:
    // #offset is 1.5cm (file units) → length "#offset*10" = 15cm = 150mm.
    const lineAng = Math.atan2(0 - -210, 90 - 180);
    const normAng = lineAng + Math.PI / 2;
    expect(byName("A5").x).toBeCloseTo(180 + 150 * Math.cos(normAng), 3);
    expect(byName("A5").y).toBeCloseTo(-210 + 150 * Math.sin(normAng), 3);
    expect(document.increments!.map((i) => i.key)).toContain("vertical_mark");
    expect(document.segments.length).toBe(1);
  });

  it("warns and skips unresolvable points instead of failing", () => {
    const { warnings, stats } = importValXml(FORMULA_VAL); // no measurements
    expect(stats.points).toBeGreaterThan(0);
    expect(warnings.some((w) => w.includes("A1"))).toBe(true);
  });
});

const OPS_VAL = `<?xml version="1.0"?>
<pattern><version>0.7.0</version><unit>cm</unit>
  <draw name="Ops"><calculation>
    <point type="single" x="0" y="0" id="1" name="A"/>
    <point type="single" x="10" y="0" id="2" name="B"/>
    <line id="3" firstPoint="1" secondPoint="2"/>
    <operation type="moving" id="10" suffix="_copy" angle="270" length="5">
      <source><item idObject="1"/><item idObject="2"/><item idObject="3"/></source>
      <destination><item idObject="11"/><item idObject="12"/><item idObject="13"/></destination>
    </operation>
    <operation type="rotation" id="20" suffix="r" center="1" angle="90">
      <source><item idObject="2"/></source>
      <destination><item idObject="21"/></destination>
    </operation>
    <operation type="flippingByAxis" id="30" suffix="m" center="1" axisType="verticalAxis">
      <source><item idObject="2"/></source>
      <destination><item idObject="31"/></destination>
    </operation>
  </calculation><modeling/><details/></draw>
</pattern>`;

const DART_VAL = `<?xml version="1.0"?>
<pattern><version>0.7.0</version><unit>cm</unit>
  <draw name="Dart"><calculation>
    <point type="single" x="0" y="0" id="1" name="BL1"/>
    <point type="single" x="20" y="0" id="2" name="BL2"/>
    <point type="single" x="8" y="0" id="3" name="D1"/>
    <point type="single" x="10" y="8" id="4" name="D2"/>
    <point type="single" x="12" y="0" id="5" name="D3"/>
    <point type="trueDarts" id="6" baseLineP1="1" baseLineP2="2" dartP1="3" dartP2="4" dartP3="5" name1="D1c" name2="D2c"/>
  </calculation><modeling/><details/></draw>
</pattern>`;

describe("valimport operations", () => {
  it("moves/rotates/mirrors source objects into clones", () => {
    const { document, warnings } = importValXml(OPS_VAL);
    expect(warnings).toEqual([]);
    const byName = (n: string) => document.construction_points.find((p) => p.name === n)!.point;
    // moving: A_copy = A + 50mm at 270° (down)
    expect(byName("A_copy").x).toBeCloseTo(0, 3);
    expect(byName("A_copy").y).toBeCloseTo(-50, 3);
    expect(byName("B_copy").x).toBeCloseTo(100, 3);
    // the moved segment joins the cloned points
    const segA = document.segments.find(
      (s) => s.piece_id === ""
        && document.construction_points.find((p) => p.id === s.start_id)?.name === "A_copy",
    );
    expect(segA).toBeTruthy();
    // rotation: Br = B rotated 90° CCW about A (100,0 → 0,100)
    expect(byName("Br").x).toBeCloseTo(0, 3);
    expect(byName("Br").y).toBeCloseTo(100, 3);
    // mirror across vertical axis through A(0,0): Bm = (-100, 0)
    expect(byName("Bm").x).toBeCloseTo(-100, 3);
  });

  it("imports trueDarts creating both dart points", () => {
    const { document, warnings } = importValXml(DART_VAL);
    expect(warnings).toEqual([]);
    const d1c = document.construction_points.find((p) => p.name === "D1c");
    const d2c = document.construction_points.find((p) => p.name === "D2c");
    expect(d1c).toBeTruthy();
    expect(d2c).toBeTruthy();
    // dart legs to the apex
    const apex = document.construction_points.find((p) => p.name === "D2")!;
    const legs = document.segments.filter((s) => s.end_id === apex.id || s.start_id === apex.id);
    expect(legs.length).toBe(2);
  });
});
