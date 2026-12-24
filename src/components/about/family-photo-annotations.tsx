"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { isPhaseSwitching } from "@/lib/theme";
import { markerFont } from "./annotation-font";
import { strokesFor } from "./annotation-strokes";
import {
  advance,
  frameAt,
  IDLE,
  poseOf,
  variantAt,
  type FaceState,
  type StrokeName,
} from "./annotation-timeline";
import {
  FAMILY_FACES,
  hitBox,
  labelAnchor,
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  type FamilyFace,
} from "./family-faces";
import "./family-photo-annotations.css";

type Wants = { hover: boolean; focus: boolean; pinned: boolean };

type FaceNodes = {
  group: SVGGElement | null;
  paths: Record<StrokeName, SVGPathElement | null>;
  text: SVGTextElement | null;
  letters: (SVGTSpanElement | null)[];
};

type Binder = {
  group: (el: SVGGElement | null) => void;
  path: (name: StrokeName, el: SVGPathElement | null) => void;
  text: (el: SVGTextElement | null) => void;
  letter: (index: number, el: SVGTSpanElement | null) => void;
};

/** SVG `dy` lists are cumulative, so turn absolute lifts into steps. */
function liftToDy(lift: number[]) {
  return lift.map((v, i) => Math.round((v - (lift[i - 1] ?? 0)) * 10) / 10);
}

const wanted = (w: Wants) => w.hover || w.focus || w.pinned;

/**
 * Wraps the server-rendered photo and lays a hand-drawn annotation over each
 * face. Hover (mouse), focus-visible (keyboard) or a tap (touch) draws an
 * arrow, circles the face and writes a label; leaving draws it off.
 *
 * Everything per frame goes through refs and one rAF loop that stops when no
 * face is showing, held or leaving. React state is never touched per frame.
 */
