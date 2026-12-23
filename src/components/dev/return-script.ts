/**
 * Dev-only: `?return=<ms>` overrides how long a return from a study takes to
 * settle (--wd-return-duration, work/entrance.css), to compare 600, 1000 and
 * 1400. Remembered for the tab; `?return=reset` clears it. 200 to 3000 only.
 * The root layout inlines it in development alone.
 */
export const RETURN_KEY = "wd:return-ms";

export const RETURN_SCRIPT = `(function(){try{var k=${JSON.stringify(RETURN_KEY)};var q=new URLSearchParams(location.search).get("return");if(q!==null){if(q==="reset"||q==="")sessionStorage.removeItem(k);else sessionStorage.setItem(k,q);}var v=parseFloat(sessionStorage.getItem(k));if(v>=200&&v<=3000)document.documentElement.style.setProperty("--wd-return-override",v+"ms");}catch(e){}})();`;
