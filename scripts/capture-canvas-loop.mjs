/**
 * Renders the Work Playground canvas as the /work hover thumbnail loops, one
 * per site phase (dawn, day, dusk, night).
 *
 * Deterministic, frame by frame. A screen recording (`recordVideo`) was the
 * first version and it stuttered: Chromium's screencast is variable-frame-rate
 * (pf-3xh.17 notes: 25 fps nominal, gaps up to 200 ms, ~4 fps in headless
 * software GL), and the pan came from synthesised pointer events with a decaying
 * glide that never closed exactly. This version never records the screen:
 *
 *  - `page.clock` is paused after the intro; each 60 fps frame is one 1/60 s
 *    step of the page's own clock (rAF, performance.now, timers), so render
 *    speed cannot change what a frame shows.
 *  - The pan offset is set directly through the dev-only
 *    `window.__canvasSetScroll` (infinite-canvas.tsx), once per frame.
 *  - The path is a closed figure-8 at constant speed, x = A sin(2πt/T),
 *    y = B sin(4πt/T). T is 10 s, a whole number of the 5 s breathing periods,
 *    so frame N is frame 0 with no hold or settle. A 2 s warm-up runs the same
 *    path first so the parallax and lens easing start in their steady state.
 *  - Tile videos are frozen (`play()` is a no-op), so they show their first
 *    frame and cannot stutter or break the seam.
 *
 * Frames (600 per phase) are piped into ffmpeg twice: a constant 60 fps H.264
 * file and a constant 30 fps one made by dropping every other frame, so both
 * share the same path and frames. 960x720 (4:3, the thumb slot), written to
 * `media/inbox/work-playground-loop-<phase>-60.mp4` and `-30.mp4`; the 30 is
 * the HoverVideo fallback for data-saver, slow or weak devices.
 *
 * Media rule: serve the page with `MEDIA_ORIGIN=local` (tile media from
 * `media/local/`). Any request to the production R2 host is aborted and fails
 * the run. The browser is headed: headless uses software GL, which is far too
 * slow for the intro.
 *
 *   MEDIA_ORIGIN=local pnpm dev:log -p 3217
 *   pnpm capture:canvas-loop --port 3217 --phase all
 *
 * Flags: --phase dawn|day|dusk|night|all (default all)  --port <n>  --url <u>
 *   --still <png> (write frame 0 of each phase as <png>-<phase>.png)
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const PHASES = ["dawn", "day", "dusk", "night"];
const VIEWPORT = { width: 1440, height: 1080 };
const OUTPUT_SIZE = { width: 960, height: 720 };
const FPS = 60;
const PERIOD_S = 10;
const FRAMES = FPS * PERIOD_S;
const SUBSTEPS = 1;
const STEP_MS = 1000 / (FPS * SUBSTEPS);
const WARMUP_S = 2;
/** Figure-8 amplitudes in canvas scroll units. */
const AMP_X = 420;
const AMP_Y = 170;
const INTRO_TIMEOUT_MS = 120_000;
const POST_INTRO_MS = 1500;

const projectRoot = path.resolve(import.meta.dirname, "..");

function argValue(name) {
  const index = process.argv.indexOf(name);

  return index > -1 ? process.argv[index + 1] : undefined;
}

const port = Number(argValue("--port") ?? process.env.CANVAS_PORT ?? 3000);
const url =
  argValue("--url") ?? `http://localhost:${port}/work/work-playground`;
const phaseArg = argValue("--phase") ?? "all";
const stillBase = argValue("--still");

if (phaseArg !== "all" && !PHASES.includes(phaseArg)) {
  throw new Error(`--phase must be one of ${PHASES.join(", ")} or all.`);
}

/** Seeds the theme keys `src/lib/theme.ts` documents, before any page script. */
function seedTheme(phase) {
  try {
    if (phase === "night") {
      window.localStorage.setItem("theme", "night");
    } else {
      window.localStorage.setItem("theme", "day");
      window.localStorage.setItem("theme-day-phase", phase);
    }
  } catch {
    // Storage can be blocked; the phase assertion after load reports it.
  }
}

/** Tile videos stay on their first frame; the canvas never starts them. */
function freezeVideos() {
  HTMLMediaElement.prototype.play = function play() {
    this.pause();

    return Promise.resolve();
  };
}

/** Playwright paints no cursor; this hides the page's own chrome. */
const HIDE_CHROME = `
  .cv-reader__pill, .cv-reader__title, .wd-nav-dock, .wd-expand-backdrop,
  .ring-host, section.fixed, nextjs-portal, #__next-build-watcher
  { display: none !important; }
  /* The study is a drawer panel with a 16px inset; fill the frame instead. */
  .wd-reader-panel {
    inset: 0 !important; border-radius: 0 !important; box-shadow: none !important;
  }
`;

