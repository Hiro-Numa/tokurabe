// 計算と、写真の文字から数字を拾うところ（画面には触らない）
// フリー比較の単位：[種類, その種類の一番小さい単位で何個分か]
const FREE = {
  '個':['個',1], '枚':['枚',1], '組':['組',1], '本':['本',1], '袋':['袋',1], '粒':['粒',1], '錠':['錠',1],
  'g':['重さ',1], 'kg':['重さ',1000], 'ml':['かさ',1], 'L':['かさ',1000], 'cm':['長さ',1], 'm':['長さ',100], '回分':['回分',1],
};
// 使われている単位から、そろえる基準を決める。種類が違って換算できない時は null
function freeBase(units){
  const kinds=new Set(units.map(u=>FREE[u][0]));
  if(kinds.size!==1) return null;
  const [k]=kinds;
  if(k==='重さ') return units.includes('kg') ? { per:1000, perLabel:'1kg' } : { per:100, perLabel:'100g' };
  if(k==='かさ') return units.includes('ml') ? { per:100, perLabel:'100ml' } : { per:1000, perLabel:'1L' };
  if(k==='長さ') return { per:100, perLabel:'1m' };
  return { per:1, perLabel: k==='回分' ? '1回' : '1'+k };
}
const CATS = {
  free:   { name:'フリー比較', free:true, amount:'1商品の内容量', count:'パック・セット数', cu:'セット', units:Object.fromEntries(Object.entries(FREE).map(([u,v])=>[u,v[1]])), note:'単位は自由に選べるよ。gとkg、mlとL、cmとmは自動でそろえて比べる。' },
  tissue: { name:'ティッシュ', per:100, perLabel:'100組', amount:'1箱の量', count:'箱の数', cu:'箱', units:{ '組':1, '枚':0.5 }, note:'1組＝2枚で計算' },
  toilet: { name:'トイレットペーパー', per:10, perLabel:'10m', amount:'1ロールの長さ', count:'ロール数', cu:'ロール', units:{ 'm':1 }, ply:true, mixNote:'シングルとダブルが混ざっているので、ダブルは2倍の長さとして比べているよ。' },
  kitchen:{ name:'キッチンペーパー', per:100, perLabel:'100カット', amount:'1ロールのカット数', count:'ロール数', cu:'ロール', units:{ 'カット':1 }, ply:true, plyNames:['2枚重ね','1枚'], note:'1カットの大きさが近い物どうしで比べてね。', mixNote:'2枚重ねと1枚が混ざっているので、2枚重ねは2倍の量として比べているよ。' },
  length: { name:'ラップ・ホイル', per:1, perLabel:'1m', amount:'1本の長さ', count:'本数', cu:'本', units:{ 'm':1 }, width:true, note:'幅も入れると、違う幅の物どうしでも比べられるよ。' },
};
const TAX = { incl:['税込',1], ex8:['税抜（8%）',1.08], ex10:['税抜（10%）',1.10] };

function toNum(v){
  const s = String(v ?? '').normalize('NFKC').replace(/[,\s]/g,'');
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
}
function blankItem(cat){
  return { name:'', price:'', tax:'incl', amount:'', unit:Object.keys(CATS[cat].units)[0], count:'1', ply:'double', width:'' };
}
// items → 1つずつの単価と順位。シングルとダブルが混ざる時だけ、ダブルを2倍の長さにそろえる
function compare(cat, items){
  const c = CATS[cat];
  const filled = items.map(it => toNum(it.price)>0 && toNum(it.amount)>0 && toNum(it.count)>0);
  const mixed = !!c.ply && new Set(items.filter((_,i)=>filled[i]).map(i=>i.ply)).size > 1;
  const used = [...new Set(items.filter((_,i)=>filled[i]).map(i=>i.unit))];
  // 幅が全部入っていて、違う幅が混ざる時だけ、広さ（1㎡あたり）で比べる
  const wide = c.width ? items.filter((_,i)=>filled[i]).map(i=>toNum(i.width)>0 ? toNum(i.width) : 0) : [];
  const area = wide.length>1 && wide.every(w=>w) && new Set(wide).size>1, noWidth = wide.some(w=>w) && wide.some(w=>!w);
  const base = c.free ? freeBase(used) : area ? { per:1, perLabel:'1㎡' } : c;
  const conflict = c.free && used.length>1 && !base;
  const rows = items.map((it,i)=>{
    if(!filled[i]) return null;
    const total = toNum(it.amount)*c.units[it.unit]*toNum(it.count)*(mixed && it.ply==='double' ? 2 : 1)*(area ? toNum(it.width)/100 : 1);
    const price = toNum(it.price)*TAX[it.tax][1];
    const b = base || freeBase([it.unit]);
    return { i, total, price, unit: price/total*b.per, per: b.per, perLabel: b.perLabel };
  });
  const rank = rows.filter(Boolean).sort((a,b)=>a.unit-b.unit);
  return { rows, rank, mixed, conflict, used, area, noWidth };
}

