// 家計簿の集計とグラフ
const Stats=(()=>{
const yen=n=>(n<0?'−':'')+Math.abs(n).toLocaleString('ja-JP')+'円', now=()=>Term.iso(new Date());
let kind='month', at=now(), tab='cat', open=null, all=[], book='our', onEdit=()=>{}, again=()=>{};
const inR=(r,[a,b])=>r.date>=a&&r.date<=b, total=l=>l.reduce((a,r)=>a+r.total,0);
const svg=(t,o)=>{ const e=document.createElementNS('http://www.w3.org/2000/svg',t); for(const k in o) e.setAttribute(k,o[k]); return e; };
const label=()=>{ const [a,b]=Term.range(kind,at), d=Term.date(a), e=Term.date(b), y=d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'年';
  return kind==='day'?`${y}${d.getMonth()+1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`:kind==='week'?`${y}${d.getMonth()+1}/${d.getDate()}〜${e.getMonth()+1}/${e.getDate()}`:`${d.getFullYear()}年${d.getMonth()+1}月`; };
const swatch=id=>{ const s=el('i',{className:'sw'}); s.style.background=Cats.color(id); return s; };

function head(rs){
  const t=now(), rg=Term.range(kind,at), sum=total(rs);
  for(const b of $('kinds').children) b.setAttribute('aria-pressed',b.value===kind);
  $('termName').textContent=label(); $('termNext').disabled=rg[1]>=t; $('monthSum').textContent=yen(sum);
  const {r:p,part}=Term.before(kind,at,t), old=all.filter(r=>inR(r,p)), w={day:'前の日',week:'前の週',month:'前の月'}[kind]+(part?'の同じ所まで':''), d=sum-total(old);
  $('compareText').textContent=old.length?`${w}（${yen(total(old))}）${d===0?'と同じ':`より ${yen(Math.abs(d))} ${d>0?'多い':'少ない'}`}`:`${w}の記録はないよ`;
  // 予算は月の時だけ
  const B=Cats.budgetOf(book), box=$('budgetBox'); box.hidden=kind!=='month'||!B;
  if(B){ const left=B-sum, bar=el('div',{className:'meter'+(left<0?' over':'')},el('i')); bar.firstChild.style.width=Math.max(0,Math.min(100,sum/B*100))+'%';
    box.replaceChildren(el('div',{className:'meterText'},el('span',{textContent:`予算 ${yen(B)}`}),el('strong',{textContent:left<0?`${yen(-left)} オーバー`:`あと ${yen(left)}`})),bar); }
}
function donut(C,sum){
  const R=42, L=2*Math.PI*R, s=svg('svg',{viewBox:'0 0 120 120',class:'donut',role:'img','aria-label':'分類ごとの割合。'+C.map(c=>`${Cats.name(c.id)} ${Math.round(c.yen/sum*100)}%`).join('、')});
  let p=0; const many=C.length>1; for(const c of C){ const w=c.yen/sum*L, a=svg('circle',{cx:60,cy:60,r:R,fill:'none',stroke:Cats.color(c.id),'stroke-width':22,'stroke-dasharray':`${Math.max(.6,w-(many?1.4:0))} ${L}`,'stroke-dashoffset':-p,transform:'rotate(-90 60 60)'});
    a.append(svg('title',{})); a.firstChild.textContent=`${Cats.name(c.id)} ${yen(c.yen)}`; a.onclick=()=>{ open=open===c.id?null:c.id; again(); }; s.append(a); p+=w; }
  return s;
}
const bar=(v,max)=>{ const b=el('div',{className:'hbar'},el('i')); b.firstChild.style.width=(max>0?Math.max(0,v)/max*100:0)+'%'; return b; };
// 分類をその場で直す。同じ商品は次からこの分類になる
async function setCat(row,id){
  const r=structuredClone(row.r); if(row.n<0){ r.cat=id; Cats.rememberStore(r.store,id); } else { r.items[row.n].cat=id; Cats.remember(row.name,id); }
  r.updatedAt=Date.now(); try{ await Store.putMany([r]); Cats.save(); again(`「${row.name||r.store||'このレシート'}」を${Cats.name(id)}にしたよ。`); }catch{ again('分類を直せなかった。もう一度試してみて。'); }
}
function chooser(row){ const s=el('select',{onchange(){ if(this.value) setCat(row,this.value); }}); s.setAttribute('aria-label',(row.name||'このレシート')+'の分類'); if(!row.id) s.append(new Option('分類を選ぶ','',true,true)); for(const c of Cats.list) s.append(new Option(c.name+(row.by==='auto'&&row.id===c.id?'（仮）':''),c.id,false,row.id===c.id)); return s; }
function byCat(rows){
  const M=new Map(); for(const w of rows){ const c=M.get(w.id)||{id:w.id,yen:0,rows:[],auto:0}; c.yen+=w.yen; c.rows.push(w); if(w.by==='auto') c.auto++; M.set(w.id,c); }
  const order=[...Cats.list.map(c=>c.id),''], C=[...M.values()], plus=C.filter(c=>c.yen>0).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)), sum=plus.reduce((a,c)=>a+c.yen,0);
  const out=[]; if(sum>0) out.push(donut(plus,sum));
  const ul=el('div',{className:'rank'});
  for(const c of C.sort((a,b)=>b.yen-a.yen)){
    const on=open===c.id, b=el('button',{className:'rankRow',onclick(){ open=on?null:c.id; again(); }},swatch(c.id),el('span',{textContent:Cats.name(c.id)}),el('small',{textContent:sum>0&&c.yen>0?(c.yen/sum<.01?'1%未満':Math.round(c.yen/sum*100)+'%'):''}),el('strong',{textContent:yen(c.yen)})); b.setAttribute('aria-expanded',on); ul.append(b);
    if(on){ const L=c.rows.sort((a,b)=>b.yen-a.yen), box=el('div',{className:'inside'}); for(const w of L.slice(0,100)) box.append(el('div',{className:'inRow'},el('div',{},el('b',{textContent:w.name||w.r.store||'商品名なし'}),el('small',{textContent:`${+w.r.date.slice(5,7)}/${+w.r.date.slice(8)}　${w.r.store||'店名なし'}　${yen(w.yen)}`})),chooser(w)));
      if(L.length>100) box.append(el('p',{className:'hintText',textContent:`金額の大きい100件を出しているよ（全部で${L.length}件）`})); ul.append(box); }
  }
  out.push(ul); if(rows.some(w=>w.by==='auto')) out.push(el('p',{className:'hintText',textContent:'「仮」はアプリが決めた分類。分類を押すと中の商品が出て、その場で直せるよ。直すと次から同じ商品に使う。'})); return out;
}
function ranking(M,unit){ const L=[...M.values()].sort((a,b)=>b.yen-a.yen), max=L[0]?.yen||0, box=el('div',{className:'rank'});
  for(const x of L.slice(0,30)) box.append(el('div',{className:'rankBar'},el('div',{},el('span',{textContent:x.name}),el('small',{textContent:x.count+unit}),el('strong',{textContent:yen(x.yen)})),bar(x.yen,max)));
  if(L.length>30) box.append(el('p',{className:'hintText',textContent:`多い順に30件。全部で${L.length}件あるよ`})); return [box]; }
