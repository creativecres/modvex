import { useEffect, useRef } from "react";
import type { Piece } from "../api";

export type PieceCommand =
  | "properties"
  | "lock"
  | "layout"
  | "flip"
  | "raise"
  | "lower"
  | "stitch"
  | "seam"
  | "grainline"
  | "pattern-label"
  | "piece-label"
  | "rename"
  | "delete";

interface PieceMenuProps {
  piece: Piece;
  x: number;
  y: number;
  onCommand: (command: PieceCommand) => void;
  onClose: () => void;
}

export function PieceMenu({ piece, x, y, onCommand, onClose }: PieceMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const locked = piece.locked === true;
  const inLayout = piece.include_in_layout !== false;
  const forbidFlip = piece.forbid_flip === true;
  const showStitch = piece.show_stitch !== false;
  const showSeam = piece.show_seam !== false;
  const showGrainline = piece.show_grainline !== false;
  const showPatternLabel = piece.show_pattern_label !== false;
  const showPieceLabel = piece.show_piece_label !== false;
  const items: { command: PieceCommand; label: string; checked?: boolean }[] = [
    { command: "properties", label: "Propiedades" },
    { command: "lock", label: locked ? "Desbloquear" : "Bloquear" },
    { command: "layout", label: "Incluir en el tendido", checked: inLayout },
    { command: "flip", label: "Prohibir volteo", checked: forbidFlip },
    { command: "raise", label: "Subir" },
    { command: "lower", label: "Bajar" },
    { command: "stitch", label: showStitch ? "Ocultar línea de costura" : "Mostrar línea de costura" },
    { command: "seam", label: showSeam ? "Ocultar margen" : "Mostrar margen" },
    { command: "grainline", label: showGrainline ? "Ocultar hilo" : "Mostrar hilo" },
    {
      command: "pattern-label",
      label: showPatternLabel ? "Ocultar etiqueta del patrón" : "Mostrar etiqueta del patrón",
    },
    {
      command: "piece-label",
      label: showPieceLabel ? "Ocultar etiqueta de la pieza" : "Mostrar etiqueta de la pieza",
    },
    { command: "rename", label: "Renombrar" },
    { command: "delete", label: "Eliminar pieza" },
  ];

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || !menuRef.current?.contains(target)) onClose();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [onClose]);

  return (
    <div ref={menuRef} className="piece-menu" role="menu" style={{ left: x, top: y }}>
      {items.map((item) => (
        <button
          key={item.command}
          type="button"
          role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
          aria-checked={item.checked === undefined ? undefined : item.checked}
          onClick={() => onCommand(item.command)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
