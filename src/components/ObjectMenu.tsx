import { useEffect, useRef } from "react";

export type ObjectKind = "point" | "segment" | "curve";

export type ObjectCommand = "properties" | "delete" | `group:${string}`;

interface GroupEntry {
  id: string;
  name: string;
  member: boolean;
}

interface ObjectMenuProps {
  kind: ObjectKind;
  groups: GroupEntry[];
  x: number;
  y: number;
  onCommand: (command: ObjectCommand) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<ObjectKind, string> = {
  point: "punto",
  segment: "línea",
  curve: "curva",
};

const PROP_LABEL: Record<ObjectKind, string> = {
  point: "Propiedades del punto…",
  segment: "Propiedades de la línea",
  curve: "Propiedades de la curva",
};

export function ObjectMenu({ kind, groups, x, y, onCommand, onClose }: ObjectMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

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
      <button type="button" role="menuitem" onClick={() => onCommand("properties")}>
        {PROP_LABEL[kind]}
      </button>
      {groups.map((group) => (
        <button
          key={group.id}
          type="button"
          role="menuitemcheckbox"
          aria-checked={group.member}
          onClick={() => onCommand(`group:${group.id}`)}
        >
          {group.member ? `Quitar de ${group.name}` : `Añadir a ${group.name}`}
        </button>
      ))}
      <button type="button" role="menuitem" onClick={() => onCommand("delete")}>
        Eliminar {KIND_LABEL[kind]}
      </button>
    </div>
  );
}
