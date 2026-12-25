/**
 * Characterization of the Work Playground canvas (pf-h2p.59): the safety net for
 * splitting infinite-canvas.tsx. It drives the real page through fixed input
 * scripts and records geometry, state and canvas pixels at each checkpoint, so a
 * refactor can be compared against runs of the old code.
 *
 * Determinism comes from the script, not from production hooks: Playwright's
 * paused clock drives rAF, timers and performance.now; Math.random is seeded;
 * Event.timeStamp reads the same clock; tile videos never play. Network and
 * image decoding stay real, so the script waits for them with the clock stopped.
 * State comes from the dev-only `window.__canvasProto`, so serve the page with
 * the dev server and local media (never production media):
 *
 *   MEDIA_ORIGIN=local pnpm exec next dev -p 3231
 *   node scripts/characterize-canvas.mjs record --port 3231 --out <dir>
 *   node scripts/characterize-canvas.mjs compare <base1> <base2> ... -- <after1> ...
 *
 * Record several runs of the old code first: the spread between them is the
 * noise allowance. `compare` exits 1 when an "after" run leaves it.
 *
 * Flags (record): --port <n> --out <dir> --only <name,name> --headed
 *   --dpr <n>     device scale factor (default 1)
 *   --live-video  tile videos really play; runs only the live-* scenarios and
 *                 records which videos exist, which play and whether frames
 *                 reach the GPU. State only: video pixels depend on real time.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const ROUTE = "/work/work-playground";
const FRAME_MS = 16;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const ANDROID = { width: 412, height: 915 };
/**
 * Fields that measure real elapsed time, not behaviour. videoUploads and
 * version count decoded frames, so they follow the real clock (live mode; the
 * stubbed mode's occasional poster frame is just as load dependent).
 */
const IGNORED = new Set([
  "textureLoadMs",
  "warmMs",
  "warmAt",
  "currentTime",
  "videoUploads",
  "version",
]);
const LIVE = process.argv.includes("--live-video");
/**
 * The smallest allowance for a number, on top of which the baseline spread
 * applies. Layout and timing fields jitter by a fraction of a px or a ms (the
 * paused clock is not exact to the millisecond); anything else is near exact.
 */
const COARSE =
  /left|top|width|height|scroll|Scroll|openTarget|openBase|Ms|cameraZ|Speed/;
const COARSE_FLOOR = 1;
const FINE_FLOOR = 0.0015;
/** Everything over the canvas is hidden for the pixel capture. */
const PIXEL_STYLE = `
  .cv-viewer, .cv-reader__pill, .cv-hover-tag, .wd-nav-dock, nextjs-portal,
  .ring-host, section.fixed { visibility: hidden !important; }
`;

function seedPage(live) {
  let seed = 0x2f6e2b1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Object.defineProperty(Event.prototype, "timeStamp", {
    configurable: true,
    get: () => performance.now(),
  });
  if (!live) {
    HTMLMediaElement.prototype.play = function play() {
      this.pause();

      return Promise.resolve();
    };
  }

  // The hide/show scenario flips this and dispatches visibilitychange.
  Object.defineProperty(Document.prototype, "hidden", {
    configurable: true,
    get: () => window.__hidden === true,
  });

  try {
    window.localStorage.setItem("theme", "day");
    window.localStorage.setItem("theme-day-phase", "day");
  } catch {
    // Storage can be blocked; the run still records.
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function open(browser, base, options) {
  const {
    viewport = DESKTOP,
    touch = false,
    reduced = false,
    start = ROUTE,
  } = options;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: Number(flag("--dpr", "1")),
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: reduced ? "reduce" : "no-preference",
    colorScheme: "light",
    locale: "en-US",
    timezoneId: "UTC",
  });
  const problems = [];

  await context.addInitScript(seedPage, LIVE);
  await context.route(/\.r2\.dev\/|blob\.vercel-storage\.com/, (route) => {
    problems.push(`blocked production media: ${route.request().url()}`);

    return route.abort();
  });

  const page = await context.newPage();
  const pending = new Set();

  page.on("request", (request) => pending.add(request));
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    const text = message.text();

    if (message.type() === "error" || /THREE\.|WebGL|Shader/i.test(text)) {
      problems.push(`console.${message.type()}: ${text.slice(0, 300)}`);
    }
  });

  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);

  const run = { context, page, pending, problems, shots: {}, states: {} };

  await page.goto(base + start, { waitUntil: "load" });
  await settle(run, 1500);

  return run;
}

