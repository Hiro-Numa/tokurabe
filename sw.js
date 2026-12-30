// 電波がなくても開けるように、使ったファイルを端末に残す
const SHELL='shell-10', PARTS='parts-7.0.0';
const FILES=['./','index.html','style.css','calc.js','ocr.js','app.js','memo.js','scan.js','receipt.js','store.js','cats.js','stats.js','book.js','manifest.webmanifest','tokurabe-192.png','tokurabe-512.png','tokurabe-mask-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>/^(shell|parts)-/.test(k)&&k!==SHELL&&k!==PARTS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin) return;
  const parts=u.pathname.includes('/vendor/');
  let saved=()=>{}; e.waitUntil(new Promise(ok=>saved=ok));
  e.respondWith((async()=>{
    const c=await caches.open(parts?PARTS:SHELL);
    const hit=await c.match(e.request,{ignoreSearch:true});
    if(parts&&hit){ saved(); return hit; }
    // ブラウザが10分ほど覚えている古いファイルを使わず、毎回新しいか聞く
    const net=fetch(e.request.url,parts?{}:{cache:'no-cache'}).then(r=>{ if(r.ok) c.put(e.request,r.clone()).then(saved,saved); else saved(); return r; },err=>{ saved(); throw err; });
    if(!hit) return net;
    // 電波が弱い店内で待たせない：1.5秒で手元の分を出す
    net.catch(()=>{});
    return Promise.race([net.catch(()=>hit),new Promise(ok=>setTimeout(()=>ok(hit),1500))]);
  })());
});
