import { useEffect, useRef, useState } from "react";

export interface MenuItem {
  label: string;
  onSelect?: () => void;
  checked?: boolean;
  disabled?: boolean;
  separator?: boolean;
  /** Shortcut hint rendered right-aligned, e.g. "Ctrl+Z". */
  shortcut?: string;
}

export interface Menu {
  label: string;
  items: MenuItem[];
}

interface MenuBarProps {
  menus: Menu[];
}

export function MenuBar({ menus }: MenuBarProps) {
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open === null) return;
    function onPointerDown(event: PointerEvent) {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setOpen(null);
      }
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <nav ref={barRef} className="menu-bar" aria-label="Barra de menú">
      {menus.map((menu) => (
        <div key={menu.label} className="menu">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open === menu.label}
            onClick={() => setOpen((current) => (current === menu.label ? null : menu.label))}
          >
            {menu.label}
          </button>
          {open === menu.label && (
            <ul className="menu-list" role="menu">
              {menu.items.map((item, index) =>
                item.separator ? (
                  <li key={index} className="menu-separator" role="separator" />
                ) : (
                  <li key={index} role="none">
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={item.checked ?? false}
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(null);
                        item.onSelect?.();
                      }}
                    >
                      <span className="menu-check" aria-hidden="true">
                        {item.checked ? "✓" : ""}
                      </span>
                      {item.label}
                      {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                    </button>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}