/**
 * No video is still loading or seeking. Media loads on the real clock, so
 * without this a frame lands before or after a checkpoint by chance.
 */
const mediaReady = (run) =>
  run.page.evaluate(() =>
    [...document.querySelectorAll("video")].every(
      (video) =>
        !video.getAttribute("src") ||
        video.error !== null ||
        (video.readyState >= 2 && !video.seeking),
    ),
  );

async function media(run, limitMs = 4000) {
  const began = Date.now();

  while (Date.now() - began < limitMs && !(await mediaReady(run))) {
    await sleep(15);
  }
}

/** Real time, clock stopped: wait for the network and decoding to go quiet. */
async function settle(run, quietMs = 250, limitMs = 8000) {
  const began = Date.now();
  let quietSince = Date.now();

  while (Date.now() - began < limitMs) {
    // An open media range request never "finishes", so videos are judged by
    // their readyState and their requests are not counted.
    const busy = [...run.pending].some((r) => r.resourceType() !== "media");

    if (busy || !(await mediaReady(run))) quietSince = Date.now();
    if (Date.now() - quietSince >= quietMs) return;
    await sleep(25);
  }
}

async function step(run, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += FRAME_MS) {
    await run.page.clock.runFor(FRAME_MS);
    await media(run);
  }
}

const proto = (run) => run.page.evaluate(() => window.__canvasProto ?? null);

async function until(run, test, limitMs = 20_000) {
  for (let elapsed = 0; elapsed < limitMs; elapsed += FRAME_MS * 4) {
    if (test(await proto(run))) return;
    await step(run, FRAME_MS * 4);
    await settle(run, 30);
  }

  throw new Error("condition not reached");
}

async function snap(run, name, { pixels = true } = {}) {
  const state = await run.page.evaluate(() => {
    const rect = (element) => {
      if (!element) return null;
      const { left, top, width, height } = element.getBoundingClientRect();

      return { left, top, width, height };
    };
    const data = (element) => (element ? { ...element.dataset } : null);
    const one = (selector) => document.querySelector(selector);
    const tag = one(".cv-hover-tag");
    const viewer = one(".cv-viewer");

    return {
      path: location.pathname,
      canvas: window.__canvasProto ?? null,
      reader: data(one(".cv-reader")),
      surface: data(one(".cv-surface")),
      host: rect(one(".cv-webgl-host")),
      hoverTag: tag
        ? {
            text: tag.textContent,
            visible: tag.dataset.visible ?? null,
            transform: tag.style.transform,
          }
        : null,
      viewer: viewer
        ? {
            label: viewer.getAttribute("aria-label"),
            caption: one(".cv-viewer__caption")?.textContent ?? null,
          }
        : null,
      focus: document.activeElement?.getAttribute("class") ?? null,
    };
  });

  run.states[name] = state;

  if (LIVE) {
    state.videos = await videoStates(run);
    pixels = false;
  }

  if (pixels) {
    run.shots[name] = await run.page.screenshot({ style: PIXEL_STYLE });
  }
}

/** Every video element in the page: which clip, and whether it is playing. */
async function videoStates(run) {
  const read = () =>
    run.page.evaluate(() =>
      [...document.querySelectorAll(".cv-webgl-host video")].map((video) => ({
        src: (video.getAttribute("src") ?? "").split("/").slice(-2).join("/"),
        playing: !video.paused,
        ready: video.readyState >= 2,
        time: video.currentTime,
      })),
    );
  const first = await read();

  await sleep(250);

  // "advancing" proves a playing clip really decodes, not just un-paused.
  return (await read())
    .map(({ time, ...video }, i) => ({
      ...video,
      advancing: time !== first[i]?.time,
    }))
    .sort((a, b) => a.src.localeCompare(b.src));
}

