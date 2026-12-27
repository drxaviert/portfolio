/**
 * One rule for who owns Tab: the topmost layer (pf-h2p.80).
 *
 * A layer calls `loopTab` with its groups of controls, in Tab order. Inside a
 * group the browser moves focus by itself; this only joins the ends, so focus
 * goes from the last stop of one group to the first of the next and round.
 */

/** Everything a visitor can put focus on, reachable by Tab or not. */
const CONTROL =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, video[controls], audio[controls], [tabindex]:not([tabindex="-1"])';

function isVisible(element: HTMLElement): boolean {
  // Unrendered nodes are not tab stops: the mobile actions stay in the DOM at
  // 1024px and up.
  if (element.getClientRects().length === 0) return false;

  return getComputedStyle(element).visibility !== "hidden";
}

/**
 * The elements Tab really stops on inside `root`, in order. `tabIndex`, not the
 * selector, decides: a radio group (the theme toggle) is made of buttons with
 * `tabindex="-1"` around the one that is checked, and taking one of those for
 * the last stop let focus run out of the page (Day and Night).
 */
export function tabStops(root: Element | null | undefined): HTMLElement[] {
  if (!root) return [];

  const nodes = [...root.querySelectorAll<HTMLElement>(CONTROL)];
  if (root.matches(CONTROL)) nodes.unshift(root as HTMLElement);

  return nodes.filter(
    (node) => node.tabIndex >= 0 && !node.closest("[inert]") && isVisible(node),
  );
}

/**
 * The full-screen view open over everything else, if there is one. A modal
 * dialog makes the rest of the document inert, so a loop below it has to stand
 * down: whatever it focused would refuse, and the key would be lost.
 */
export function openDialog(): Element | null {
  return document.querySelector("dialog[open]");
}

/**
 * Answers a Tab key press at the edges of `groups`. Focus that is outside them,
 * or on something a script focused that is no control (a page's heading), enters
 * at the first stop, or at the last for Shift+Tab.
 */
export function loopTab(
  event: KeyboardEvent,
  groups: readonly (Element | null | undefined)[],
): void {
  if (event.key !== "Tab") return;

  const loop = groups
    .map((root) => ({ root, stops: tabStops(root) }))
    .filter(({ stops }) => stops.length > 0);
  if (loop.length === 0) return;

  const back = event.shiftKey;
  const active = document.activeElement;
  const at = loop.findIndex(({ root }) => root?.contains(active));
  let target: HTMLElement | undefined;

  if (at === -1 || !active?.matches(CONTROL)) {
    target = back ? loop[loop.length - 1].stops.at(-1) : loop[0].stops[0];
  } else {
    // By position, not by comparing with the last stop: focus can sit on a
    // control Tab skips (a pressed segment of the theme toggle).
    const ahead = back
      ? Node.DOCUMENT_POSITION_PRECEDING
      : Node.DOCUMENT_POSITION_FOLLOWING;
    const more = loop[at].stops.some(
      (stop) => active.compareDocumentPosition(stop) & ahead,
    );
    if (more) return;

    const next = loop[(at + (back ? -1 : 1) + loop.length) % loop.length];
    target = back ? next.stops.at(-1) : next.stops[0];
  }

  event.preventDefault();
  target?.focus();
}
