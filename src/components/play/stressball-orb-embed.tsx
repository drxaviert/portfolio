"use client";

import { useEffect, useRef } from "react";
import { GazeOrb } from "@/components/home/gaze-orb";
import {
  createPhaseDriver,
  ORB_PHASE_MAPS,
  OrbExpressiveContext,
  setOrbExpression,
} from "@/components/home/orb-expression";
import { rectZoom } from "@/components/home/layout-zoom";
import { prefersReducedMotion } from "@/components/home/use-reduced-motion";
import "@/components/home/orb-expression.css";
import {
  SLING_DEFAULTS,
  classifyPress,
  launchSpin,
  launchVelocity,
  newBody,
  pullOffset,
  shapeMatrix,
  shapeSettled,
  snapShape,
  stepReturn,
  stepShape,
  stretchVector,
  wrapAngle,
} from "@/components/nav/head-slingshot";
import type { Body, Vec } from "@/components/nav/head-slingshot";
import { advanceOrbs, registerOrb } from "@/components/nav/orb-world";
import "@/components/nav/head-slingshot.css";
import "./stressball-orb-embed.css";

/**
 * The case-study embed: a real orb on the nav head's own slingshot primitive
 * (head-slingshot.ts, SLING_DEFAULTS, the same face and expressions), bounded
 * by this stage instead of the viewport. Its body lives in stage coordinates;
 * the orb world (orb-world.ts) knows where the stage sits in the viewport, so
 * the nav head can fly in and the two collide.
 *
 * Phases match the nav host: idle (home) -> press -> drag -> flight -> rest ->
 * return -> idle. A tap sends it home, a drag past the threshold (same
 * classifier) slings it, and from where it lies a press-and-drag re-arms it.
 * One rAF loop runs only while the phase is not idle or settled.
 */

type Phase = "idle" | "press" | "drag" | "flight" | "rest" | "return";

type Press = { id: number; start: Vec; reduced: boolean };

const AWAY_LABEL = "Stressball orb. Drag to launch; Enter brings it home";