async function introDone(run) {
  await until(run, (state) => state?.introEnded === true);
  await step(run, 1500);
  await settle(run);
}

/** The whole visible tile nearest the middle of the canvas, in page px. */
async function centreTile(run, offset = 0) {
  const { rects, host } = await run.page.evaluate(() => {
    const box = document
      .querySelector(".cv-webgl-host")
      .getBoundingClientRect();

    return {
      rects: window.__canvasProto.rects,
      host: {
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
      },
    };
  });
  const distance = (r) =>
    Math.hypot(
      r.left + r.width / 2 - host.width / 2,
      r.top + r.height / 2 - host.height / 2,
    );
  const tile = [...rects].sort((a, b) => distance(a) - distance(b))[offset];

  return {
    x: host.left + tile.left + tile.width / 2,
    y: host.top + tile.top + tile.height / 2,
  };
}

async function sample(run, prefix, times, options) {
  let at = 0;

  for (const time of times) {
    await step(run, time - at);
    await settle(run, 200, 3000);
    at = time;
    await snap(run, `${prefix}@${time}`, options);
  }
}

async function openTile(run) {
  const tile = await centreTile(run);

  await run.page.mouse.click(tile.x, tile.y);
  await settle(run);
}

async function touch(run, points) {
  const session = await run.context.newCDPSession(run.page);
  const send = (type, point) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: point ? [{ x: point[0], y: point[1] }] : [],
    });

  await send("touchStart", points[0]);

  for (const point of points.slice(1)) {
    await step(run, FRAME_MS);
    await send("touchMove", point);
    // Chrome delivers touch moves on its own (real) frame; wait for it.
    await sleep(40);
  }

  await step(run, FRAME_MS);
  await send("touchEnd");
  await sleep(40);
  await session.detach();
}

const line = (from, to, count) =>
  Array.from({ length: count + 1 }, (_, i) => [
    from[0] + ((to[0] - from[0]) * i) / count,
    from[1] + ((to[1] - from[1]) * i) / count,
  ]);

async function phoneScenario(run) {
  const { width, height } = run.page.viewportSize();
  const mid = [width / 2, height / 2];

  await introDone(run);
  await snap(run, "idle");
  await touch(run, line(mid, [mid[0] - 120, mid[1] - 160], 8));
  await sample(run, "flick", [100, 400, 1600]);

  const tile = await centreTile(run);

  await touch(run, [[tile.x, tile.y]]);
  await settle(run);
  await sample(run, "tap-open", [100, 300, 900, 1800]);
  await touch(run, line(mid, [30, mid[1]], 8));
  await settle(run);
  await sample(run, "swipe-next", [200, 1200]);
  await run.page.keyboard.press("Escape");
  await settle(run);
  await sample(run, "close", [100, 400, 1500]);
  // The stepped close ends on a Web Animation, which runs on real time.
  await sleep(1200);
  await sample(run, "closed", [300]);
}

