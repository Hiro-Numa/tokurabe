// 家計簿の画面
const Book=(()=>{
const DRAFT='tokurabe-draft-1', PREF='tokurabe-book-1';
const yenOf=v=>{ const n=toNum(v); return Number.isNaN(n)?null:Math.round(n); }, show=n=>n===null||n===undefined?'':String(n);
const yen=n=>(n<0?'−':'')+Math.abs(n).toLocaleString('ja-JP')+'円', day=d=>{ const x=new Date(d+'T00:00'); return `${x.getMonth()+1}月${x.getDate()}日（${'日月火水木金土'[x.getDay()]}）`; };
const today=()=>{ const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
let pref={keepShots:false,backupAt:0,book:'our'}; try{ pref={...pref,...JSON.parse(localStorage.getItem(PREF))}; }catch{}
if(!['our','my','all'].includes(pref.book)) pref.book='our';
const NAME={our:'OUR',my:'MY'}, bookOf=r=>r.book==='my'?'my':'our';
const savePref=()=>{ try{ localStorage.setItem(PREF,JSON.stringify(pref)); }catch{} };
let list=[], cur=null, shots=[], editing=false, dirty=false, job=0;

const blank=()=>({name:'',unit:null,qty:null,off:null,amount:null,tax:'',cat:'',check:[]});
const fresh=()=>({id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),date:'',time:'',store:'',regno:'',items:[],tax:null,taxMode:'',off:null,total:null,cat:'',book:pref.book==='my'?'my':'our',check:[],createdAt:Date.now(),updatedAt:0});
const keepDraft=()=>{ dirty=true; if(!editing) try{ localStorage.setItem(DRAFT,JSON.stringify(cur)); }catch{} };
const dropDraft=()=>{ try{ localStorage.removeItem(DRAFT); }catch{} };
const draftOf=()=>{ try{ const d=JSON.parse(localStorage.getItem(DRAFT)); return d&&Array.isArray(d.items)&&typeof d.id==='string'?d:null; }catch{ return null; } };

// ---- 一覧 ----
async function draw(msg){
  if(msg!==undefined) $('bookMsg').textContent=msg;
  try{ list=(await Store.all()).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)||b.createdAt-a.createdAt); }
  catch{ $('bookMsg').textContent='家計簿を開けなかった。アプリを全部閉じて、開き直してみて。'; Home.draw(null); return; }
  for(const b of $('books').children) b.setAttribute('aria-pressed',b.value===pref.book);
  const mine=pref.book==='all'?list:list.filter(r=>bookOf(r)===pref.book), rs=Stats.draw(mine,pref.book), box=el('section',{className:'monthBox'},el('h2',{textContent:`レシート（${rs.length}枚）`}));
  box.append(...rs.map(r=>{ const names=r.items.map(i=>i.name).filter(Boolean).join('、');
    return el('button',{className:'rc',onclick:()=>edit(r)},el('span',{},el('b',{textContent:r.store||'店名なし'}),el('small',{textContent:(pref.book==='all'?NAME[bookOf(r)]+'　':'')+day(r.date)+(names?'　'+names:'')})),el('strong',{textContent:yen(r.total)})); }));
  $('bookList').replaceChildren(...(rs.length?[box]:[]));
  if(!mine.length) $('bookList').replaceChildren(el('p',{className:'hintText',textContent:(pref.book==='all'?'':NAME[pref.book]+'には')+'まだ何も入っていないよ。レシートを撮るか、手で入力してね。'}));
  $('rcResume').hidden=!draftOf();
  Pview.draw(); Home.draw(list,pref.book,edit,!!draftOf());
  $('backupInfo').textContent=pref.backupAt?'最後に控えを保存した日：'+new Date(pref.backupAt).toLocaleDateString('ja-JP'):'まだ控えを保存していないよ。機種変更やデータの削除にそなえて、ときどき保存してね。';
}

