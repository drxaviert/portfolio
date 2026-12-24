/**
 * Dev-only entrance preview switch (pf-3x9.150). One value on <html>
 * (`data-entrance`) is the single source every entrance reads:
 *
 *   current     today's timings (no overrides)
 *   together    stagger 0: every block, rule and the scroll ruler start on one
 *               frame; the page keeps its lead from home
 *   with-panel  stagger 0 and lead 0: content starts with the panel rise
 *
 * entrance-switch.css overrides the entrance tokens; use-morph.ts reads the
 * same attribute through work/entrance-variant.ts for its JS lead. Mounted by
 * the root layout only in development, so production never sets the attribute.
 */
export const ENTRANCE_VARIANTS = ["current", "together", "with-panel"] as const;
export type EntranceVariant = (typeof ENTRANCE_VARIANTS)[number];
export const ENTRANCE_DEFAULT: EntranceVariant = "together";
export const ENTRANCE_KEY = "dev:entrance";

export function isVariant(v: unknown): v is EntranceVariant {
  return (ENTRANCE_VARIANTS as readonly unknown[]).includes(v);
}

/** Runs in <head> before first paint: ?entrance= wins, then the saved choice. */
export const ENTRANCE_SCRIPT = `(function(){try{var V=${JSON.stringify(ENTRANCE_VARIANTS)};var k=${JSON.stringify(ENTRANCE_KEY)};var q=new URLSearchParams(location.search).get("entrance");if(q&&V.indexOf(q)>-1)localStorage.setItem(k,q);var v=localStorage.getItem(k);if(V.indexOf(v)<0)v=${JSON.stringify(ENTRANCE_DEFAULT)};document.documentElement.setAttribute("data-entrance",v);}catch(e){document.documentElement.setAttribute("data-entrance",${JSON.stringify(ENTRANCE_DEFAULT)});}})();`;