const SCENARIOS = {
  intro: {
    async play(run) {
      await until(run, (state) => state && state.introMs >= 0);
      await sample(
        run,
        "intro",
        [0, 200, 400, 600, 800, 1000, 1300, 1600, 2000, 2500, 3200, 4500],
      );
      await introDone(run);
      await sample(run, "idle", [0, 1250, 2500, 3750]);
    },
  },
  drag: {
    async play(run) {
      const { mouse } = run.page;

      await introDone(run);
      await mouse.move(900, 500);
      await mouse.down();

      for (let i = 1; i <= 10; i += 1) {
        await mouse.move(900 - i * 30, 500 - i * 16);
        await sleep(40);
        await step(run, FRAME_MS);
      }

      await snap(run, "dragging");
      await mouse.up();
      await sample(run, "glide", [50, 200, 600, 2500]);
      await mouse.wheel(0, 500);
      await sample(run, "wheel-y", [50, 300, 1500]);
      await mouse.wheel(-400, -200);
      await sample(run, "wheel-xy", [50, 1500]);
    },
  },
  hover: {
    async play(run) {
      await introDone(run);

      const first = await centreTile(run);

      await run.page.mouse.move(first.x, first.y);
      await sample(run, "hover", [50, 250, 800]);

      const next = await centreTile(run, 1);

      await run.page.mouse.move(next.x, next.y);
      await sample(run, "hover-next", [100, 800]);
      await run.page.mouse.move(2, 450);
      await sample(run, "hover-out", [100, 800]);
    },
  },
  "open-close": {
    async play(run) {
      await introDone(run);
      await openTile(run);
      await sample(run, "open", [50, 150, 300, 500, 900, 2000]);
      await run.page.keyboard.press("ArrowRight");
      await settle(run);
      await sample(run, "step", [800]);
      await run.page.keyboard.press("ArrowLeft");
      await settle(run);
      await step(run, 800);
      await run.page.keyboard.press("Escape");
      await settle(run);
      await sample(run, "close", [50, 150, 300, 500, 900, 2000]);
    },
  },
  reverse: {
    async play(run) {
      await introDone(run);
      await openTile(run);
      await step(run, 160);
      await snap(run, "mid-open");
      await run.page.keyboard.press("Escape");
      await settle(run);
      await sample(run, "reversed", [50, 200, 500, 1500]);
      await openTile(run);
      await step(run, 1500);
      await run.page.keyboard.press("Escape");
      await step(run, 120);

      const tile = await centreTile(run);

      await run.page.mouse.click(tile.x, tile.y);
      await settle(run);
      await sample(run, "reopen-mid-close", [100, 600, 1800]);
    },
  },
  "double-click": {
    async play(run) {
      await introDone(run);

      const tile = await centreTile(run);

      await run.page.mouse.dblclick(tile.x, tile.y);
      await settle(run);
      await sample(run, "double", [100, 600, 2000]);
    },
  },
  keyboard: {
    async play(run) {
      const { keyboard } = run.page;

      await introDone(run);
      await keyboard.press("Tab");
      await run.page.evaluate(() =>
        document.querySelector(".cv-surface").blur(),
      );
      await keyboard.press("Tab");
      await run.page.evaluate(() =>
        document.querySelector(".cv-surface").focus(),
      );
      await sample(run, "focus", [500]);
      await keyboard.press("ArrowRight");
      await sample(run, "arrow-right", [100, 800]);
      await keyboard.press("ArrowDown");
      await sample(run, "arrow-down", [800]);
      await keyboard.press("Enter");
      await settle(run);
      await sample(run, "enter", [150, 1800]);
      await keyboard.press("Escape");
      await settle(run);
      await sample(run, "escape", [150, 1800]);
      await keyboard.press("Escape");
      await sample(run, "clear", [500]);
    },
  },
  history: {
    start: "/work",
    async play(run) {
      const { page } = run;
      const visit = async (name, action) => {
        await action();

        // Route changes need both real time (chunks) and clock time (exit).
        for (let i = 0; i < 8; i += 1) {
          await settle(run, 200);
          await step(run, 500);
        }

        await snap(run, name, { pixels: false });
      };

      await step(run, 3000);
      await visit("enter", () =>
        page.evaluate((href) => {
          document.querySelector(`a[href="${href}"]`).click();
        }, ROUTE),
      );
      await visit("back", () => page.evaluate(() => history.back()));
      await visit("forward", () => page.evaluate(() => history.forward()));
    },
  },
  resize: {
    async play(run) {
      await introDone(run);

      for (const [width, height] of [
        [1200, 800],
        [900, 700],
        [700, 900],
        [1440, 900],
      ]) {
        await run.page.setViewportSize({ width, height });
        await settle(run);
        await sample(run, `idle-${width}x${height}`, [600]);
      }

      await openTile(run);
      await step(run, 1500);
      await run.page.setViewportSize({ width: 1000, height: 750 });
      await settle(run);
      await sample(run, "open-resized", [800]);
      await run.page.keyboard.press("Escape");
      await settle(run);
      await sample(run, "close-resized", [150, 1800]);
    },
  },
  reduced: {
    reduced: true,
    async play(run) {
      await introDone(run);
      await sample(run, "idle", [0, 1250]);
      await openTile(run);
      await sample(run, "open", [50, 200, 1500]);
      await run.page.keyboard.press("Escape");
      await settle(run);
      await sample(run, "close", [50, 200, 1500]);
    },
  },
  pointer: { play: pointerScenario },
  "pointer-reduced": { reduced: true, play: pointerScenario },
  focus: { play: focusScenario },
  "focus-reduced": { reduced: true, play: focusScenario },
  "phone-412-reduced": {
    viewport: ANDROID,
    touch: true,
    reduced: true,
    play: phoneScenario,
  },
  "phone-390": { viewport: PHONE, touch: true, play: phoneScenario },
  "phone-412": { viewport: ANDROID, touch: true, play: phoneScenario },
};

