// お買い物メモ。比較とは別に、この端末の中だけに残す
{
const MKEY='tokurabe-memo-1';
const PLACES={ food:'食品', drug:'ドラッグストア', hyaku:'100均', want:'ほしい物' };
let memo={view:'compare',place:'food',lists:{},hist:{}};
try{ const m=JSON.parse(localStorage.getItem(MKEY)); if(m && PLACES[m.place]) memo={...memo,...m}; }catch{}
const keep=()=>{ try{ localStorage.setItem(MKEY,JSON.stringify(memo)); $('memoError').hidden=true; }catch{ $('memoError').hidden=false; } };
const listOf=p=>memo.lists[p] ||= [], left=p=>listOf(p).filter(x=>!x.done);
let tidy=false;

function put(p,text){
  const t=text.trim().replace(/\s+/g,' '); if(!t) return;
  const old=listOf(p).find(x=>x.t===t);
  if(old) old.done=false; else listOf(p).push({t,done:false});
}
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
  $('compareView').hidden=$('result').hidden=v!=='compare'; $('memoView').hidden=v!=='memo'; $('bookView').hidden=v!=='book'; $('priceView').hidden=v!=='price';
  for(const [id,k] of [['toCompare','compare'],['toMemo','memo'],['toBook','book']]) $(id).setAttribute('aria-pressed',v===k||k==='book'&&v==='price');
}
function drawPlaces(){
  $('place').replaceChildren(...Object.entries(PLACES).map(([k,n])=>{
    const c=k==='want'?0:left(k).length; return new Option(n+(c?`（${c}）`:''),k,false,k===memo.place);
  }));
}
function drawHist(){
  const p=memo.place, typed=$('memoText').value.trim(), have=new Set(left(p).map(x=>x.t));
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
  $('memoList').replaceChildren(...rows.map(x=>{
    const box=el('input',{type:'checkbox',checked:x.done,onchange(){ x.done=this.checked; keep(); drawMemo(); }});
    const li=el('li',{className:x.done?'done':''},el('label',{},box,el('span',{textContent:x.t})));
    if(p==='want' && !x.done){
      const s=el('select',{onchange(){ l.splice(l.indexOf(x),1); put(this.value,x.t); keep(); drawMemo(); $('moved').textContent=`「${x.t}」を${PLACES[this.value]}に移したよ`; }},
        new Option('今度買う','',true,true),...Object.entries(PLACES).filter(([k])=>k!=='want').map(([k,n])=>new Option(n+'に移す',k)));
      s.options[0].disabled=true; s.setAttribute('aria-label',x.t+'を移す'); li.append(s);
    }
    const price=!x.done&&Mprice.line(x.t); if(price) li.append(price);
    return li;
  }));
}
function drawMemo(){
  const p=memo.place, l=listOf(p), rows=l;
  drawPlaces(); drawHist(); drawRows();
  $('moved').textContent='';
  $('memoEmpty').hidden=rows.length>0;
  $('memoEmpty').textContent=p==='want'?'急がないけど、いつか買いたい物を書いておこう。':'買う物を書いて「追加」を押してね。';
  $('toLine').disabled=!left(p).length;
  $('memoClear').hidden=!l.some(x=>x.done);
}
// 送る文のいちばん上のひとこと。前に選んだ物を覚えておく
const SAY=['これ買ってきて','これ買う予定','これいる？',''];
const sayOf=()=>SAY.includes(memo.say)?memo.say:SAY[0], lineText=l=>[sayOf(),...l.map(x=>'・'+x.t)].filter(Boolean).join('\n');
const drawSay=()=>$('lnSay').replaceChildren(...SAY.map(t=>{ const b=el('button',{type:'button',textContent:t||'ひとことなし',onclick(){ memo.say=t; keep(); drawSay(); }}); b.setAttribute('aria-pressed',t===sayOf()); return b; }));

$('toCompare').onclick=()=>{ memo.view='compare'; keep(); drawView(); };
$('toMemo').onclick=()=>{ memo.view='memo'; keep(); drawView(); drawMemo(); Mprice.load(); };
$('toBook').onclick=()=>{ memo.view='book'; keep(); drawView(); Book.draw(); };
$('toPrice').onclick=()=>{ memo.view='price'; keep(); drawView(); scrollTo(0,0); Pview.draw(); };
$('priceBack').onclick=()=>{ $('toBook').click(); scrollTo(0,0); };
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
if(!['compare','memo','book','price'].includes(memo.view)) memo.view='compare';
Mprice.bind(drawRows); drawView(); drawMemo(); Mprice.load(); if(memo.view==='book') Book.draw(); if(memo.view==='price') Pview.draw();
}
