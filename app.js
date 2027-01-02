const $=id=>document.getElementById(id), KEY='dotchi-yasui-1';
const el=(tag,props={},...kids)=>{ const e=Object.assign(document.createElement(tag),props); e.append(...kids); return e; };
const letter=i=>String.fromCharCode(65+i);
const yen=n=>n.toLocaleString('ja-JP',n<100?{minimumFractionDigits:1,maximumFractionDigits:n<1?2:1}:{maximumFractionDigits:0});

// フリー比較用：小数2けたまで。それより小さい差も「0円」とは出さない
const yen2=n=>n<0.01?'0.01円未満':n.toLocaleString('ja-JP',{maximumFractionDigits:2})+'円';

let state={cat:'free',lists:{}};
try{ const s=JSON.parse(localStorage.getItem(KEY));
  // 前にあった「個数」「重さ」タブの入力は、フリー比較が空なら引っこす（開いていたタブを先に）
  // 「飲み物・液体」も同じ。フリー比較に入力がある時は、混ぜずに残しておく
  const typed=l=>l?.some(i=>i.price||i.amount);
  if(s?.lists?.liquid&&!typed(s.lists.free)&&typed(s.lists.liquid)){ s.lists.free=s.lists.liquid.map(i=>({...i,unit:i.unit==='L'?'L':'ml'})); delete s.lists.liquid; }
  if(s?.cat==='liquid') s.cat='free';
  const gone=['piece','weight'].sort((a,b)=>(b===s?.cat)-(a===s?.cat));
  for(const k of gone) if(s?.lists?.[k]){
    if(!s.lists.free?.some(i=>i.price||i.amount)) s.lists.free=s.lists[k];
    delete s.lists[k];
  }
  if(gone.includes(s?.cat)) s.cat='free';
  if(s && CATS[s.cat]) state=s; }catch{}
const items=()=>state.lists[state.cat] ||= [blankItem(state.cat),blankItem(state.cat)];
const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(state)); }catch{} };

// フリー比較：まだ何も入れていない商品は、選んだ単位に合わせておく
function followUnit(from){
  if(!CATS[state.cat].free) return;
  items().forEach((it,i)=>{
    if(i===from || it.price || it.amount) return;
    it.unit=items()[from].unit;
    const s=$('items').children[i]?.querySelector('[data-key=amount] select'); if(s) s.value=it.unit;
  });
}

let uid=0;
// 1商品分の入力欄。画面のカードと写真シートの両方で使う
function fields(it,onChange,onFocus){
  const c=CATS[state.cat], g=el('div',{className:'grid'});
  const num=(key,label,after)=>{
    const id='f'+(++uid), f=el('div',{className:'f'}); f.dataset.key=key;
    const input=el('input',{id,value:it[key]??'',inputMode:'decimal',autocomplete:'off',oninput(){ it[key]=this.value; onChange(); },onfocus(){ onFocus?.(key); }});
    f.append(el('label',{htmlFor:id,textContent:label}),el('div',{className:'in'},input,after)); g.append(f);
  };
  const pick=(key,label,opts)=>{
    const s=el('select',{onchange(){ it[key]=this.value; onChange(key); }}); s.setAttribute('aria-label',label);
    for(const [v,t] of opts) s.append(new Option(t,v,false,v===it[key])); return s;
  };
  const wrap=(label,s)=>{ s.id='f'+(++uid); g.append(el('div',{className:'f'},el('label',{htmlFor:s.id,textContent:label}),s)); };
  const us=Object.keys(c.units);
  num('price','値段',el('span',{textContent:'円'}));
  wrap('税',pick('tax','税',Object.entries(TAX).map(([k,v])=>[k,v[0]])));
  num('amount',c.amount,us.length>1?pick('unit','単位',us.map(u=>[u,u])):el('span',{textContent:us[0]}));
  if(c.width) num('width','幅（なくてもOK）',el('span',{textContent:'cm'}));
  num('count',c.count,el('span',{textContent:c.cu}));
  if(c.ply) wrap('紙の重なり',pick('ply','紙の重なり',[['double',c.plyNames?.[0]||'ダブル'],['single',c.plyNames?.[1]||'シングル']]));
  return g;
}

function render(){
  $('cats').replaceChildren(...Object.entries(CATS).map(([k,c])=>new Option(c.name,k,false,k===state.cat)));
  $('items').replaceChildren(...items().map((it,i)=>{
    const name=el('input',{value:it.name,placeholder:'商品名',oninput(){ it.name=this.value; update(); }}); name.setAttribute('aria-label',letter(i)+'の商品名');
    const top=el('div',{className:'top'},el('b',{textContent:letter(i)}),name,el('button',{className:'line',textContent:'写真で入力',onclick:()=>openSheet(i)}));
    const card=el('section',{className:'card'},top,fields(it,k=>{ if(k==='unit') followUnit(i); update(); }),el('div',{className:'unit'}));
    if(items().length>2) card.append(el('button',{className:'plain',textContent:letter(i)+'を外す',onclick(){ items().splice(i,1); save(); render(); }}));
    return card;
  }));
  update();
}