export function FamilyPhotoAnnotations({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const debug = useDebugFaces();
  const strokes = useMemo(
    () => FAMILY_FACES.map((face) => strokesFor(face)),
    [],
  );
  const nodes = useRef<FaceNodes[]>(
    FAMILY_FACES.map(() => ({
      group: null,
      paths: { shaft: null, head: null, circle: null },
      text: null,
      letters: [],
    })),
  );
  const wants = useRef<Wants[]>(
    FAMILY_FACES.map(() => ({ hover: false, focus: false, pinned: false })),
  );
  const states = useRef<FaceState[]>(FAMILY_FACES.map(() => IDLE));
  const raf = useRef(0);
  const clock = useRef({ start: 0, stepped: 0, frame: 0 });
  const lastPointer = useRef("");
  const shownVariant = useRef<number[]>(FAMILY_FACES.map(() => -1));
  const reducedRef = useRef(false);
  const loop = useRef<FrameRequestCallback>(() => {});

  const render = useCallback(
    (index: number) => {
      const face = FAMILY_FACES[index];
      const node = nodes.current[index];
      const set = strokes[index];
      const state = states.current[index];
      const count = Array.from(face.label).length;
      const pose = poseOf(state, count);
      const variant = reducedRef.current ? 0 : variantAt(clock.current.frame);

      if (!node.group) return;
      node.group.dataset.phase = state.phase;
      node.group.style.visibility = pose.visible ? "visible" : "hidden";

      for (const name of ["shaft", "head", "circle"] as const) {
        const path = node.paths[name];

        if (!path) continue;
        if (shownVariant.current[index] !== variant) {
          path.setAttribute("d", set[name][variant]);
        }
        path.setAttribute("stroke-dashoffset", String(pose.offsets[name]));
      }

      if (shownVariant.current[index] !== variant) {
        node.text?.setAttribute("rotate", set.rotate[variant].join(" "));
        node.text?.setAttribute("dy", liftToDy(set.lift[variant]).join(" "));
        shownVariant.current[index] = variant;
      }

      node.letters.forEach((letter, i) => {
        letter?.setAttribute(
          "visibility",
          i >= pose.letters[0] && i < pose.letters[1] ? "visible" : "hidden",
        );
      });
    },
    [strokes],
  );

  const renderAll = useCallback(() => {
    FAMILY_FACES.forEach((_, i) => render(i));
  }, [render]);

  const anyLive = useCallback(
    () =>
      states.current.some((s) => s.phase !== "idle") ||
      wants.current.some(wanted),
    [],
  );

  const stepFaces = useCallback(() => {
    FAMILY_FACES.forEach((face, i) => {
      states.current[i] = advance(
        states.current[i],
        wanted(wants.current[i]),
        Array.from(face.label).length,
      );
    });
  }, []);

  const tick = useCallback(
    (now: number) => {
      raf.current = 0;
      const c = clock.current;
      const target = frameAt(now, c.start);

      while (c.stepped < target) {
        c.stepped += 1;
        c.frame += 1;
        stepFaces();
      }
      renderAll();
      if (anyLive()) raf.current = requestAnimationFrame(loop.current);
    },
    [anyLive, renderAll, stepFaces],
  );

  useEffect(() => {
    loop.current = tick;
  }, [tick]);

  const wake = useCallback(() => {
    if (raf.current) return;
    clock.current.start = performance.now();
    clock.current.stepped = 0;
    raf.current = requestAnimationFrame(loop.current);
  }, []);

  /** Re-evaluate after a want changed. */
  const update = useCallback(() => {
    if (reducedRef.current) {
      // Fully drawn, no boil, gone at once.
      FAMILY_FACES.forEach((_, i) => {
        states.current[i] = wanted(wants.current[i])
          ? { phase: "holding", frame: 0 }
          : IDLE;
      });
      renderAll();

      return;
    }
    // Show frame 0 now rather than waiting up to a frame for the loop.
    let changed = false;

    FAMILY_FACES.forEach((face, i) => {
      if (states.current[i].phase === "idle" && wanted(wants.current[i])) {
        states.current[i] = advance(
          states.current[i],
          true,
          Array.from(face.label).length,
        );
        changed = true;
      }
    });
    if (changed) renderAll();
    if (anyLive()) wake();
  }, [anyLive, renderAll, wake]);

  useEffect(() => {
    renderAll();

    return () => cancelAnimationFrame(raf.current);
  }, [renderAll]);

  // Reduced motion can flip while a face is open.
  useEffect(() => {
    reducedRef.current = reduced;
    update();
  }, [reduced, update]);

  // A tap outside the faces clears pinned annotations.
  useEffect(() => {
    const onDown = (event: Event) => {
      const target = event.target as Element | null;

      if (target?.closest?.("[data-face-id]")) return;
      if (!wants.current.some((w) => w.pinned)) return;
      wants.current.forEach((w) => {
        w.pinned = false;
      });
      update();
    };

    document.addEventListener("pointerdown", onDown);

    return () => document.removeEventListener("pointerdown", onDown);
  }, [update]);

  const setWant = (i: number, patch: Partial<Wants>) => {
    Object.assign(wants.current[i], patch);
    update();
  };

  return (
    <div className="family-annotations" data-debug={debug ? "" : undefined}>
      {children}
      <svg
        className="family-annotations__svg"
        viewBox={`0 0 ${PHOTO_WIDTH} ${PHOTO_HEIGHT}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter
            id="family-annotation-rough"
            x="-5%"
            y="-5%"
            width="110%"
            height="110%"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.035"
              numOctaves="2"
              seed="3"
              result="n"
            />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="9" />
          </filter>
        </defs>
        {FAMILY_FACES.map((face, i) => (
          <AnnotationGroup
            key={face.id}
            face={face}
            bind={{
              group: (el) => {
                nodes.current[i].group = el;
              },
              path: (name, el) => {
                nodes.current[i].paths[name] = el;
              },
              text: (el) => {
                nodes.current[i].text = el;
              },
              letter: (k, el) => {
                nodes.current[i].letters[k] = el;
              },
            }}
            fontFamily={markerFont.style.fontFamily}
          />
        ))}
        {debug
          ? FAMILY_FACES.map((face) => (
              <ellipse
                key={face.id}
                className="family-annotations__debug"
                cx={face.face.cx}
                cy={face.face.cy}
                rx={face.face.rx}
                ry={face.face.ry}
              />
            ))
          : null}
      </svg>
      {FAMILY_FACES.map((face, i) => {
        const box = hitBox(face.face);

        return (
          <button
            key={face.id}
            type="button"
            className="family-annotations__face"
            data-face-id={face.id}
            aria-label={`${face.name}: ${face.label}`}
            style={{
              left: `${box.left}%`,
              top: `${box.top}%`,
              width: `${box.width}%`,
              height: `${box.height}%`,
            }}
            onPointerDown={(event: PointerEvent) => {
              lastPointer.current = event.pointerType;
            }}
            onPointerEnter={(event) => {
              if (event.pointerType === "touch") return;
              setWant(i, { hover: true });
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "touch") return;
              // A phase crossfade reports a leave that did not happen.
              if (isPhaseSwitching()) return;
              setWant(i, { hover: false });
            }}
            onFocus={(event) => {
              let visible = true;

              try {
                visible = event.currentTarget.matches(":focus-visible");
              } catch {
                visible = true;
              }
              if (visible) setWant(i, { focus: true });
            }}
            onBlur={() => setWant(i, { focus: false })}
            onClick={() => {
              // Mouse hover already drew it; a tap (or Enter) toggles.
              if (lastPointer.current === "mouse") {
                lastPointer.current = "";

                return;
              }
              const was = wants.current[i].pinned;

              wants.current.forEach((w) => {
                w.pinned = false;
              });
              wants.current[i].pinned = !was;
              update();
            }}
          />
        );
      })}
    </div>
  );
}

function AnnotationGroup({
  face,
  bind,
  fontFamily,
}: {
  face: FamilyFace;
  bind: Binder;
  fontFamily: string;
}) {
  const letters = Array.from(face.label);
  const { x, y } = labelAnchor(face);

  return (
    <g
      ref={(el) => {
        bind.group(el);
      }}
      className="family-annotations__group"
      data-phase="idle"
      style={{ visibility: "hidden" }}
    >
      <g
        className="family-annotations__marks"
        filter="url(#family-annotation-rough)"
      >
        {(["shaft", "head", "circle"] as const).map((name) => (
          <path
            key={name}
            ref={(el) => {
              bind.path(name, el);
            }}
            className="family-annotations__stroke"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1}
          />
        ))}
        <text
          ref={(el) => {
            bind.text(el);
          }}
          className="family-annotations__label"
          x={x}
          y={y}
          textAnchor="middle"
          transform={`rotate(${face.labelRotate} ${x} ${y})`}
          style={{ fontFamily }}
        >
          {letters.map((ch, i) => (
            <tspan
              key={i}
              ref={(el) => {
                bind.letter(i, el);
              }}
              visibility="hidden"
            >
              {ch}
            </tspan>
          ))}
        </text>
      </g>
    </g>
  );
}

/** `?faces` outlines the hit areas so the coordinates can be tuned by eye. */
const noop = () => () => {};

function useDebugFaces() {
  return useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).has("faces"),
    () => false,
  );
}