/** The closed figure-8 at time `t` seconds. */
function pathAt(t) {
  const turn = (2 * Math.PI * t) / PERIOD_S;

  return { x: AMP_X * Math.sin(turn), y: AMP_Y * Math.sin(2 * turn) };
}

function startEncoder(out60, out30) {
  const encode = (filter, fps, file) => [
    "-vf",
    `scale=${OUTPUT_SIZE.width}:${OUTPUT_SIZE.height}:flags=lanczos${filter}`,
    "-r",
    String(fps),
    "-c:v",
    "libx264",
    "-crf",
    "16",
    "-preset",
    "slow",
    "-pix_fmt",
    "yuv420p",
    "-an",
    "-movflags",
    "+faststart",
    file,
  ];
  const child = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(FPS),
      "-c:v",
      "png",
      "-i",
      "-",
      ...encode("", FPS, out60),
      // Every other frame: the same path at half the rate.
      ...encode(",select='not(mod(n,2))',setpts=N/(30*TB)", FPS / 2, out30),
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)),
    );
  });

  return { child, done };
}

async function writeFrame(stdin, buffer) {
  if (!stdin.write(buffer)) {
    await new Promise((resolve) => stdin.once("drain", resolve));
  }
}

async function capture(browser, phase) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: phase === "night" ? "dark" : "light",
    locale: "en-US",
  });
  const problems = [];

  await context.addInitScript(seedTheme, phase);
  await context.addInitScript(freezeVideos);

  // Hard stop on production media (media rules): R2 is never contacted.
  await context.route(/\.r2\.dev\//, (route) => {
    problems.push(`blocked production media request: ${route.request().url()}`);

    return route.abort();
  });

  const page = await context.newPage();

  page.on("pageerror", (error) => problems.push(error.message));
  await page.clock.install({ time: 0 });

  try {
    await page.goto(url, { waitUntil: "load" });
    await page.addStyleTag({ content: HIDE_CHROME });

    const active = await page.evaluate(
      () => document.documentElement.dataset.phase,
    );

    if (active !== phase) {
      throw new Error(`Expected phase "${phase}", the page is "${active}".`);
    }

    await page.waitForFunction(
      () => window.__canvasProto?.introEnded === true,
      { timeout: INTRO_TIMEOUT_MS },
    );
    await page.waitForTimeout(POST_INTRO_MS);

    // From here the page's clock only moves when this script moves it.
    const now = await page.evaluate(() => Date.now());

    await page.clock.pauseAt(now + 1000);

    const outPath = (fps) =>
      path.resolve(
        projectRoot,
        `media/inbox/work-playground-loop-${phase}-${fps}.mp4`,
      );

    await mkdir(path.dirname(outPath(60)), { recursive: true });

    const encoder = startEncoder(outPath(60), outPath(30));
    const substepAt = async (seconds) => {
      const point = pathAt(seconds);

      await page.evaluate(
        ([x, y]) => window.__canvasSetScroll(x, y),
        [point.x, point.y],
      );
      await page.clock.runFor(STEP_MS);
    };

    // Warm-up: the same periodic path, ending exactly at t = 0.
    const warmSteps = WARMUP_S * FPS * SUBSTEPS;

    for (let step = warmSteps; step > 0; step--) {
      await substepAt(-(step * STEP_MS) / 1000);
    }

    for (let frame = 0; frame < FRAMES; frame++) {
      for (let sub = 0; sub < SUBSTEPS; sub++) {
        await substepAt(((frame * SUBSTEPS + sub) * STEP_MS) / 1000);
      }

      const shot = await page.screenshot({ type: "png" });

      if (frame === 0 && stillBase) {
        await writeFileSafe(`${stillBase}-${phase}.png`, shot);
      }

      await writeFrame(encoder.child.stdin, shot);
    }

    encoder.child.stdin.end();
    await encoder.done;
    process.stdout.write(
      `[canvas-loop] ${phase}: ${path.relative(projectRoot, outPath(60))} + -30 ` +
        `${FRAMES} frames @ ${FPS} fps (and ${FPS / 2}) = ${PERIOD_S}s, ` +
        `${OUTPUT_SIZE.width}x${OUTPUT_SIZE.height}\n`,
    );
  } finally {
    await context.close();
  }

  if (problems.length > 0) {
    throw new Error(`Problems during capture:\n${problems.join("\n")}`);
  }
}

async function writeFileSafe(file, buffer) {
  const { writeFile } = await import("node:fs/promises");

  await writeFile(path.resolve(file), buffer);
}

async function main() {
  const browser = await chromium.launch({
    headless: false,
    args: ["--ignore-gpu-blocklist", "--hide-scrollbars"],
  });

  try {
    for (const phase of phaseArg === "all" ? PHASES : [phaseArg]) {
      await capture(browser, phase);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  process.stderr.write(`[canvas-loop] ${error.message}\n`);
  process.exitCode = 1;
});
