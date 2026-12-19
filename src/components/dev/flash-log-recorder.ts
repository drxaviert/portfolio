/**
 * Dev-only on-device flash recorder (pf-3x9.142). Keeps a ring buffer of the
 * last ~4s of per-frame data for the phone carousel and ships it as JSON to
 * /api/dev/flash-log. Nothing here is imported unless NODE_ENV is development
 * and `?flashlog=1` is set. Reads computed styles only for visible slides,
 * never writes to the page.
 */

type Props = Record<string, string | number | boolean | null>;
type Snap = Record<string, Props | { gone: true }>;
type Frame = {
  t: number;
  r: number;
  dt: number;
  cost: number;
  m?: string[];
  mn?: number;
  d: Snap;
};
type Ev = Record<string, unknown> & { t: number; k: string };

const KEEP_MS = 4000;
const WINDOW_MS = 3000;
const MAX_SLIDES = 8;
const MAX_MUT = 40;

const r1 = (n: number) => Math.round(n * 10) / 10;

function applyDelta(state: Snap, d: Snap) {
  for (const key of Object.keys(d)) {
    const v = d[key];
    if ("gone" in v && v.gone === true) {
      delete state[key];
      continue;
    }
    state[key] = { ...(state[key] as Props | undefined), ...(v as Props) };
  }
}

function diff(prev: Snap, cur: Snap): Snap {
  const d: Snap = {};
  for (const key of Object.keys(cur)) {
    const c = cur[key] as Props;
    const p = prev[key] as Props | undefined;
    if (!p) {
      d[key] = c;
      continue;
    }
    let out: Props | null = null;
    for (const prop of Object.keys(c)) {
      if (p[prop] !== c[prop]) (out ??= {})[prop] = c[prop];
    }
    if (out) d[key] = out;
  }
  for (const key of Object.keys(prev)) if (!(key in cur)) d[key] = { gone: true };
  return d;
}

export type Recorder = {
  send: (label: string, markT: number) => Promise<{ ok: boolean; frames: number; error?: string }>;
  stats: () => { avg: number; max: number; frames: number };
  stop: () => void;
};

