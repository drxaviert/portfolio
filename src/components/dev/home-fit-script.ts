import { HOME_FIT_ATTR } from "@/lib/home-frames";

/**
 * Dev-only compare toggle for short desktop windows (pf-h2p.72).
 *
 *   /?homefit=a   the default: padding, then the card band, give way; text
 *                 stays at the --fit-min floor (also `reset` or empty)
 *   /?homefit=b   the whole composition shrinks under the floor, proportions
 *                 kept
 *
 * Sets `data-homefit="b"` on <html> before first paint and keeps the choice for
 * the tab. Mounted and styled in development only (layout.tsx, homeFramesCss).
 */
export const HOME_FIT_KEY = "dev:homefit";

export const HOME_FIT_SCRIPT = `(function(){try{var k=${JSON.stringify(HOME_FIT_KEY)};var q=new URLSearchParams(location.search).get("homefit");if(q!==null){if(q==="b")sessionStorage.setItem(k,"b");else sessionStorage.removeItem(k);}if(sessionStorage.getItem(k)==="b")document.documentElement.setAttribute(${JSON.stringify(HOME_FIT_ATTR)},"b");}catch(e){}})();`;