// ---- 確認・修正 ----
function open(r,title,isEdit){
  job++; cur=r; taxOpen=false; editing=isEdit; dirty=false; shots=[];
  $('rcTitle').textContent=title; $('rcStatus').textContent=''; $('rcBar').hidden=true; $('rcKeep').checked=pref.keepShots; $('rcDelete').hidden=!isEdit; $('rcSave').textContent=isEdit?'直した内容で保存':'家計簿に入れる';
  drawForm(); drawShots(); if(!$('rcSheet').open) $('rcSheet').showModal(); $('rcSheet').scrollTop=0;
}
async function edit(r){
  open({...structuredClone(r),items:r.items.map(i=>({...i,check:[]})),check:[]},'レシートを直す',true);
  const mine=job; try{ const im=await Store.image(r.id); if(mine===job&&im){ shots=im.shots; $('rcKeep').checked=true; drawShots(); } }catch{}
}
let fid=0, taxOpen=false;
// 分類。選んでいない間はアプリの推測を「仮」で出す
function catPick(obj,find){
  const id='b'+(++fid), lab=el('label',{htmlFor:id}), s=el('select',{id,onchange(){ obj.cat=this.value; keepDraft(); f.fresh(); }}), f=el('div',{className:'f'},lab,s);
  f.fresh=()=>{ const g=find(); lab.textContent=g.by==='user'?'分類':g.id?'分類（仮）':'分類（まだ）'; s.replaceChildren(new Option(g.by==='user'?'自動で決める':g.id?Cats.name(g.id):'選んでね','',false,g.by!=='user'),...Cats.list.map(c=>new Option(c.name,c.id,false,g.by==='user'&&c.id===g.id))); };
  f.fresh(); return f;
}
function field(label,obj,key,{type='text',num=false,unit='',list:dl,after}={}){
  const id='b'+(++fid), f=el('div',{className:'f'+(obj.check?.includes(key)?' check':'')});
  const input=el('input',{id,type,value:num?show(obj[key]):obj[key],autocomplete:'off',oninput(){
    const bad=num&&this.value.trim()!==''&&yenOf(this.value)===null; this.setAttribute('aria-invalid',bad);
    obj[key]=num?yenOf(this.value):this.value; obj.check=(obj.check||[]).filter(k=>k!==key); f.classList.remove('check'); lab.textContent=label; after?.(); keepDraft(); sum(); }});
  if(num) input.inputMode='numeric'; if(dl) input.setAttribute('list',dl); if(type==='text') input.maxLength=100;
  const lab=el('label',{htmlFor:id,textContent:label+(f.classList.contains('check')?'（見てね）':'')});
  f.append(lab,el('div',{className:'in'},input,...(unit?[el('span',{textContent:unit})]:[]))); f.input=input; return f;
}
function pick(label,obj,key,opts){
  const id='b'+(++fid), s=el('select',{id,onchange(){ obj[key]=this.value; keepDraft(); sum(); }}); for(const [v,t] of opts) s.append(new Option(t,v,false,v===obj[key]));
  return el('div',{className:'f'},el('label',{htmlFor:id,textContent:label}),s);
}
function drawForm(){
  for(const b of $('rcBook').children){ b.setAttribute('aria-pressed',b.value===bookOf(cur)); b.onclick=()=>{ cur.book=b.value; for(const x of $('rcBook').children) x.setAttribute('aria-pressed',x===b); keepDraft(); }; }
  const picks=[], c=cur, dl=el('datalist',{id:'stores'}); dl.append(...[...new Set(list.map(r=>r.store).filter(Boolean))].slice(0,50).map(s=>new Option(s)));
  $('rcHead').replaceChildren(field('買った日',c,'date',{type:'date'}),field('時刻（なくてもOK）',c,'time',{type:'time'}),field('店の名前',c,'store',{list:'stores',after:()=>picks.forEach(p=>p.fresh())}),dl); $('rcHead').children[2].classList.add('full');
  if(c.regno||shots.length) $('rcHead').append(el('p',{className:'hintText full',id:'rcReg',textContent:c.regno?`登録番号 ${c.regno}　この店は、次から名前が自動で入るよ。`:'登録番号は読めなかったよ。店の名前が合っているか見てね。'}));
  $('rcItems').replaceChildren(...c.items.map((it,i)=>{
    const amount=field('金額',it,'amount',{num:true}), calc=()=>{ if(it.unit!==null&&it.qty!==null){ it.amount=it.unit*it.qty; amount.input.value=it.amount; it.check=it.check.filter(k=>k!=='amount'); amount.classList.remove('check'); } };
    const cat=catPick(it,()=>Cats.of(it,c)); picks.push(cat);
    const name=field(`商品${i+1}`,it,'name',{after:cat.fresh}), tax=pick('税率',it,'tax',[['','なし'],['8','8%'],['10','10%']]); tax.querySelector('select').addEventListener('change',cat.fresh); name.classList.add('name'); tax.classList.add('taxF');
    const box=el('section',{className:'item'},el('div',{className:'itemTop'},name,el('button',{className:'plain',textContent:'消す',onclick(){ c.items.splice(i,1); keepDraft(); drawForm(); }})),
      el('div',{className:'two'},cat,tax),el('div',{className:'four'},field('単価',it,'unit',{num:true,after:calc}),field('数量',it,'qty',{num:true,after:calc}),field('値引き',it,'off',{num:true}),amount));
    box.querySelector('.plain').setAttribute('aria-label',(it.name||`商品${i+1}`)+'を消す'); return box; }));
  $('rcFoot').replaceChildren(field('全体の値引き',c,'off',{num:true,unit:'円'}),field('消費税',c,'tax',{num:true,unit:'円'}),pick('税の入り方',c,'taxMode',[['','分からない'],['in','値段に入っている'],['ex','あとから足す']]),field('レシートの合計',c,'total',{num:true,unit:'円'}));
  const whole=catPick(c,()=>Cats.ofReceipt(c)); whole.id='rcWhole'; whole.classList.add('full'); picks.push(whole); $('rcFoot').append(whole);
  // 商品ごとの税率は裏で使うだけ。直したい時だけ開く
  const showTax=el('button',{className:'plain full',id:'rcTax',onclick(){ taxOpen=!taxOpen; taxView(); }}); if(c.items.length) $('rcFoot').append(showTax); taxView();
  sum();
}
function taxView(){ $('rcItems').classList.toggle('showTax',taxOpen); const b=$('rcTax'); if(b){ b.textContent=taxOpen?'商品ごとの税率をかくす':'商品ごとの税率を見る・直す'; b.setAttribute('aria-expanded',taxOpen); } }
// 商品から計算した金額。税をあとから足すレシートだけ税を足し、二重に数えない
const calcOf=c=>{ const goods=c.items.reduce((a,i)=>a+(i.amount||0)-(i.off||0),0); return {goods,all:goods-(c.off||0)+(c.taxMode==='ex'?c.tax||0:0)}; };
function sum(){
  const c=cur,{goods,all}=calcOf(c),box=$('rcSum'); if($('rcWhole')) $('rcWhole').hidden=c.items.some(i=>i.amount!==null); if(!c.items.length){ box.replaceChildren(); return; }
  const parts=[`商品 ${yen(goods)}`]; if(c.off) parts.push(`値引き −${yen(c.off)}`); if(c.taxMode==='ex'&&c.tax) parts.push(`税 ${yen(c.tax)}`);
  const none=c.items.filter(i=>i.amount===null).length, d=c.total===null?null:c.total-all, out=[el('div',{textContent:parts.join(' ＋ ').replace('＋ 値引き −','− 値引き ')+` ＝ ${yen(all)}`})];
  if(none) out.push(el('div',{textContent:`金額が空の商品が${none}つあるよ`}));
  if(d===null){ out.push(el('div',{textContent:'レシートの合計が空だよ。'}),el('button',{className:'line',textContent:`計算した ${yen(all)} を合計に入れる`,onclick(){ c.total=all; keepDraft(); drawForm(); }})); }
  else out.push(el('strong',{textContent:d===0?'レシートの合計と合っているよ':`レシートの合計と ${yen(Math.abs(d))} 合わない（商品のほうが${d>0?'少ない':'多い'}）`}));
  box.className=d===0?'ok':'ng'; box.replaceChildren(...out);
}
function drawShots(){ $('rcShots').querySelectorAll('img').forEach(i=>URL.revokeObjectURL(i.src)); $('rcShots').replaceChildren(...shots.map((b,i)=>el('img',{src:URL.createObjectURL(b),alt:`レシートの写真${i+1}`,onclick(){ this.classList.toggle('big'); }}))); }
async function shrink(bmp){ const k=Math.min(1,1800/Math.max(bmp.width,bmp.height)), c=document.createElement('canvas'); c.width=bmp.width*k; c.height=bmp.height*k; c.getContext('2d').drawImage(bmp,0,0,c.width,c.height); return new Promise(ok=>c.toBlob(ok,'image/jpeg',.75)); }

