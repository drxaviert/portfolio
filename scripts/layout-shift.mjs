/**
 * Layout shift check: loads the site the way a slow phone does and fails when
 * anything on the page moves by itself (pf-h2p.81).
 *
 * Every case is a fresh browser profile on 4x CPU and slow 4G unless it says
 * otherwise, run `--runs` times. Two numbers per case:
 *
 * - score: Chrome's cumulative layout shift, the largest session window. The
 *   API does not see what is at opacity 0, and it can miss a picture that is
 *   cropped anew inside a card that stays put, hence the second one.
 * - re-crop: how many px the media box of a home card changed between its first
 *   frame and its last. The server's HTML must already have the final geometry.
 *
 * Serve a PRODUCTION build with local media, in its own folder so a running dev
 * server's `.next` is never touched (docs/motion-debugging.md):
 *
 *   MEDIA_ORIGIN=local NEXT_DIST_DIR=.next-prod-check pnpm exec next build
 *   MEDIA_ORIGIN=local NEXT_DIST_DIR=.next-prod-check pnpm exec next start -p 3282
 *   pnpm check:shift --url http://localhost:3282
 *
 * Flags: --runs 5, --jobs 4 (pages at once), --only <text> (cases whose name
 * holds it), --quick (one phone, home and one drawer page, 2 runs), --verbose
 * (every shift with what moved), --max 0.01, --json <file>.
 *
 * Only the host under test can be reached: every other name fails to resolve,
 * so a wrong build cannot stream production media.
 */
import { writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { chromium } from "playwright";

const flag = (name) => process.argv.includes(`--${name}`);
const value = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};

const QUICK = flag("quick");
const BASE = value("url", "http://localhost:3282");
const RUNS = Number(value("runs", QUICK ? 2 : 5));
const JOBS = Number(value("jobs", 4));
const MAX_SCORE = Number(value("max", 0.01));
const MAX_RECROP_PX = 1;

/** The audit's five routes (pf-h2p.79): the home is mounted under all of them. */
const ROUTES = ["/", "/work", "/work/klaris", "/about", "/play/daily-art"];
const SIZES = [
  "320x640",
  "360x800",
  "390x844",
  "412x915",
  "767x1024",
  "768x1024",
  "667x375",
  "844x390",
  "1024x768",
  "1440x900",
];
const PHONE = "390x844";

const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

const FONTS = "**/*.woff2";
const PICTURES = "**/media/local/**";
const SCRIPTS = "**/_next/static/chunks/**";
const LATE_MS = 2500;

const late = (glob, ms = LATE_MS) => ({
  glob,
  handle: async (route) => {
    await new Promise((done) => setTimeout(done, ms));
    await route.continue().catch(() => {});
  },
});
const failed = (glob) => ({ glob, handle: (route) => route.abort() });

/**
 * The site again, with every page's HTML cut in two: the browser gets it up to
 * `cut`, paints that, and gets the rest LATE_MS later. A slow connection does
 * this by chance, wherever a packet ends.
 */
async function splitAt(cut) {
  const server = createServer((incoming, outgoing) => {
    // Uncompressed, so there is text to cut.
    const headers = { ...incoming.headers, "accept-encoding": "identity" };
    const upstream = request(
      BASE + incoming.url,
      { method: incoming.method, headers },
      async (reply) => {
        const page = /text\/html/.test(reply.headers["content-type"] ?? "");
        outgoing.writeHead(reply.statusCode, reply.headers);
        if (!page) return reply.pipe(outgoing);
        const html = Buffer.concat(await reply.toArray()).toString();
        const at = html.indexOf(cut);
        if (at < 0) return outgoing.destroy(new Error(`no ${cut} in the page`));
        const tag = html.lastIndexOf("<", at);
        outgoing.write(html.slice(0, tag));
        setTimeout(() => outgoing.end(html.slice(tag)), LATE_MS);
      },
    );
    upstream.on("error", () => outgoing.destroy());
    incoming.pipe(upstream);
  });
  await new Promise((ready) => server.listen(0, ready));
  return {
    base: `http://localhost:${server.address().port}`,
    close: () => (server.closeAllConnections(), server.close()),
  };
}

const sizeOf = (size) => {
  const [width, height] = size.split("x").map(Number);
  return { width, height };
};

/** The visible stack or row has been measured by the script, and has settled. */
async function settle(page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".car-row")].some(
        (row) => row.dataset.ready && row.getClientRects().length > 0,
      ),
    undefined,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(2000);
}

const open = async (page, route, base = BASE) => {
  await page.goto(base + route, { waitUntil: "load", timeout: 120_000 });
  await settle(page);
};

/** The browser's toolbar: only the height changes. */
const toolbar = async (page, size, by) => {
  const { width, height } = sizeOf(size);
  await page.setViewportSize({ width, height: height + by });
  await page.waitForTimeout(700);
};

