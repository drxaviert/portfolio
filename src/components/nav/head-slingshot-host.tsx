"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useSyncExternalStore,
} from "react";
import type { ComponentPropsWithoutRef, ReactNode, Ref } from "react";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { GazeOrb } from "@/components/home/gaze-orb";
import {
  createPhaseDriver,
  ORB_PHASE_MAPS,
  OrbExpressiveContext,
  setOrbExpression,
} from "@/components/home/orb-expression";
import type { PhaseMap } from "@/components/home/orb-expression";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import "@/components/home/orb-expression.css";
import {
  SLING_DEFAULTS,
  classifyPress,
  launchSpin,
  launchVelocity,
  pullOffset,
  stretchVector,
  maxLog,
  newBody,
  shapeAxis,
  shapeFloorOffset,
  shapeMatrix,
  shapeSettled,
  snapShape,
  stepShape,
  stepReturn,
  wrapAngle,
} from "./head-slingshot";
import type { Body, SlingConfig, Vec } from "./head-slingshot";
import { createSlotTracker, slotCenter } from "./head-slingshot-slot";
import { advanceOrbs, registerOrb } from "./orb-world";
import "./head-slingshot.css";

/**
 * Wraps the real nav and gives its head (`.nav-logo` inside `.orb-shell`) a
 * slingshot. The live nav is never edited: this host only listens (capture)
 * and, while the head is away, dims the real orb and shows a portaled, fixed
 * clone so the nav's overflow and stacking cannot clip the flight.
 *
 * Phases: idle (head in slot) -> press (down, under the drag threshold) ->
 * drag (pull + band) -> flight (physics) -> rest -> return (spring) -> idle.
 * A press that never passes the threshold is a click: on the real head it is
 * the link's own click, on the away head it sends it home. One rAF loop runs
 * only while the phase is not idle, writes transforms straight to the DOM (no
 * React state per frame), and integrates with a clamped dt on the rAF clock
 * (so the speed panel's time scale slows it too).
 */

type Phase = "idle" | "press" | "drag" | "flight" | "rest" | "return";

type Press = {
  id: number;
  /** Pointer at press. */
  start: Vec;
  fromClone: boolean;
  reduced: boolean;
};

const noopSubscribe = () => () => {};
const LINK_SELECTOR = ".nav-logo";
/** What assistive tech hears for the empty slot while the head is away. */
export const SLOT_AWAY_LABEL = "Bring the head back";

type HostProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  config?: SlingConfig;
  /** Phase to expression for the flying head (orb-expression.ts). Defaults to the shipped scared combo. */
  phaseExpressions?: PhaseMap;
  /** The host element, for a parent that also needs it (the nav dock). */
  hostRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

/**
 * The host is one div: the live site passes the nav dock's own className, data
 * attributes and handlers so the dock stays the nav's direct parent (its CSS
 * uses `.wd-nav-dock > nav`); the prototype passes none.
 */
