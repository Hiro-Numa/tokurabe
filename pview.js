// 商品ごとの値段の画面（家計簿の中から開く）
const Pview=(()=>{
const yen=n=>Math.round(n).toLocaleString('ja-JP')+'円', yenU=n=>n<100?(n<.1?'0.1円未満':(Math.round(n*10)/10).toLocaleString('ja-JP')+'円'):yen(n);
const money=(n,kind)=>kind?yenU(n):yen(n), year=()=>new Date().getFullYear();
const day=d=>(+d.slice(0,4)===year()?'':+d.slice(0,4)+'/')+`${+d.slice(5,7)}/${+d.slice(8)}`, shop=x=>x.r.store||'店名なし';
const sizeText=s=>`${s.n}${s.u}`+(s.c===1?'':`×${s.c}`);
let all=[], P=[], cur=null, kind=null, open=null, moreHints=false, limit=100, picked=new Set(), size=null;
const find=()=>P.find(p=>p.keys.includes(cur));
const hit=(p,q)=>{ const w=Cats.key(q); return !w||[p.name,...p.names.values()].some(n=>Cats.key(n).includes(w)); };
const btn=(cls,text,f,label)=>{ const b=el('button',{className:cls,textContent:text,onclick:f}); if(label) b.setAttribute('aria-label',label); return b; };

async function draw(msg){
  if($('priceView').hidden) return;
  if(typeof msg==='string') $('prMsg').textContent=msg;
  try{ all=await Store.all(); }catch{ $('prMsg').textContent='家計簿を開けなかった。アプリを全部閉じて、開き直してみて。'; return; }
  P=Prices.products(all); list(); hints(); if($('prSheet').open) detail();
}
function list(){
  const q=$('prFind').value, L=P.filter(p=>hit(p,q)).map(p=>({p,s:Prices.stats(p)})), how=$('prSort').value;
  if(how==='often') L.sort((a,b)=>b.s.count-a.s.count); if(how==='name') L.sort((a,b)=>a.p.name.localeCompare(b.p.name,'ja'));
  $('prCount').textContent=`${L.length}商品`;
  const box=el('div',{className:'prBox'},...L.slice(0,limit).map(({p,s})=>el('button',{className:'pr',onclick(){ show(p); }},
    el('span',{},el('b',{textContent:p.name}),el('small',{textContent:`${s.count}回　前回 ${day(p.recs[0].r.date)} ${shop(p.recs[0])}`})),
    el('span',{className:'prNow'},el('strong',{textContent:s.last?yen(s.last.v):'—'}),el('small',{textContent:!s.last?'税込か不明':s.list.length>1?'最安 '+yen(s.min.v):''})))));
  $('prList').replaceChildren(...(L.length?[box]:[el('p',{className:'hintText',textContent:P.length?'見つからなかった。ほかの言葉でも試してみて。':'まだ商品がないよ。家計簿にレシートを入れると、ここに値段がたまっていく。'})]),
    ...(L.length>limit?[btn('line wide',`もっと見る（あと${L.length-limit}商品）`,()=>{ limit+=100; list(); })]:[]));
}
function hints(){
  const H=Prices.hints(P), box=$('prHints'); box.hidden=!H.length; if(!H.length) return;
  const about=p=>{ const s=Prices.stats(p); return `${day(p.recs[0].r.date)} ${shop(p.recs[0])}${s.last?'　'+yen(s.last.v):''}`; };
  box.replaceChildren(el('h2',{textContent:`同じ商品かも（${H.length}組）`}),el('p',{className:'hintText',textContent:'名前が似ているだけ。押すまで、まとめないよ。'}),
    ...H.slice(0,moreHints?20:2).map(({a,b})=>el('div',{className:'hintPair'},...[a,b].map(p=>el('div',{},el('b',{textContent:p.name}),el('small',{textContent:about(p)}))),
      el('div',{className:'hintBtns'},btn('line','まとめる',()=>done(Prices.join([...a.keys,...b.keys],Prices.isGroup(a)||Prices.isGroup(b)?'':a.name),`「${a.name}」と「${b.name}」をまとめたよ。`),`${a.name}と${b.name}をまとめる`),btn('plain','ちがう商品',()=>done(Prices.differ(a.keys,b.keys),'候補から外したよ。'),`${a.name}と${b.name}はちがう商品`)))),
    ...(H.length>2?[btn('plain',moreHints?'少なく見る':'ほかの候補も見る',()=>{ moreHints=!moreHints; hints(); })]:[]));
}
const FAIL='保存できなかった。スマホの空き容量を見てね。';
function done(ok,text){ const m=ok?text:FAIL; if($('prSheet').open) $('prNote').textContent=m; return draw($('prSheet').open?'':m); }

// ---- 商品ごとの画面 ----
function show(p){ cur=p.keys[0]; kind=null; open=null; $('prNote').textContent=''; $('prMsg').textContent=''; detail(); $('prSheet').showModal(); $('prSheet').scrollTop=0; }
const svg=(t,o,...k)=>{ const e=document.createElementNS('http://www.w3.org/2000/svg',t); for(const a in o) e.setAttribute(a,o[a]); e.append(...k); return e; };
// 値段の動き。横は買った日、縦は値段。点を押すとその回が出る
function chart(s,unit,say){
  const L=s.list.slice(0,60).reverse(), W=320,H=150,l=8,r=8,t=26,b=26, T=L.map(x=>Term.date(x.r.date).getTime()), t0=T[0], tw=T.at(-1)-t0;
  const lo=Math.min(...L.map(x=>x.v)), hi=Math.max(...L.map(x=>x.v)), pad=(hi-lo)*.12||1, X=i=>tw?l+10+(T[i]-t0)/tw*(W-l-r-20):W/2, Y=v=>t+(hi+pad-v)/(hi-lo+pad*2)*(H-t-b);
  const g=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'line1',role:'img','aria-label':`${unit}の値段の動き。${day(L[0].r.date)}から${day(L.at(-1).r.date)}まで。最安${say(lo)}、最高${say(hi)}`});
  const text=(x,y,v,a)=>svg('text',{x,y,'text-anchor':a},v), info=el('p',{className:'hintText chartInfo',textContent:'点を押すと、その回の値段が出るよ。'});
  for(const v of hi>lo?[hi,lo]:[hi]) g.append(svg('line',{x1:l,x2:W-r,y1:Y(v),y2:Y(v),class:'gridl'}));
  g.append(svg('polyline',{points:L.map((x,i)=>X(i)+','+Y(x.v)).join(' '),class:'path'}));
  const dots=L.map((x,i)=>{ const c=svg('circle',{cx:X(i),cy:Y(x.v),r:4.5,class:Math.abs(x.v-lo)<1e-9&&hi>lo?'low':''}); g.append(c); return c; });
  if(hi>lo) g.append(text(l,Y(hi)-7,'最高 '+say(hi),'start'),text(l,Y(lo)+16>H-b+4?Y(lo)-7:Y(lo)+16,'最安 '+say(lo),'start'));
  g.append(text(l,H-6,day(L[0].r.date),'start'),...(tw?[text(W-r,H-6,day(L.at(-1).r.date),'end')]:[]));
  const at=e=>{ const q=g.getBoundingClientRect(), x=(e.clientX-q.left)/q.width*W, y=(e.clientY-q.top)/q.height*H; let k=0,best=1e9; L.forEach((v,i)=>{ const d=Math.hypot(X(i)-x,(Y(v.v)-y)*.4); if(d<=best){ best=d; k=i; } });
    dots.forEach((d,i)=>d.setAttribute('r',i===k?7:4.5)); info.textContent=`${day(L[k].r.date)}　${shop(L[k])}　${say(L[k].v)}`; };
  g.onpointermove=at; g.onclick=at;
  return [g,info,...(s.list.length>60?[el('p',{className:'hintText',textContent:'グラフは新しい60回分だよ。'})]:[])];
}
function detail(){
  const p=find(); if(!p){ $('prSheet').close(); return; }
  const K=Prices.kinds(p); if(kind===null) kind=K.length===1&&p.recs.every(x=>x.why||x.kind)?K[0]:''; if(kind&&!K.includes(kind)) kind='';
  const s=Prices.stats(p,kind), unit=Prices.labelOf(p,kind), say=v=>money(v,kind), out=[]; $('prTitle').textContent=p.name;
  if(K.length) out.push(el('div',{className:'seg'},...['',...K].map(k=>{ const b=btn('',Prices.labelOf(p,k),()=>{ kind=k; detail(); }); b.setAttribute('aria-pressed',k===kind); return b; })));
  out.push(el('p',{className:'basis'},'税込・値引き後の',el('strong',{textContent:unit})));
  if(s.last){
    const d=s.last.v-s.min.v, e=s.prev?s.last.v-s.prev.v:0, eq=n=>Math.abs(n)<(kind?.05:.5), how=n=>eq(n)?'同じ':say(Math.abs(n))+(n>0?' 高い':' 安い');
    out.push(el('div',{className:'last'},el('span',{textContent:'前回の値段'}),el('strong',{textContent:say(s.last.v)}),el('small',{textContent:`${day(s.last.r.date)}　${shop(s.last)}`}),
      ...(s.prev?[el('small',{textContent:`その前（${day(s.prev.r.date)}）と比べて ${how(e)}`}),el('small',{textContent:eq(d)?'最安と同じ値段':`最安より ${say(d)} 高い`})]:[])));
    const tile=(name,x)=>el('div',{},el('span',{textContent:name}),el('strong',{textContent:say(x.v)}),el('small',{textContent:day(x.r.date)}),el('small',{textContent:shop(x)}));
    out.push(el('div',{className:'tiles'},tile('最安',s.min),tile('最高',s.max),el('div',{},el('span',{textContent:'平均'}),el('strong',{textContent:say(s.avg)}),el('small',{textContent:'払った合計から計算'})),el('div',{},el('span',{textContent:'買った回数'}),el('strong',{textContent:s.count+'回'}),el('small',{textContent:'レシートの枚数'}))));
  }
  const noTax=p.recs.filter(x=>x.why==='tax').length, noSize=kind?p.recs.filter(x=>!x.why&&x.kind!==kind).length:0;
  if(noTax) out.push(el('p',{className:'warn',textContent:`税込か分からない${noTax}件は、計算に入れていないよ。レシートの下にある「税の入り方」と「商品ごとの税率」を選ぶと入る。`}));
  if(noSize) out.push(el('p',{className:'warn',textContent:`容量が分からない（または単位の種類が違う）${noSize}件は、計算に入れていないよ。`}));
  const sz=new Set(p.recs.filter(x=>x.size).map(x=>x.kind+x.size.n*x.size.c*FREE[x.size.u][1])); if(!kind&&sz.size>1) out.push(el('p',{className:'warn',textContent:'容量が違う物が混ざっているよ。安さは容量をそろえた値段で見てね。'}));
  if(s.list.length>1) out.push(el('section',{className:'block'},el('h3',{textContent:`値段の動き（${unit}）`}),...chart(s,unit,say)));
  // 履歴
  const rows=p.recs.slice(0,200).map(x=>{ const id=x.r.id+'/'+x.n, on=open===id, v=s.list.find(y=>y.r===x.r&&y.n===x.n)?.v;
    const more=[`${x.qty}個で${x.net.toLocaleString('ja-JP')}円`+(x.ex?'（税抜）':x.why==='tax'?'（税込か不明）':''),x.off?`値引き${x.off.toLocaleString('ja-JP')}円`:'',x.size?sizeText(x.size):''].filter(Boolean).join('・');
    const b=el('button',{className:'his',onclick(){ open=on?null:id; detail(); }},el('span',{},el('b',{textContent:`${day(x.r.date)}　${shop(x)}`}),el('small',{textContent:more})),el('strong',{textContent:v===undefined?'—':say(v)})); b.setAttribute('aria-expanded',on);
    return el('div',{className:'hisRow'},b,...(on?[el('div',{className:'hisMore'},el('small',{textContent:`レシートの名前：${x.name}`}),el('div',{},btn('line','この回の容量',()=>sizeOpen({rec:x,p})),btn('line','レシートを見る',()=>Book.edit(x.r))))]:[])); });
  out.push(el('section',{className:'block'},el('h3',{textContent:'買った記録'}),...rows,...(p.recs.length>200?[el('p',{className:'hintText',textContent:`新しい200件を出しているよ（全部で${p.recs.length}件）`})]:[])));
  // 容量とまとめ方
  const multi=p.keys.length>1, names=p.keys.map(k=>{ const n=p.names.get(k)||k, z=Prices.sizeOf(k); return el('div',{className:'nameRow'},el('div',{},el('b',{textContent:n}),el('small',{textContent:(z?`いつもの容量 ${sizeText(z)}`:'いつもの容量はまだ')+(p.names.has(k)?'':'・今は記録なし')})),
    btn('line',z?'容量を直す':'容量を入れる',()=>sizeOpen({key:k,name:n,p}),n+'の容量'),...(multi?[btn('plain','外す',()=>{ if(confirm(`「${n}」をまとめから外す？ 記録は消えないよ。`)){ const stay=p.keys.find(x=>x!==k); if(cur===k) cur=stay; done(Prices.part(k),`「${n}」を外したよ。`); } },n+'をまとめから外す')]:[])); });
  out.push(el('section',{className:'block'},el('h3',{textContent:multi?`まとめた名前（${p.keys.length}つ）と容量`:'容量'}),el('p',{className:'hintText',textContent:'毎回同じ容量の物はここで。肉や魚のように毎回変わる物は、上の「買った記録」を押して、その回だけに入れてね。'}),...names));
  out.push(el('div',{className:'acts'},btn('line wide','同じ商品をまとめる',()=>mergeOpen(p)),btn('line wide','呼び名を変える',()=>{ const n=prompt('この商品の呼び名（レシートの名前は変わらないよ）',p.name); if(n===null) return; if(!n.trim()){ $('prNote').textContent='呼び名が空だよ。'; return; } done(Prices.rename(p.keys,n.trim().slice(0,100)),'呼び名を変えたよ。'); }),
    ...(multi?[btn('plain wide','まとめるのを全部やめる',()=>{ if(confirm('まとめるのを全部やめて、元の名前に分ける？ 記録と容量は消えないよ。')) done(Prices.breakUp(p.id.slice(2)),'元の名前に分けたよ。'); })]:[])));
  $('prBody').replaceChildren(...out);
}

