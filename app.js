const $=id=>document.getElementById(id), KEY='dotchi-yasui-1';
const el=(tag,props={},...kids)=>{ const e=Object.assign(document.createElement(tag),props); e.append(...kids); return e; };
const letter=i=>String.fromCharCode(65+i);
const yen=n=>n.toLocaleString('ja-JP',n<100?{minimumFractionDigits:1,maximumFractionDigits:n<1?2:1}:{maximumFractionDigits:0});

let state={cat:'tissue',lists:{}};
try{ const s=JSON.parse(localStorage.getItem(KEY)); if(s && CATS[s.cat]) state=s; }catch{}
const items=()=>state.lists[state.cat] ||= [blankItem(state.cat),blankItem(state.cat)];
const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(state)); }catch{} };

let uid=0;
// 1商品分の入力欄。画面のカードと写真シートの両方で使う
function fields(it,onChange,onFocus){
  const c=CATS[state.cat], g=el('div',{className:'grid'});
  const num=(key,label,after)=>{
    const id='f'+(++uid), f=el('div',{className:'f'}); f.dataset.key=key;
    const input=el('input',{id,value:it[key],inputMode:'decimal',autocomplete:'off',oninput(){ it[key]=this.value; onChange(); },onfocus(){ onFocus?.(key); }});
    f.append(el('label',{htmlFor:id,textContent:label}),el('div',{className:'in'},input,after)); g.append(f);
  };
  const pick=(key,label,opts)=>{
    const s=el('select',{onchange(){ it[key]=this.value; onChange(); }}); s.setAttribute('aria-label',label);
    for(const [v,t] of opts) s.append(new Option(t,v,false,v===it[key])); return s;
  };
  const wrap=(label,s)=>{ s.id='f'+(++uid); g.append(el('div',{className:'f'},el('label',{htmlFor:s.id,textContent:label}),s)); };
  const us=Object.keys(c.units);
  num('price','値段',el('span',{textContent:'円'}));
  wrap('税',pick('tax','税',Object.entries(TAX).map(([k,v])=>[k,v[0]])));
  num('amount',c.amount,us.length>1?pick('unit','単位',us.map(u=>[u,u])):el('span',{textContent:us[0]}));
  num('count',c.count,el('span',{textContent:c.cu}));
  if(c.ply) wrap('紙の重なり',pick('ply','紙の重なり',[['double','ダブル'],['single','シングル']]));
  return g;
}

function render(){
  $('cats').replaceChildren(...Object.entries(CATS).map(([k,c])=>{
    const b=el('button',{textContent:c.name,onclick(){ state.cat=k; save(); render(); }}); b.setAttribute('aria-pressed',k===state.cat); return b;
  }));
  $('items').replaceChildren(...items().map((it,i)=>{
    const name=el('input',{value:it.name,placeholder:'商品名',oninput(){ it.name=this.value; update(); }}); name.setAttribute('aria-label',letter(i)+'の商品名');
    const top=el('div',{className:'top'},el('b',{textContent:letter(i)}),name,el('button',{className:'line',textContent:'写真で入力',onclick:()=>openSheet(i)}));
    const card=el('section',{className:'card'},top,fields(it,update),el('div',{className:'unit'}));
    if(items().length>2) card.append(el('button',{className:'plain',textContent:letter(i)+'を外す',onclick(){ items().splice(i,1); save(); render(); }}));
    return card;
  }));
  update();
}

function update(){
  save();
  const c=CATS[state.cat], list=items(), {rows,rank,mixed}=compare(state.cat,list);
  $('note').textContent=mixed?'シングルとダブルが混ざっているので、ダブルは2倍の長さとして比べているよ。':(c.note||'');
  const same=(a,b)=>Math.abs(a.unit-b.unit)/b.unit<0.0005;
  const nm=i=>list[i].name.trim()||letter(i);
  [...$('items').children].forEach((card,i)=>{
    const r=rows[i];
    card.classList.toggle('best',!!r && rank.length>1 && same(r,rank[0]) && !same(rank[0],rank.at(-1)));
    card.querySelector('.unit').replaceChildren(...(r?[c.perLabel+'あたり',el('strong',{textContent:yen(r.unit)+'円'})]:['値段と量を入れると、ここに出るよ']));
  });
  const out=$('result');
  if(rank.length<2){ out.textContent=rank.length?'もう1つ入れると比べられるよ':'2つの値段と量を入れてね'; return; }
  const best=rank[0], next=rank.find(r=>!same(r,best));
  if(!next){ out.replaceChildren(el('strong',{textContent:'どれも同じ安さ'})); return; }
  const tied=rank.filter(r=>same(r,best)).map(r=>nm(r.i)).join('と');
  const diff=(next.unit-best.unit)/c.per*best.total, pct=(1-best.unit/next.unit)*100;
  out.replaceChildren(el('strong',{textContent:tied+'が安い'}),
    `${nm(next.i)}より${pct<1?'1%未満':Math.round(pct)+'%'}安い。同じ量なら約${yen(diff)}円の差`);
}

