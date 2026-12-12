"use client";

import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import {
  createStretchFlight,
  sampleStretchFlight,
  type StretchFlight,
} from "@/components/motion/stretch-flight";

type State = {
  placed: boolean;
  visible: boolean;
  target: number;
  left: number;
  right: number;
  flight: StretchFlight | null;
  raf: number;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The nav's active pill, moved by the phase picker's own flight
 * (`stretch-flight.ts`): one opaque pill whose leading edge leaves first and
 * whose trailing edge closes after, never fading while it travels. It is only
 * ever a clip on a run-wide layer, so a frame paints and nothing lays out.
 *
 * It places without travel on first show (first load, or a route that gains an
 * item after none had one) and fades only when it leaves.
 */
export function StretchCapsule({
  items,
  target,
  visible,
}: {
  items: RefObject<(HTMLElement | null)[]>;
  target: number;
  visible: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const stRef = useRef<State>({
    placed: false,
    visible: false,
    target: -1,
    left: 0,
    right: 0,
    flight: null,
    raf: 0,
  });

  useEffect(() => {
    const el = ref.current;

    if (!el) return;

    const st = stRef.current;
    const stop = () => {
      if (st.raf) window.cancelAnimationFrame(st.raf);
      st.raf = 0;
    };
    const draw = () => {
      const left = Math.min(st.left, st.right);
      const right = left + Math.max(2, Math.abs(st.right - st.left));

      el.style.clipPath = `inset(0 calc(100% - ${right}px) 0 ${left}px round var(--radius-md, 6px))`;
    };
    const box = () => {
      const node = items.current[target];

      // A hidden item (zero box) is never a destination.
      return node && node.offsetWidth > 0
        ? { left: node.offsetLeft, right: node.offsetLeft + node.offsetWidth }
        : null;
    };
    const snap = (b: { left: number; right: number }) => {
      stop();
      st.flight = null;
      st.left = b.left;
      st.right = b.right;
      draw();
    };

    if (!visible) {
      // Leave where it is; the layer fades out on its own.
      stop();
      st.visible = false;
      el.removeAttribute("data-visible");

      return;
    }

    const b = box();

    if (!b) return;

    if (!st.visible || !st.placed || prefersReducedMotion()) {
      snap(b);
      st.placed = true;
      st.visible = true;
      st.target = target;

      // Reduced motion hides the layer, so the item has to keep its own fill;
      // `data-visible` is what hands that fill over to the capsule.
      if (prefersReducedMotion()) el.removeAttribute("data-visible");
      else el.setAttribute("data-visible", "");

      return;
    }

    if (st.target === target) {
      // Same destination (a re-render): keep the flight going.
      return;
    }

    st.target = target;
    st.flight = createStretchFlight(st.left, st.right, b.left, b.right);
    stop();

    const loop = (now: number) => {
      const flight = st.flight;

      if (!flight) return;

      const next = sampleStretchFlight(flight, now);

      st.left = next.left;
      st.right = next.right;
      draw();

      if (next.done) {
        snap(b);

        return;
      }

      st.raf = window.requestAnimationFrame(loop);
    };

    st.raf = window.requestAnimationFrame(loop);

    return stop;
  }, [items, target, visible]);

  // A resize moves the items without changing the target: re-place on it.
  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      const st = stRef.current;
      const node = items.current[st.target];

      if (!el || !st.visible || !node || node.offsetWidth === 0) return;

      if (st.raf) window.cancelAnimationFrame(st.raf);

      st.raf = 0;
      st.flight = null;
      st.left = node.offsetLeft;
      st.right = node.offsetLeft + node.offsetWidth;
      el.style.clipPath = `inset(0 calc(100% - ${st.right}px) 0 ${st.left}px round var(--radius-md, 6px))`;
    };

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, [items]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="nav-glide nav-glide--current"
    />
  );
}
