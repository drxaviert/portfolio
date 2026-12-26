/**
 * Dev-only speeds for the home entrance (pf-5lp.66).
 *
 *   /?entrance        turns the comparison on (entrance-compare.tsx), at the
 *                     remembered speed or the shipped 150ms beat
 *   /?entrance=150    the same, at that beat
 *   /?entrance=off    back to the shipped entrance, nothing kept
 *
 * One number changes: the script writes `--entrance-beat` on <html> before first
 * paint, over the stylesheet's own (home-entrance.css). Every start and length in
 * the CSS is a whole number of beats, and home-entrance.tsx reads the same token
 * in development, so nothing else is told about it. The choice is kept in
 * localStorage, so a reload, and a new tab, is a real cold load at that speed.
 *
 * It also keeps the dev-only horizon tuning panel away, which would open over the
 * cards in the middle of the entrance.
 *
 * The root layout mounts this only when NODE_ENV is development (the `DEV` test
 * folds away in a production build).
 */
export const ENTRANCE_BEATS = [220, 180, 150, 120] as const;

/** What `/?entrance` starts on: the shipped beat (BEAT_MS; a test keeps them equal). */
export const ENTRANCE_SHIPPED_BEAT = 150;

export const ENTRANCE_KEY = "dev:entrance-beat";

/** The <style> that hides the tuning panel while the comparison is on. */
export const ENTRANCE_QUIET_ID = "entrance-compare-quiet";

export const ENTRANCE_BEAT_SCRIPT = `(function(){try{var k=${JSON.stringify(ENTRANCE_KEY)},all=${JSON.stringify(ENTRANCE_BEATS.map(String))},q=new URLSearchParams(location.search).get("entrance");if(q==="off")localStorage.removeItem(k);else if(q!==null&&(all.indexOf(q)>=0||localStorage.getItem(k)===null))localStorage.setItem(k,all.indexOf(q)>=0?q:"${ENTRANCE_SHIPPED_BEAT}");var b=localStorage.getItem(k);if(all.indexOf(b)>=0){document.documentElement.style.setProperty("--entrance-beat",b+"ms");var s=document.createElement("style");s.id=${JSON.stringify(ENTRANCE_QUIET_ID)};s.textContent='[aria-label="Horizon tuning"]{display:none}';document.head.appendChild(s);}}catch(e){}})();`;
