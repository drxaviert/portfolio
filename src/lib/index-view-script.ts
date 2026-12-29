/** Where the index pages' view is remembered (index-view.ts). */
export const INDEX_VIEW_KEY = "index-view";

/** Runs in <head>, before paint: sets what index-view.ts reads. Storage that is blocked leaves the list. */
export const INDEX_VIEW_SCRIPT = `(function(){var v="list";try{if(window.localStorage.getItem("${INDEX_VIEW_KEY}")==="grid"){v="grid";}}catch(error){}var r=document.documentElement;r.setAttribute("data-index-view",v);r.setAttribute("data-index-layout",v);})();`;