/**
 * What holds focus after each of `count` presses of `key`, so a change to the
 * page's tab order or to what the surface does on focus shows.
 */
async function tabOrder(run, name, key, count) {
  const order = [];

  for (let i = 0; i < count; i += 1) {
    await run.page.keyboard.press(key);
    await step(run, FRAME_MS);
    order.push(
      await run.page.evaluate(() => {
        const element = document.activeElement;
        const surface = document.querySelector(".cv-surface");
        const label =
          element?.getAttribute("aria-label") ??
          element?.textContent?.trim() ??
          "";

        return {
          element: `${element?.tagName}:${label.slice(0, 40)}`,
          tileFocus: surface?.dataset.tileFocus ?? null,
          selected: window.__canvasProto.hoverIndex,
        };
      }),
    );
  }

  run.states[name] = { order };
}

/** Pointer passes over several tiles, one frame apart and without settling. */
async function sweep(run, tiles) {
  for (const tile of tiles) {
    await run.page.mouse.move(tile.x, tile.y, { steps: 3 });
    await step(run, FRAME_MS * 2);
  }
}

async function pointerScenario(run) {
  const { mouse } = run.page;
  const { width, height } = run.page.viewportSize();

  await introDone(run);
  await step(run, 1500);

  const tiles = [];

  for (let i = 0; i < 6; i += 1) tiles.push(await centreTile(run, i));

  await sweep(run, tiles);
  await snap(run, "swept");
  await sample(run, "swept", [100, 400, 900]);
  await sweep(run, [...tiles].reverse());
  await mouse.move(width - 3, height - 3);
  await sample(run, "corner", [50, 500]);
  await mouse.move(tiles[0].x, tiles[0].y);
  await sample(run, "rest", [120, 260, 700]);
  // Off the viewport: the surface gets pointerleave.
  await mouse.move(-20, -20);
  await sample(run, "left-window", [50, 300, 900]);

  // Hover while dragging.
  await mouse.move(tiles[0].x, tiles[0].y);
  await step(run, 400);
  await mouse.down();

  for (let i = 1; i <= 8; i += 1) {
    await mouse.move(tiles[0].x - i * 25, tiles[0].y - i * 12);
    await sleep(40);
    await step(run, FRAME_MS);
  }

  await snap(run, "drag-held");
  await mouse.up();
  await sample(run, "drag-released", [100, 600, 2500]);

  // Wheel while resting on a tile.
  const tile = await centreTile(run);

  await mouse.move(tile.x, tile.y);
  await sample(run, "before-wheel", [600]);
  await mouse.wheel(0, 300);
  await sample(run, "wheel", [50, 300, 800, 2500]);

  await setHidden(run, true);
  await step(run, 500);
  await snap(run, "tab-hidden");
  await setHidden(run, false);
  await sample(run, "tab-shown", [100, 2500]);
}

