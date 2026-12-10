/**
 * Dev-only control for the scale floor (`--fit-min`, globals.css; pf-5lp.33).
 *
 *   /?fitMin=0.7     try a floor of 0.7 on this tab (any route, any page)
 *   /?fitMin=reset   back to the shipped value
 *
 * The value is kept in sessionStorage, so it survives soft navigation (which
 * drops the query) and reloads for the tab, and goes away with it. It is
 * written onto <html> before first paint, so there is no flash at the old
 * floor. Accepted range 0.3-1.5; anything else is ignored. The layout mounts
 * this only when NODE_ENV is development (the `DEV` test folds away in a
 * production build), so it never ships.
 */
export const FIT_MIN_KEY = "dev:fit-min";

export const FIT_MIN_SCRIPT = `(function(){try{var k=${JSON.stringify(FIT_MIN_KEY)};var q=new URLSearchParams(location.search).get("fitMin");if(q!==null){if(q==="reset"||q==="")sessionStorage.removeItem(k);else sessionStorage.setItem(k,q);}var v=parseFloat(sessionStorage.getItem(k));if(v>=0.3&&v<=1.5)document.documentElement.style.setProperty("--fit-min",String(v));}catch(e){}})();`;
