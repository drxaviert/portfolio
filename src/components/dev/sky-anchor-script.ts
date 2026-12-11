/**
 * Dev-only compare toggle for where the cosmic sky's fixed scene sits in the
 * window (pf-5lp.42).
 *
 *   /?skyAnchor=left     pin the scene's left edge to the window's left edge:
 *                        dragging the right edge reveals more sky on the right
 *                        and nothing moves; dragging the left edge slides it
 *   /?skyAnchor=center   back to the shipped anchor (also `reset` or empty):
 *                        the scene's middle stays under the window's middle
 *
 * It sets `data-sky-anchor="left"` on <html> before first paint and keeps the
 * choice in sessionStorage for the tab, so it survives soft navigation and
 * reloads. The sky reads the attribute only outside production (the NODE_ENV
 * test in cosmic-sky-layer.tsx), and the layout mounts this script only when
 * NODE_ENV is development (the `DEV` test folds away in a production build),
 * so neither ships.
 */
export const SKY_ANCHOR_KEY = "dev:sky-anchor";
export const SKY_ANCHOR_ATTR = "data-sky-anchor";

export const SKY_ANCHOR_SCRIPT = `(function(){try{var k=${JSON.stringify(SKY_ANCHOR_KEY)};var q=new URLSearchParams(location.search).get("skyAnchor");if(q!==null){if(q==="left")sessionStorage.setItem(k,"left");else sessionStorage.removeItem(k);}if(sessionStorage.getItem(k)==="left")document.documentElement.setAttribute(${JSON.stringify(SKY_ANCHOR_ATTR)},"left");}catch(e){}})();`;