async function focusScenario(run) {
  const { keyboard, mouse } = run.page;

  await introDone(run);
  await step(run, 1500);
  await tabOrder(run, "tab-order", "Tab", 14);
  await tabOrder(run, "tab-order-back", "Shift+Tab", 14);

  // Walk until the surface itself holds focus.
  for (let i = 0; i < 30; i += 1) {
    const there = await run.page.evaluate(() =>
      document.activeElement?.classList.contains("cv-surface"),
    );

    if (there) break;
    await keyboard.press("Tab");
    await step(run, FRAME_MS);
  }

  await sample(run, "tabbed", [100, 500, 2500]);

  for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
    await keyboard.press(key);
    await sample(run, key, [200, 800]);
  }

  // A second arrow mid-glide retargets from where the first one got to.
  await keyboard.press("ArrowRight");
  await step(run, 200);
  await keyboard.press("ArrowRight");
  await sample(run, "double-arrow", [100, 900]);

  // Enter opens mid-glide, then again from rest.
  await keyboard.press("ArrowDown");
  await step(run, 200);
  await keyboard.press("Enter");
  await settle(run);
  await sample(run, "open", [150, 1800]);
  await keyboard.press("Escape");
  await settle(run);
  await sample(run, "close", [150, 900, 1800]);
  await sleep(1200);
  await sample(run, "returned", [2500]);
  await keyboard.press("ArrowRight");
  await sample(run, "after-close-arrow", [900]);

  // Pointer takes over, then the keyboard takes it back.
  const tile = await centreTile(run, 2);

  await mouse.move(tile.x, tile.y);
  await sample(run, "pointer-takes-over", [100, 600]);
  await keyboard.press("ArrowRight");
  await sample(run, "arrow-after-pointer", [200, 900]);
  await mouse.wheel(0, 120);
  await sample(run, "wheel-after-focus", [100, 2500]);
}

/** A visible tile showing a video, nearest the middle, in page px. */
async function videoTile(run) {
  for (let offset = 0; offset < 12; offset += 1) {
    const found = await run.page.evaluate((n) => {
      const host = document.querySelector(".cv-webgl-host");
      const box = host.getBoundingClientRect();
      const ids = [...host.querySelectorAll("video")].map(
        (v) => v.getAttribute("src") ?? "",
      );
      const distance = (r) =>
        Math.hypot(
          r.left + r.width / 2 - box.width / 2,
          r.top + r.height / 2 - box.height / 2,
        );
      const tile = window.__canvasProto.rects
        .filter((r) => ids.some((src) => src.includes(`/${r.id}/`)))
        .sort((a, b) => distance(a) - distance(b))[n];

      return tile
        ? {
            x: box.left + tile.left + tile.width / 2,
            y: box.top + tile.top + tile.height / 2,
          }
        : null;
    }, offset);
    const size = run.page.viewportSize();

    if (
      found &&
      found.x > 10 &&
      found.y > 10 &&
      found.x < size.width - 10 &&
      found.y < size.height - 90
    ) {
      return found;
    }
  }

  throw new Error("no video tile on screen");
}