function parseText(cat, raw){
  let t = raw.normalize('NFKC').replace(/[￥\\]/g,'¥').replace(/ℓ/g,'L')
    .replace(/[×✕✖]/g,'x').replace(/(\d)\s*[,、]\s*(?=\d{3}(?!\d))/g,'$1')
    .replace(/(\d)\s*\.\s*(?=\d)/g,'$1.')
    .replace(/(^|[^\d.])([1-9]\d{0,2})\.(?=\d{3}(?!\d))/g,'$1$2'); // 「1,980」のカンマが点に読まれた時
  // 日本語の間に入る空白を取る（数字どうしの間は残す）
  t = t.replace(/[ \t]+/g,' ').replace(/(\D) (?=\S)/g,'$1').replace(/(\d) (?=\D)/g,'$1');
  const nums = [...new Set((t.match(/\d+(?:\.\d+)?/g)||[]).map(s=>String(parseFloat(s))))].filter(n=>+n>0 && n.length<8);
  const out = { nums };
  // 「100mLあたり12円」は値段ではないので外す
  t = t.replace(/\d*(?:\.\d+)?\s*(?:m[lL]|[gmL]|kg|組|枚|個|ロール|本)\s*(?:あたり|当たり|当り)[^\d\n]{0,4}\d+(?:\.\d+)?\s*円?/g,' ');
  const N='(\\d+(?:\\.\\d+)?)';
  const find = (...res)=>{ for(const r of res){ const m=t.match(new RegExp(r)); if(m) return m; } };
  let m;
  if((m=find('税込[^\\d\\n]{0,6}'+N, N+'円?\\(?税込'))){ out.price=m[1]; out.tax='incl'; }
  else {
    const all=[...t.matchAll(new RegExp('¥'+N+'|'+N+'円','g'))].map(m=>m[1]||m[2]);
    if(all.length) out.price = all.sort((a,b)=>b-a)[0];
    if(out.price && /税抜|税別|本体|\+税/.test(t)) out.tax = 'ex10';
  }
  const M=N+'(?:m(?![lLm])|メートル)';
  if(cat==='free'){
    // ラップの「30cm×50m」は長さの m を使いたいので、m を cm より先に見る
    const pats=[['kg','kg'],['g','g'],['ml','m[lL]'],['L','(?:L|l|リットル)'],['m','(?:m(?![lLm])|メートル)'],['cm','cm'],
      ['組','組'],['錠','錠'],['粒','粒'],['回分','回分?'],['枚','枚'],['個','(?:個|コ)'],['本','本'],['袋','袋']];
    const p=pats.find(([,r])=>find(N+r));
    if(p){ out.unit=p[0]; out.amount=find(N+p[1])[1]; }
    const rest=p?t.replace(new RegExp(N+p[1]),'#'):t;
    if((m=rest.match(/[xX] ?(\d+)(?![\d.]|c?m|k?g|m?[lL])/)||rest.match(/(\d+)(?:パック|セット|箱|ロール|巻|缶|本|袋|個|コ|P(?![a-z]))/))) out.count=m[1];
    if(out.tax && out.tax!=='incl') out.tax = /(^|\D)8%/.test(t) ? 'ex8' : /10%/.test(t) ? 'ex10' : p && ['重さ','かさ'].includes(FREE[p[0]][0]) ? 'ex8' : 'ex10';
    return out;
  }
  if(cat==='toilet'){
    if((m=find(M))) out.amount=m[1];
    if((m=find('(\\d+)(?:ロール|口ール|ロ一ル|巻|R(?![a-z])|個|コ)'))) out.count=m[1];
    if(/ダブル|2枚重ね/.test(t)) out.ply='double'; else if(/シングル|1枚重ね/.test(t)) out.ply='single';
  } else if(cat==='kitchen'){
    if((m=find('(\\d+)カット','(\\d+)枚(?!重)'))) out.amount=m[1];
    if((m=find('(\\d+)(?:ロール|口ール|ロ一ル|巻|R(?![a-z])|個|コ)'))) out.count=m[1];
    if(/2枚重ね|ダブル/.test(t)) out.ply='double'; else if(/1枚重ね|シングル/.test(t)) out.ply='single';
  } else if(cat==='tissue'){
    if((m=find('(\\d+)組'))){ out.amount=m[1]; out.unit='組'; }
    else if((m=find('(\\d+)枚'))){ out.amount=m[1]; out.unit='枚'; }
    if((m=find('(\\d+)(?:箱|個|コ|パック|P(?![a-z]))'))) out.count=m[1];
  } else {
    if((m=find(M))) out.amount=m[1];
    if((m=find(N+'cm'))) out.width=m[1];
    if((m=find('m[xX](\\d+)(?![\\d.]|c?m)','(\\d+)本'))) out.count=m[1];
  }
  return out;
}
