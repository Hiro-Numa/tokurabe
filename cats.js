// 分類と集計の計算（画面には触らない）
const Cats=(()=>{
const KEY='tokurabe-cats-1';
const BASE=[['food','食費'],['out','外食'],['drink','飲料'],['alcohol','酒類'],['tobacco','タバコ'],['daily','日用品'],['medicine','医薬品'],['beauty','美容・化粧品'],['clothes','衣類'],['pet','ペット用品'],['other','その他']];
// 色は分類ごとに固定。順位が変わっても同じ色
const COLOR={food:'#257de0',out:'#f47230',drink:'#00b894',alcohol:'#f2a600',tobacco:'#8a5a2b',daily:'#ee7fac',medicine:'#008a17',beauty:'#6a4ce2',clothes:'#ec4647',pet:'#5b6475',other:'#8f98a8','':'#c9ced7'};
const okId=v=>typeof v==='string'&&/^[\w-]{1,30}$/.test(v), okName=v=>typeof v==='string'&&v.trim()?v.trim().slice(0,20):'';
let list=BASE.map(([id,name])=>({id,name})), learn=new Map(), budget=null, budgetMy=null;
const okList=a=>{ const seen=new Set(), out=[]; for(const c of Array.isArray(a)?a:[]) if(okId(c?.id)&&okName(c.name)&&!seen.has(c.id)){ seen.add(c.id); out.push({id:c.id,name:okName(c.name)}); } return out.slice(0,40); };
// あとから増やした「タバコ」を、前から使っている人の分類にも1回だけ足す（自分で消したら、もう足さない）
const addTobacco=()=>{ if(list.length>=40||list.some(c=>c.id==='tobacco'||/^(タバコ|たばこ|煙草)/.test(c.name))) return; const i=list.findIndex(c=>c.id==='alcohol'), o=list.findIndex(c=>c.id==='other'); list.splice(i>=0?i+1:o>=0?o:list.length,0,{id:'tobacco',name:'タバコ'}); };
const okLearn=a=>(Array.isArray(a)?a:[]).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0]&&x[0].length<=101&&okId(x[1])).map(x=>[x[0],x[1]]);
const okBudget=n=>Number.isInteger(n)&&n>0&&n<1e8?n:null;
try{ const d=JSON.parse(localStorage.getItem(KEY)); if(d){ const l=okList(d.list); if(l.length){ list=l; if(!(d.v>=2)) addTobacco(); } learn=new Map(okLearn(d.learn)); budget=okBudget(d.budget); budgetMy=okBudget(d.budgetMy); } }catch{}
if(!list.some(c=>c.id==='other')) list.push({id:'other',name:'その他'});
const data=()=>({v:2,list,learn:[...learn].slice(-3000),budget,budgetMy});
const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(data())); return true; }catch{ return false; } };
const has=id=>list.some(c=>c.id===id);
// 覚える時の名前。読み取りで割れやすい濁点・空白・記号の違いは同じ物とみなす
const key=s=>(s||'').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u3099\u309a]/g,'').replace(/[^\p{L}\p{N}ー]/gu,'');
const pairs=s=>new Set([...s].map((c,i,a)=>c+(a[i+1]||'')).slice(0,-1));
const alike=(a,b)=>{ const p=pairs(a),q=pairs(b); let n=0; p.forEach(x=>q.has(x)&&n++); return p.size+q.size?2*n/(p.size+q.size):0; };
const EAT=/食堂|居酒屋|レストラン|カフェ|喫茶|珈琲店|ラーメン|らーめん|中華そば|寿司|鮨|焼肉|焼鳥|牛丼|うどん|そば処|定食|マクドナルド|モスバーガー|ケンタッキー|スターバックス|スタバ|ドトール|コメダ|ガスト|サイゼリ[ヤア]|デニーズ|ジョナサン|バーミヤン|吉野家|松屋|すき家|スシロー|くら寿司|はま寿司|丸亀製麺|餃子の王将|日高屋/;
const DRINK=/お茶(?!漬)|緑茶|麦茶|ウーロン|烏龍|紅茶|ほうじ茶|ジャスミン茶|コーヒー|珈琲|ジュース|コーラ|サイダー|炭酸水|天然水|ミネラルウォーター|スポーツドリンク|ポカリ|アクエリアス|カルピス|野菜生活|エナジードリンク|甘酒|ラムネ飲料/;
const WORDS=[
  ['tobacco',/タバコ|たばこ|煙草|メビウス|セブンスター|マールボロ|マルボロ|(?<![ァ-ヶー])ラーク|ウィンストン|ウインストン|アメスピ|アメリカンスピリット|ピアニッシモ|アイコス|IQOS|プルーム・?テック|プルーム・?エックス|Ploom|テリア(?!ヤキ)|センティア/i],
  ['pet',/ペット(?!ボトル)|ドッグフード|キャットフード|猫砂|ねこ砂|犬用|猫用|ちゅ[〜ー~]る/],
  ['food',/料理酒|みりん|酒粕|ビネガー/],
  ['alcohol',/ビール|発泡酒|ワイン|日本酒|清酒|焼酎|ウイスキー|ウィスキー|ハイボール|チューハイ|酎ハイ|サワー(?!クリーム)|梅酒|ブランデー|ジン(?=\s|$)|ウォッカ|リキュール|スパークリング/],
  ['medicine',/錠|風邪薬|かぜ薬|頭痛薬|胃薬|目薬|湿布|絆創膏|ばんそうこう|軟膏|解熱|鎮痛|漢方|消毒液|サプリ|マスク(?!.*(?:美容|パック))/],
  ['beauty',/化粧|美容|乳液|ファンデ|口紅|リップ|マスカラ|アイシャドウ|日焼け止め|ヘアカラー|白髪染|ネイル|クレンジング|洗顔|香水|ヘアワックス/],
  ['clothes',/靴下|ソックス|Tシャツ|シャツ|パンツ|ズボン|スカート|セーター|ジャケット|コート|肌着|下着|手袋|帽子/],
  ['daily',/洗剤|柔軟剤|漂白|ハンドソープ|ボディソープ|石[鹸けん]|シャンプー|コンディショナー|リンス|ティッシュ|トイレット|キッチンペーパー|キッチンタオル|ラップ|アルミホイル|ゴミ袋|ごみ袋|レジ袋|ポリ袋|スポンジ|歯ブラシ|歯磨|ハミガキ|電池|電球|洗たく|洗濯|掃除|芳香|消臭|殺虫|カイロ|タオル|収納|ハンガー/],
  ['drink',DRINK],
];
// ヒロが選んだ分類を優先し、なければ推測する（by が 'user' 以外は「仮」）
function guess(name,tax,store){
  const k=key(name), t=(name||'').normalize('NFKC');
  if(k){ const e=learn.get(k); if(has(e)) return e;
    if(k.length>=4){ let best=.72,id=''; for(const [q,c] of learn) if(q[0]!=='@'&&q.length>=4&&has(c)){ const v=alike(k,q); if(v>best){ best=v; id=c; } } if(id) return id; } }
  const st=(store||'').normalize('NFKC'), sk=learn.get('@'+key(store)); 
  if(!k&&key(store)&&has(sk)) return sk;
  if(EAT.test(st)&&has('out')) return 'out';
  if(!k) return '';
  // 8%は食品と、お酒以外の飲み物だけ
  if(tax==='8'){ const id=DRINK.test(t)?'drink':'food'; return has(id)?id:''; }
  for(const [id,re] of WORDS) if(re.test(t)&&has(id)) return id;
  if(/肉|魚|野菜|牛乳|卵|たまご|玉子|豆腐|納豆|食パン|菓子|チョコ|米(?=\s|\d|$)|弁当|惣菜|りんご|バナナ|みかん|ねぎ|ネギ|キャベツ|トマト|玉ねぎ|きのこ|椎茸|ヨーグルト|チーズ|冷凍|カレー|麺|醤油|味噌|砂糖/.test(t)&&has('food')) return 'food';
  return '';
}
const of=(it,r)=>has(it.cat)?{id:it.cat,by:'user'}:{id:guess(it.name,it.tax,r.store),by:'auto'};
const ofReceipt=r=>has(r.cat)?{id:r.cat,by:'user'}:{id:guess('','',r.store),by:'auto'};
function remember(name,id){ const k=key(name); if(!k||!has(id)) return; learn.delete(k); learn.set(k,id); }
const rememberStore=(store,id)=>{ const k=key(store); if(k&&has(id)){ learn.delete('@'+k); learn.set('@'+k,id); } };
// レシート1枚を商品ごとの支払額に分ける。足すと必ずレシートの合計になる
function split(r){
  const I=r.items.map((it,n)=>({it,n,net:(it.amount||0)-(it.off||0)})).filter(x=>x.it.amount!==null);
  const base=I.reduce((a,x)=>a+x.net,0), rows=[];
  if(!I.length||base<=0||r.total<=0) return [{name:'',n:-1,yen:r.total,...ofReceipt(r)}];
  const ex=r.taxMode==='ex'&&r.tax||0, rated=I.every(x=>x.it.tax), tb=rated?I.reduce((a,x)=>a+x.net*x.it.tax,0):base;
  let v=I.map(x=>x.net-(r.off||0)*x.net/base+(tb>0?ex*(rated?x.net*x.it.tax:x.net)/tb:0));
  const sum=v.reduce((a,b)=>a+b,0), rest=r.total-sum;
  // 端数と、商品のほうが多い時は、全体をならす。商品が足りない分は別にする
  let extra=0; if(rest>Math.max(2,I.length)) extra=Math.round(rest); else if(sum>0) v=v.map(x=>x*r.total/sum);
  let run=0,cut=0; I.forEach((x,i)=>{ run+=v[i]; const e=i===I.length-1?r.total-extra:Math.round(run); rows.push({name:x.it.name,n:x.n,yen:e-cut,...of(x.it,r)}); cut=e; });
  if(extra) rows.push({name:'商品に入っていない分',n:-1,yen:extra,...(has(r.cat)?{id:r.cat,by:'user'}:{id:'',by:'auto'})});
  return rows;
}
return {
  get list(){ return list; }, get budget(){ return budget; }, set budget(n){ budget=okBudget(n); save(); },
  // budget は OUR の予算。ALL は両方決めた時だけ足す
  budgetOf:b=>b==='our'?budget:b==='my'?budgetMy:budget&&budgetMy?budget+budgetMy:null, setBudgets(o,m){ budget=okBudget(o); budgetMy=okBudget(m); return save(); },
  name:id=>list.find(c=>c.id===id)?.name||'未分類', color:id=>COLOR[id]||'#5b6475', has, key, of, ofReceipt, split, save, data,
  remember, rememberStore,
  setList(a){ const l=okList(a); if(!l.some(c=>c.id==='other')) l.push({id:'other',name:'その他'}); list=l; return save(); },
  // 控えから：今ない物だけ足す
  merge(d){ if(!d||typeof d!=='object') return; for(const c of okList(d.list)) if(!has(c.id)&&list.length<40) list.push(c); for(const [k,c] of okLearn(d.learn)) if(!learn.has(k)) learn.set(k,c); budget??=okBudget(d.budget); budgetMy??=okBudget(d.budgetMy); save(); },
};
})();

