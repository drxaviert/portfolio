/**
 * When the home entrance starts. Two inline scripts, so nothing here waits for
 * the bundle (pf-5lp.67).
 *
 * The first time a browser draws a kind of paint (a gradient on a rounded box, a
 * blur of a given size) it compiles a GPU program for it, and can show no frame
 * meanwhile. A clock started at parse time ran on through that, so on a first
 * visit the fades jumped. So the entrance is held at its first frame, by
 * `<html data-entrance-wait>` and home-entrance.css, in two steps:
 *
 * - "paint": the page's surface goes on screen, as cheaply as it can;
 * - "prime": the whole page is drawn once, unseen, so every program it needs
 *   exists.
 *
 * Then the attribute goes and the run starts, all layers on one frame. Both steps
 * end on a report that the frame is on screen (paint timing, then element timing
 * on the text in .entrance-prime; two frames where there is none).
 *
 * The start is written once to `<html data-entrance-start>`, from the animations
 * themselves (`startTime`, on the `performance.now()` clock; under the motion
 * debug time warp both are virtual). It is the single source of truth for "when
 * did the entrance begin": `syncEntranceClock` (home-entrance.tsx) reads it so a
 * copy of the markup that React mounts later joins the run at its elapsed time
 * and never starts its own. React never sees the server copy when it abandons a
 * dehydrated boundary, so the clock cannot be stamped from a client effect.
 *
 * It cannot get stuck. Without script nothing is held. Under reduced motion, off
 * the homepage, or without paint timing the run starts at parse time. And
 * ENTRANCE_WAIT_CEILING_MS after the head it starts whatever has happened.
 */
export const ENTRANCE_WAIT_ATTR = "data-entrance-wait";

/** The element timing name of the text that says the "prime" frame is on screen. */
export const ENTRANCE_PRIME_NAME = "entrance-prime";

export const ENTRANCE_WAIT_CEILING_MS = 1000;

const ATTR = JSON.stringify(ENTRANCE_WAIT_ATTR);

/** In the head: defines the start, and holds the entrance where it can wait. */
export const ENTRANCE_WAIT_SCRIPT = `(function(){
var r=document.documentElement;
window.__startEntrance=function(){try{
r.removeAttribute(${ATTR});
if(r.dataset.entranceStart!==undefined||!document.querySelector("[data-entrance-shipped]"))return;
var a=document.getAnimations().filter(function(x){return(x.animationName||"").indexOf("entrance-")===0})[0];
if(a)a.ready.then(function(){r.dataset.entranceStart=String(a.startTime)},function(){});
}catch(e){}};
try{
if(location.pathname!=="/"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
r.setAttribute(${ATTR},"paint");
setTimeout(window.__startEntrance,${ENTRANCE_WAIT_CEILING_MS});
}catch(e){}
})();`;

/** After the page's markup, which is now all here: takes the two steps. */
export const ENTRANCE_CLOCK_SCRIPT = `(function(){
var r=document.documentElement,go=window.__startEntrance,frame=requestAnimationFrame;
if(!r.hasAttribute(${ATTR})){go();return}
frame(function(){frame(function(){try{
if(!r.hasAttribute(${ATTR}))return;
r.setAttribute(${ATTR},"prime");
if((PerformanceObserver.supportedEntryTypes||[]).indexOf("element")<0){frame(function(){frame(go)});return}
new PerformanceObserver(function(l,o){
if(l.getEntries().some(function(e){return e.identifier===${JSON.stringify(ENTRANCE_PRIME_NAME)}})){o.disconnect();go()}
}).observe({type:"element",buffered:true});
}catch(e){go()}})});
})();`;
