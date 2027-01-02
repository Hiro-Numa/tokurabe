// ホーム画面。数字は家計簿・メモの記録から出すだけで、ここでは何も保存しない
const Home=(()=>{
const yen=n=>(n<0?'−':'')+'¥'+Math.abs(n).toLocaleString('ja-JP'), iso=()=>Term.iso(new Date()), bookOf=r=>r.book==='my'?'my':'our';
const icon=n=>{ const s=document.createElementNS('http://www.w3.org/2000/svg','svg'), u=document.createElementNS('http://www.w3.org/2000/svg','use'); u.setAttribute('href','#i-'+n); s.setAttribute('class','ic'); s.setAttribute('aria-hidden','true'); s.append(u); return s; };
let drawn='';
function head(view){
  const d=new Date(), names={memo:'お買い物メモ',compare:'くらべる',book:'家計簿',price:'購入価格履歴'};
  $('hdSub').textContent=names[view]||`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日　${'日月火水木金土'[d.getDay()]}曜日`;
}
function money(list,book){
  const t=iso(), d=Term.date(t), month=d.getMonth()+1, used=list.filter(r=>r.date.slice(0,7)===t.slice(0,7)).reduce((a,r)=>a+r.total,0);
  const B=Cats.budgetOf(book), days=Term.date(Term.range('month',t)[1]).getDate()-d.getDate()+1, left=B-used;
  $('hmOver').hidden=true; $('hmBar').hidden=$('hmSub').hidden=!B; $('hmSet').hidden=!!B;
  if(!B){ // 予算がまだの時は、使った額を大きく出す
    $('hmLabel').textContent=month+'月の支出'; $('hmBig').textContent=yen(used);
    $('hmSet').textContent=book==='all'&&(Cats.budgetOf('our')||Cats.budgetOf('my'))?'OURとMYの両方の予算を決めると残りが出るよ':'予算を決めると残りが出るよ'; return; }
  $('hmLabel').textContent=month+'月の残り予算'; $('hmBig').textContent=yen(Math.max(0,left)); $('hmUsed').textContent=yen(used); $('hmDay').textContent=yen(Math.max(0,Math.floor(left/days)));
  $('hmBar').firstElementChild.style.width=Math.max(0,Math.min(100,left/B*100))+'%';
  if(left<0){ $('hmOver').hidden=false; $('hmOver').textContent=`予算より ${yen(-left)} 多く使っているよ`; }
}
// list＝全部のレシート（新しい順）。null は家計簿を開けなかった時
function draw(list,book,edit,draft){
  drawn=iso(); $('hmMsg').textContent=$('bookMsg').textContent; if(!list) return;
  for(const b of $('hmBooks').children) b.setAttribute('aria-pressed',b.value===book);
  const mine=book==='all'?list:list.filter(r=>bookOf(r)===book); money(mine,book); $('hmResume').hidden=!draft;
  $('hmList').replaceChildren(...mine.slice(0,2).map(r=>{ const n=r.items.length;
    return el('button',{className:'hmRow',onclick:()=>edit(r)},el('i',{},icon('receipt')),el('span',{},el('b',{textContent:r.store||'店名なし'}),el('small',{textContent:`${+r.date.slice(5,7)}/${+r.date.slice(8)}`+(n?`・${n}商品`:'')})),el('strong',{textContent:yen(r.total)})); }));
  if(!mine.length) $('hmList').replaceChildren(el('p',{className:'hintText',textContent:'まだ何も入っていないよ。レシートを撮ると、ここに出るよ。'}));
}
const memo=n=>{ $('hmMemo').textContent=n?`今日買う物 ${n}件`:'買う物を書いておく'; };
$('hmShot').onclick=()=>$('rcCam').click(); $('hmResume').onclick=()=>$('rcResume').click();
$('hmSet').onclick=$('gear').onclick=()=>$('setOpen').click();
for(const b of $('hmBooks').children) b.onclick=()=>[...$('books').children].find(x=>x.value===b.value).click();
for(const [a,b] of [['hmToCompare','toCompare'],['hmToBook','toBook'],['hmAll','toBook'],['hmToPrice','toPrice']]) $(a).onclick=()=>$(b).click();
// 日付が変わってから戻ってきた時は、数字を出し直す
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&drawn&&drawn!==iso()&&!document.querySelector('dialog[open]')) Book.draw(); });
return {draw,head,memo};
})();