// ---- 商品を選ぶ（まとめる時と、お買い物メモの両方で使う） ----
let ask=null;
function pickList(){
  const L=ask.pool.filter(x=>picked.has(x.id)||hit(x,$('mgFind').value)).map(x=>({x,s:ask.score(x),on:ask.picked.includes(x.id)})).sort((a,b)=>b.on-a.on||b.s-a.s);
  $('mgList').replaceChildren(...L.slice(0,100).map(({x,s})=>{ const c=el('input',{type:'checkbox',checked:picked.has(x.id),onchange(){ this.checked?picked.add(x.id):picked.delete(x.id); count(); }}), v=Prices.stats(x).last;
    return el('label',{className:'mg'},c,el('span',{},el('b',{textContent:x.name}),el('small',{textContent:(s?'似た名前　':'')+`${day(x.recs[0].r.date)} ${shop(x.recs[0])}${v?'　'+yen(v.v):''}`}))); }),...(L.length>100?[el('p',{className:'hintText',textContent:'ほかにもあるよ。名前で探してね。'})]:[]),...(L.length?[]:[el('p',{className:'hintText',textContent:'商品が見つからないよ。'})]));
}
const count=()=>{ $('mgSave').disabled=!picked.size; $('mgSave').textContent=ask.button(picked.size); };
function pick(o){ ask=o; picked=new Set(o.picked); $('mgFind').value=''; $('mgMsg').textContent=''; $('mgTitle').textContent=o.title; $('mgText').textContent=o.text; $('mgNone').hidden=!o.none; pickList(); count(); $('mgSheet').showModal(); $('mgSheet').scrollTop=0; }
const mergeOpen=p=>pick({title:'同じ商品をまとめる',text:`「${p.name}」と同じ商品を選んでね。あとから外せるよ。`,pool:P.filter(x=>x!==p),picked:[],score:x=>Prices.score(p,x),button:n=>n?`選んだ${n}つをまとめる`:'まとめる商品を選んでね',
  save(L){ if(!Prices.join([...p.keys,...L.flatMap(x=>x.keys)],p.name)) return false; done(true,`${L.length}つをまとめたよ。`); $('prSheet').scrollTop=0; return true; }});
