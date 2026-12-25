/**
 * Dev-only candidates for the media parallax (pf-3x9.165).
 *
 *   ?parallax          show the switch on this tab: Off / Current / A / B
 *   ?parallax=a        and start on one of them (off, current, a, b)
 *   ?parallax=0.14     or on any in-frame travel from 0 to 0.6
 *   ?parallax=reset    hide the switch and go back to the shipped value
 *
 * `current` overrides nothing, so it is always what the site ships. `a` is the same
 * primitive with far more travel; `b` holds every picture still in its frame and
 * moves the whole block (media/drift.ts), which parallax-switch.tsx binds.
 *
 * The choice is kept in sessionStorage, so it survives soft navigation and reloads
 * for the tab, and is written onto <html> before first paint. The layout mounts
 * this and the switch only when NODE_ENV is development (the `DEV` test folds away
 * in a production build), so neither ships.
 */
export const PARALLAX_KEY = "dev:parallax";
/** On <html>: which option is on, for the switch's own binding. */
export const PARALLAX_ATTR = "data-parallax-option";

type Option = { travel?: number; ease?: string };

export const PARALLAX_OPTIONS: Record<string, Option> = {
  off: { travel: 0 },
  current: {},
  // The ease spends the travel while the frame is mid-screen: 1.46 times the
  // average speed there, for the same crop.
  a: { travel: 0.35, ease: "cubic-bezier(0.35, 0.05, 0.65, 0.95)" },
  b: { travel: 0 },
};

/**
 * Applies a stored choice. Serialized into the head script and called by the
 * switch, so there is one reading of the value; it must stay self-contained.
 */
export function applyParallax(
  choice: string | null,
  options: Record<string, Option>,
): void {
  const root = document.documentElement;
  const number = parseFloat(choice ?? "");
  const option: Option =
    choice !== null && choice in options
      ? options[choice]
      : number >= 0 && number <= 0.6
        ? { travel: number }
        : {};
  const set = (name: string, value: string | number | undefined) => {
    if (value === undefined) root.style.removeProperty(name);
    else root.style.setProperty(name, String(value));
  };

  set("--parallax-travel", option.travel);
  set("--parallax-ease", option.ease);
  if (choice === null) root.removeAttribute("data-parallax-option");
  else root.setAttribute("data-parallax-option", choice);
}

export const PARALLAX_SCRIPT = `(function(){try{var k=${JSON.stringify(PARALLAX_KEY)};var q=new URLSearchParams(location.search).get("parallax");if(q==="reset")sessionStorage.removeItem(k);else if(q!==null)sessionStorage.setItem(k,q||"current");(${applyParallax.toString()})(sessionStorage.getItem(k),${JSON.stringify(PARALLAX_OPTIONS)});}catch(e){}})();`;
