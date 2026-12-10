import { useCallback, useRef, useState } from "react";

interface DragState {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  offset: number;
  velocity: number;
  active: boolean;
}

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Drag-to-dismiss behaviour for the mobile table-of-contents sheet. */
export function useSheetDrag(
  sheetRef: React.RefObject<HTMLDivElement | null>,
  onDismiss: () => void,
) {
  const dragRef = useRef<DragState | null>(null);
  const animationRef = useRef<Animation | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const cancelAnimation = useCallback(() => {
    animationRef.current?.cancel();
    animationRef.current = null;
  }, []);

  const reset = () => {
    cancelAnimation();
    dragRef.current = null;
    setDragging(false);
    setDragOffset(0);
  };

  const playOpening = () => {
    cancelAnimation();
    setDragOffset(0);

    const sheet = sheetRef.current;
    if (sheet && !prefersReducedMotion()) {
      animationRef.current = sheet.animate(
        [{ transform: "translateY(100%)" }, { transform: "translateY(0px)" }],
        { duration: 220, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
      );
      animationRef.current.onfinish = () => {
        animationRef.current = null;
      };
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;

    cancelAnimation();

    const now = performance.now();
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: now,
      offset: 0,
      velocity: 0,
      active: true,
    };
    setDragging(true);
    setDragOffset(0);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events cannot capture a pointer; the gesture still works.
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active || event.pointerId !== drag.pointerId) return;

    const now = performance.now();
    const elapsed = now - drag.lastTime;
    if (elapsed > 0) {
      const instantVelocity = (event.clientY - drag.lastY) / elapsed;
      drag.velocity = drag.velocity * 0.7 + instantVelocity * 0.3;
    }
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const offset = Math.max(0, event.clientY - drag.startY);
    drag.offset = offset;
    setDragOffset(offset);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>, canceled = false) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;
    drag.active = false;

    try {
      if (event.currentTarget.hasPointerCapture(drag.pointerId)) {
        event.currentTarget.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Ignore capture failures.
    }

    setDragging(false);

    const sheet = sheetRef.current;
    if (!sheet || canceled) {
      setDragOffset(0);
      return;
    }

    const height = sheet.getBoundingClientRect().height;
    const shouldDismiss =
      drag.offset > Math.min(height * 0.3, 160) || (drag.offset > 24 && drag.velocity > 0.55);

    cancelAnimation();
    animationRef.current = sheet.animate(
      shouldDismiss
        ? [{ transform: `translateY(${drag.offset}px)` }, { transform: "translateY(100%)" }]
        : [{ transform: `translateY(${drag.offset}px)` }, { transform: "translateY(0px)" }],
      {
        duration: prefersReducedMotion() ? 0 : shouldDismiss ? 180 : 200,
        easing: shouldDismiss ? "ease-in" : "ease-out",
      },
    );
    animationRef.current.onfinish = () => {
      animationRef.current = null;
      if (shouldDismiss) onDismiss();
      else setDragOffset(0);
    };
  };

  return {
    dragging,
    dragOffset,
    reset,
    playOpening,
    cancelAnimation,
    onPointerDown,
    onPointerMove,
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => finishDrag(event),
    onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => finishDrag(event, true),
  };
}