async function read(files){
  const mine=++job, live=()=>mine===job, say=t=>{ $('rcStatus').textContent=t; }; $('rcSave').disabled=true; $('rcBar').hidden=false;
  let over=0, added=0, failed=0, known=0;
  try{
    for(let n=0;n<files.length;n++){
      say(`読み取り中…${files.length>1?`（${n+1}/${files.length}枚）`:''}`); $('rcBar').value=0;
      let bmp; try{ bmp=await createImageBitmap(files[n]); }catch{ failed++; continue; }
      try{
        const small=await shrink(bmp); if(!live()) return; if(small){ shots.push(small); drawShots(); }
        const L=await Scan.read(bmp,v=>{ if(live()) $('rcBar').value=v; },live,v=>{ if(live()) say(v<1?readyText(v):`読み取り中…${files.length>1?`（${n+1}/${files.length}枚）`:''}`); }); if(!L||!live()) return;
        const r=Receipt.parse(L), c=cur; known+=Receipt.recall(r.items,c.regno||r.regno,list); const j=Receipt.join(c.items,r.items); c.items=j.items; over+=j.over; added+=r.items.length-j.over;
        for(const k of ['date','time','regno','taxMode']) if(!c[k]){ c[k]=r[k]; if(k==='date'&&r.check.includes(k)) c.check.push(k); }
        for(const k of ['tax','off','total']) if(c[k]===null){ c[k]=r[k]; if(r.check.includes(k)) c.check.push(k); }
        // 登録番号が同じ店を前に入れていたら、その名前を使う
        if(!c.store&&c.regno){ const s=list.find(x=>x.regno===c.regno&&x.store); if(s){ c.store=s.store; c.check.push('store'); } }
        if(!c.store&&r.store){ c.store=r.store; c.check.push('store'); }
        keepDraft(); drawForm();
      } finally { bmp.close(); }
    }
    const miss=[!cur.date&&'日付',!cur.store&&'店の名前',cur.total===null&&'合計'].filter(Boolean);
    const noname=added>1&&(cur.items.filter(i=>!i.name).length>cur.items.length/2||cur.items.filter(i=>i.check?.includes('amount')).length>cur.items.length/2);
    say((failed===files.length?'写真を開けなかった。もう一度撮ってみて。':added||cur.total!==null?`商品を${added}つ読んだよ。写真と見比べて、違う所を直してね。`:'レシートの文字を読めなかった。明るい所で撮り直すか、手で入力してね。')+(known?`前に入れた名前を${known}つ使ったよ。`:'')+(over?`重なって写った${over}つは1回だけにしたよ。`:'')+(miss.length&&failed<files.length?`${miss.join('・')}は読めなかったから空けてある。`:'')+(noname?'うまく読めていない所が多いから、撮り直したほうが早いかも。明るい所で紙を平らにして、レシートが画面いっぱいになるように、ブレないように撮ってみて。':''));
  }catch(e){ if(live()) say('読み取りの準備ができなかった。初回だけ通信がいるので、つながる場所でもう一度。手で入力もできるよ。'); }
  finally{ if(live()){ $('rcSave').disabled=false; $('rcBar').hidden=true; } }
}
function start(input){ const fs=[...input.files]; input.value=''; if(!fs.length) return; if(draftOf()&&!confirm('途中のレシートがあるよ。それは消して、新しく始める？')) return; dropDraft(); open(fresh(),'レシートの確認',false); read(fs); }
$('rcCam').onchange=$('rcLib').onchange=function(){ start(this); };
$('rcMoreCam').onchange=$('rcMoreLib').onchange=function(){ const fs=[...this.files]; this.value=''; if(fs.length) read(fs); };
$('rcHand').onclick=()=>{ if(draftOf()&&!confirm('途中のレシートがあるよ。それは消して、新しく始める？')) return; dropDraft(); const r=fresh(); r.date=today(); r.taxMode='in'; r.items=[blank()]; open(r,'手で入力',false); };
$('rcResume').onclick=()=>{ const d=draftOf(); if(!d) return draw(); const f=fresh(); open({...f,...d,check:d.check||[],items:d.items.map(i=>({...blank(),...i,check:i.check||[]}))},'レシートの確認',false); dirty=true; $('rcStatus').textContent='途中から続けるよ。写真は残っていないので、いるときはもう一度撮ってね。'; };
$('rcAdd').onclick=()=>{ cur.items.push(blank()); keepDraft(); drawForm(); $('rcItems').lastChild.querySelector('input').focus(); };
const leave=()=>{ if(dirty&&!confirm(editing?'直した内容を捨てる？':'このレシートを入れるのをやめる？')) return; if(!editing) dropDraft(); $('rcSheet').close(); };
$('rcClose').onclick=leave; $('rcSheet').oncancel=e=>{ e.preventDefault(); leave(); };
$('rcSheet').onclose=()=>{ job++; $('rcSave').disabled=false; shots=[]; drawShots(); draw(); };
$('rcKeep').onchange=function(){ if(!editing){ pref.keepShots=this.checked; savePref(); } dirty=true; };

