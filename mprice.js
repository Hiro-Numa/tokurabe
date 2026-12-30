// お買い物メモに、前に買った中の最安を出す。メモの言葉と商品のつながりは Prices に残す
const Mprice=(()=>{
let P=[], redraw=()=>{};
// 「牛乳 2本」「牛乳×2」の数は外して、言葉だけにする。500ml などの容量は残す
const word=t=>{ const w=t.normalize('NFKC').replace(/[\s、,]*(?:[x×✕*]\s*\d+|\d+\s*(?:本|個|コ|ケ|袋|パック|枚|箱|缶|つ|丁|玉|束|セット|ケース))\s*$/i,''); return Prices.norm(w)||Prices.norm(t); };
// 名前がまったく同じ商品はそのまま。違う名前は、選んだ物だけ
const chosen=w=>{ const l=Prices.linkOf(w); if(l?.keys.length) return P.filter(p=>p.keys.some(k=>l.keys.includes(k))); return P.filter(p=>(p.keys.includes(w)||Prices.norm(p.name)===w)&&!l?.skip.some(k=>p.keys.includes(k))); };
const score=(w,p)=>{ const a=Cats.key(w); let s=0; for(const n of [p.name,...p.keys]){ const b=Cats.key(n); if(a&&b&&(b.includes(a)||a.includes(b)&&b.length>1)) s=Math.max(s,1); else s=Math.max(s,Prices.near(w,Prices.norm(n))); } return s; };
const likely=w=>{ const l=Prices.linkOf(w); return P.filter(p=>!l?.skip.some(k=>p.keys.includes(k))&&score(w,p)>0); };
// 選んだ商品を合わせた最安。全部の回で容量が分かる時だけ、共通の単位で比べる
function best(L){
  const p={recs:L.flatMap(x=>x.recs.map(r=>({...r,of:x}))).sort((a,b)=>(b.r.date+b.r.time).localeCompare(a.r.date+a.r.time))}, good=p.recs.filter(x=>!x.why), K=Prices.kinds(p);
  const kind=K.length===1&&good.every(x=>x.kind)?K[0]:'', s=Prices.stats(p,kind);
  const mixed=!kind&&new Set(good.map(x=>x.size?x.kind+x.size.n*x.size.c*FREE[x.size.u][1]:'')).size>1;
  return {x:s.min,text:s.min?(kind?Prices.labelOf(p,kind)+' ':'')+Pview.money(s.min.v,kind):'',mixed};
}
function choose(t){
  const w=word(t), now=chosen(w);
  Pview.pick({title:'どの商品の値段を出す？',text:`「${t}」に当てはまる物を選んでね。いくつか選ぶと、その中の最安が出るよ。次からは自動で出る。`,pool:P,picked:now.map(p=>p.id),score:p=>score(w,p),button:n=>n?`選んだ${n}つの最安を出す`:'商品を選んでね',
    save:L=>Prices.link(w,L.flatMap(p=>p.keys),[])&&(redraw(),true),
    none:()=>confirm(`「${t}」に値段を出さないようにする？ 似た名前の新しい商品を買うと、また聞くよ。`)&&(Prices.link(w,[],[...new Set([...now,...likely(w)].flatMap(p=>p.keys))])?(redraw(),true):null)});
}
// メモ1行の下に出す物。何もなければ null
function line(t){
  const w=word(t), L=chosen(w);
  if(!L.length){ const n=likely(w).length; return n?el('button',{type:'button',className:'mpAsk',textContent:`前に買った物から選ぶ（${n}件）`,onclick:()=>choose(t)}):null; }
  const b=best(L), e=el('button',{type:'button',className:'mp',onclick:()=>choose(t)});
  if(!b.x) e.append(el('span',{textContent:'税込か分からなくて、最安は出せない'}));
  else e.append(el('span',{},'最安 ',el('strong',{textContent:b.text}),`　${Pview.shop(b.x)}（${Pview.day(b.x.r.date)}）`),...(L.length>1||b.mixed?[el('small',{textContent:[L.length>1?b.x.of.name:'',b.mixed?'容量はそろえていない':''].filter(Boolean).join('・')})]:[]));
  e.setAttribute('aria-label',e.textContent+'。押すと商品を選び直せる'); return e;
}
return {line,word,bind(f){ redraw=f; },async load(){ try{ P=Prices.products(await Store.all()); }catch{ P=[]; } redraw(); }};
})();