// 期間の計算。day は 'YYYY-MM-DD'
const Term={
  iso:d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,
  date:s=>{ const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d); },
  add(s,n){ const d=this.date(s); d.setDate(d.getDate()+n); return this.iso(d); },
  range(kind,s){ const d=this.date(s);
    if(kind==='day') return [s,s];
    if(kind==='week'){ const a=this.add(s,-((d.getDay()+6)%7)); return [a,this.add(a,6)]; }
    return [this.iso(new Date(d.getFullYear(),d.getMonth(),1)),this.iso(new Date(d.getFullYear(),d.getMonth()+1,0))]; },
  move(kind,s,n){ if(kind==='day') return this.add(s,n); if(kind==='week') return this.add(s,7*n); const d=this.date(s); return this.iso(new Date(d.getFullYear(),d.getMonth()+n,1)); },
  // 比べる相手。今の期間は、同じ所まで進んだ前の期間と比べる
  before(kind,s,today){ const [a,b]=this.range(kind,s), p=this.range(kind,this.move(kind,s,-1)); if(kind==='day'||today<a||today>=b) return {r:p,part:false};
    const n=Math.round((this.date(today)-this.date(a))/864e5), e=this.add(p[0],n); return {r:[p[0],e<p[1]?e:p[1]],part:true}; },
};