/**
 * name, and what differs from a cold slow load of `/` on a phone. `steps`
 * replaces the plain load. `resizes`: the media box is meant to change.
 */
const CASES = QUICK
  ? [{}, { route: "/about" }]
  : [
      ...SIZES.flatMap((size) => ROUTES.map((route) => ({ size, route }))),
      ...[PHONE, "1440x900"].map((size) => ({
        note: "fast",
        size,
        cpu: 1,
        net: null,
      })),
      ...["/", "/about"].flatMap((route) => [
        { note: "return visit, warm cache", route, warm: true },
        { note: "late fonts", route, network: [late(FONTS)] },
        { note: "no fonts", route, network: [failed(FONTS)] },
        { note: "late pictures", route, network: [late(PICTURES)] },
        { note: "failed pictures", route, network: [failed(PICTURES)] },
        { note: "late scripts", route, network: [late(SCRIPTS)] },
        { note: "reduced motion", route, reducedMotion: "reduce" },
      ]),
      ...[PHONE, "844x390", "768x1024", "1024x768", "1440x900"].flatMap(
        (size) => [
          { note: "HTML stops before the cards", size, cut: 'class="car-row"' },
          {
            note: "HTML stops before the painting's text",
            size,
            cut: 'class="art-card-label"',
          },
          { note: "HTML stops before the nav", size, cut: "data-nav-slot" },
        ],
      ),
      ...["dawn", "day", "dusk", "night"].map((phase) => ({
        note: phase,
        phase,
      })),
      {
        note: "toolbar hides and shows at rest",
        resizes: true,
        steps: async (page, c) => {
          await open(page, c.route);
          await toolbar(page, c.size, 56);
          await toolbar(page, c.size, 0);
        },
      },
      {
        note: "toolbar hides during the load",
        resizes: true,
        steps: async (page, c) => {
          const loading = page.goto(BASE + c.route, { timeout: 120_000 });
          await page.waitForSelector(".car-row", { state: "attached" });
          await page.waitForTimeout(400);
          await toolbar(page, c.size, 56);
          await loading;
          await settle(page);
        },
      },
      {
        note: "window dragged 1440-360-1440",
        size: "1440x900",
        resizes: true,
        steps: async (page, c) => {
          await open(page, c.route);
          for (const width of [1100, 768, 767, 500, 360, 767, 768, 1100, 1440])
            await page.setViewportSize({ width, height: 900 });
          await settle(page);
        },
      },
      ...[PHONE, "1440x900"].map((size) => ({
        note: "Back and Forward",
        size,
        steps: async (page) => {
          await open(page, "/");
          await page.evaluate(() =>
            document.querySelector('nav a[href="/work"]').click(),
          );
          await page.waitForURL("**/work");
          await page.waitForTimeout(2500);
          await page.goBack();
          await page.waitForTimeout(2500);
          await page.goForward();
          await page.waitForTimeout(2500);
        },
      })),
    ];

const THEME = {
  dawn: ["day", "dawn"],
  day: ["day", "day"],
  dusk: ["day", "dusk"],
  night: ["night", "clock"],
};

