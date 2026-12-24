/**
 * Dev-only: `?exit=<ms>` slows the study's exit on the way back to an index
 * (--wd-exit-override, read by --wd-swap-out in work/entrance.css), to judge
 * it. Remembered for the tab; `?exit=reset` clears it. 50 to 5000 only. The
 * root layout inlines it in development alone.
 */
export const EXIT_KEY = "wd:exit-ms";

export const EXIT_SCRIPT = `(function(){try{var k=${JSON.stringify(EXIT_KEY)};var q=new URLSearchParams(location.search).get("exit");if(q!==null){if(q==="reset"||q==="")sessionStorage.removeItem(k);else sessionStorage.setItem(k,q);}var v=parseFloat(sessionStorage.getItem(k));if(v>=50&&v<=5000)document.documentElement.style.setProperty("--wd-exit-override",v+"ms");}catch(e){}})();`;
