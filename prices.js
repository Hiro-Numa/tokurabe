// 価格履歴・底値の計算と、まとめ方・容量の保存（画面には触らない）
// 値段はレシートから毎回計算する。ここに残すのは、まとめ方・呼び名・容量・「ちがう商品」の印・メモの言葉とのつながりだけ
const Prices=(()=>{
const KEY='tokurabe-prices-1';
// 同じ商品とみなすのは、空白と全角半角の違いだけ。それより大きい違いは候補として見せる
const norm=s=>(typeof s==='string'?s:'').normalize('NFKC').toLowerCase().replace(/\s/g,'').slice(0,200);
const okKey=k=>typeof k==='string'&&k&&norm(k)===k, pair=(a,b)=>a<b?a+'\n'+b:b+'\n'+a, newId=()=>'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const okKeys=a=>[...new Set((Array.isArray(a)?a:[]).filter(okKey))];
let groups=[], sizes=new Map(), no=new Set(), links=new Map();
// 決まった形にそろえる。1つの名前が入るまとまりは1つだけ
function clean(d){
  const seen=new Set(), ids=new Set(), G=[];
  for(const g of Array.isArray(d?.groups)?d.groups:[]){
    const keys=(Array.isArray(g?.keys)?g.keys:[]).filter(k=>okKey(k)&&!seen.has(k)&&seen.add(k)), name=typeof g?.name==='string'?g.name.trim().slice(0,100):'';
    if(!keys.length||keys.length<2&&!name) continue;
    const id=typeof g.id==='string'&&/^[\w-]{1,30}$/.test(g.id)&&!ids.has(g.id)?g.id:newId(); ids.add(id); G.push({id,name,keys});
  }
  return {groups:G, sizes:(Array.isArray(d?.sizes)?d.sizes:[]).filter(x=>Array.isArray(x)&&okKey(x[0])&&Store.size(x[1])).map(x=>[x[0],Store.size(x[1])]),
    no:(Array.isArray(d?.no)?d.no:[]).filter(p=>typeof p==='string'&&p.split('\n').length===2&&p.split('\n').every(okKey)).slice(-5000),
    links:(Array.isArray(d?.links)?d.links:[]).filter(x=>Array.isArray(x)&&okKey(x[0])).map(x=>[x[0],{keys:okKeys(x[1]?.keys),skip:okKeys(x[1]?.skip)}]).filter(x=>x[1].keys.length||x[1].skip.length).slice(-2000)};
}
const data=()=>({groups,sizes:[...sizes],no:[...no],links:[...links]});
const load=d=>{ const c=clean(d); groups=c.groups; sizes=new Map(c.sizes); no=new Set(c.no); links=new Map(c.links); };
try{ load(JSON.parse(localStorage.getItem(KEY))); }catch{}
// 変えて保存する。保存できなかった時は元に戻して false
function change(fn){ const old=JSON.stringify(data()); try{ fn(); load(data()); localStorage.setItem(KEY,JSON.stringify(data())); return true; }catch{ load(JSON.parse(old)); return false; } }
const groupOf=k=>groups.find(g=>g.keys.includes(k));

// レシートの税の入り方。書いていない時は、足し算がぴったり合う時だけ決める
function taxOf(r){
  const all=r.items.every(i=>i.amount!==null), net=r.items.reduce((a,i)=>a+(i.amount||0)-(i.off||0),0)-(r.off||0);
  const mode=r.taxMode||(all&&net===r.total?'in':all&&r.tax>0&&net+r.tax===r.total?'ex':'');
  if(mode!=='ex') return {mode,rate:null};
  // 商品に税率がない時も、消費税の金額が8%か10%のどちらか1つとだけ合えば分かる
  const hit=all&&r.tax>0&&r.items.every(i=>!i.tax)?[8,10].filter(p=>Math.abs(net*p/100-r.tax)<1):[];
  return {mode,rate:hit.length===1?hit[0]:null};
}
const LABEL={'重さ':[100,'100g'],'かさ':[100,'100ml'],'長さ':[100,'1m']};
const per=u=>{ const [kind,k]=FREE[u], [n,label]=LABEL[kind]||[1,'1'+(kind==='回分'?'回分':kind)]; return {kind,k,n,label}; };
// 買った1行ずつ。price は税込・商品の値引き後の1個あたり。計算に入れられない時は why に理由
function records(receipts){
  const out=[];
  for(const r of receipts){ const t=taxOf(r);
    r.items.forEach((it,n)=>{ const key=norm(it.name); if(!key||it.amount===null) return;
      const qty=it.qty??1, net=it.amount-(it.off||0), rate=t.mode==='in'?0:t.mode==='ex'?(+it.tax||t.rate):null;
      const why=!(qty>0)||net<=0?'zero':rate===null?'tax':'', paid=Math.round(net*(100+(rate||0)))/100;
      const size=it.size||sizes.get(key)||null, p=size&&per(size.u);
      out.push({r,n,key,name:it.name,qty,net,off:it.off||0,ex:t.mode==='ex',why,paid,price:why?null:Math.round(paid/qty*100)/100,size,own:!!it.size,
        kind:p?p.kind:'',units:p?size.n*size.c*p.k*qty/p.n:0}); });
  }
  return out.sort((a,b)=>(b.r.date+b.r.time).localeCompare(a.r.date+a.r.time)||b.r.createdAt-a.r.createdAt||a.n-b.n);
}
// 商品ごとにまとめる
function products(receipts){
  const M=new Map(), G=new Map(groups.flatMap(g=>g.keys.map(k=>[k,g])));
  for(const x of records(receipts)){ const g=G.get(x.key), id=g?'g:'+g.id:'k:'+x.key; let p=M.get(id); if(!p) M.set(id,p={id,name:g?.name||x.name,keys:g?g.keys:[x.key],names:new Map(),recs:[]}); if(!p.names.has(x.key)) p.names.set(x.key,x.name); p.recs.push(x); }
  return [...M.values()];
}
// kind が '' なら1個あたり。'重さ' などなら、容量が分かっている回だけで共通の単位あたり
function stats(p,kind=''){
  const good=p.recs.filter(x=>!x.why&&(!kind||x.kind===kind)).map(x=>({...x,v:kind?x.paid/x.units:x.price}));
  const out={list:good,skip:p.recs.length-good.length,count:new Set(p.recs.map(x=>x.r.id)).size};
  if(!good.length) return out;
  const same=(a,b)=>Math.abs(a-b)<1e-9; let min=good[0],max=good[0]; for(const x of good){ if(x.v<min.v&&!same(x.v,min.v)) min=x; if(x.v>max.v&&!same(x.v,max.v)) max=x; }
  const last=good[0];
  return {...out,last,min,max,prev:good.find(x=>x.r.id!==last.r.id)||null,avg:good.reduce((a,x)=>a+x.paid,0)/good.reduce((a,x)=>a+(kind?x.units:x.qty),0)};
}
const kinds=p=>[...new Set(p.recs.filter(x=>!x.why&&x.kind).map(x=>x.kind))];
const labelOf=(p,kind)=>kind?per(p.recs.find(x=>x.kind===kind).size.u).label+'あたり':'1個あたり';

// ---- まとめる候補 ----
function dist(a,b){ let p=Array.from({length:b.length+1},(_,i)=>i); for(let i=1;i<=a.length;i++){ const q=[i]; for(let j=1;j<=b.length;j++) q[j]=Math.min(q[j-1]+1,p[j]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=q; } return p[b.length]; }
const digits=s=>(s.match(/\d+/g)||[]).join();
// 0〜1。濁点や記号だけの違いは1。数字が違う物（容量違いなど）は候補にしない
function near(a,b){
  if(digits(a)!==digits(b)) return 0; const x=Cats.key(a), y=Cats.key(b); if(x&&x===y) return 1;
  const L=Math.max(x.length,y.length); if(Math.min(x.length,y.length)<3||Math.abs(x.length-y.length)>L*.34) return 0;
  const s=1-dist(x,y)/L; return s>=.66?s:0;
}
const sim=(a,b)=>{ const x=Cats.key(a), y=Cats.key(b), L=Math.max(x.length,y.length); return L?1-dist(x,y)/L:0; };
const parted=(a,b)=>a.keys.some(x=>b.keys.some(y=>no.has(pair(x,y))));
const score=(a,b)=>Math.max(...a.keys.flatMap(x=>b.keys.map(y=>near(x,y))));
function hints(P){ const L=P.slice(0,500), out=[]; for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){ const s=score(L[i],L[j]); if(s&&!parted(L[i],L[j])) out.push({a:L[i],b:L[j],s}); } return out.sort((a,b)=>b.s-a.s); }

const join=(keys,name)=>change(()=>{
  const hit=groups.filter(g=>g.keys.some(k=>keys.includes(k))), all=[...new Set([...hit.flatMap(g=>g.keys),...keys])];
  groups=groups.filter(g=>!hit.includes(g)); groups.push({id:hit[0]?.id||newId(),name:name||hit.find(g=>g.name)?.name||'',keys:all});
  for(const a of all) for(const b of all) if(a<b) no.delete(pair(a,b));
});
// まとめから外した名前は、メモの言葉からも外す（残る名前につながっている時だけ）
const unlink=(stay,out)=>{ for(const l of links.values()) if(l.keys.some(k=>stay.includes(k))) l.keys=l.keys.filter(k=>!out.includes(k)); };
const link=(w,keys,skip)=>change(()=>{ links.delete(w); links.set(w,{keys,skip}); });
// まとめから外す。外した物は、また候補に出さない
const part=key=>change(()=>{ const g=groupOf(key); if(!g) return; const rest=g.keys.filter(k=>k!==key); rest.forEach(k=>no.add(pair(k,key))); g.keys=rest; unlink(rest,[key]); });
const breakUp=id=>change(()=>{ const g=groups.find(x=>x.id===id); if(!g) return; for(const a of g.keys) for(const b of g.keys) if(a<b) no.add(pair(a,b)); groups=groups.filter(x=>x!==g); unlink([g.keys[0]],g.keys.slice(1)); });
const differ=(a,b)=>change(()=>a.forEach(x=>b.forEach(y=>{ if(x!==y) no.add(pair(x,y)); })));
const rename=(keys,name)=>change(()=>{ const g=groupOf(keys[0]); if(g) g.name=name; else groups.push({id:newId(),name,keys:[...keys]}); });
const setSize=(keys,size)=>change(()=>keys.forEach(k=>{ size?sizes.set(k,size):sizes.delete(k); }));
// 控えから：今ない物だけ足す。今のまとめ方と「ちがう商品」の印を優先する
const merge=d=>change(()=>{
  const c=clean(d);
  for(const g of c.groups){
    const mine=[...new Set(g.keys.map(groupOf).filter(Boolean))]; if(mine.length>1) continue;
    const to=mine[0], keys=[]; for(const k of g.keys) if(!groupOf(k)&&![...(to?.keys||[]),...keys].some(x=>no.has(pair(x,k)))) keys.push(k);
    if(to) to.keys.push(...keys); else if(keys.length>1||keys.length&&g.name) groups.push({id:groups.some(x=>x.id===g.id)?newId():g.id,name:g.name,keys});
  }
  for(const [k,s] of c.sizes) if(!sizes.has(k)) sizes.set(k,s);
  for(const [w,l] of c.links) if(!links.has(w)) links.set(w,l);
  for(const p of c.no){ const [a,b]=p.split('\n'), g=groupOf(a); if(!g||g!==groupOf(b)) no.add(p); }
});
return {norm,data,products,stats,kinds,labelOf,near,sim,score,hints,join,part,breakUp,differ,rename,setSize,merge,link,linkOf:w=>links.get(w)||null,sizeOf:k=>sizes.get(k)||null,isGroup:p=>p.id.startsWith('g:')};
})();
