import { chromium, devices } from "playwright";
const b = await chromium.launch({channel:"chrome"});
async function run(mode){
 const ctx = await b.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:2, userAgent: devices["iPhone 13"].userAgent });
 const page = await ctx.newPage();
 await page.goto(`http://localhost:3108/?tapab=base`,{waitUntil:"networkidle"}); await page.waitForTimeout(3500);
 const cdp=await ctx.newCDPSession(page);
 const T=(t,x,y)=>cdp.send("Input.dispatchTouchEvent",{type:t,touchPoints:t==="touchEnd"?[]:[{x,y}]});
 await page.evaluate(()=>{
  window.__log=[];window.__stop=false;window.__t0=performance.now();
  const row=document.querySelector('.car-row[data-orientation="vertical"]');
  const prev=new Map();
  const sig=(el,name)=>{const cs=getComputedStyle(el);const o={};
   o.attrs=[...el.attributes].filter(a=>a.name!=="style"&&a.name!=="class"&&!a.name.startsWith("data-slot")).map(a=>a.name+"="+(a.value.length>20?"…":a.value)).sort().join(" ");
   o.cls=el.className;
   o.willChange=cs.willChange;o.mask=(cs.maskImage&&cs.maskImage!=="none")?"on":"none";o.clip=cs.clipPath==="none"?"none":"on";
   o.filter=cs.filter==="none"?"none":"blur";o.vis=cs.visibility;o.anims=el.getAnimations({subtree:false}).length;
   o.z=cs.zIndex;o.ringQ=(el.querySelector?.(".ring-frame")?getComputedStyle(el.querySelector(".ring-frame")).opacity:"-");
   o.kids=el.childElementCount;o.vids=el.querySelectorAll("video").length;o.blurCopies=el.querySelectorAll("[data-peek-blur]").length;
   return o;};
  const tick=()=>{const t=Math.round(performance.now()-window.__t0);
   const els=[["row",row],...[...row.querySelectorAll(".car-slide")].map(s=>["slide:"+(s.querySelector("[data-work-slug]")?.dataset.workSlug||s.dataset.slot+(s.dataset.ghost!=null?"g":"")),s])];
   for(const [n,el] of els){const s=sig(el,n);const p=prev.get(n);
    if(!p){prev.set(n,s);continue;}
    for(const k of Object.keys(s)) if(p[k]!==s[k]){window.__log.push({t,el:n,f:k,from:p[k],to:s[k]});}
    prev.set(n,s);}
   if(!window.__stop)requestAnimationFrame(tick);};
  requestAnimationFrame(tick);
 });
 await page.waitForTimeout(100);
 await page.evaluate(()=>{window.__t0=performance.now();window.__log.length=0});
 if(mode==="tap"){const c=await page.evaluate(()=>{const h=document.querySelector(`.car-row[data-orientation="vertical"] .car-slide[data-slot="1"]:not([data-ghost]) .car-host`).getBoundingClientRect();return [h.x+h.width/2,h.y+h.height/2]});
  await T("touchStart",c[0],c[1]);await page.waitForTimeout(50);await T("touchEnd");}
 else {let y=600;await T("touchStart",195,y);for(let i=0;i<8;i++){y-=40;await T("touchMove",195,y);await page.waitForTimeout(16);}await T("touchEnd");}
 await page.waitForTimeout(2800);
 const log=await page.evaluate(()=>{window.__stop=true;return window.__log});
 await ctx.close();return log;
}
const out={};for(const m of ["tap","slide"])out[m]=await run(m);
import fs from "fs";fs.writeFileSync("diff.json",JSON.stringify(out));
for(const m of ["tap","slide"]){console.log("==",m,out[m].length);
 // group by field per element-kind
 const g={};for(const e of out[m]){const k=(e.el==="row"?"row":"slide")+"."+e.f;(g[k]??=[]).push(e);}
 for(const [k,v] of Object.entries(g)){console.log(k,"n="+v.length,"first t="+v[0].t,"last t="+v[v.length-1].t,"e.g.",JSON.stringify(v[0].from).slice(0,70),"->",JSON.stringify(v[0].to).slice(0,70));}}
await b.close();