$('mgFind').oninput=pickList; $('mgClose').onclick=()=>$('mgSheet').close();
$('mgSave').onclick=()=>{ const L=ask.pool.filter(x=>picked.has(x.id)); if(!L.length) return; if(ask.save(L)) $('mgSheet').close(); else $('mgMsg').textContent=FAIL; };
// none は、やめた時 false、保存できなかった時 null
$('mgNone').onclick=()=>{ const r=ask.none(); if(r) $('mgSheet').close(); else if(r===null) $('mgMsg').textContent=FAIL; };

// ---- 容量 ----
$('szU').append(...Object.keys(FREE).map(u=>new Option(u,u)));
function sizeOpen(o){
  size=o; const now=o.rec?(o.rec.own?o.rec.size:null):Prices.sizeOf(o.key), hint=now||(o.rec?null:Prices.sizeOf(o.p.keys.find(k=>Prices.sizeOf(k))));
  $('szTitle').textContent=o.rec?'この回の容量':'いつもの容量'; $('szText').textContent=(o.rec?`${day(o.rec.r.date)} ${shop(o.rec)}「${o.rec.name}」`:`「${o.name}」`)+'の1個（1パック）の中身を入れてね。';
  $('szN').value=now?.n??''; $('szU').value=now?.u||hint?.u||o.p.recs.find(x=>x.size)?.size.u||'g'; $('szC').value=now?.c??1; $('szMsg').textContent=''; $('szDel').hidden=!now; $('szAll').checked=false; $('szAllBox').hidden=!!o.rec||o.p.keys.length<2; $('szSheet').showModal();
}
async function sizeSave(v){
  const o=size; let ok=true;
  if(o.rec) try{ // 今の保存内容を読み直してから、その商品だけ直す
    const r=(await Store.all()).find(x=>x.id===o.rec.r.id), it=r?.items[o.rec.n]; if(!it||it.name!==o.rec.name) throw 0; if(v) it.size=v; else delete it.size; r.updatedAt=Date.now(); await Store.putMany([r]); }catch{ ok=false; }
  else ok=Prices.setSize($('szAll').checked?o.p.keys:[o.key],v);
  if(!ok){ $('szMsg').textContent=FAIL; return; }
  kind=null; $('szSheet').close(); done(true,v?'容量を入れたよ。':'容量を消したよ。');
}
$('szSave').onclick=()=>{ const v=Store.size({n:toNum($('szN').value),u:$('szU').value,c:toNum($('szC').value)}); if(!v){ $('szMsg').textContent='量と入り数は、0より大きい数字で入れてね。'; return; } sizeSave(v); };
$('szDel').onclick=()=>sizeSave(null); $('szClose').onclick=()=>$('szSheet').close(); $('prClose').onclick=()=>$('prSheet').close();
$('prFind').oninput=()=>{ limit=100; list(); }; $('prSort').onchange=()=>{ limit=100; list(); };
return {draw,pick,money,day,shop};
})();
