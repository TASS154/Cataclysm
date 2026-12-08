import { useCallback, useEffect, useRef, useState } from "react";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 5;
const DRAG_THRESHOLD = 5;

/**
 * Câmera do mapa: enquadra sozinha, arrasta com mouse ou um dedo,
 * aproxima com a roda do mouse ou dois dedos.
 * `canPan` é false enquanto uma ferramenta usa o arraste (ex.: pintar névoa).
 */
export function useMapViewport(width, height, canPan) {
  const [container, setContainer] = useState(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [animated, setAnimated] = useState(false);
  const pointers = useRef(new Map());
  const draggedRef = useRef(false);
  const touchedRef = useRef(false); // o usuário já mexeu na câmera: não reenquadrar sozinho

  const fit = useCallback(() => {
    if (!container || !width || !height) return;
    const { clientWidth: w, clientHeight: h } = container;
    const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min(w / width, h / height)));
    setView({ k, x: (w - width * k) / 2, y: (h - height * k) / 2 });
    touchedRef.current = false;
  }, [container, width, height]);

  useEffect(() => {
    fit();
    if (!container) return;
    const observer = new ResizeObserver(() => !touchedRef.current && fit());
    observer.observe(container);
    return () => observer.disconnect();
  }, [container, fit]);

  /** Aproxima mantendo parado o ponto (px, py) do container. */
  const zoomAt = useCallback((factor, px, py) => {
    touchedRef.current = true;
    setView((v) => {
      const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.k * factor));
      const ratio = k / v.k;
      return { k, x: px - (px - v.x) * ratio, y: py - (py - v.y) * ratio };
    });
  }, []);

  useEffect(() => {
    if (!container) return;
    // Registrado à mão porque o onWheel do React é passivo e não impede a página de rolar.
    const onWheel = (e) => {
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      setAnimated(false);
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, [container, zoomAt]);

  const onPointerDown = (e) => {
    if (pointers.current.size === 0) draggedRef.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    setAnimated(false);
  };

  const onPointerMove = (e) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId).map(([, v]) => v);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (others.length) {
      const other = others[0];
      const before = Math.hypot(p.x - other.x, p.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const rect = container.getBoundingClientRect();
      draggedRef.current = true;
      if (before > 0) zoomAt(after / before, (e.clientX + other.x) / 2 - rect.left, (e.clientY + other.y) / 2 - rect.top);
      setView((v) => ({ ...v, x: v.x + dx / 2, y: v.y + dy / 2 }));
    } else if (canPan) {
      if (!draggedRef.current && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < DRAG_THRESHOLD) return;
      draggedRef.current = true;
      touchedRef.current = true;
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
    p.x = e.clientX;
    p.y = e.clientY;
  };

  const onPointerEnd = (e) => pointers.current.delete(e.pointerId);

  const withAnimation = (fn) => () => {
    setAnimated(true);
    fn();
  };
  const zoomCenter = (factor) => zoomAt(factor, container.clientWidth / 2, container.clientHeight / 2);

  return {
    setContainer,
    view,
    animated,
    /** true se o gesto que acabou foi um arraste; o clique que vem depois deve ser ignorado. */
    wasDragged: () => draggedRef.current,
    fit: withAnimation(fit),
    zoomIn: withAnimation(() => zoomCenter(1.35)),
    zoomOut: withAnimation(() => zoomCenter(1 / 1.35)),
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onPointerLeave: onPointerEnd,
    },
  };
}