async function setHidden(run, hidden) {
  await run.page.evaluate((value) => {
    window.__hidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

/** Let the one-start-per-check budget fill, and real playback run. */
async function fill(run) {
  await step(run, 3200);
  await settle(run);
}

async function liveScenario(run) {
  const touchRun = run.page.viewportSize().width < 768;

  await introDone(run);
  await fill(run);
  await snap(run, "playing");
  await setHidden(run, true);
  await step(run, 300);
  await snap(run, "hidden");
  await setHidden(run, false);
  await fill(run);
  await snap(run, "shown");

  const tile = await videoTile(run);

  if (touchRun) await touch(run, [[tile.x, tile.y]]);
  else {
    await run.page.mouse.move(tile.x, tile.y);
    await step(run, 600);
    await settle(run);
    await snap(run, "hover-warm");
    await run.page.mouse.click(tile.x, tile.y);
  }

  await settle(run);
  await sample(run, "open", [150, 900, 2500]);
  await setHidden(run, true);
  await step(run, 300);
  await snap(run, "open-hidden");
  await setHidden(run, false);
  await step(run, 800);
  await settle(run);
  await snap(run, "open-shown");
  await run.page.keyboard.press("Escape");
  await settle(run);
  await sample(run, "close", [150, 900, 2500]);
  await sleep(1200);
  await fill(run);
  await snap(run, "closed");

  const { width, height } = run.page.viewportSize();
  const mid = [width / 2, height / 2];

  if (touchRun) await touch(run, line(mid, [20, 40], 8));
  else await run.page.mouse.wheel(1400, 900);

  await fill(run);
  await snap(run, "panned");
  // Leaving the route must leave no video behind.
  await run.page.evaluate(() =>
    document.querySelector('a[href="/work"], a[href="/"]').click(),
  );

  for (let i = 0; i < 8; i += 1) {
    await settle(run, 200);
    await step(run, 500);
  }

  await snap(run, "left");
}

const LIVE_SCENARIOS = {
  "live-desktop": { play: liveScenario },
  "live-phone-390": { viewport: PHONE, touch: true, play: liveScenario },
  "live-phone-412": { viewport: ANDROID, touch: true, play: liveScenario },
};

function flag(name, fallback) {
  const index = process.argv.indexOf(name);

  return index > -1 ? process.argv[index + 1] : fallback;
}

async function record() {
  const base = `http://localhost:${flag("--port", "3231")}`;
  const out = path.resolve(flag("--out", "canvas-characterization"));
  const only = flag("--only")?.split(",");
  const browser = await chromium.launch({
    headless: !process.argv.includes("--headed"),
    channel: "chromium",
    args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--hide-scrollbars"],
  });
  let failed = false;

  try {
    for (const [name, scenario] of Object.entries(
      LIVE ? LIVE_SCENARIOS : SCENARIOS,
    )) {
      if (only && !only.includes(name)) continue;

      const dir = path.join(out, name);
      const run = await open(browser, base, scenario);
      let error = null;

      try {
        await scenario.play(run);
      } catch (cause) {
        error = String(cause.stack ?? cause);
        failed = true;
      }

      await mkdir(dir, { recursive: true });
      await writeFile(
        path.join(dir, "record.json"),
        JSON.stringify(
          { error, problems: run.problems, states: run.states },
          null,
          1,
        ),
      );

      for (const [shot, buffer] of Object.entries(run.shots)) {
        await writeFile(path.join(dir, `${shot}.png`), buffer);
      }

      process.stdout.write(
        `${name}: ${Object.keys(run.states).length} checkpoints, ` +
          `${run.problems.length} console problems` +
          `${error ? `, FAILED ${error.split("\n")[0]}` : ""}\n`,
      );
      await run.context.close();
    }
  } finally {
    await browser.close();
  }

  if (failed) process.exitCode = 1;
}

function flatten(value, prefix, into) {
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (!IGNORED.has(key)) flatten(child, `${prefix}.${key}`, into);
    }

    // So an added or removed array entry shows even when the rest matches.
    if (Array.isArray(value)) into.set(`${prefix}.length`, value.length);
  } else {
    into.set(prefix, value);
  }

  return into;
}

/** Share of pixels that differ by more than a rounding step, 0..1. */
async function pixelDiff(a, b) {
  const read = (file) =>
    sharp(file).raw().toBuffer({ resolveWithObject: true });
  const [left, right] = await Promise.all([read(a), read(b)]);

  if (left.data.length !== right.data.length) return 1;

  const { channels } = left.info;
  let differing = 0;

  for (let i = 0; i < left.data.length; i += channels) {
    for (let c = 0; c < 3; c += 1) {
      if (Math.abs(left.data[i + c] - right.data[i + c]) > 2) {
        differing += 1;
        break;
      }
    }
  }

  return differing / (left.data.length / channels);
}

async function compare() {
  const args = process.argv.slice(3);
  const split = args.indexOf("--");
  const baselines = args.slice(0, split);
  const afters = args.slice(split + 1);

  if (split < 2 || afters.length === 0) {
    throw new Error("compare <base1> <base2> ... -- <after1> ...");
  }

  const names = await readdir(baselines[0]);
  let fields = 0;
  let noisyFields = 0;
  let shots = 0;
  let noisyShots = 0;
  let worstNoise = 0;
  let worstAfter = 0;
  const failures = [];

  for (const name of names) {
    const load = async (dir) =>
      JSON.parse(await readFile(path.join(dir, name, "record.json"), "utf8"));
    const before = await Promise.all(baselines.map(load));
    const flat = before.map((r) => flatten(r.states, "", new Map()));
    const keys = new Set(flat.flatMap((map) => [...map.keys()]));

    for (const dir of afters) {
      const after = await load(dir);
      const got = flatten(after.states, "", new Map());

      if (after.error) failures.push(`${name}: ${after.error.split("\n")[0]}`);
      for (const problem of after.problems) {
        if (!before.some((r) => r.problems.includes(problem))) {
          failures.push(`${name}: new ${problem}`);
        }
      }
      for (const key of got.keys()) {
        if (!keys.has(key)) failures.push(`${name}${key}: new field`);
      }

      for (const key of keys) {
        const seen = flat.map((map) => map.get(key));
        const value = got.get(key);
        const numeric = seen.every((v) => typeof v === "number");

        fields += 1;
        if (new Set(seen).size > 1) noisyFields += 1;

        let inside = seen.includes(value);

        if (!inside && numeric && typeof value === "number") {
          const low = Math.min(...seen);
          const high = Math.max(...seen);
          const floor = COARSE.test(key) ? COARSE_FLOOR : FINE_FLOOR;
          const margin = Math.max(high - low, floor);

          inside = value >= low - margin && value <= high + margin;
        }

        if (!inside) {
          failures.push(
            `${name}${key}: ${value} not in [${[...new Set(seen)].join(", ")}]`,
          );
        }
      }

      for (const file of await readdir(path.join(baselines[0], name))) {
        if (!file.endsWith(".png")) continue;

        const paths = baselines.map((b) => path.join(b, name, file));
        let noise = 0;

        for (let i = 0; i < paths.length; i += 1) {
          for (let j = i + 1; j < paths.length; j += 1) {
            noise = Math.max(noise, await pixelDiff(paths[i], paths[j]));
          }
        }

        const candidate = path.join(dir, name, file);
        let diff = 1;

        for (const reference of paths) {
          diff = Math.min(diff, await pixelDiff(reference, candidate));
        }

        shots += 1;
        if (noise > 0) noisyShots += 1;
        worstNoise = Math.max(worstNoise, noise);
        worstAfter = Math.max(worstAfter, diff);

        if (diff > Math.max(noise, 0.005) + 0.001) {
          failures.push(
            `${name}/${file}: ${(diff * 100).toFixed(2)}% pixels differ, ` +
              `noise ${(noise * 100).toFixed(2)}%`,
          );
        }
      }
    }
  }

  process.stdout.write(
    `fields compared ${fields}, noisy in baseline ${noisyFields}\n` +
      `shots compared ${shots}, noisy in baseline ${noisyShots}, ` +
      `worst noise ${(worstNoise * 100).toFixed(3)}%, ` +
      `worst after ${(worstAfter * 100).toFixed(3)}%\n` +
      `outside noise: ${failures.length}\n` +
      failures.slice(0, 40).join("\n") +
      "\n",
  );

  if (failures.length > 0) process.exitCode = 1;
}

const command = process.argv[2];

await (command === "compare" ? compare() : record());
