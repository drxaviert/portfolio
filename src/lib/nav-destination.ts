/**
 * Where the visitor is going: the pathname of the last navigation anybody asked
 * for, from the moment it is asked for (a tap, a `router.push`, Back), not from
 * the moment it lands.
 *
 * One value, because "the last tap wins" is one rule. A drawer close is a
 * request for `/` like any other: it owns the route only while `/` is still the
 * destination. Anything asked for after it takes the destination over, and the
 * close then lands without touching the route (use-morph.ts).
 *
 * The router's half is written by `src/instrumentation-client.ts`, which Next
 * calls as every push, replace and traversal starts. The URL, and the browser's
 * `navigate` event, only change when a navigation commits: too late to know
 * that a tap is pending.
 */
let destination: string | null = null;
const listeners = new Set<(pathname: string) => void>();

export function setDestination(pathname: string): void {
  destination = pathname;
  for (const listener of [...listeners]) listener(pathname);
}

/** The pathname last asked for; null until the first navigation. */
export function getDestination(): string | null {
  return destination;
}

/** Called with every new destination, also one equal to the last. */
export function onDestination(
  listener: (pathname: string) => void,
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