export function startRecorder(): Recorder {
  const frames: Frame[] = [];
  const events: Ev[] = [];
  const perf: Ev[] = [];
  let baseline: Snap = {};
  let last: Snap = {};
  let prevT = performance.now();
  let raf = 0;
  let stopped = false;
  const ids = new WeakMap<Element, string>();
  let nextId = 1;
  const pendingMut: string[] = [];
  let pendingMutN = 0;
  const costs: number[] = [];

  const idOf = (el: Element) => {
    let id = ids.get(el);
    if (!id) {
      id = `s${nextId++}`;
      ids.set(el, id);
    }
    return id;
  };
  const desc = (n: EventTarget | Node | null): string => {
    if (!(n instanceof Element)) return n ? "#text" : "null";
    const cls = typeof n.className === "string" ? n.className.split(" ")[0] : "";
    const slide = n.closest(".car-slide");
    return `${n.tagName.toLowerCase()}${cls ? "." + cls : ""}${slide ? "@" + idOf(slide) : ""}`;
  };
  const inPanel = (n: EventTarget | null) =>
    n instanceof Element && !!n.closest("[data-flashlog-panel]");

  // ---- mutations (only inside the carousel rows) -------------------------
  const mo = new MutationObserver((recs) => {
    for (const rec of recs) {
      const tgt = rec.target;
      const el = tgt instanceof Element ? tgt : tgt.parentElement;
      if (!el || !el.closest(".car-row")) continue;
      pendingMutN++;
      if (pendingMut.length >= MAX_MUT) continue;
      if (rec.type === "attributes") {
        const now = el.getAttribute(rec.attributeName ?? "");
        pendingMut.push(
          `a ${desc(el)} ${rec.attributeName}: ${String(rec.oldValue).slice(0, 60)} -> ${String(now).slice(0, 60)}`,
        );
      } else if (rec.type === "childList") {
        pendingMut.push(
          `c ${desc(el)} +${Array.from(rec.addedNodes).map(desc).join(",")} -${Array.from(rec.removedNodes).map(desc).join(",")}`,
        );
      }
    }
  });
  mo.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeOldValue: true,
  });

  // ---- input events ------------------------------------------------------
  const pushEv = (e: Event) => {
    if (inPanel(e.target)) return;
    const pe = e as PointerEvent;
    const te = e as TouchEvent;
    const row: Ev = {
      t: r1(e.timeStamp || performance.now()),
      k: e.type,
      tgt: desc(e.target),
    };
    if (pe.pointerType) row.pt = pe.pointerType;
    if (typeof pe.clientX === "number") {
      row.x = Math.round(pe.clientX);
      row.y = Math.round(pe.clientY);
    }
    if (te.touches) row.n = te.touches.length;
    if (e.cancelable === false) row.nc = 1;
    if (e.defaultPrevented) row.dp = 1;
    events.push(row);
  };
  const evTypes = [
    "pointerdown", "pointerup", "pointercancel", "touchstart", "touchend", "touchcancel",
    "mousedown", "mouseup", "click", "focusin", "focusout", "contextmenu", "visibilitychange",
  ];
  for (const t of evTypes) window.addEventListener(t, pushEv, { capture: true, passive: true });
  // moves are throttled: one every 50ms
  let lastMove = 0;
  const moveEv = (e: Event) => {
    if (e.timeStamp - lastMove < 50) return;
    lastMove = e.timeStamp;
    pushEv(e);
  };
  for (const t of ["pointermove", "touchmove", "mouseover"])
    window.addEventListener(t, moveEv, { capture: true, passive: true });
  const vis = () => events.push({ t: r1(performance.now()), k: "vis:" + document.visibilityState });
  document.addEventListener("visibilitychange", vis);

  // ---- performance observers --------------------------------------------
  const obs: PerformanceObserver[] = [];
  const observe = (type: string, map: (e: PerformanceEntry) => Ev, extra?: object) => {
    try {
      const o = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) perf.push(map(e));
      });
      o.observe({ type, buffered: false, ...extra } as PerformanceObserverInit);
      obs.push(o);
    } catch {
      /* unsupported entry type */
    }
  };
  /* eslint-disable @typescript-eslint/no-explicit-any */
  observe("long-animation-frame", (e: any) => ({
    t: r1(e.startTime),
    k: "loaf",
    dur: r1(e.duration),
    block: r1(e.blockingDuration ?? 0),
    renderStart: r1(e.renderStart ?? 0),
    styleStart: r1(e.styleAndLayoutStart ?? 0),
    firstUI: r1(e.firstUIEventTimestamp ?? 0),
    scripts: (e.scripts ?? []).slice(0, 8).map((s: any) => ({
      inv: String(s.invoker ?? "").slice(0, 60),
      type: s.invokerType,
      fn: s.sourceFunctionName,
      src: String(s.sourceURL ?? "").slice(-60),
      dur: r1(s.duration),
      forced: r1(s.forcedStyleAndLayoutDuration ?? 0),
    })),
  }));
  observe("longtask", (e: any) => ({ t: r1(e.startTime), k: "longtask", dur: r1(e.duration) }));
  observe(
    "event",
    (e: any) => ({
      t: r1(e.startTime),
      k: "evtiming",
      name: e.name,
      dur: r1(e.duration),
      procStart: r1(e.processingStart),
      procEnd: r1(e.processingEnd),
    }),
    { durationThreshold: 16 },
  );
  observe("layout-shift", (e: any) => ({
    t: r1(e.startTime),
    k: "layout-shift",
    value: e.value,
    recent: e.hadRecentInput ? 1 : 0,
    src: (e.sources ?? []).slice(0, 4).map((s: any) => desc(s.node)),
  }));
  /* eslint-enable @typescript-eslint/no-explicit-any */

  // ---- per-frame sampler -------------------------------------------------
  const cs = (el: Element, p: Props, pre: string, rect: boolean) => {
    const s = getComputedStyle(el);
    p[pre + "op"] = s.opacity;
    p[pre + "vis"] = s.visibility;
    p[pre + "tf"] = s.transform;
    p[pre + "filter"] = s.filter;
    p[pre + "mask"] = s.maskImage !== "none" && s.maskImage !== "" ? 1 : 0;
    p[pre + "clip"] = s.clipPath;
    p[pre + "wc"] = s.willChange;
    p[pre + "shadow"] = s.boxShadow !== "none" ? 1 : 0;
    p[pre + "z"] = s.zIndex;
    p[pre + "disp"] = s.display;
    if (rect) {
      const b = el.getBoundingClientRect();
      p[pre + "rect"] = `${r1(b.left)},${r1(b.top)},${r1(b.width)},${r1(b.height)}`;
    }
  };
  const animStr = (anims: Animation[]) =>
    anims
      .map((a) => {
        const k = a.constructor.name.replace("Animation", "").replace("CSS", "css");
        const nm =
          (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.id;
        return `${k}:${nm}:${a.playState}@${Math.round(Number(a.currentTime ?? 0))}`;
      })
      .join(" | ");
  const dataStr = (el: Element) =>
    Array.from(el.attributes)
      .filter((a) => a.name.startsWith("data-") && a.name !== "data-fc")
      .map((a) => `${a.name.slice(5)}=${a.value}`)
      .join(" ");

  const sample = (): Snap => {
    const cur: Snap = {};
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rows = document.querySelectorAll(".car-row");
    const rowAnims = new Map<Element, string[]>();
    rows.forEach((row, i) => {
      const key = `row${i}`;
      const p: Props = {};
      const s = getComputedStyle(row);
      p.mask = s.maskImage !== "none" && s.maskImage !== "" ? 1 : 0;
      p.clip = s.clipPath;
      p.data = dataStr(row);
      p.kids = row.childElementCount;
      let anims: Animation[] = [];
      try {
        anims = row.getAnimations({ subtree: true });
      } catch {
        /* old engine */
      }
      p.nanim = anims.length;
      p.anim = animStr(anims.filter((a) => !(a.effect as KeyframeEffect | null)?.target?.closest(".car-slide")));
      for (const a of anims) {
        const tgt = (a.effect as KeyframeEffect | null)?.target;
        const slide = tgt?.closest(".car-slide");
        if (slide) {
          const list = rowAnims.get(slide) ?? [];
          list.push(a.playState + ":" + String((a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? a.id) + "@" + Math.round(Number(a.currentTime ?? 0)) + ":" + desc(tgt ?? null));
          rowAnims.set(slide, list);
        }
      }
      cur[key] = p;
    });
    let count = 0;
    document.querySelectorAll(".car-slide").forEach((slide) => {
      const b = slide.getBoundingClientRect();
      if (b.width === 0 || b.right < 0 || b.left > vw || b.bottom < 0 || b.top > vh) return;
      if (count++ >= MAX_SLIDES) return;
      const id = idOf(slide);
      const p: Props = {};
      cs(slide, p, "", true);
      p.data = dataStr(slide);
      p.title = slide.querySelector(".fc-title")?.textContent?.trim().slice(0, 24) ?? "";
      p.anims = (rowAnims.get(slide) ?? []).join(" | ");
      p.focus = slide.matches(":focus-within") ? 1 : 0;
      p.hover = slide.matches(":hover") ? 1 : 0;
      p.active = slide.matches(":active") ? 1 : 0;
      cur[id] = p;
      const layers: [string, string, boolean][] = [
        ["host", ".car-host", false],
        ["ringFrame", ".ring-frame", true],
        ["ringGlow", ".ring-glow", false],
        ["ringSurface", ".ring-surface", false],
        ["clip", ".car-clip", false],
        ["blur", "[data-peek-blur]", true],
        ["blurCopy", ".car-peek-blur-copy", false],
        ["face", ".fc-face", true],
        ["img", ".fc-media", false],
        ["video", "video", false],
        ["canvas", "canvas", false],
      ];
      for (const [name, sel, rect] of layers) {
        const el = slide.querySelector(sel);
        if (!el) continue;
        const lp: Props = {};
        cs(el, lp, "", rect);
        if (el instanceof HTMLVideoElement) {
          lp.ready = el.readyState;
          lp.paused = el.paused ? 1 : 0;
        }
        if (el instanceof HTMLImageElement) lp.loaded = el.complete && el.naturalWidth > 0 ? 1 : 0;
        lp.dataAttrs = dataStr(el);
        cur[`${id}:${name}`] = lp;
      }
    });
    return cur;
  };

  const tick = (rafTs: number) => {
    if (stopped) return;
    const t0 = performance.now();
    let cur: Snap = last;
    try {
      cur = sample();
    } catch {
      /* keep last */
    }
    const d = diff(last, cur);
    last = cur;
    const t = r1(t0);
    const f: Frame = { t, r: r1(rafTs), dt: r1(t0 - prevT), cost: 0, d };
    if (pendingMutN) {
      f.mn = pendingMutN;
      f.m = pendingMut.splice(0);
      pendingMutN = 0;
    }
    prevT = t0;
    frames.push(f);
    f.cost = r1(performance.now() - t0);
    costs.push(f.cost);
    if (costs.length > 240) costs.shift();
    const cutoff = t0 - KEEP_MS;
    while (frames.length && frames[0].t < cutoff) {
      applyDelta(baseline, frames[0].d);
      frames.shift();
    }
    while (events.length && events[0].t < cutoff) events.shift();
    while (perf.length && perf[0].t < cutoff - 500) perf.shift();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  // ---- metadata ----------------------------------------------------------
  const gpu = (() => {
    try {
      const c = document.createElement("canvas");
      const gl = (c.getContext("webgl") || c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      const out = ext
        ? `${gl!.getParameter(ext.UNMASKED_VENDOR_WEBGL)} / ${gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)}`
        : gl
          ? "webgl, no debug info"
          : "no webgl";
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      return out;
    } catch (e) {
      return "gpu error " + String(e);
    }
  })();
  const meta = () => {
    const mm = (q: string) => window.matchMedia(q).matches;
    const vv = window.visualViewport;
    return {
      ua: navigator.userAgent,
      dpr: window.devicePixelRatio,
      screen: `${screen.width}x${screen.height}`,
      inner: `${window.innerWidth}x${window.innerHeight}`,
      visual: vv ? `${r1(vv.width)}x${r1(vv.height)} scale ${r1(vv.scale)} off ${r1(vv.offsetLeft)},${r1(vv.offsetTop)}` : null,
      hover: mm("(hover: hover)"),
      pointerFine: mm("(pointer: fine)"),
      anyHover: mm("(any-hover: hover)"),
      anyPointerFine: mm("(any-pointer: fine)"),
      reducedMotion: mm("(prefers-reduced-motion: reduce)"),
      gpu,
      visibility: document.visibilityState,
      url: location.search,
      tapab: sessionStorage.getItem("tapab"),
      cores: navigator.hardwareConcurrency,
      mem: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null,
    };
  };

  const stats = () => {
    if (!costs.length) return { avg: 0, max: 0, frames: frames.length };
    const sum = costs.reduce((a, b) => a + b, 0);
    return { avg: r1(sum / costs.length), max: r1(Math.max(...costs)), frames: frames.length };
  };

  return {
    stats,
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      mo.disconnect();
      obs.forEach((o) => o.disconnect());
      for (const t of evTypes) window.removeEventListener(t, pushEv, { capture: true });
      for (const t of ["pointermove", "touchmove", "mouseover"])
        window.removeEventListener(t, moveEv, { capture: true });
      document.removeEventListener("visibilitychange", vis);
    },
    async send(label, markT) {
      const from = markT - WINDOW_MS;
      const base: Snap = JSON.parse(JSON.stringify(baseline));
      const out: Frame[] = [];
      for (const f of frames) {
        if (f.t > markT) break;
        if (f.t < from) applyDelta(base, f.d);
        else out.push(f);
      }
      const body = {
        label,
        wall: new Date().toISOString(),
        markT: r1(markT),
        windowMs: WINDOW_MS,
        meta: meta(),
        self: stats(),
        baseline: base,
        frames: out,
        events: events.filter((e) => e.t >= from && e.t <= markT + 50),
        perf: perf.filter((e) => e.t >= from - 200 && e.t <= markT + 200),
      };
      try {
        const res = await fetch("/api/dev/flash-log", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) return { ok: false, frames: out.length, error: `HTTP ${res.status}` };
        return { ok: true, frames: out.length };
      } catch (e) {
        return { ok: false, frames: out.length, error: String(e) };
      }
    },
  };
}
