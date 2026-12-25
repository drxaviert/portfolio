/**
 * Dev-only strength control for the media parallax (`--parallax-travel`,
 * globals.css; pf-3x9.165).
 *
 *   ?parallax          show the switch on this tab: Off / Subtle / Stronger
 *   ?parallax=off      and start on one of them (off, subtle, strong)
 *   ?parallax=0.14     or on any travel from 0 to 0.4, as a share of the frame
 *   ?parallax=reset    hide the switch and go back to the shipped value
 *
 * `subtle` is the shipped token itself, so the switch can never disagree with the
 * site about it. The choice is kept in sessionStorage, so it survives soft
 * navigation and reloads for the tab, and is written onto <html> before first
 * paint. The layout mounts this and the switch only when NODE_ENV is development
 * (the `DEV` test folds away in a production build), so neither ships.
 */
export const PARALLAX_KEY = "dev:parallax";

/** Travel per named strength; `null` is the shipped token. */
export const PARALLAX_STRENGTHS = {
  off: 0,
  subtle: null,
  strong: 0.18,
} as const;

/**
 * Applies a stored choice. Serialized into the head script and called by the
 * switch, so there is one reading of the value; it must stay self-contained.
 */
export function applyParallax(
  choice: string | null,
  strengths: Record<string, number | null>,
): void {
  const style = document.documentElement.style;
  const travel =
    choice !== null && choice in strengths
      ? strengths[choice]
      : parseFloat(choice ?? "");

  if (travel !== null && travel >= 0 && travel <= 0.4) {
    style.setProperty("--parallax-travel", String(travel));
  } else {
    style.removeProperty("--parallax-travel");
  }
}

export const PARALLAX_SCRIPT = `(function(){try{var k=${JSON.stringify(PARALLAX_KEY)};var q=new URLSearchParams(location.search).get("parallax");if(q==="reset")sessionStorage.removeItem(k);else if(q!==null)sessionStorage.setItem(k,q||"subtle");(${applyParallax.toString()})(sessionStorage.getItem(k),${JSON.stringify(PARALLAX_STRENGTHS)});}catch(e){}})();`;