function group(rows,name,k){ const M=new Map(); for(const w of rows){ const id=k(w), x=M.get(id)||{name:name(w),yen:0,count:0}; x.yen+=w.yen??w.total; x.count++; M.set(id,x); } return M; }
function months(){
  const t=now(), shift=(s,n)=>Term.move('month',s,n); let end=t; if(at<shift(t,-5)) end=at;
  const L=Array.from({length:6},(_,i)=>{ const s=shift(end,i-5), v=total(all.filter(r=>r.date.slice(0,7)===s.slice(0,7))); return {s,v}; }), max=Math.max(...L.map(x=>x.v),1);
  $('monthBars').replaceChildren(...L.map(x=>{ const on=x.s.slice(0,7)===at.slice(0,7)&&kind==='month', i=el('i'); i.style.height=Math.max(0,x.v)/max*100+'%';
    const b=el('button',{onclick(){ kind='month'; at=x.s; open=null; again(''); }},el('small',{textContent:on?Math.round(x.v).toLocaleString('ja-JP'):''}),el('div',{},i),el('span',{textContent:+x.s.slice(5,7)+'月'})); b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',`${+x.s.slice(0,4)}年${+x.s.slice(5,7)}月 ${yen(x.v)}`); return b; }));
}
function draw(list,which='our'){
  all=list; book=which; const rs=list.filter(r=>inR(r,Term.range(kind,at))); head(rs); $('stats').hidden=!list.length; $('trend').hidden=!list.length;
  if(list.length){
    for(const b of $('tabs').children) b.setAttribute('aria-pressed',b.value===tab);
    const rows=rs.flatMap(r=>Cats.split(r).map(w=>({...w,r})));
    $('statBody').replaceChildren(...(!rs.length?[el('p',{className:'hintText',textContent:'この期間の記録はないよ。'})]:tab==='cat'?byCat(rows):tab==='store'?ranking(group(rs,r=>r.store||'店名なし',r=>Cats.key(r.store)),'回'):ranking(group(rows.filter(w=>w.n>=0),w=>w.name||'商品名なし',w=>Cats.key(w.name)),'回')));
    if(tab==='item'&&rs.length&&!rows.some(w=>w.n>=0)) $('statBody').replaceChildren(el('p',{className:'hintText',textContent:'この期間は商品が入っていないよ。'}));
    months();
  }
  return rs;
}
const go=n=>{ at=Term.move(kind,at,n); if(at>now()) at=now(); open=null; again(''); };
$('termPrev').onclick=()=>go(-1); $('termNext').onclick=()=>go(1);
for(const b of $('kinds').children) b.onclick=()=>{ // 今の月を見ていたら今日へ、前の月ならその期間の初日へ
  const rg=Term.range(kind,at), t=now(); at=t>=rg[0]&&t<=rg[1]?t:rg[0]; kind=b.value; open=null; again(''); };
for(const b of $('tabs').children) b.onclick=()=>{ tab=b.value; again(''); };

// ---- 分類と予算の設定 ----
let edit=[];
function rowsOf(){ $('catRows').replaceChildren(...edit.map((c,i)=>{ const inp=el('input',{value:c.name,maxLength:20,oninput(){ c.name=this.value; }}); inp.setAttribute('aria-label',`分類${i+1}の名前`); const d=el('button',{className:'plain',textContent:'消す',disabled:c.id==='other',onclick(){ if(Cats.has(c.id)&&!confirm(`「${Cats.name(c.id)}」を消す？ 入っていた商品は、仮の分類に戻るよ。レシートは消えない。`)) return; edit.splice(i,1); rowsOf(); }}); d.setAttribute('aria-label',c.name+'を消す');
  return el('div',{className:'catRow'},swatch(c.id),el('div',{className:'in'},inp),d); })); }
$('setOpen').onclick=()=>{ edit=Cats.list.map(c=>({...c})); $('budgetIn').value=Cats.budgetOf('our')??''; $('budgetMyIn').value=Cats.budgetOf('my')??''; $('setMsg').textContent=''; rowsOf(); $('setSheet').showModal(); $('setSheet').scrollTop=0; };
$('catAdd').onclick=()=>{ if(edit.length>=40) return; edit.push({id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),name:''}); rowsOf(); $('catRows').lastChild.querySelector('input').focus(); };
$('setClose').onclick=()=>$('setSheet').close();
$('setSave').onclick=()=>{
  const say=t=>{ $('setMsg').textContent=t; $('setSheet').scrollTop=0; }, [n,m]=['budgetIn','budgetMyIn'].map(i=>{ const v=$(i).value.trim(); return v===''?null:Math.round(toNum(v)); });
  if([n,m].some(x=>x!==null&&!(x>0&&x<1e8))) return say('予算は数字で入れてね。使わないなら空でいいよ。');
  const names=edit.map(c=>c.name.trim()); if(names.some(x=>!x)) return say('名前が空の分類があるよ。'); if(new Set(names).size<names.length) return say('同じ名前の分類があるよ。');
  if(!Cats.setList(edit)) return say('保存できなかった。スマホの空き容量を見てね。'); Cats.setBudgets(n,m); $('setSheet').close(); open=null; again('分類と予算を保存したよ。');
};
return {draw, bind(f){ again=f; }, show(day){ if(day>now()) return; const [a,b]=Term.range(kind,at); if(day<a||day>b){ kind='month'; at=day; open=null; } }};
})();