$('rcSave').onclick=async()=>{
  const c=cur, say=t=>{ $('rcStatus').textContent=t; $('rcSheet').scrollTop=0; };
  if($('rcSheet').querySelector('[aria-invalid=true]')) return say('数字ではない所があるよ。直してから保存してね。');
  if(!c.date) return say('買った日を入れてね。'); if(c.total===null) return say('レシートの合計を入れてね。');
  const r=Store.clean({...c,store:c.store.trim(),items:c.items.filter(i=>i.name.trim()||i.amount!==null).map(i=>({...i,name:i.name.trim()})),updatedAt:Date.now()});
  if(!r) return say('保存できない値があるよ。日付と金額を見てね。');
  $('rcSave').disabled=true;
  try{
    const twin=(await Store.all()).find(x=>x.id!==r.id&&x.date===r.date&&x.total===r.total&&!(x.time&&r.time&&x.time!==r.time));
    if(twin&&!confirm(`同じ日に同じ金額のレシートがもうあるよ（${NAME[bookOf(twin)]}・${twin.store||'店名なし'}・${yen(twin.total)}）。\n別の買い物として入れる？`)){ $('rcSave').disabled=false; return; }
    await Store.put(r,$('rcKeep').checked?shots:null);
  }catch{ $('rcSave').disabled=false; return say('保存できなかった。スマホの空き容量を見てね。入力した内容はまだ残っているよ。'); }
  navigator.storage?.persist?.().catch(()=>{});
  for(const i of r.items) if(i.cat) Cats.remember(i.name,i.cat); if(r.cat) Cats.rememberStore(r.store,r.cat); Cats.save(); Stats.show(r.date);
  if(!editing) dropDraft(); dirty=false; $('bookMsg').textContent=editing?`直したよ（${NAME[r.book]}）。`:`${yen(r.total)} を${NAME[r.book]}に入れたよ。`; $('rcSheet').close();
};
$('rcDelete').onclick=async()=>{ if(!confirm('このレシートを消す？ 元には戻せないよ。')) return; try{ await Store.del(cur.id); dirty=false; $('bookMsg').textContent='レシートを消したよ。'; $('rcSheet').close(); }catch{ $('rcStatus').textContent='消せなかった。もう一度試してみて。'; $('rcSheet').scrollTop=0; } };