export function StressballOrbEmbed() {
  const stageRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const shapeRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const orbEl = orbRef.current;
    const shape = shapeRef.current;
    const spin = spinRef.current;
    const ring = ringRef.current;
    const band = bandRef.current;
    const dot = dotRef.current;

    if (!stage || !orbEl || !shape || !spin || !ring || !band || !dot) return;

    const cfg = SLING_DEFAULTS;
    const r = cfg.radius;
    const body: Body = newBody();
    let phase: Phase = "idle";
    let press: Press | null = null;
    let pressStart: Vec | null = null;
    let pointer: Vec = { x: 0, y: 0 };
    let anchor: Vec | null = null;
    let reducedRun = false;
    let raf = 0;
    let last = 0;
    let settleFrames = 0;

    const size = () => ({ width: stage.clientWidth, height: stage.clientHeight });
    const home = (): Vec => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 });

    // The face wears the expression the phase names (cower pulled, wince flying).
    const face = orbEl.querySelector<HTMLElement>(".gaze-orb");
    const drive = createPhaseDriver(ORB_PHASE_MAPS.combo);
    let shown: ReturnType<typeof drive> = undefined;

    const feel = () => {
      if (!face) return;

      const next = drive(phase, Math.hypot(body.vx, body.vy));

      if (next === shown) return;

      shown = next;
      setOrbExpression(face, next);
    };

    const setPhase = (next: Phase) => {
      phase = next;
      stage.dataset.slingPhase = next;
      feel();
    };

    const isAway = () => stage.dataset.orbAway === "true";

    const away = (on: boolean) => {
      if (on) stage.dataset.orbAway = "true";
      else delete stage.dataset.orbAway;
    };

    const draw = (drawBand: boolean, tie: Vec = home()) => {
      const h = home();

      orbEl.style.transform = `translate3d(${body.x - r}px, ${body.y - r}px, 0)`;
      spin.style.transform = `rotate(${body.angle}rad)`;

      if (reducedRun || phase === "idle") {
        shape.style.transform = "";
      } else {
        const [a, b, c, d] = shapeMatrix(body, cfg);

        shape.style.transform = `matrix(${a},${b},${c},${d},0,0)`;
      }

      stage.dataset.slingSpeed = String(Math.round(Math.hypot(body.vx, body.vy)));
      feel();
      ring.style.transform = `translate(${h.x - 19}px, ${h.y - 19}px)`;

      if (drawBand) {
        const frac = Math.min(
          Math.hypot(body.x - tie.x, body.y - tie.y) / (cfg.maxPull + cfg.rubberSoft),
          1,
        );

        band.setAttribute("d", `M${tie.x} ${tie.y} L${body.x} ${body.y}`);
        dot.setAttribute("cx", String(tie.x));
        dot.setAttribute("cy", String(tie.y));
        band.style.strokeWidth = String(5 - 3.4 * frac);
        band.style.opacity = "1";
        dot.style.opacity = "1";
      } else {
        band.style.opacity = "0";
        dot.style.opacity = "0";
      }
    };

    const stopLoop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const goIdle = () => {
      stopLoop();
      press = null;
      anchor = null;
      away(false);
      const h = home();

      Object.assign(body, newBody({ x: h.x, y: h.y }));
      setPhase("idle");
      draw(false);
    };

    const pullNow = (): Vec => {
      const from = press?.start ?? pressStart ?? pointer;
      const run = reducedRun
        ? { ...cfg, maxPull: cfg.reducedMaxPull, rubberSoft: 4 }
        : cfg;

      // The pointer is in painted px; the body is in the stage's own (pre-zoom) px.
      const zoom = rectZoom(stage, stage.getBoundingClientRect());

      return pullOffset(
        { x: (pointer.x - from.x) / zoom, y: (pointer.y - from.y) / zoom },
        run,
      );
    };

    const tick = (now: number) => {
      raf = 0;

      const dt = Math.min(Math.max((now - last) / 1000, 0), cfg.maxDt);

      last = now;

      if (phase === "drag") {
        const tie = anchor ?? home();
        const shownPull = pullNow();
        const { width, height } = size();

        body.x = Math.min(Math.max(tie.x + shownPull.x, r), Math.max(r, width - r));
        body.y = Math.min(Math.max(tie.y + shownPull.y, r), Math.max(r, height - r));
        body.vx = 0;
        body.vy = 0;

        const dx = body.x - tie.x;
        const dy = body.y - tie.y;
        const frac = Math.min(Math.hypot(dx, dy) / (cfg.maxPull + cfg.rubberSoft), 1);

        stepShape(
          body,
          dt,
          cfg,
          stretchVector(
            Math.atan2(dy, dx),
            Math.log(1 + 0.5 * cfg.stretchAmount * cfg.deformStrength * frac),
          ),
        );
        draw(!reducedRun, tie);
      } else if (phase === "flight") {
        advanceOrbs(now, dt);
        draw(false);

        if (entry.asleep) {
          setPhase("rest");
          settleFrames = 900;
        }
      } else if (phase === "rest") {
        stepShape(body, dt, cfg);
        draw(false);

        if (shapeSettled(body) || --settleFrames <= 0) {
          snapShape(body);
          draw(false);
          shape.style.transform = "";

          return;
        }
      } else if (phase === "return") {
        const done = stepReturn(body, home(), dt, cfg, reducedRun ? 1 : cfg.returnDamping);

        draw(false);

        if (done) {
          goIdle();

          return;
        }
      }

      if (phase !== "idle") raf = requestAnimationFrame(tick);
    };

    function startLoop() {
      if (raf) return;

      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    // The orb world: this body is hittable whenever it is not returning home
    // (home is a spot inside the stage, so a nav head can knock it out).
    const entry = {
      id: "stage-orb",
      body,
      cfg,
      bounds: size,
      origin: () => {
        const rect = stage.getBoundingClientRect();
        const scale = rectZoom(stage, rect);

        return {
          x: rect.left + stage.clientLeft * scale,
          y: rect.top + stage.clientTop * scale,
          scale,
        };
      },
      active: () => phase !== "return",
      immovable: () => phase === "press" || phase === "drag" || prefersReducedMotion(),
      integrates: () => phase === "flight",
      wake: () => {
        if (phase !== "idle" && phase !== "rest") return;

        body.grounded = false;
        away(true);
        setPhase("flight");
        startLoop();
      },
      asleep: false,
    };
    const unregisterWorld = registerOrb(entry);

    const startReturn = () => {
      body.angle = wrapAngle(body.angle);
      body.grounded = false;
      setPhase("return");
      startLoop();
    };

    const beginDrag = () => {
      if (!press) return;

      const wasAway = isAway();

      reducedRun = press.reduced;
      body.vx = 0;
      body.vy = 0;
      body.omega = 0;
      body.angle = wasAway ? wrapAngle(body.angle) : 0;

      // Tied at home when pulled from home; where it hangs when re-armed.
      if (wasAway) {
        anchor = { x: body.x, y: body.y };
      } else {
        const h = home();

        body.x = h.x;
        body.y = h.y;
        anchor = null;
      }

      away(true);
      orbEl.dataset.grab = "true";
      setPhase("drag");

      try {
        orbEl.setPointerCapture(press.id);
      } catch {
        // The pointer may already be gone; the window listeners still end it.
      }

      startLoop();
    };

    const dropInPlace = (reduced: boolean) => {
      body.vx = 0;
      body.vy = 0;
      body.omega = 0;

      if (reduced) {
        setPhase("rest");
        settleFrames = 900;
      } else {
        body.grounded = false;
        setPhase("flight");
      }

      startLoop();
    };

    const release = (how: "up" | "esc") => {
      const grabbedAway = anchor !== null;

      orbEl.dataset.grab = "false";

      if (phase !== "drag") return;

      anchor = null;
      band.style.opacity = "0";
      dot.style.opacity = "0";

      if (how === "esc") {
        startReturn();

        return;
      }

      const velocity = reducedRun ? null : launchVelocity(pullNow(), cfg);

      if (!velocity) {
        if (!grabbedAway) startReturn();
        else dropInPlace(reducedRun);

        return;
      }

      body.vx = velocity.x;
      body.vy = velocity.y;
      body.omega = launchSpin(velocity, cfg);
      body.grounded = false;
      setPhase("flight");
      startLoop();
    };

    const endPress = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      pressStart = press?.start ?? pressStart;
      press = null;
    };

    function onMove(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;

      if (event.pointerType === "mouse" && event.buttons === 0 && phase !== "press") {
        finishLost();

        return;
      }

      pointer = { x: event.clientX, y: event.clientY };

      if (phase === "press" && classifyPress(press.start, pointer, cfg) === "drag") {
        beginDrag();
      }
    }

    // Under the threshold a press is a tap: an away orb goes home, a home orb stays.
    function finishPress(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;

      const wasPress = phase === "press";

      endPress();

      if (wasPress) {
        if (isAway()) startReturn();
        else goIdle();

        return;
      }

      release("up");
    }

    function onUp(event: PointerEvent) {
      finishPress(event);
    }

    function onCancel(event: PointerEvent) {
      finishPress(event);
    }

    const finishLost = () => {
      if (press) finishPress({ pointerId: press.id } as PointerEvent);
    };

    const onBlur = () => {
      if (phase === "drag") finishLost();
    };

    const onOrbDown = (event: PointerEvent) => {
      if (press) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      event.preventDefault();
      pointer = { x: event.clientX, y: event.clientY };
      press = { id: event.pointerId, start: pointer, reduced: prefersReducedMotion() };

      // Catch it: stop physics, hold it still, wait for the threshold.
      stopLoop();
      body.vx = 0;
      body.vy = 0;
      body.omega = 0;
      draw(false);
      orbEl.dataset.grab = "false";
      setPhase("press");
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);

      try {
        orbEl.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic or already-released pointers cannot be captured.
      }
    };

    // The one way home for every trigger: a pull is cancelled, a flying or
    // resting orb springs back, a returning or home one is left alone.
    const sendHome = () => {
      if (phase === "drag") release("esc");
      else if (phase === "flight" || phase === "rest") startReturn();
    };

    const onRingClick = () => sendHome();

    const onOrbKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        sendHome();
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") sendHome();
    };

    const onVisibility = () => {
      if (!document.hidden || (phase !== "drag" && phase !== "press")) return;

      const reduced = press?.reduced ?? reducedRun;
      const wasDrag = phase === "drag";

      endPress();

      if (wasDrag) release("up");
      else if (isAway()) dropInPlace(reduced);
      else goIdle();
    };

    // A resting orb is asleep: a resize wakes it so walls and gravity re-clamp
    // it in the new stage. A home orb just re-centres.
    const onResize = () => {
      if (phase === "idle") {
        const h = home();

        body.x = h.x;
        body.y = h.y;
        draw(false);
      } else if (phase === "rest") {
        body.grounded = false;
        setPhase("flight");
        startLoop();
      } else if (phase === "return") {
        draw(false);
      }
    };

    const observer = new ResizeObserver(onResize);

    observer.observe(stage);
    orbEl.addEventListener("pointerdown", onOrbDown);
    orbEl.addEventListener("keydown", onOrbKey);
    orbEl.addEventListener("dragstart", (event) => event.preventDefault());
    ring.addEventListener("click", onRingClick);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);

    goIdle();

    return () => {
      unregisterWorld();
      observer.disconnect();
      stopLoop();
      endPress();
      orbEl.removeEventListener("pointerdown", onOrbDown);
      orbEl.removeEventListener("keydown", onOrbKey);
      ring.removeEventListener("click", onRingClick);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      delete stage.dataset.orbAway;
      delete stage.dataset.slingPhase;
      if (face) setOrbExpression(face, undefined);
    };
  }, []);

  return (
    <figure className="wd-fig wd-fig-wide dp-embed">
      <div
        ref={stageRef}
        className="sb-stage"
        data-testid="stressball-stage"
        data-sling-phase="idle"
      >
        <svg className="sb-layer" aria-hidden="true">
          <path ref={bandRef} className="sb-band" />
          <circle ref={dotRef} className="sb-dot" r="3" />
        </svg>
        <div ref={ringRef} className="sb-ring" aria-hidden="true" />
        <div
          ref={orbRef}
          className="sb-orb"
          data-testid="stressball-orb"
          role="button"
          tabIndex={0}
          aria-label={AWAY_LABEL}
        >
          <div ref={shapeRef} className="head-sling-shape">
            <div className="head-sling-inner">
              <div ref={spinRef} className="head-sling-spin">
                <OrbExpressiveContext.Provider value>
                  <GazeOrb />
                </OrbExpressiveContext.Provider>
              </div>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
