// 電波がなくても開けるように、使ったファイルを端末に残す
// 更新する時は V と、index.html の ?v= を同じ数字に上げる
const V='27', SHELL='shell-'+V, PARTS='parts-7.0.0';
const FILES=['./','index.html','style.css','calc.js','ocr.js','app.js','memo.js','scan.js','reader.js','paddle.js','receipt.js','store.js','cats.js','prices.js','stats.js','book.js','pview.js','mprice.js','home.js','manifest.webmanifest','kurasist-192.png','kurasist-512.png','kurasist-mask-512.png'];
// 同じ版が全部そろった時だけ入れ替える。古いファイルが混ざったら、入れずに次の機会にやり直す
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const got=await Promise.all(FILES.map(async f=>{ const r=await fetch(f+'?v='+V,{cache:'reload'}); if(!r.ok) throw new Error(f); return [f,r]; }));
  for(const [f,r] of got.slice(0,2)) if(!(await r.clone().text()).includes('book.js?v='+V+'"')) throw new Error('old '+f);
  const c=await caches.open(SHELL); await Promise.all(got.map(([f,r])=>c.put(f,r))); await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>/^(shell|parts)-/.test(k)&&k!==SHELL&&k!==PARTS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin) return;
  const parts=u.pathname.includes('/vendor/');
  // 古い画面を開いている途中でこの版に切り替わったら、新旧の部品を混ぜずに、画面ごと開き直す
  if(u.pathname.endsWith('.js')&&+u.searchParams.get('v')>0&&+u.searchParams.get('v')<+V){ e.respondWith(new Response("if(!window.reloading){window.reloading=1;location.reload()}",{headers:{'Content-Type':'text/javascript'}})); return; }
  let saved=()=>{}; e.waitUntil(new Promise(ok=>saved=ok));
  e.respondWith((async()=>{
    const c=await caches.open(parts?PARTS:SHELL), hit=await c.match(e.request,{ignoreSearch:true});
    if(hit){ saved(); return hit; }
    try{ const r=await fetch(e.request); if(parts&&r.ok) c.put(e.request,r.clone()).then(saved,saved); else saved(); return r; }catch(err){ saved(); throw err; }
  })());
});
