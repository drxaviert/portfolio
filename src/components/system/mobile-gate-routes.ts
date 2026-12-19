/**
 * Master switch (owner decision): the under-768 MobileGate is OFF for every
 * visitor on every route. Set to true to bring the gate back in production
 * (PHONE_READY then decides which routes are exempt, and the owner's
 * `?gate=off` review flag applies again). `?gate=on` forces the gate up in
 * every environment either way.
 */
export const GATE_DEFAULT_ON = false;

/**
 * Routes that already have a phone layout, so the under-768 MobileGate does not
 * cover them when GATE_DEFAULT_ON is true. One list, exact match on the
 * pathname (no prefix): adding a route here lifts the gate for it.
 *
 * Plain module, no "use client": the root layout reads it for the pre-paint
 * bypass script as well as the gate component.
 */
export const PHONE_READY: readonly string[] = ["/"];

/** Session flag (value "1"): dev-only `?gate=on` keeps the gate up for the tab. */
export const GATE_DEV_ON_KEY = "mobile-gate:dev-on";

/**
 * Session flag (value "1"): the owner's review switch. In production
 * `?gate=off` sets it, so every route is ungated for this browser tab;
 * `?gate=on` clears it. Never set without the param, so public visitors keep
 * the PHONE_READY rule.
 */
export const GATE_REVIEW_KEY = "mobile-gate:review-off";

/** Attribute on <html> that hides the gate before paint and releases its lock. */
export const GATE_OFF_ATTR = "data-gate-off";

/**
 * Non-production deployments (Vercel preview/development) are never gated,
 * same as `next dev`. `NEXT_PUBLIC_VERCEL_ENV` is `VERCEL_ENV` inlined by
 * next.config.ts; empty (a local build, `next start`) counts as production so
 * the production behavior can be tested locally.
 */
export function isPreviewDeploy(vercelEnv: string | undefined): boolean {
  return !!vercelEnv && vercelEnv !== "production";
}

/**
 * Whether this build uses the relaxed rule (gate off unless `?gate=on`):
 * always while GATE_DEFAULT_ON is false, otherwise dev and preview deploys.
 */
export function isRelaxedGate(
  nodeEnv: string | undefined,
  vercelEnv: string | undefined,
  defaultOn: boolean = GATE_DEFAULT_ON,
): boolean {
  if (!defaultOn) return true;

  return nodeEnv === "development" || isPreviewDeploy(vercelEnv);
}

export type GateMode = "default" | "off" | "on";

/**
 * The one rule for the `?gate=` switch, run by the component and (serialized
 * by gateInitScript) by the pre-paint script. Self-contained and ES5 on
 * purpose: it is stringified, so it must not reference module scope.
 *
 * - relaxed (dev, preview deploys): gate off unless `?gate=on` (kept for the
 *   tab); `?gate=off` clears that.
 * - production: gate as PHONE_READY says unless the review flag is set;
 *   `?gate=off` sets it, `?gate=on` clears it.
 * Storage failures fall back to the param alone.
 */
export function resolveGate(
  relaxed: boolean,
  param: string | null,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  devOnKey: string,
  reviewKey: string,
): GateMode {
  try {
    if (relaxed) {
      if (param === "on") storage.setItem(devOnKey, "1");
      if (param === "off") storage.removeItem(devOnKey);
      if (param === "off") return "off";
      if (param === "on" || storage.getItem(devOnKey) === "1") return "on";

      return "off";
    }

    if (param === "off") storage.setItem(reviewKey, "1");
    if (param === "on") storage.removeItem(reviewKey);

    return storage.getItem(reviewKey) === "1" ? "off" : "default";
  } catch {
    if (relaxed) return param === "on" ? "on" : "off";

    return param === "off" ? "off" : "default";
  }
}

/**
 * Pre-paint head script: runs resolveGate before first paint and marks <html>
 * so the server-rendered gate never flashes (and its scroll lock never lands)
 * when the gate is off. Generated from the same function the component uses.
 */
export function gateInitScript(relaxed: boolean): string {
  return `(function(){try{var m=(${resolveGate.toString()})(${relaxed},new URLSearchParams(window.location.search).get("gate"),window.sessionStorage,${JSON.stringify(GATE_DEV_ON_KEY)},${JSON.stringify(GATE_REVIEW_KEY)});if(m==="off")document.documentElement.setAttribute(${JSON.stringify(GATE_OFF_ATTR)},"");}catch(e){}})();`;
}

/** The live pieces under /dev own their touch interaction and are never gated. */
const UNGATED_PREFIX = "/dev";

function normalize(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";

  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path || "/";
}

export function isPhoneReady(pathname: string): boolean {
  return PHONE_READY.includes(normalize(pathname));
}

/**
 * Whether the gate applies to a path. `forced` is the dev-only `?gate=on`
 * override: it puts the gate back on phone-ready routes so the gate itself can
 * be tested (it never lifts /dev, which has its own full-screen pieces).
 */
export function gateApplies(pathname: string, forced = false): boolean {
  if (pathname.startsWith(UNGATED_PREFIX)) return false;

  return forced || !isPhoneReady(pathname);
}
