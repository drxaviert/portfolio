/**
 * The home entrance's clock, stamped by the server markup itself.
 *
 * This inline script sits after the page in the root layout, so it runs at
 * parse time, in the frame the shipped entrance's CSS animations are created:
 * `getAnimations()` flushes style, and the moment is written once to
 * `<html data-entrance-start>` (a `performance.now()` value; under the motion
 * debug time warp that clock is the virtual one, so it scales with the
 * animations). It is the single source of truth for "when did the entrance
 * begin": `syncEntranceClock` (home-entrance.tsx) reads it so a copy of the
 * markup that React mounts later joins the run at its elapsed time and never
 * starts its own. React never sees the server copy when it abandons a
 * dehydrated boundary, so the clock cannot be stamped from a client effect.
 *
 * Only a document whose server markup carries the shipped entrance stamps it,
 * and only once.
 */
export const ENTRANCE_CLOCK_SCRIPT = `(function(){try{var r=document.documentElement;if(r.dataset.entranceStart!==undefined)return;if(!document.querySelector("[data-entrance-shipped]"))return;document.getAnimations();r.dataset.entranceStart=String(performance.now());}catch(e){}})();`;
