/**
 * Records the Work Playground canvas as the hover thumbnail loop.
 *
 * It opens `/work/work-playground` on a LOCAL dev server, waits for the intro
 * to settle, then drags the canvas along a closed, eased path and records the
 * page with Playwright's `recordVideo`. The pre-intro frames are trimmed off and
 * `media/inbox/work-playground-loop.webm` is written; `pnpm post` then encodes
 * and uploads it like any other clip.
 *
 * Why the loop is seamless: the pan model (`src/components/canvas/use-pan.ts`)
 * turns pointer deltas into velocity that decays by 0.95 a frame, so the total
 * travel is proportional to the sum of the deltas. The path leaves the start,
 * returns to it and eases to a stop (zero closing delta), so the camera comes
 * back to where it began once the glide settles. The clip holds still for a beat
 * at both ends so the join is a still frame.
 *
 * Media rule: the page must be served with `MEDIA_ORIGIN=local` (tile media from
 * `media/local/`). Any request to the production R2 host is aborted and fails the
 * run, so this script can never pull production media.
 *
 *   MEDIA_ORIGIN=local pnpm dev:log -p 3217
 *   pnpm capture:canvas-loop --port 3217
 *
 * Flags: --url <page url>  --port <n>  --out <file>  --headless  --still <png>
 *   (--still writes one frame just before the drag, for checking the framing).
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

/** The hover thumb is 4:3 (480x360 design px) until a study gives its own ratio. */
const VIEWPORT = { width: 1440, height: 1080 };
/** Still head and tail so the join of the loop is a held frame. */
const LEAD_MS = 450;
const DRAG_MS = 4600;
const SETTLE_MS = 2350;
/** Out-and-back travel in CSS px; the glide doubles it on the canvas. */
const DRAG_X = 380;
const DRAG_Y = 90;
/**
 * The dev canvas publishes `window.__canvasProto.introEnded` (infinite-canvas.tsx);
 * after it flips the tile videos and lens still need a moment to settle.
 */
const INTRO_TIMEOUT_MS = 90_000;
const POST_INTRO_MS = 3000;
const EVENT_MS = 1000 / 60;

const projectRoot = path.resolve(import.meta.dirname, "..");

function argValue(name) {
  const index = process.argv.indexOf(name);

  return index > -1 ? process.argv[index + 1] : undefined;
}

const port = Number(argValue("--port") ?? process.env.CANVAS_PORT ?? 3000);
const url =
  argValue("--url") ?? `http://localhost:${port}/work/work-playground`;
const outPath = path.resolve(
  projectRoot,
  argValue("--out") ?? "media/inbox/work-playground-loop.webm",
);
const stillPath = argValue("--still");
const headed = !process.argv.includes("--headless");

/** Seeds the Day theme the same way capture-og.mjs does. */
function seedTheme() {
  try {
    window.localStorage.setItem("theme", "day");
    window.localStorage.setItem("theme-day-phase", "day");
  } catch {
    // Storage can be blocked; the page then follows the clock.
  }
}

/** Cursorless chrome: Playwright never paints a pointer, so hide the UI. */
const HIDE_CHROME = `
  .cv-reader__pill, .cv-reader__title, .wd-nav-dock, .wd-expand-backdrop,
  .ring-host, section.fixed, nextjs-portal, #__next-build-watcher
  { display: none !important; }
  /* The study is a drawer panel with a 16px inset; fill the frame instead. */
  .wd-reader-panel {
    inset: 0 !important; border-radius: 0 !important; box-shadow: none !important;
  }
`;

const easeInOut = (t) => (1 - Math.cos(Math.PI * t)) / 2;

/** Closed path: starts and ends at (0,0) with zero velocity at both ends. */
function pathAt(u) {
  const lap = easeInOut(u);

  return {
    x: DRAG_X * (1 - Math.cos(2 * Math.PI * lap)) * 0.5,
    y: DRAG_Y * Math.sin(2 * Math.PI * lap),
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-y", "-loglevel", "error", ...args], {
      stdio: ["ignore", "inherit", "inherit"],
    });

    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)),
    );
  });
}

async function main() {
  const videoDir = await mkdtemp(path.join(tmpdir(), "canvas-loop-"));
  const browser = await chromium.launch({
    headless: !headed,
    args: [
      "--ignore-gpu-blocklist",
      "--enable-gpu-rasterization",
      "--hide-scrollbars",
    ],
  });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: "en-US",
    recordVideo: { dir: videoDir, size: VIEWPORT },
  });

  await context.addInitScript(seedTheme);

  const problems = [];

  // Hard stop on production media (media rules): R2 is never contacted.
  await context.route(/\.r2\.dev\//, (route) => {
    problems.push(`blocked production media request: ${route.request().url()}`);

    return route.abort();
  });

  const page = await context.newPage();
  const pageStart = Date.now();

  page.on("pageerror", (error) => problems.push(error.message));

  try {
    await page.goto(url, { waitUntil: "load" });
    await page.addStyleTag({ content: HIDE_CHROME });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () => window.__canvasProto?.introEnded === true,
      {
        timeout: INTRO_TIMEOUT_MS,
      },
    );
    await sleep(POST_INTRO_MS);

    const origin = {
      x: VIEWPORT.width / 2,
      y: VIEWPORT.height / 2,
    };

    await page.mouse.move(origin.x, origin.y);
    await sleep(LEAD_MS);

    if (stillPath) {
      await page.screenshot({ path: path.resolve(projectRoot, stillPath) });
    }

    const dragStart = Date.now() - pageStart;

    await page.mouse.down();

    const startedAt = performance.now();
    let elapsed = 0;

    while (elapsed < DRAG_MS) {
      elapsed = performance.now() - startedAt;

      const point = pathAt(Math.min(elapsed / DRAG_MS, 1));

      await page.mouse.move(origin.x + point.x, origin.y + point.y);
      await sleep(EVENT_MS);
    }

    await page.mouse.move(origin.x, origin.y);
    await page.mouse.up();
    await sleep(SETTLE_MS);

    const clipMs = LEAD_MS + DRAG_MS + SETTLE_MS;
    const video = page.video();

    await context.close();

    const recorded = await video.path();
    const trimFrom = Math.max(0, (dragStart - LEAD_MS) / 1000);

    await mkdir(path.dirname(outPath), { recursive: true });
    await runFfmpeg([
      "-ss",
      trimFrom.toFixed(3),
      "-i",
      recorded,
      "-t",
      (clipMs / 1000).toFixed(3),
      "-an",
      "-c:v",
      "libvpx-vp9",
      "-crf",
      "12",
      "-b:v",
      "0",
      "-pix_fmt",
      "yuv420p",
      outPath,
    ]);

    process.stdout.write(
      `[canvas-loop] ${path.relative(projectRoot, outPath)}: ${(clipMs / 1000).toFixed(2)}s, ` +
        `${VIEWPORT.width}x${VIEWPORT.height}, trimmed ${trimFrom.toFixed(2)}s of intro\n`,
    );
  } finally {
    await browser.close();
    await rm(videoDir, { recursive: true, force: true });
  }

  if (problems.length > 0) {
    throw new Error(`Problems during capture:\n${problems.join("\n")}`);
  }
}

main().catch((error) => {
  process.stderr.write(`[canvas-loop] ${error.message}\n`);
  process.exitCode = 1;
});
