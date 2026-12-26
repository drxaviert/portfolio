/**
 * Dev-only speeds for the home entrance (pf-5lp.66).
 *
 *   /?entrance        turns the comparison on (entrance-compare.tsx), at the
 *                     remembered speed or today's 220ms beat
 *   /?entrance=150    the same, at that beat
 *   /?entrance=off    back to the shipped entrance, nothing kept
 *
 * One number changes: the script writes `--entrance-beat` on <html> before first
 * paint, over the stylesheet's own (home-entrance.css). Every start and length in
 * the CSS is a whole number of beats, and home-entrance.tsx reads the same token
 * in development, so nothing else is told about it. The choice is kept in
 * localStorage, so a reload, and a new tab, is a real cold load at that speed.
 *
 * The root layout mounts this only when NODE_ENV is development (the `DEV` test
 * folds away in a production build).
 */
export const ENTRANCE_BEATS = [220, 180, 150, 120] as const;

export const ENTRANCE_KEY = "dev:entrance-beat";

export const ENTRANCE_BEAT_SCRIPT = `(function(){try{var k=${JSON.stringify(ENTRANCE_KEY)},all=${JSON.stringify(ENTRANCE_BEATS.map(String))},q=new URLSearchParams(location.search).get("entrance");if(q==="off")localStorage.removeItem(k);else if(q!==null&&(all.indexOf(q)>=0||localStorage.getItem(k)===null))localStorage.setItem(k,all.indexOf(q)>=0?q:all[0]);var b=localStorage.getItem(k);if(all.indexOf(b)>=0)document.documentElement.style.setProperty("--entrance-beat",b+"ms");}catch(e){}})();`;
