// お買い物メモ。比較とは別に、この端末の中だけに残す
{
const MKEY='tokurabe-memo-1';
// today＝今日買う物（ほかのメモから移すと、元の場所を from に覚える）、soon＝そろそろなくなりそう、want＝簡易メモ
const PLACES={ today:'今日買う物', soon:'そろそろなくなりそう', food:'食品', drug:'ドラッグストア', hyaku:'100均', want:'簡易メモ' };
let memo={view:'compare',place:'today',lists:{},hist:{}};
try{ const m=JSON.parse(localStorage.getItem(MKEY)); if(m) memo={...memo,...m,place:PLACES[m.place]?m.place:'today'}; }catch{}
const keep=()=>{ try{ localStorage.setItem(MKEY,JSON.stringify(memo)); $('memoError').hidden=true; }catch{ $('memoError').hidden=false; } };
const listOf=p=>memo.lists[p] ||= [], left=p=>listOf(p).filter(x=>!x.done);
let tidy=false;

function put(p,text,from){
  const t=text.trim().replace(/\s+/g,' '); if(!t) return;
  const old=listOf(p).find(x=>x.t===t);
  if(old){ if(old.done&&from) old.from=from; old.done=false; } else listOf(p).push({t,done:false,...(from?{from}:{})});
}
// 物を別のメモへ移す。元のメモからは消す
function move(p,xs,to){ for(const x of xs){ listOf(p).splice(listOf(p).indexOf(x),1); put(to,x.t,to==='today'?p:undefined); } keep(); drawMemo(); $('moved').textContent=(xs.length>1?xs.length+'つ':`「${xs[0].t}」`)+`を「${PLACES[to]}」に移したよ`; }
// よく買う物の候補。新しく書いた物・何度も書いた物を前に出す
function remember(p,text){
  const t=text.trim().replace(/\s+/g,' '); if(!t || p==='want') return;
  const h=memo.hist[p] ||= [], old=h.find(x=>x.t===t);
  if(old){ old.n++; old.at=Date.now(); } else h.push({t,n:1,at:Date.now()});
  h.sort((a,b)=>b.n-a.n||b.at-a.at);
  if(h.length>60) h.splice(h.indexOf(h.reduce((a,b)=>a.at<b.at?a:b)),1);
}
function add(text){ put(memo.place,text); remember(memo.place,text); keep(); drawMemo(); }

function drawView(){
  const v=memo.view;
  Home.head(v); $('homeView').hidden=v!=='home'; try{ sessionStorage.setItem('tokurabe-view',v); }catch{}
  $('compareView').hidden=$('result').hidden=v!=='compare'; $('memoView').hidden=v!=='memo'; $('bookView').hidden=v!=='book'; $('priceView').hidden=v!=='price';
  for(const [id,k] of [['toHome','home'],['toCompare','compare'],['toMemo','memo'],['toBook','book']]) $(id).setAttribute('aria-pressed',v===k||k==='book'&&v==='price');
}
function drawPlaces(){
  $('place').replaceChildren(...Object.entries(PLACES).map(([k,n])=>{
    const c=k==='want'?0:left(k).length; return new Option(n+(c?`（${c}）`:''),k,false,k===memo.place);
  }));
}
function drawHist(){
  const p=memo.place, typed=$('memoText').value.trim(), have=new Set([...left(p),...left('today')].map(x=>x.t)); // 今日買う物に移した物も候補に出さない
  const h=(memo.hist[p]||[]).filter(x=>tidy||(!have.has(x.t)&&x.t.includes(typed))).slice(0,tidy?60:10);
  if(!h.length) tidy=false;
  $('histBox').hidden=!h.length;
  $('tidy').textContent=tidy?'整理を終わる':'候補を整理';
  $('hist').replaceChildren(...h.map(x=>{
    const b=el('button',{type:'button',textContent:(tidy?'× ':'＋ ')+x.t,onclick(){
      if(tidy){ memo.hist[p]=memo.hist[p].filter(y=>y!==x); keep(); drawHist(); }
      else { $('memoText').value=''; add(x.t); }
    }});
    b.setAttribute('aria-label',x.t+(tidy?'を候補から消す':'を足す')); return b;
  }));
}
function drawRows(){
  const p=memo.place, l=listOf(p), rows=[...l.filter(x=>!x.done),...l.filter(x=>x.done)];
  const row=x=>{
    const box=el('input',{type:'checkbox',checked:x.done,onchange(){ x.done=this.checked; keep(); drawMemo(); }});
    const li=el('li',{className:x.done?'done':''},el('label',{},box,el('span',{textContent:x.t})));
    if(p==='want' && !x.done){
      const s=el('select',{onchange(){ move(p,[x],this.value); }},
        new Option('移す','',true,true),...Object.entries(PLACES).filter(([k])=>k!=='want').map(([k,n])=>new Option(n+'へ',k)));
      s.options[0].disabled=true; s.setAttribute('aria-label',x.t+'を移す'); li.append(s);
    }
    else if(!x.done && (p!=='today' || PLACES[x.from])){
      const back=p==='today', b=el('button',{type:'button',className:back?'plain':'go',textContent:back?'戻す':'今日買う',onclick(){ move(p,[x],back?x.from:'today'); }});
      b.setAttribute('aria-label',back?`${x.t}を${PLACES[x.from]}に戻す`:`${x.t}を今日買う物に移す`); li.append(b);
    }
    const price=!x.done&&Mprice.line(x.t); if(price) li.append(price);
    return li;
  };
  if(p!=='today') return $('memoList').replaceChildren(...rows.map(row));
  // 今日買う物は、お店で見やすいように元のメモごとにまとめる。買った物は下へ
  const out=[], todo=rows.filter(x=>!x.done), kinds=[...Object.keys(PLACES).filter(k=>k!=='today'),''];
  for(const k of kinds){ const g=todo.filter(x=>(PLACES[x.from]?x.from:'')===k); if(g.length){ if(todo.some(x=>PLACES[x.from])) out.push(el('li',{className:'mh',textContent:k?PLACES[k]:'ここで書いた物'})); out.push(...g.map(row)); } }
  const got=rows.filter(x=>x.done); if(out.length&&got.length) out.push(el('li',{className:'mh',textContent:'買った物'}));
  $('memoList').replaceChildren(...out,...got.map(row));
}
const EMPTY={ today:'ほかのメモで「今日買う」を押すと、ここに集まるよ。ここに直接書いてもOK。', soon:'減ってきた物に気づいたら、ここに書いておこう。', want:'何でも書いておけるメモ。買う物は「移す」でほかのメモに送れるよ。' };
function drawMemo(){
  const p=memo.place, l=listOf(p), rows=l;
  drawPlaces(); drawHist(); drawRows();
  $('moved').textContent=''; Home.memo(left('today').length);
  $('memoEmpty').hidden=rows.length>0;
  $('memoEmpty').textContent=EMPTY[p]||'買う物を書いて「追加」を押してね。';
  $('toLine').disabled=!left(p).length;
  $('memoClear').hidden=!l.some(x=>x.done); $('memoClear').textContent=p==='want'?'済んだ物を消す':'買った物を消す';
  $('toToday').hidden=p==='today'||left(p).length<2; $('memoText').placeholder=p==='want'?'何でも書いてね':p==='soon'?'例：洗剤':'例：牛乳 2本';
}
// 送る文のいちばん上のひとこと。前に選んだ物を覚えておく
const SAY=['これ買ってきて','これ買う予定','これいる？',''];
const sayOf=()=>SAY.includes(memo.say)?memo.say:SAY[0], lineText=l=>[sayOf(),...l.map(x=>'・'+x.t)].filter(Boolean).join('\n');
const drawSay=()=>$('lnSay').replaceChildren(...SAY.map(t=>{ const b=el('button',{type:'button',textContent:t||'ひとことなし',onclick(){ memo.say=t; keep(); drawSay(); }}); b.setAttribute('aria-pressed',t===sayOf()); return b; }));

const go=v=>{ memo.view=v; $('bookMsg').textContent=''; keep(); drawView(); scrollTo(0,0); };
$('toHome').onclick=()=>{ go('home'); Book.draw(); };
$('toCompare').onclick=()=>go('compare');
$('hmToMemo').onclick=()=>{ if(left('today').length) memo.place='today'; $('toMemo').click(); };
$('toMemo').onclick=()=>{ go('memo'); drawMemo(); Mprice.load(); };
$('toBook').onclick=()=>{ go('book'); Book.draw(); };
$('toPrice').onclick=()=>{ go('price'); Pview.draw(); };
$('priceBack').onclick=()=>{ $('toBook').click(); };
$('place').onchange=function(){ memo.place=this.value; tidy=false; $('memoText').value=''; keep(); drawMemo(); };
$('memoForm').onsubmit=e=>{ e.preventDefault(); const t=$('memoText').value; $('memoText').value=''; add(t); $('memoText').focus(); };
$('memoText').oninput=()=>{ tidy=false; drawHist(); };
$('tidy').onclick=()=>{ tidy=!tidy; drawHist(); };
$('memoClear').onclick=()=>{ memo.lists[memo.place]=left(memo.place); keep(); drawMemo(); };
// LINEで送る物を選ぶ。「買った」のチェックとは別で、選んだ物は残さない
let send=new Set();
const lineCount=()=>{ const all=left(memo.place).length; $('lnSend').disabled=!send.size; $('lnSend').textContent=send.size?`選んだ${send.size}つをLINEで送る`:'送る物を選んでね'; $('lnAll').textContent=send.size===all?'全部外す':'全部選ぶ'; };
function drawLine(){
  $('lnList').replaceChildren(...left(memo.place).map(x=>el('label',{className:'mg'},el('input',{type:'checkbox',checked:send.has(x),onchange(){ this.checked?send.add(x):send.delete(x); lineCount(); }}),el('span',{},el('b',{textContent:x.t})))));
  lineCount();
}
$('toLine').onclick=()=>{ send=new Set(); drawSay(); drawLine(); $('lnSheet').showModal(); $('lnSheet').scrollTop=0; };
$('lnAll').onclick=()=>{ const l=left(memo.place); send=new Set(send.size===l.length?[]:l); drawLine(); };
$('lnClose').onclick=()=>$('lnSheet').close();
$('lnSend').onclick=()=>{ const l=left(memo.place).filter(x=>send.has(x)); if(!l.length) return; $('lnSheet').close(); location.href='https://line.me/R/share?text='+encodeURIComponent(lineText(l)); };
// まとめて「今日買う物」へ移す
let pick=new Set();
const mvCount=()=>{ const n=left(memo.place).length; $('mvGo').disabled=!pick.size; $('mvGo').textContent=pick.size?`選んだ${pick.size}つを今日買う物へ`:'今日買う物を選んでね'; $('mvAll').textContent=pick.size===n?'全部外す':'全部選ぶ'; };
function drawMove(){ $('mvList').replaceChildren(...left(memo.place).map(x=>el('label',{className:'mg'},el('input',{type:'checkbox',checked:pick.has(x),onchange(){ this.checked?pick.add(x):pick.delete(x); mvCount(); }}),el('span',{},el('b',{textContent:x.t}))))); mvCount(); }
$('toToday').onclick=()=>{ pick=new Set(); drawMove(); $('mvSheet').showModal(); $('mvSheet').scrollTop=0; };
$('mvAll').onclick=()=>{ const l=left(memo.place); pick=new Set(pick.size===l.length?[]:l); drawMove(); };
$('mvClose').onclick=()=>$('mvSheet').close();
$('mvGo').onclick=()=>{ const l=left(memo.place).filter(x=>pick.has(x)); if(!l.length) return; $('mvSheet').close(); move(memo.place,l,'today'); };
// 開いた時はホームから。ほかのアプリから戻った時や読み直しの時は、見ていた画面のまま
let was=''; try{ was=sessionStorage.getItem('tokurabe-view'); }catch{} memo.view=['compare','memo','book','price'].includes(was)?was:'home';
Mprice.bind(drawRows); drawView(); drawMemo(); Mprice.load(); Book.draw();
}
