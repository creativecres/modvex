export interface ModelPoint { xMm: number; yMm: number; }
export interface SvgPoint { x: number; y: number; }

/** Converts right-handed model coordinates to the SVG display coordinate system. */
export function modelToSvg(point: ModelPoint, scale: number, origin: SvgPoint): SvgPoint {
  return { x: point.xMm * scale + origin.x, y: -point.yMm * scale + origin.y };
}

/** Inverts only the display Y axis, restoring model millimetres from SVG user space. */
export function svgToModel(point: SvgPoint, scale: number, origin: SvgPoint): ModelPoint {
  return { xMm: (point.x - origin.x) / scale, yMm: -(point.y - origin.y) / scale };
}
