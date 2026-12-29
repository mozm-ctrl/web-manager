import { useState, type PointerEvent as ReactPointerEvent } from "react";

/// Lets a dialog be moved like the 👁 window: press anywhere on its top strip (the
/// title row, edge to edge) and drag. The cursor stays the normal arrow. Returns props
/// for the dialog element.
export function useDrag() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const dialog = e.currentTarget;
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, button, a")) return;
    // The strip ends just below the title.
    const title = dialog.querySelector("h3");
    const stripBottom = title ? title.getBoundingClientRect().bottom + 6 : dialog.getBoundingClientRect().top + 44;
    if (e.clientY > stripBottom) return;
    e.preventDefault();
    const start = { x: e.clientX - offset.x, y: e.clientY - offset.y };
    dialog.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      // Keep at least part of the strip inside the window.
      const x = Math.max(-window.innerWidth / 2 + 60, Math.min(window.innerWidth / 2 - 60, ev.clientX - start.x));
      const y = Math.max(-window.innerHeight / 2 + 20, Math.min(window.innerHeight / 2 - 20, ev.clientY - start.y));
      setOffset({ x, y });
    };
    const up = () => {
      dialog.removeEventListener("pointermove", move);
      dialog.removeEventListener("pointerup", up);
      dialog.removeEventListener("pointercancel", up);
    };
    dialog.addEventListener("pointermove", move);
    dialog.addEventListener("pointerup", up);
    dialog.addEventListener("pointercancel", up);
  };
  return { style: { transform: `translate(${offset.x}px, ${offset.y}px)` }, onPointerDown };
}
