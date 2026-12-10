/**
 * The app's own daily pick, run from plain Node for the art text scripts, so
 * their dates cannot drift from what the card shows.
 *
 * It reads the public collection API only, one request at a time. Met object
 * pages are never requested.
 */

import { registerHooks } from "node:module";

const SRC = new URL("../../src/", import.meta.url);
const RETRY_DELAYS_MS = [15_000, 45_000, 90_000];

// Just enough of the app's module resolution for plain Node to load daily-art.ts.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache") {
      return {
        url: "data:text/javascript,export function cacheLife() {}",
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(specifier.slice(2), SRC).href, context);
    }
    if (context.parentURL?.endsWith(".ts") && /^\.\/[\w-]+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    return url.endsWith(".json")
      ? nextLoad(url, { ...context, importAttributes: { type: "json" } })
      : nextLoad(url, context);
  },
});

const { fetchDailyArt, metTextFor, utcDateKey, writtenTextFor } = await import(
  new URL("lib/daily-art.ts", SRC).href
);

export { metTextFor, utcDateKey, writtenTextFor };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One `{ date, art }` per day from `from`. `art` is null when a request kept
 * failing, because the app would then step to a different painting.
 */
export async function pickDays(from, days, { gapMs = 400 } = {}) {
  const start = Date.parse(`${from}T00:00:00Z`);

  if (!Number.isInteger(days) || days < 1 || Number.isNaN(start)) {
    throw new RangeError("days must be a positive integer, from YYYY-MM-DD");
  }

  const cache = new Map();
  let failures = 0;

  async function politeFetch(input, init) {
    const url = String(input);

    // Images only refine the frame's aspect ratio, never the pick.
    if (url.startsWith("https://images.metmuseum.org/")) {
      return new Response(null, { status: 404 });
    }

    for (let attempt = 0; !cache.has(url); attempt += 1) {
      await sleep(gapMs);

      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);

      // A 404 is a real answer; anything else is worth waiting out.
      if (response && (response.ok || response.status === 404)) {
        cache.set(url, response);
      } else if (attempt < RETRY_DELAYS_MS.length) {
        console.error(
          `${response?.status ?? "network error"}, waiting: ${url}`,
        );
        await sleep(RETRY_DELAYS_MS[attempt]);
      } else {
        failures += 1;
        throw new Error(`Gave up on ${url}`);
      }
    }

    return cache.get(url).clone();
  }

  const picks = [];

  for (let day = 0; day < days; day += 1) {
    const date = utcDateKey(new Date(start + day * 86_400_000));
    const before = failures;
    const art = await fetchDailyArt(date, politeFetch);

    picks.push({ date, art: art.fallback || failures > before ? null : art });

    if ((day + 1) % 30 === 0) console.error(`${day + 1}/${days} days`);
  }

  return picks;
}