/** Runs in the page, before its own scripts. */
function watch() {
  const px = (r) =>
    [r.x, r.y, r.width, r.height].map((n) => Math.round(n)).join(",");
  const nameOf = (node) => {
    // A pseudo-element has no node to report.
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el) return "(pseudo-element)";
    const slot = el.closest("[data-slot]")?.dataset.slot;
    const first = (el.getAttribute("class") ?? "").split(" ")[0];
    return `${el.tagName.toLowerCase()}.${first}${slot ? ` in slot ${slot}` : ""}`;
  };
  window.__shifts = [];
  // A new window size is meant to move things. Chrome leaves out what follows
  // one within 500ms, but counts from the browser's side, and on a slow CPU the
  // page's own frame can come later than that.
  let resized = -Infinity;
  window.addEventListener("resize", () => (resized = performance.now()));
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (!entry.hadRecentInput && Math.abs(entry.startTime - resized) > 500)
        window.__shifts.push({
          t: entry.startTime,
          value: entry.value,
          moved: entry.sources.map(
            (s) =>
              `${nameOf(s.node)} ${px(s.previousRect)} -> ${px(s.currentRect)}`,
          ),
        });
  }).observe({ type: "layout-shift", buffered: true });

  // The media box of each visible home card, every frame.
  window.__media = {};
  const look = () => {
    for (const row of document.querySelectorAll(".car-row")) {
      if (row.getClientRects().length === 0) continue;
      for (const slide of row.querySelectorAll(".car-slide[data-slot]")) {
        const media = slide.querySelector(".fc-media");
        if (!media || slide.hasAttribute("data-offscreen")) continue;
        const { width, height } = media.getBoundingClientRect();
        const seen = (window.__media[slide.dataset.slot] ??= {
          width: [width, width],
          height: [height, height],
        });
        for (const [key, now] of Object.entries({ width, height }))
          seen[key] = [
            Math.min(seen[key][0], now),
            Math.max(seen[key][1], now),
          ];
      }
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** Largest session window: shifts under 1s apart, 5s at most. */
function score(shifts) {
  let [best, sum, start, last] = [0, 0, -Infinity, -Infinity];
  for (const { t, value: v } of shifts) {
    if (t - last > 1000 || t - start > 5000) [sum, start] = [0, t];
    sum += v;
    last = t;
    best = Math.max(best, sum);
  }
  return best;
}

async function measure(browser, c) {
  const split = c.cut ? await splitAt(c.cut) : null;
  const { width, height } = sizeOf(c.size);
  const touch = Math.min(width, height) < 1024 && width < 1024;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: c.reducedMotion ?? "no-preference",
  });
  try {
    if (c.phase)
      await context.addInitScript(([mode, phase]) => {
        localStorage.setItem("theme", mode);
        localStorage.setItem("theme-day-phase", phase);
      }, THEME[c.phase]);
    // Routing turns the HTTP cache off, so only the cases that need it route.
    for (const { glob, handle } of c.network ?? [])
      await context.route(glob, handle);

    if (c.warm) {
      const first = await context.newPage();
      await open(first, c.route);
      await first.close();
    }

    const page = await context.newPage();
    await page.addInitScript(watch);
    const cdp = await context.newCDPSession(page);
    if (c.net) {
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", c.net);
    }
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: c.cpu });
    await (c.steps ?? ((p) => open(p, c.route, split?.base)))(page, c);

    const seen = await page.evaluate(() => ({
      shifts: window.__shifts,
      media: Object.values(window.__media),
    }));
    const spread = ([min, max]) => max - min;
    return {
      shifts: seen.shifts,
      score: score(seen.shifts),
      recrop: c.resizes
        ? 0
        : Math.max(
            0,
            ...seen.media.flatMap((m) => [spread(m.width), spread(m.height)]),
          ),
    };
  } finally {
    await context.close();
    split?.close();
  }
}

const host = new URL(BASE).hostname;
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--use-angle=d3d11",
    "--ignore-gpu-blocklist",
    `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE ${host}`,
  ],
});

const only = value("only");
const cases = CASES.map((c) => {
  const full = { size: PHONE, route: "/", cpu: 4, net: SLOW_4G, ...c };
  const name = `${full.size} ${full.route}${c.note ? ` ${c.note}` : ""}`;
  return { ...full, name, runs: [] };
}).filter((c) => !only || c.name.includes(only));

// A new browser compiles its GPU programs on the first page it draws and shows
// no frame in any tab meanwhile, so that page is not one of the cases.
const warmUp = await browser.newPage();
await warmUp.goto(BASE);
await settle(warmUp);
await warmUp.close();

const queue = cases.flatMap((c) => Array.from({ length: RUNS }, () => c));
await Promise.all(
  Array.from({ length: JOBS }, async () => {
    for (let c = queue.shift(); c; c = queue.shift())
      c.runs.push(await measure(browser, c).catch((error) => ({ error })));
  }),
);
await browser.close();

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const results = cases.map((c) => {
  const done = c.runs.filter((run) => !run.error);
  const scores = done.map((run) => run.score);
  const recrop = Math.max(0, ...done.map((run) => run.recrop));
  const worst = Math.max(0, ...scores);
  return {
    name: c.name,
    median: median(scores) ?? null,
    worst,
    recrop,
    errors: c.runs.filter((run) => run.error).map((run) => `${run.error}`),
    ok: done.length === RUNS && worst < MAX_SCORE && recrop <= MAX_RECROP_PX,
    shifts: done.map((run) => run.shifts),
  };
});

const pad = Math.max(...results.map((r) => r.name.length));
console.log(`${"case".padEnd(pad)}  median  worst   re-crop`);
for (const r of results) {
  console.log(
    `${r.name.padEnd(pad)}  ${(r.median ?? NaN).toFixed(3)}   ${r.worst.toFixed(3)}   ${String(Math.round(r.recrop)).padStart(4)}px  ${r.ok ? "ok" : "FAIL"}`,
  );
  for (const error of r.errors) console.log(`    ${error.split("\n")[0]}`);
  if (flag("verbose"))
    for (const { t, value: v, moved } of r.shifts.flat()) {
      console.log(`    ${Math.round(t)}ms ${v.toFixed(4)}`);
      for (const line of moved) console.log(`      ${line}`);
    }
}
if (value("json")) writeFileSync(value("json"), JSON.stringify(results));

const failing = results.filter((r) => !r.ok).length;
console.log(
  failing
    ? `${failing} of ${results.length} cases fail (limit ${MAX_SCORE}, ${RUNS} runs each)`
    : `all ${results.length} cases hold (limit ${MAX_SCORE}, ${RUNS} runs each)`,
);
process.exitCode = failing ? 1 : 0;