export function HeadSlingshot({
  config = SLING_DEFAULTS,
  phaseExpressions = ORB_PHASE_MAPS.combo,
  hostRef: externalRef,
  className,
  children,
  ...rest
}: HostProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(externalRef, () => hostRef.current as HTMLDivElement, []);
  const cloneRef = useRef<HTMLDivElement>(null);
  const shapeRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const cfgRef = useRef(config);
  const pokeSlotRef = useRef<(() => void) | null>(null);
  const pathname = usePathname();
  // One host per orb: each instance has its own slot, clone, ring and world body.
  const uid = useId();

  useEffect(() => {
    cfgRef.current = config;
  }, [config]);

  // The head's feelings: phase and speed in, an expression name out. A new map
  // swaps the driver (the dev prototype's picker); production never changes it.
  const driveRef = useRef(createPhaseDriver(phaseExpressions));

  useEffect(() => {
    driveRef.current = createPhaseDriver(phaseExpressions);
  }, [phaseExpressions]);

  // A route change moves the nav between layouts: wake the slot tracker (a
  // no-op while the head is home).
  useEffect(() => {
    pokeSlotRef.current?.();
  }, [pathname]);

  // The portal needs document, so it mounts after hydration; listeners wait for it.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!mounted) return;

    const host = hostRef.current;
    const clone = cloneRef.current;
    const band = bandRef.current;
    const dot = dotRef.current;
    const ring = ringRef.current;
    const shape = shapeRef.current;
    const spin = spinRef.current;

    if (!host || !clone || !band || !dot || !ring || !shape || !spin) return;

    const body: Body = newBody();
    let settleFrames = 0;
    let phase: Phase = "idle";
    let press: Press | null = null;
    let pointer: Vec = { x: 0, y: 0 };
    // Where the band is tied while a pull is on. A head grabbed away from its
    // slot is tied where it hung at the grab (it follows the pointer 1:1 from
    // there and the slot is not involved); the real head is tied to the live
    // slot. null = the live slot.
    let anchor: Vec | null = null;
    // A press that began on the empty slot: a tap sends the head home, a drag
    // does nothing. The click that follows is judged by `slotGesture`.
    let slotPress: { id: number; start: Vec; dragged: boolean } | null = null;
    let slotGesture: "tap" | "drag" | null = null;
    let slotGestureTimer = 0;

    let reducedRun = false;
    let raf = 0;
    let last = 0;
    let suppressClick = false;
    let suppressTimer = 0;

    // The flying head's orb wears the expression the phase map names. Writes
    // one attribute only when it changes, so it adds no frame or timer of its
    // own: it rides the phase changes and the draw the loop already runs.
    const orb = clone.querySelector<HTMLElement>(".gaze-orb");
    let shown: ReturnType<ReturnType<typeof createPhaseDriver>> = undefined;

    const feel = () => {
      if (!orb) return;

      const next = driveRef.current(phase, Math.hypot(body.vx, body.vy));

      if (next === shown) return;

      shown = next;
      setOrbExpression(orb, next);
    };

    const setPhase = (next: Phase) => {
      phase = next;
      host.dataset.slingPhase = next;
      feel();
    };

    const slot = (): Vec => slotCenter(host) ?? { x: 0, y: 0 };

    // The orb world (orb-world.ts): while the head is away it is a body that
    // other orbs can hit. Home in the nav slot, or returning, it does not
    // collide. Held (press, drag) or in reduced motion it is immovable.
    const worldEntry = {
      id: uid,
      body,
      get cfg() {
        return cfgRef.current;
      },
      bounds: () => viewport(),
      origin: () => ({ x: 0, y: 0 }),
      active: () => host.dataset.headAway === "true" && phase !== "return",
      immovable: () =>
        phase === "press" || phase === "drag" || prefersReducedMotion(),
      integrates: () => phase === "flight",
      wake: () => {
        if (phase !== "rest") return;

        body.grounded = false;
        setPhase("flight");
        startLoop();
      },
      asleep: false,
    };
    const unregisterWorld = registerOrb(worldEntry);

    // While the head is away, the placeholder ring follows the LIVE slot: the
    // nav moves between layouts and its DOM can be swapped on a route change,
    // and the physics loop is asleep at rest, so this is the only thing that
    // keeps the ring honest. A page with no slot has no ring.
    const slotTracker = createSlotTracker(host, (center) => {
      if (!center) {
        ring.style.visibility = "hidden";

        return;
      }

      ring.style.visibility = "";
      ring.setAttribute("cx", String(center.x));
      ring.setAttribute("cy", String(center.y));
      dot.setAttribute("cx", String(center.x));
      dot.setAttribute("cy", String(center.y));
    });

    const viewport = () => ({
      width: document.documentElement.clientWidth || window.innerWidth,
      height: window.innerHeight,
    });

    // While the head is away the real link in the slot is the "bring it back"
    // control, so keyboard order and focus stay put when the head lands.
    let slotLabelled = false;
    let savedLabel: string | null = null;

    const labelSlot = (on: boolean) => {
      const link = host.querySelector<HTMLElement>(LINK_SELECTOR);

      if (!link || on === slotLabelled) return;

      slotLabelled = on;

      if (on) {
        savedLabel = link.getAttribute("aria-label");
        link.setAttribute("aria-label", SLOT_AWAY_LABEL);
        link.setAttribute("role", "button");
      } else {
        if (savedLabel === null) link.removeAttribute("aria-label");
        else link.setAttribute("aria-label", savedLabel);
        link.removeAttribute("role");
      }
    };

    const away = (on: boolean) => {
      if (on) host.dataset.headAway = "true";
      else delete host.dataset.headAway;
      clone.dataset.active = on ? "true" : "false";
      ring.dataset.away = on ? "true" : "false";
      labelSlot(on);
      if (on) {
        slotTracker.start();
        pokeSlotRef.current = slotTracker.poke;
      } else {
        slotTracker.stop();
        pokeSlotRef.current = null;
      }
    };

    // The grab lift (CSS `scale` on .head-sling-inner, eased on grab and
    // release) grows the drawn ball about its centre. Held: assume the full
    // token (--sling-grab-scale), so the first eased frames can never sink.
    // Released: read the live eased value, so the release is exact.
    const inner = shape.firstElementChild;
    const liftScale = () => {
      if (!inner) return 1;
      if (clone.dataset.grab === "true") {
        return (
          Number.parseFloat(
            getComputedStyle(clone).getPropertyValue("--sling-grab-scale"),
          ) || 1
        );
      }

      return Number.parseFloat(getComputedStyle(inner).scale) || 1;
    };

    const draw = (drawBand: boolean, home: Vec, tie: Vec = home) => {
      const cfg = cfgRef.current;
      const r = cfg.radius;

      // Position only on the clone; spin and shape live on inner nodes so the
      // rotation and the squash axis (world space) never fight.
      clone.style.transform = `translate3d(${body.x - r}px, ${body.y - r}px, 0)`;
      spin.style.transform = `rotate(${body.angle}rad)`;

      if (reducedRun || phase === "idle") {
        shape.style.transform = "";
      } else {
        const [a, b, c, d] = shapeMatrix(body, cfg);

        // Keep the ellipse's lowest point on the floor (one contact model).
        const lift = shapeFloorOffset(body, viewport(), cfg, liftScale());

        shape.style.transform = `matrix(${a},${b},${c},${d},0,${lift})`;
      }

      // Live readout for the prototype panel: speed and the stretch it shows.
      const m = reducedRun || phase === "idle" ? 0 : shapeAxis(body).m;

      host.dataset.slingSpeed = String(
        Math.round(Math.hypot(body.vx, body.vy)),
      );
      host.dataset.slingStretch = String(
        Math.round((Math.exp(Math.min(m, maxLog(cfg))) - 1) * 100),
      );
      feel();

      ring.setAttribute("cx", String(home.x));
      ring.setAttribute("cy", String(home.y));
      dot.setAttribute("cx", String(home.x));
      dot.setAttribute("cy", String(home.y));

      if (drawBand) {
        const dx = body.x - tie.x;
        const dy = body.y - tie.y;
        const stretch = Math.min(
          Math.hypot(dx, dy) /
            (cfgRef.current.maxPull + cfgRef.current.rubberSoft),
          1,
        );
        const width = 5 - 3.4 * stretch;

        band.setAttribute("d", `M${tie.x} ${tie.y} L${body.x} ${body.y}`);
        dot.setAttribute("cx", String(tie.x));
        dot.setAttribute("cy", String(tie.y));
        band.style.strokeWidth = String(width);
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
      setPhase("idle");
      away(false);
      band.style.opacity = "0";
      dot.style.opacity = "0";
      clone.style.removeProperty("transform");
      shape.style.transform = "";
      body.p = 0;
      body.q = 0;
      body.pv = 0;
      body.qv = 0;
      body.ip = 0;
      body.iq = 0;
      body.ipv = 0;
      body.iqv = 0;
      host.dataset.slingSpeed = "0";
      host.dataset.slingStretch = "0";
    };

    // The spring starts from whatever motion the head still has (velocity and
    // spin are kept), so a return never reads as a freeze.
    const startReturn = () => {
      body.angle = wrapAngle(body.angle);
      body.grounded = false;
      setPhase("return");
      startLoop();
    };

    // The displayed pull (rubber-banded) for the pointer, before any viewport
    // clamp. The launch is thrown from this, not from the clamped head: the
    // dock sits at the bottom of the window, so a clamp on the head would
    // shorten every downward pull and weaken the shot (pf-5lp.54).
    let pressStart: Vec | null = null;

    const pullNow = (run: SlingConfig): Vec => {
      const from = press?.start ?? pressStart ?? pointer;

      return pullOffset({ x: pointer.x - from.x, y: pointer.y - from.y }, run);
    };

    const tick = (now: number) => {
      raf = 0;

      const cfg = cfgRef.current;
      const dt = Math.min(Math.max((now - last) / 1000, 0), cfg.maxDt);

      last = now;

      const home = slot();

      if (phase === "drag") {
        const run = reducedRun
          ? { ...cfg, maxPull: cfg.reducedMaxPull, rubberSoft: 4 }
          : cfg;
        const tie = anchor ?? home;
        const shown = pullNow(run);

        // The pull stays alive past the window edge; the head and band clamp
        // to the viewport (pointer capture keeps the events coming).
        const vp = viewport();

        body.x = Math.min(
          Math.max(tie.x + shown.x, cfg.radius),
          vp.width - cfg.radius,
        );
        body.y = Math.min(
          Math.max(tie.y + shown.y, cfg.radius),
          vp.height - cfg.radius,
        );
        body.vx = 0;
        body.vy = 0;
        // Pulled back: it elongates toward the tie along the band, and the
        // same spring carries that into the flight stretch on release.
        const dx = body.x - tie.x;
        const dy = body.y - tie.y;
        const frac = Math.min(
          Math.hypot(dx, dy) / (cfg.maxPull + cfg.rubberSoft),
          1,
        );

        stepShape(
          body,
          dt,
          cfg,
          stretchVector(
            Math.atan2(dy, dx),
            Math.log(1 + 0.5 * cfg.stretchAmount * cfg.deformStrength * frac),
          ),
        );
        draw(!reducedRun, home, tie);
      } else if (phase === "flight") {
        // Nothing sends the head home on its own: it bounces and rolls until
        // physics puts it to sleep, then sits where it lies (phase "rest")
        // until a click, Esc, or another slingshot.
        advanceOrbs(now, dt);

        const asleep = worldEntry.asleep;

        draw(false, home);

        if (asleep) {
          setPhase("rest");
          // Let the shape spring finish its last wobble before the loop stops.
          settleFrames = 900;
        }
      } else if (phase === "rest") {
        stepShape(body, dt, cfg);
        draw(false, home);
        if (shapeSettled(body) || --settleFrames <= 0) {
          snapShape(body);
          draw(false, home);
          shape.style.transform = "";

          return;
        }
      } else if (phase === "return") {
        const done = stepReturn(
          body,
          home,
          dt,
          cfg,
          reducedRun ? 1 : cfg.returnDamping,
        );

        draw(false, home);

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

    const beginDrag = () => {
      if (!press) return;

      const home = slot();

      reducedRun = press.reduced;
      body.vx = 0;
      body.vy = 0;
      body.omega = 0;
      body.angle = press.fromClone ? wrapAngle(body.angle) : 0;

      if (!press.fromClone) {
        body.x = home.x;
        body.y = home.y;
        anchor = null;
      } else {
        // Tied where the head hangs at the grab, not at the press point: the
        // head's centre is the band's root, so there is no jump at the
        // threshold and the pull is exactly the pointer's travel.
        anchor = { x: body.x, y: body.y };
      }

      away(true);
      clone.dataset.grab = "true";
      setPhase("drag");

      try {
        clone.setPointerCapture(press.id);
      } catch {
        // The pointer may already be gone; the window listeners still end it.
      }

      startLoop();
    };

    // An away head that is let go without a launch (a pull under minPull, a
    // pointercancel, a hidden tab) stays away: it falls from where it hangs
    // and settles, or, in reduced motion (no flight), just stays there.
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

    // How a pull ends. "up" launches (or, under minPull, lets an away head
    // drop where it hangs); "esc" is the way home. A pointercancel, a lost
    // pointer or a blur release as "up": a pull past minPull is never thrown away.
    const release = (how: "up" | "esc") => {
      const cfg = cfgRef.current;
      const grabbedAway = anchor !== null;

      clone.dataset.grab = "false";

      if (phase !== "drag") return;

      anchor = null;
      band.style.opacity = "0";
      dot.style.opacity = "0";

      if (how === "esc") {
        startReturn();

        return;
      }

      const velocity = reducedRun ? null : launchVelocity(pullNow(cfg), cfg);

      if (!velocity) {
        if (!grabbedAway) {
          // Pulled from the slot and not far enough: it is still at the slot.
          startReturn();
        } else {
          dropInPlace(reducedRun);
        }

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
      // The release that follows still needs where the pull started.
      pressStart = press?.start ?? pressStart;
      press = null;
    };

    function onMove(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;

      // A mouse move with no button held means the release happened out of
      // reach (lostpointercapture alone is not a release: we keep listening).
      if (
        event.pointerType === "mouse" &&
        event.buttons === 0 &&
        phase !== "press"
      ) {
        finishLost();

        return;
      }

      pointer = { x: event.clientX, y: event.clientY };

      if (
        phase === "press" &&
        classifyPress(press.start, pointer, cfgRef.current) === "drag"
      ) {
        beginDrag();
      }
    }

    function onUp(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;

      const wasPress = phase === "press";
      const fromClone = press.fromClone;

      endPress();

      if (wasPress) {
        // Under the threshold: a click. The real head's own link handles it;
        // an away head goes home.
        if (fromClone) startReturn();
        else goIdle();

        return;
      }

      suppressClick = true;
      window.clearTimeout(suppressTimer);
      suppressTimer = window.setTimeout(() => {
        suppressClick = false;
      }, 80);
      release("up");
    }

    function onCancel(event: PointerEvent) {
      if (!press || event.pointerId !== press.id) return;

      const wasPress = phase === "press";
      const fromClone = press.fromClone;

      endPress();

      if (wasPress) {
        if (fromClone) startReturn();
        else goIdle();

        return;
      }

      // A pointercancel (the browser taking the touch over, a webview losing
      // the pointer) is not a request to abort a pull: past minPull the shot
      // still launches with the last pull; under it, the head is let go.
      release("up");
    }

    // The button came up where no pointerup could reach the page (outside a
    // webview, or the window lost focus mid-pull): end it as a release.
    const finishLost = () => {
      if (!press) return;

      onUp({ pointerId: press.id } as PointerEvent);
    };

    const onBlur = () => {
      if (phase === "drag") finishLost();
    };

    const begin = (event: PointerEvent, fromClone: boolean) => {
      if (press) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      pointer = { x: event.clientX, y: event.clientY };
      press = {
        id: event.pointerId,
        start: pointer,
        fromClone,
        reduced: prefersReducedMotion(),
      };

      if (fromClone) {
        // Catch it: stop physics, keep its position, hold it still (velocity
        // and spin freeze while held), and wait for the threshold.
        stopLoop();
        body.vx = 0;
        body.vy = 0;
        body.omega = 0;
        draw(false, slot());
        clone.dataset.grab = "false";
      }

      setPhase("press");
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);

      try {
        (fromClone ? clone : (event.target as Element)).setPointerCapture(
          event.pointerId,
        );
      } catch {
        // Synthetic or already-released pointers cannot be captured.
      }
    };

    // The one way home for every trigger (Esc, the empty slot): a pull in
    // progress is cancelled, a head in flight or at rest springs back, and a
    // head already returning (or home, or merely pressed) is left alone, so
    // repeated triggers never restart the spring.
    const sendHome = () => {
      if (phase === "drag") release("esc");
      else if (phase === "flight" || phase === "rest") startReturn();
    };

    // The empty slot is a button, not a handle: it is never slung. A press on
    // it is judged by the same classifier as every other press: a tap (the
    // click that follows) sends the head home, a drag does nothing.
    const endSlotPress = () => {
      window.removeEventListener("pointermove", onSlotMove);
      window.removeEventListener("pointerup", onSlotUp);
      window.removeEventListener("pointercancel", onSlotUp);
    };

    function onSlotMove(event: PointerEvent) {
      if (!slotPress || event.pointerId !== slotPress.id) return;

      if (
        classifyPress(
          slotPress.start,
          { x: event.clientX, y: event.clientY },
          cfgRef.current,
        ) === "drag"
      ) {
        slotPress.dragged = true;
      }
    }

    function onSlotUp(event: PointerEvent) {
      if (!slotPress || event.pointerId !== slotPress.id) return;

      slotGesture = slotPress.dragged ? "drag" : "tap";
      slotPress = null;
      endSlotPress();
      // The click (if any) follows the release at once; a drag that ends
      // elsewhere never clicks, so the verdict must not outlive it.
      window.clearTimeout(slotGestureTimer);
      slotGestureTimer = window.setTimeout(() => {
        slotGesture = null;
      }, 80);
    }

    const onHostDown = (event: PointerEvent) => {
      const target = event.target;

      if (!(target instanceof Element) || !host.contains(target)) return;

      const link = target.closest(LINK_SELECTOR);

      if (!link || !host.contains(link)) return;

      if (host.dataset.headAway === "true") {
        if (slotPress || press) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;

        window.clearTimeout(slotGestureTimer);
        slotGesture = null;
        slotPress = {
          id: event.pointerId,
          start: { x: event.clientX, y: event.clientY },
          dragged: false,
        };
        window.addEventListener("pointermove", onSlotMove);
        window.addEventListener("pointerup", onSlotUp);
        window.addEventListener("pointercancel", onSlotUp);

        return;
      }

      begin(event, false);
    };

    const onCloneDown = (event: PointerEvent) => {
      event.preventDefault();
      begin(event, true);
    };

    const onClick = (event: MouseEvent) => {
      if (!suppressClick) return;

      event.preventDefault();
      event.stopPropagation();
    };

    // Window capture runs before React's dock handler (Next hydrates the whole
    // document, so React listens on `document`; a document listener would run
    // after it, not before). A click on the
    // empty slot can neither navigate home nor close the reader drawer.
    const onSlotClick = (event: MouseEvent) => {
      if (host.dataset.headAway !== "true" || suppressClick) return;

      const target = event.target;

      if (!(target instanceof Element)) return;

      const link = target.closest(LINK_SELECTOR);

      if (!link || !host.contains(link)) return;

      event.preventDefault();
      event.stopPropagation();

      // A press that moved past the threshold is a drag, not a tap: the click
      // the browser still fires on release must not send the head home.
      const verdict = slotGesture;

      slotGesture = null;
      if (verdict !== "drag") sendHome();
    };

    const onDragStart = (event: DragEvent) => {
      // A dragged <a> would start the browser's native link drag.
      if (
        event.target instanceof Element &&
        event.target.closest(LINK_SELECTOR)
      )
        event.preventDefault();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        sendHome();

        return;
      }

      // Enter already clicks a link; Space does not, and a button answers to it.
      if (
        event.key === " " &&
        !event.repeat &&
        host.dataset.headAway === "true" &&
        event.target instanceof Element &&
        host.contains(event.target) &&
        event.target.closest(LINK_SELECTOR)
      ) {
        event.preventDefault();
        sendHome();
      }
    };

    // A hidden tab pauses rAF, so only an interrupted pull is dropped; a head
    // in flight or at rest keeps its place and its dt is clamped on resume.
    const onVisibility = () => {
      if (!document.hidden || (phase !== "drag" && phase !== "press")) return;

      const fromClone = press?.fromClone ?? anchor !== null;
      const reduced = press?.reduced ?? reducedRun;

      endPress();

      if (!fromClone) goIdle();
      else if (phase === "drag") release("up");
      else dropInPlace(reduced);
    };

    // A resting head is asleep (no loop). Resize wakes it so gravity and the
    // walls re-clamp it inside the new viewport; scroll only moves the slot
    // marker (the head is viewport-fixed).
    const onResize = () => {
      if (phase !== "rest") return;

      body.grounded = false;
      setPhase("flight");
      startLoop();
    };

    const onScroll = () => {
      if (phase === "rest") draw(false, slot());
    };

    // The ring's hover, focus and press cues follow THIS host's slot link (the
    // ring lives in a body-level layer, so a body:has() rule could not tell
    // two heads apart). Written after the event, once the browser has updated
    // :hover and :active.
    let ringTimer = 0;
    const matches = (link: Element | null, selector: string) => {
      try {
        return !!link?.matches(selector);
      } catch {
        return false;
      }
    };
    const syncRing = () => {
      const link = host.querySelector(LINK_SELECTOR);

      ring.dataset.hover = String(matches(link, ":hover"));
      ring.dataset.focus = String(matches(link, ":focus-visible"));
      ring.dataset.press = String(matches(link, ":active"));
    };
    const queueRing = () => {
      window.clearTimeout(ringTimer);
      ringTimer = window.setTimeout(syncRing, 0);
    };
    const ringEvents = [
      "pointerover",
      "pointerout",
      "focusin",
      "focusout",
    ] as const;
    const pressEvents = ["pointerup", "pointercancel"] as const;

    ringEvents.forEach((name) => host.addEventListener(name, queueRing));
    pressEvents.forEach((name) => window.addEventListener(name, queueRing));
    host.addEventListener("pointerdown", queueRing, true);
    host.addEventListener("pointerdown", onHostDown, true);
    host.addEventListener("click", onClick, true);
    window.addEventListener("click", onSlotClick, true);
    host.addEventListener("dragstart", onDragStart, true);
    clone.addEventListener("pointerdown", onCloneDown);
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("blur", onBlur);

    return () => {
      window.clearTimeout(ringTimer);
      ringEvents.forEach((name) => host.removeEventListener(name, queueRing));
      pressEvents.forEach((name) =>
        window.removeEventListener(name, queueRing),
      );
      host.removeEventListener("pointerdown", queueRing, true);
      unregisterWorld();
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      stopLoop();
      slotTracker.stop();
      window.clearTimeout(suppressTimer);
      window.clearTimeout(slotGestureTimer);
      endSlotPress();
      endPress();
      host.removeEventListener("pointerdown", onHostDown, true);
      host.removeEventListener("click", onClick, true);
      window.removeEventListener("click", onSlotClick, true);
      labelSlot(false);
      host.removeEventListener("dragstart", onDragStart, true);
      clone.removeEventListener("pointerdown", onCloneDown);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
      delete host.dataset.headAway;
      delete host.dataset.slingPhase;
      if (orb) setOrbExpression(orb, undefined);
    };
  }, [mounted, uid]);

  return (
    <div
      {...rest}
      ref={hostRef}
      className={className ? `${className} head-sling-host` : "head-sling-host"}
      data-sling-phase="idle"
      data-sling-id={uid}
    >
      {children}
      {mounted
        ? createPortal(
            <>
              <svg className="head-sling-layer" aria-hidden="true">
                <circle ref={ringRef} className="head-sling-ring" r="19" />
                <path ref={bandRef} className="head-sling-band" />
                <circle ref={dotRef} className="head-sling-dot" r="3" />
              </svg>
              <div
                ref={cloneRef}
                className="head-sling-clone"
                data-active="false"
                data-testid="sling-head"
                data-sling-id={uid}
                aria-hidden="true"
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
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
