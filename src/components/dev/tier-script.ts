import { TIER_OFF_ATTR } from "@/lib/home-frames";

/**
 * Dev-only compare toggle for the 1024 laptop tier (pf-5lp.35).
 *
 *   /?tier1024=off    the pre-tier behaviour at 1024-1279 on this tab: the
 *                     tablet home frame stretched up, the drawer without the
 *                     side "Top" rail room
 *   /?tier1024=on     back to the shipped laptop tier (also `reset` or empty)
 *
 * It sets `data-tier1024="off"` on <html> before first paint (so no flash) and
 * keeps the choice in sessionStorage for the tab, so it survives soft
 * navigation and reloads. The CSS reads the attribute only through gates that
 * are no-ops without it. The layout mounts this script only when NODE_ENV is
 * development (the `DEV` test folds away in a production build), and
 * `homeFramesCss` emits its gate only in development, so neither ships. The
 * static `:not([data-tier1024="off"])` selectors in drawer-grid.css, reader.css
 * and work-index.css do ship, but they are inert in production: nothing sets
 * the attribute there, so they always match.
 */
export const TIER_KEY = "dev:tier1024";

export const TIER_SCRIPT = `(function(){try{var k=${JSON.stringify(TIER_KEY)};var q=new URLSearchParams(location.search).get("tier1024");if(q!==null){if(q==="off")sessionStorage.setItem(k,"off");else sessionStorage.removeItem(k);}if(sessionStorage.getItem(k)==="off")document.documentElement.setAttribute(${JSON.stringify(TIER_OFF_ATTR)},"off");}catch(e){}})();`;
