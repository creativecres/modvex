import { useState } from "react";
import { Icon, type IconName } from "./icons";

export const TOOLS = [
  { id: "select", label: "Seleccionar", icon: "select" },
  { id: "point", label: "Punto", icon: "point" },
  { id: "line", label: "Línea", icon: "line" },
  { id: "curve", label: "Curva", icon: "curve" },
  { id: "spline", label: "Spline", icon: "curve" },
  { id: "angle", label: "Distancia y ángulo", icon: "angle" },
  { id: "onLine", label: "Sobre línea", icon: "onLine" },
  { id: "midpoint", label: "Punto medio", icon: "midpoint" },
  { id: "intersection", label: "Intersección", icon: "intersection" },
  { id: "intersectXY", label: "Intersección XY", icon: "intersection" },
  { id: "perpendicular", label: "Perpendicular", icon: "perpendicular" },
  { id: "onSegment", label: "Sobre segmento", icon: "onSegment" },
  { id: "bisector", label: "Bisectriz", icon: "bisector" },
  { id: "symmetric", label: "Punto simétrico", icon: "symmetric" },
  { id: "triangle", label: "Triángulo", icon: "triangle" },
  { id: "shoulder", label: "Perpendicular a distancia", icon: "shoulder" },
  { id: "alongCurve", label: "Sobre curva", icon: "alongCurve" },
  { id: "curveIntersection", label: "Intersección de curvas", icon: "curveIntersection" },
  { id: "arc", label: "Arco", icon: "arc" },
  { id: "ellipse", label: "Elipse", icon: "ellipse" },
  { id: "dart", label: "Pinza", icon: "dart" },
  { id: "measure", label: "Medir", icon: "measure" },
  { id: "zoomArea", label: "Zoom área", icon: "zoomArea" },
  { id: "pan", label: "Mano", icon: "pan" },
  { id: "opMove", label: "Mover (copia)", icon: "opMove" },
  { id: "opRotate", label: "Rotar (copia)", icon: "opRotate" },
  { id: "opMirror", label: "Reflejar (copia)", icon: "opMirror" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

export type ToolId = (typeof TOOLS)[number]["id"];

/** Tool groups mirroring the Seamly2D toolbox pages. */
export const TOOL_GROUPS: { title: string; ids: ToolId[] }[] = [
  { title: "Selección", ids: ["select", "pan"] },
  { title: "Puntos", ids: ["point", "angle", "onLine", "midpoint", "intersection", "intersectXY", "perpendicular", "onSegment", "bisector", "symmetric", "triangle", "shoulder"] },
  { title: "Líneas", ids: ["line"] },
  { title: "Curvas", ids: ["curve", "spline", "alongCurve", "curveIntersection", "arc", "ellipse"] },
  { title: "Pinzas", ids: ["dart"] },
  { title: "Operaciones", ids: ["opMove", "opRotate", "opMirror"] },
  { title: "Utilidades", ids: ["measure", "zoomArea"] },
];

const TOOL_LABELS = new Map<string, string>(TOOLS.map((tool) => [tool.id, tool.label]));

interface ToolRailProps {
  active: ToolId;
  onChange: (tool: ToolId) => void;
}

function groupOf(tool: ToolId): string {
  return TOOL_GROUPS.find((group) => group.ids.includes(tool))?.title ?? TOOL_GROUPS[0].title;
}

export function ToolRail({ active, onChange }: ToolRailProps) {
  // Accordion like Seamly2D's QToolBox: one page open at a time.
  const [manual, setManual] = useState<string | null>(null);
  const open = manual !== null && TOOL_GROUPS.some((g) => g.title === manual)
    ? manual
    : groupOf(active);
  return (
    <nav className="tool-rail" aria-label="Herramientas">
      {TOOL_GROUPS.map((group) => {
        const expanded = group.title === open;
        return (
          <section key={group.title} className={`tool-group${expanded ? " open" : ""}`}>
            <button
              type="button"
              className="tool-group-title"
              aria-expanded={expanded}
              onClick={() => setManual(expanded ? "" : group.title)}
            >
              {group.title}
            </button>
            {expanded && (
              <div className="tool-group-items">
                {group.ids.map((id) => {
                  const tool = TOOLS.find((item) => item.id === id);
                  if (!tool) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="tool-item"
                      aria-pressed={active === id}
                      onClick={() => onChange(id)}
                    >
                      <Icon name={tool.icon} />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}

export function toolLabel(tool: ToolId): string {
  return TOOL_LABELS.get(tool) ?? tool;
}

const DRAFT_TOTAL: Partial<Record<ToolId, number>> = {
  line: 2,
  curve: 4,
  measure: 2,
  angle: 1,
  onLine: 2,
  midpoint: 2,
  intersection: 4,
  perpendicular: 3,
  onSegment: 2,
  alongCurve: 1,
  curveIntersection: 3,
  bisector: 3,
  symmetric: 2,
  triangle: 2,
  shoulder: 3,
  arc: 1,
  ellipse: 1,
  dart: 3,
};

/** Line and curve stay quiet until the first click. Construction tools report from zero. */
export function draftProgress(tool: ToolId, count: number): string | null {
  const total = DRAFT_TOTAL[tool];
  if (total === undefined) return null;
  const construction = tool === "angle" || tool === "onLine" || tool === "midpoint" || tool === "intersection"
    || tool === "perpendicular" || tool === "onSegment" || tool === "alongCurve" || tool === "curveIntersection"
    || tool === "bisector" || tool === "symmetric" || tool === "triangle" || tool === "shoulder" || tool === "arc"
    || tool === "ellipse" || tool === "dart";
  if (!construction && count === 0) return null;
  return `${toolLabel(tool)}: ${count} de ${total}.`;
}