// ---- 控え ----
// 控えの中の印（app:'TOKURABE'）と保存場所の名前は、前のデータを読めるように昔の名前のまま
const MEMO='tokurabe-memo-1';
async function backupText(){ let memo=null; try{ memo=JSON.parse(localStorage.getItem(MEMO)); }catch{} return JSON.stringify({app:'TOKURABE',version:1,savedAt:new Date().toISOString(),receipts:await Store.all(),memo,cats:Cats.data(),prices:Prices.data()}); }
$('backup').onclick=async()=>{
  try{ const url=URL.createObjectURL(new Blob([await backupText()],{type:'application/json'})), a=el('a',{href:url,download:`kurasist-${today()}.json`}); document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000); pref.backupAt=Date.now(); savePref(); draw('控えを保存したよ。「ダウンロード」の中を見てね。'); }
  catch{ $('bookMsg').textContent='控えを作れなかった。'; }
};
async function restore(text){
  let d; try{ d=JSON.parse(text); }catch{ return 'このファイルは読めなかった。'; }
  if(d?.app!=='TOKURABE'||!Array.isArray(d.receipts)) return 'KURASISTの控えではないみたい。';
  if(d.version>1) return '新しい版の控えだよ。アプリを新しくしてから戻してね。';
  const good=d.receipts.map(r=>Store.clean(r)).filter(Boolean), now=new Map((await Store.all()).map(r=>[r.id,r])), add=good.filter(r=>!now.has(r.id)||now.get(r.id).updatedAt<r.updatedAt);
  if(!confirm(`控えから、レシート${add.length}件とお買い物メモ・分類・商品の値段の設定を足す？ 今あるデータは消えないよ。`)) return '戻すのをやめたよ。';
  await Store.putMany(add);
  Cats.merge(d.cats); const priceOk=Prices.merge(d.prices);
  // メモは、今ない物だけ足す
  let memo; try{ memo=JSON.parse(localStorage.getItem(MEMO)); }catch{} memo||={view:'book',place:'food',lists:{},hist:{}}; memo.lists||={}; memo.hist||={};
  for(const p of ['today','soon','food','drug','hyaku','want']) for(const [k,make] of [['lists',x=>({t:x.t.slice(0,100),done:!!x.done,...(p==='today'&&['soon','food','drug','hyaku','want'].includes(x.from)?{from:x.from}:{})})],['hist',x=>({t:x.t.slice(0,100),n:+x.n||1,at:+x.at||0})]]){
    const src=d.memo?.[k]?.[p]; if(!Array.isArray(src)) continue; const to=memo[k][p] ||= []; for(const x of src) if(typeof x?.t==='string'&&x.t&&!to.some(y=>y.t===x.t)&&!(k==='lists'&&p!=='today'&&memo.lists.today?.some(y=>y.t===x.t&&y.from===p))) to.push(make(x)); }
  localStorage.setItem(MEMO,JSON.stringify(memo));
  const bad=d.receipts.length-good.length; return {ok:`レシート${add.length}件を戻したよ。`+(bad?`${bad}件は形がおかしくて戻せなかった。`:'')+(priceOk?'':'商品の値段の設定は戻せなかった。スマホの空き容量を見てね。')};
}
$('restore').onchange=async function(){ const f=this.files[0]; this.value=''; if(!f) return; let m; try{ m=await restore(await f.text()); }catch{ m='戻せなかった。もう一度試してみて。'; }
  if(m.ok){ try{ sessionStorage.setItem('tokurabe-msg',m.ok); }catch{} location.reload(); } else draw(m); };
try{ const m=sessionStorage.getItem('tokurabe-msg'); if(m){ sessionStorage.removeItem('tokurabe-msg'); $('bookMsg').textContent=m; } }catch{}
for(const b of $('books').children) b.onclick=()=>{ pref.book=b.value; savePref(); draw(''); };
Stats.bind(draw);
return {draw,edit};
})();