function update(){
  save();
  const c=CATS[state.cat], list=items(), {rows,rank,mixed,conflict,used,area,noWidth}=compare(state.cat,list);
  $('note').textContent=mixed?c.mixNote:area?'幅が違うので、広さをそろえて1㎡あたりで比べているよ。':noWidth?'幅が空の商品があるので、長さだけで比べているよ。':(c.note||'');
  const near=(a,b)=>Math.abs(a.unit-b.unit)<=b.unit*1e-9; // 計算の誤差だけ無視。丸めた値では比べない
  const same=(a,b)=>Math.abs(a.unit-b.unit)/b.unit<0.0005;
  const nm=i=>list[i].name.trim()||letter(i);
  [...$('items').children].forEach((card,i)=>{
    const r=rows[i];
    card.classList.toggle('best',!!r && rank.length>1 && same(r,rank[0]) && !same(rank[0],rank.at(-1)));
    if(c.free){
      const it=list[i], bad=['price','amount','count'].some(k=>String(it[k]).trim() && !(toNum(it[k])>0));
      card.classList.toggle('best',!!r && !conflict && rank.length>1 && near(r,rank[0]) && !near(rank[0],rank.at(-1)));
      card.querySelector('.unit').replaceChildren(...(r
        ?[`合計${(toNum(it.amount)*toNum(it.count)).toLocaleString('ja-JP',{maximumFractionDigits:3})}${it.unit}・${r.perLabel}あたり`,el('strong',{textContent:yen2(r.unit)})]
        :[bad?'0より大きい数字を入れてね':'値段と内容量を入れると、ここに出るよ']));
      return;
    }
    card.querySelector('.unit').replaceChildren(...(r?[r.perLabel+'あたり',el('strong',{textContent:yen(r.unit)+'円'})]:['値段と量を入れると、ここに出るよ']));
  });
  const out=$('result');
  if(rank.length<2){ out.textContent=rank.length?'もう1つ入れると比べられるよ':'2つの値段と量を入れてね'; return; }
  if(c.free){
    if(conflict){ out.replaceChildren(el('strong',{textContent:'比較できない'}),`${used.join('と')}は種類が違う単位だから、そろえられないよ`); return; }
    const a=rank[0], b=rank.find(r=>!near(r,a)), all=rows.filter(Boolean).map(r=>`${nm(r.i)} ${yen2(r.unit)}`).join(' ／ ');
    const line=el('div',{textContent:`${a.perLabel}あたり　${all}`});
    if(!b){ out.replaceChildren(el('strong',{textContent:'同じ価格'}),line); return; }
    const p=(1-a.unit/b.unit)*100;
    out.replaceChildren(el('strong',{textContent:rank.filter(r=>near(r,a)).map(r=>nm(r.i)).join('と')+'がお得'}),line,
      el('div',{textContent:`${nm(b.i)}より${yen2(b.unit-a.unit)}安い（${p<0.1?'0.1%未満':Math.round(p*10)/10+'%'}お得）`}));
    return;
  }
  const best=rank[0], next=rank.find(r=>!same(r,best));
  if(!next){ out.replaceChildren(el('strong',{textContent:'どれも同じ安さ'})); return; }
  const tied=rank.filter(r=>same(r,best)).map(r=>nm(r.i)).join('と');
  const diff=(next.unit-best.unit)/best.per*best.total, pct=(1-best.unit/next.unit)*100;
  out.replaceChildren(el('strong',{textContent:tied+'が安い'}),
    `${nm(next.i)}より${pct<1?'1%未満':Math.round(pct)+'%'}安い。同じ量なら約${yen(diff)}円の差`);
}

$('cats').onchange=function(){ state.cat=this.value; save(); render(); };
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
$('apply').onclick=()=>{ items()[at]=draft; $('sheet').close(); followUnit(at); save(); render(); };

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
  const mine=++job; $('status').textContent='読み取り中…'; mark();
  let text;
  try{ text=await readPhoto(bmp,r,v=>{ if(mine===job) $('status').textContent=readyText(v); },()=>mine===job); }
  catch{ if(mine===job) $('status').textContent='読み取りの準備ができなかった。初回だけ通信がいるので、つながる場所でもう一度。写真を見ながら手入力もできるよ。'; return; }
  if(mine!==job) return;
  const {nums,...got}=parseText(state.cat,text);
  Object.assign(draft,got); drawFields();
  $('nums').replaceChildren(...nums.slice(0,24).map(n=>el('button',{textContent:n,onclick(){
    draft[target]=n; const order=['price','amount',...(CATS[state.cat].width?['width']:[]),'count']; target=order[Math.min(order.length-1,order.indexOf(target)+1)]; drawFields();
  }})));
  const labels={price:'値段',amount:CATS[state.cat].amount,width:'幅',count:CATS[state.cat].count};
  const hit=Object.keys(labels).filter(k=>got[k]).map(k=>labels[k]);
  $('status').textContent=(hit.length?hit.join('・')+'を入れたよ。写真と合っているか見てね。':'自動では入れられなかった。')
    +(CATS[state.cat].free&&got.tax&&got.tax!=='incl'?'税抜の値段だから、税率（8%か10%）も見てね。':'')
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
if('serviceWorker' in navigator){
  // 新しい版がそろったら開き直す。入力の画面を開いている間はそのままにして、次に開いた時に新しくなる
  const had=!!navigator.serviceWorker.controller; let once=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(had&&!once&&!document.querySelector('dialog[open]')){ once=true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
