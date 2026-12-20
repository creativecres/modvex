import type { ReactNode } from "react";

export type IconName =
  | "select" | "pan" | "point" | "line" | "curve" | "angle" | "onLine" | "midpoint"
  | "intersection" | "perpendicular" | "onSegment" | "bisector" | "symmetric"
  | "triangle" | "shoulder" | "alongCurve" | "curveIntersection" | "arc" | "ellipse"
  | "dart" | "measure"
  | "zoomArea" | "opMove" | "opRotate" | "opMirror"
  | "fileNew" | "fileOpen" | "fileSave" | "undo" | "redo"
  | "zoomIn" | "zoomOut" | "zoomFit" | "zoomPrev" | "zoomSelect" | "add" | "rename"
  | "eye" | "eyeOff" | "lock" | "unlock";

const SW = 1.5;

const PATHS: Record<IconName, ReactNode> = {
  select: <path d="M4 2.2 12.4 8l-3.9.9L6 13 4 2.2Z" fill="currentColor" stroke="none" />,
  pan: (
    <path
      d="M9.4 8.2V3.4a1.1 1.1 0 0 0-2.2 0v4.4M7.2 7.4V2.6a1.1 1.1 0 0 0-2.2 0v5.6M5 8.6V4.8a1.1 1.1 0 0 0-2.2 0v4.6c0 3 2 5 4.4 5 2.7 0 4-1.6 4.4-3l1.7-3a1.15 1.15 0 0 0-2-1.1l-1.9 2"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round"
    />
  ),
  point: (
    <>
      <path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" />
    </>
  ),
  line: (
    <>
      <path d="M3.5 12.5 12.5 3.5" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="3.5" cy="12.5" r="1.3" fill="currentColor" />
      <circle cx="12.5" cy="3.5" r="1.3" fill="currentColor" />
    </>
  ),
  curve: <path d="M2.5 13.5C7 12.5 4 4 8 4s2.5 8 5.5-1" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />,
  angle: (
    <>
      <path d="M2.5 13h11M2.5 13 11 4.5" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <path d="M7 13a4.5 4.5 0 0 0-1.7-3.5" fill="none" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  onLine: (
    <>
      <path d="M2 13 14 3" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="8" cy="8" r="2" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  midpoint: (
    <>
      <path d="M2 11 14 5" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
      <circle cx="2" cy="11" r="1.2" fill="currentColor" />
      <circle cx="14" cy="5" r="1.2" fill="currentColor" />
    </>
  ),
  intersection: (
    <>
      <path d="M2 13 13 3M3 3l10 10" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="7.6" cy="8.4" r="2" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  perpendicular: (
    <>
      <path d="M2 13.5h12M8 3v10.5M8 10.5h3v3" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  onSegment: (
    <>
      <path d="M3 12.5 13 4.5" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeDasharray="2.5 2" />
      <path d="M5.7 10.2l4.6-3.6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="8" cy="8.4" r="1.7" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  bisector: (
    <>
      <path d="M2.5 13h11M2.5 13 12 4" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <path d="M2.5 13 9.5 8.2" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeDasharray="2 1.6" />
    </>
  ),
  symmetric: (
    <>
      <path d="M8 1.5v13" stroke="currentColor" strokeWidth="1" strokeDasharray="2 1.8" />
      <circle cx="4" cy="8" r="2" fill="currentColor" />
      <circle cx="12" cy="8" r="2" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  triangle: (
    <>
      <path d="M8 2.5 14 13H2Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />
      <circle cx="8" cy="2.5" r="1.4" fill="currentColor" />
    </>
  ),
  shoulder: (
    <>
      <path d="M3 13.5h10M6.5 13.5V6" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="6.5" cy="3.5" r="1.6" fill="currentColor" />
      <path d="M6.5 6h3" stroke="currentColor" strokeWidth="1" strokeDasharray="1.6 1.4" />
    </>
  ),
  alongCurve: (
    <>
      <path d="M2 13.5C6 13 4.5 4.5 8 4.5s4 5 6-2" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="8" cy="6.4" r="2" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  curveIntersection: (
    <>
      <path d="M2 13.5C6 13 4.5 5 8 5M14 13.5C10 13 11.5 5 8 5" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <circle cx="8" cy="5" r="1.8" fill="white" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  arc: <path d="M3 13.5A8 8 0 0 1 13.5 3" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />,
  ellipse: (
    <ellipse
      cx="8" cy="8" rx="6" ry="4" transform="rotate(-25 8 8)"
      fill="none" stroke="currentColor" strokeWidth={SW}
    />
  ),
  dart: (
    <>
      <path d="M2.5 3.5h11" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <path d="M4 3.5 8 12.5 12 3.5M8 12.5V3.5" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />
      <circle cx="8" cy="12.5" r="1.3" fill="currentColor" />
    </>
  ),
  measure: (
    <>
      <rect x="1.8" y="6.5" width="12.4" height="4" rx="0.6" transform="rotate(-18 8 8.5)" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M5.2 7.6l.6 1.8M8 6.7l.6 1.8M10.8 5.8l.6 1.8" stroke="currentColor" strokeWidth="1" />
    </>
  ),
  zoomArea: (
    <>
      <rect x="2" y="2" width="8" height="8" fill="none" stroke="currentColor" strokeWidth={SW} strokeDasharray="2 1.6" />
      <circle cx="10.5" cy="10.5" r="3" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M12.8 12.8 15 15" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  opMove: (
    <path
      d="M8 1.5v13M8 1.5 6 3.5M8 1.5l2 2M8 14.5 6 12.5M8 14.5l2-2M1.5 8h13M1.5 8 3.5 6M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round"
    />
  ),
  opRotate: (
    <path
      d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 1.8v3.4h-3.4"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round"
    />
  ),
  opMirror: (
    <>
      <path d="M8 1.5v13" stroke="currentColor" strokeWidth="1" strokeDasharray="2 1.8" />
      <path d="M2.5 12.5 6.5 3.5v9Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />
      <path d="M13.5 12.5 9.5 3.5v9Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" strokeDasharray="2 1.4" />
    </>
  ),
  fileNew: (
    <>
      <path d="M3.5 1.5h6l3 3v10h-9Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />
      <path d="M9.5 1.5v3h3M8 7.5v4M6 9.5h4" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  fileOpen: (
    <path
      d="M1.8 4.5a1 1 0 0 1 1-1h3l1.6 1.7h5.8a1 1 0 0 1 1 1.2l-1.3 5.4a1 1 0 0 1-1 .8H2.4a1 1 0 0 1-1-1.1Z"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round"
    />
  ),
  fileSave: (
    <>
      <path d="M2.5 2.5v11h11v-8l-3-3Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />
      <path d="M5 2.5V6h5V2.5M5 10.5h6" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  undo: <path d="M6.5 3.5 3 7l3.5 3.5M3 7h6.5a3.5 3.5 0 0 1 0 7H8" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />,
  redo: <path d="M9.5 3.5 13 7l-3.5 3.5M13 7H6.5a3.5 3.5 0 0 0 0 7H8" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />,
  zoomIn: (
    <>
      <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M10.2 10.2 14 14M7 5v4M5 7h4" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M10.2 10.2 14 14M5 7h4" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  zoomFit: (
    <path
      d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round"
    />
  ),
  zoomPrev: (
    <path
      d="M2.5 8a5.5 5.5 0 1 0 .9-3.3M2.5 1.8v3.4h3.4"
      fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round"
    />
  ),
  zoomSelect: (
    <>
      <path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="1.8" fill="currentColor" />
    </>
  ),
  add: <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  rename: <path d="M9.8 2.7 13.3 6.2 5.4 14.1l-4 .7.7-4Z" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="round" />,
  eye: (
    <>
      <path d="M1.5 8s2.4-4.3 6.5-4.3S14.5 8 14.5 8 12.1 12.3 8 12.3 1.5 8 1.5 8Z" fill="none" stroke="currentColor" strokeWidth={SW} />
      <circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 2.5 13 13.5" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
      <path d="M6.5 4.4A7.3 7.3 0 0 1 14.5 8c-.5.9-1.5 2-2.9 2.8M4.6 6.1A7.6 7.6 0 0 0 1.5 8s2.4 4.3 6.5 4.3c1 0 1.9-.3 2.7-.7" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
  lock: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth={SW} />
    </>
  ),
  unlock: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1" fill="none" stroke="currentColor" strokeWidth={SW} />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.6" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" />
    </>
  ),
};

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
