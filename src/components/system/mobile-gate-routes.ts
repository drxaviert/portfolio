/**
 * Routes that already have a phone layout, so the under-768 MobileGate does not
 * cover them. One list, exact match on the pathname (no prefix): adding a route
 * here is the only step to lift the gate for it. Everything else stays gated,
 * including /work/<slug>, /about and /music.
 *
 * Plain module, no "use client": the root layout reads it for the pre-paint
 * bypass script as well as the gate component.
 */
export const PHONE_READY: readonly string[] = ["/"];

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