$('add').onclick=()=>{ if(items().length<26){ items().push(blankItem(state.cat)); save(); render(); } };
$('clear').onclick=()=>{ if(confirm(CATS[state.cat].name+'の入力を全部消す？')){ delete state.lists[state.cat]; save(); render(); } };

// ---- 写真シート ----
let draft,at,bmp,target,job=0;
function openSheet(i){
  at=i; draft={...items()[i]}; bmp=null; target='price';
  $('sheetTitle').textContent=(draft.name||letter(i))+'を写真で入力';
  $('photoBox').hidden=true; $('nums').replaceChildren(); drawFields(); $('sheet').showModal();
}
function drawFields(){
  $('sheetFields').replaceChildren(fields(draft,()=>{},k=>{ target=k; mark(); })); mark();
}
function mark(){ document.querySelectorAll('#sheetFields .f').forEach(f=>f.classList.toggle('target',!$('photoBox').hidden && f.dataset.key===target)); }
$('close').onclick=()=>$('sheet').close();
$('sheet').onclose=()=>{ job++; bmp?.close(); bmp=null; };
$('apply').onclick=()=>{ items()[at]=draft; $('sheet').close(); save(); render(); };

$('cam').onchange=$('lib').onchange=async function(){
  const file=this.files[0]; this.value=''; if(!file) return;
  $('photoBox').hidden=false; $('nums').replaceChildren(); $('box').hidden=true;
  const mine=++job;
  try{
    const b=await createImageBitmap(file);
    if(mine!==job){ b.close(); return; }
    bmp?.close(); bmp=b;
  }catch{ $('status').textContent='この写真は開けなかった。もう一度撮ってみて。'; return; }
  const cv=$('photo'), k=Math.min(1,1200/Math.max(bmp.width,bmp.height));
  cv.width=bmp.width*k; cv.height=bmp.height*k; cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);
  read({x:0,y:0,w:bmp.width,h:bmp.height});
};
async function read(r){
  const mine=++job; $('status').textContent='読み取り中…（初回は準備に少しかかる）'; mark();
  let text;
  try{ text=await readPhoto(bmp,r); }
  catch{ if(mine===job) $('status').textContent='読み取りの準備ができなかった。初回だけ通信がいるので、つながる場所でもう一度。写真を見ながら手入力もできるよ。'; return; }
  if(mine!==job) return;
  const {nums,...got}=parseText(state.cat,text);
  Object.assign(draft,got); drawFields();
  $('nums').replaceChildren(...nums.slice(0,24).map(n=>el('button',{textContent:n,onclick(){
    draft[target]=n; const order=['price','amount','count']; target=order[Math.min(2,order.indexOf(target)+1)]; drawFields();
  }})));
  const labels={price:'値段',amount:CATS[state.cat].amount,count:CATS[state.cat].count};
  const hit=Object.keys(labels).filter(k=>got[k]).map(k=>labels[k]);
  $('status').textContent=(hit.length?hit.join('・')+'を入れたよ。写真と合っているか見てね。':'自動では入れられなかった。')
    +(nums.length?'違うときは、赤い枠に入れたい数字をタップ。':'')+'読みたい所を指で囲むと、そこだけ読み直すよ。';
}
// 指で囲んだ所だけ読む
let from=null;
const pos=e=>{ const b=$('photo').getBoundingClientRect(); return {x:Math.min(Math.max(e.clientX-b.left,0),b.width),y:Math.min(Math.max(e.clientY-b.top,0),b.height),W:b.width}; };
const rect=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});
$('stage').onpointerdown=e=>{ if(!bmp) return; from=pos(e); $('stage').setPointerCapture(e.pointerId); };
$('stage').onpointermove=e=>{ if(!from) return; const r=rect(from,pos(e)); $('box').hidden=false; Object.assign($('box').style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'}); };
$('stage').onpointerup=e=>{ if(!from) return; const p=pos(e), r=rect(from,p), k=bmp.width/p.W; from=null;
  if(r.w<20||r.h<12){ $('box').hidden=true; return; } read({x:r.x*k,y:r.y*k,w:r.w*k,h:r.h*k}); };
$('stage').onpointercancel=()=>{ from=null; $('box').hidden=true; };

render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
