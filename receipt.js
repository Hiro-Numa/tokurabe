// 読めた文字のかたまりから、日付・商品・税・合計を組み立てる（画面には触らない）
const Receipt={
  tidy:t=>t.normalize('NFKC').replace(/[￥\\]/g,'¥').replace(/[✕✖×]/g,'x').replace(/ +/g,' ').replace(/([^\x21-\x7e]) (?=\S)/g,'$1').replace(/(\S) (?=[^\x21-\x7e])/g,'$1').trim(),
  // 商品名でよくある崩れ方：「バ」が「パバ」と2つに読まれる、「ブロッ」の「ブ」が7やノになる
  mend(t){
    for(const [a,b] of ['パバ','ピビ','プブ','ペベ','ポボ','ぱば','ぴび','ぷぶ','ぺべ','ぽぼ']) t=t.replaceAll(a+b,b).replaceAll(b+a,b);
    return t.replace(/[7ノ]ロッ/g,'ブロッ');
  },
  // 同じ店で前に入れた名前を使う。商品番号が同じ物、なければ読みがよく似た物。直してある名前を先に見る
  recall(items,regno,past){
    if(!regno) return 0; let n=0;
    const P=past.filter(r=>r.regno===regno).sort((a,b)=>b.date.localeCompare(a.date)).flatMap(r=>r.items).filter(x=>x.name), fixed=x=>x.raw&&x.raw!==x.name, L=[...P.filter(fixed),...P.filter(x=>!fixed(x))];
    const digits=s=>(s.normalize('NFKC').match(/\d+/g)||[]).join(), sim=(it,x)=>Math.max(Prices.sim(it.raw,x.raw||x.name),Prices.sim(it.raw,x.name));
    for(const it of items){ if(!it.raw) continue;
      let hit=it.code&&L.find(x=>x.code===it.code&&sim(it,x)>=.3), sure=!!hit;
      if(!hit){ let best=.75; for(const x of L) if(!(it.code&&x.code)&&(digits(it.raw)===digits(x.raw||x.name))){ const s=sim(it,x); if(s>best){ best=s; hit=x; } } }
      if(hit&&hit.name!==it.name){ it.name=hit.name; n++; if(!sure) it.check.push('name'); } }
    return n;
  },
  // 何回か読んだ数字を多数決にする。割れた時は alt に残して「見てね」の印をつける
  vote(o){
    const pt=new Map(); let n=0;
    const add=(raw,w)=>{ const t=raw.normalize('NFKC').replace(/\s/g,'').replace(/^(\D*\d{1,3}[,.]\d{3})\d$/,'$1'), m=t.match(/(-|▲|△)?[¥\\]?(-|▲|△)?((?:\d[\d,.]*)?\d)[^\d]*$/); if(!m) return;
      const d=m[3].replace(/[,.]/g,''); if(d.length>7||(d.length>1&&d[0]==='0')) return;
      if(o.n&&d.length<o.n-1) w*=.35; // 見えている文字より桁が少ない読みは弱くする
      const v=(m[1]||m[2]?-1:1)*+d; pt.set(v,(pt.get(v)||0)+w); n++; };
    if(/^\D{0,4}[\d,. /]+\D{0,3}$/.test(o.text.normalize('NFKC'))&&!/\//.test(o.text)) add(o.text,/[¥\\]/.test(o.text)?40:10);
    o.nums.forEach(([t,c])=>add(t,c<15?4:c+25));
    if(!pt.size) return null;
    const s=[...pt].sort((a,b)=>b[1]-a[1]), sum=s.reduce((a,b)=>a+b[1],0);
    return {v:s[0][0],alt:s.slice(1).filter(x=>x[1]>sum*.05).map(x=>x[0]),sure:s[0][1]/sum>.75&&n>2&&!(this.lost(s[0][0],o.n)&&!/[^\d,.¥\\]\s*$/.test(o.text)),n:o.n};
  },
  lost:(v,n)=>!!n&&String(Math.abs(v)).length<n-1,
  // 「外8%」「(分10%タイショ」「合計」など、商品ではない行。1文字読み違えても見分ける
  isTail:t=>/小計|合計|[外内]税|お預|お釣|釣り|現金|税計|クレジット/.test(t)||/^[^\d時]?計$/.test(t)||/^[(（]?[^\d]{0,2}(8|10)[%タ]/.test(t)&&!/引/.test(t)||/(8|10)%?(対象|タイシ|タイッ)/.test(t),
  isPrice(o){
    if(o.x1<.68||!o.nums.length) return false;
    // 1文字だけで「¥」もない物は、汚れや影
    if(o.n<2&&![o.text,...o.nums.map(x=>x[0])].some(t=>/[¥\\￥]/.test(t))) return false;
    const t=this.tidy(o.text).replace(/ /g,'');
    // 何回読んでも同じ3けた以上の数字で、文字の数とも合うなら値段
    const c=new Map(); o.nums.forEach(([s])=>{ const d=s.replace(/\D/g,''); if(d.length>2) c.set(d,(c.get(d)||0)+1); }); const best=[...c].sort((a,b)=>b[1]-a[1])[0]; if(best&&best[1]>2&&o.n>1&&o.n<=best[0].length+2) return true;
    // 右まで届いた商品名を値段と間違えない。かな・漢字が2つ以上あれば、数字だけの読みがはっきりしている時だけ値段
    if((t.match(/[\p{L}ー]/gu)||[]).length>1&&!o.nums.some(([s,c])=>c>=50&&/\d{2}/.test(s))) return false;
    return /[¥]/.test(t)||/^[^\d\-]{0,2}[-▲△]?[\d,.]+[^\d]{0,3}$/.test(t);
  },
  qty(t){
    let m=t.match(/(\d+) ?(?:コ|個|点|ケ|本|ヶ|袋|枚)? ?[xX*] ?単? ?[@¥]? ?(\d[\d,]*)/); if(m) return [+m[1],+m[2].replace(/,/g,'')];
    return null;
  },
  // 登録番号の最初の1けたは、残り12けたの計算で決まる。Tが読めなくても、これで本物か確かめる
  regOk(n){ let s=0; for(let i=1;i<=12;i++){ const p=+n[13-i]; s+=p*(i%2?1:2); } return +n[0]===9-s%9; },
  // 店の名前。商品より上にある、大きなロゴか「○○店」の行。自信がなければ空のまま
  CHAINS:[[/SEIYU|西友/i,'西友'],[/(7|セブン).{0,2}(ELEVEN|イレブン)/i,'セブン-イレブン'],[/Family ?Mart|ファミリーマート/i,'ファミリーマート'],[/LAWSON|ローソン/i,'ローソン'],[/MINI ?STOP|ミニストップ/i,'ミニストップ'],[/DAISO|ダイソー/i,'ダイソー'],[/Seria|セリア/i,'セリア'],[/マツモトキヨシ/,'マツモトキヨシ'],[/ウエルシア|welcia/i,'ウエルシア'],[/スギ薬局/,'スギ薬局'],[/サンドラッグ/,'サンドラッグ'],[/ヤオコー/,'ヤオコー'],[/マルエツ/,'マルエツ'],[/業務スーパー/,'業務スーパー'],[/まいばすけっと/,'まいばすけっと'],[/ロピア|LOPIA/i,'ロピア'],[/ドン.?キホーテ/,'ドン・キホーテ'],[/CAINZ|カインズ/i,'カインズ'],[/NITORI|ニトリ/i,'ニトリ']],
  shop(T){
    const end=Math.min(1e9,...T.filter(o=>/20\d\d ?[年\/.\-]|[¥￥] ?\d|T\d{9}|登.{0,3}号/.test(o.t)).map(o=>o.cy)), top=T.filter(o=>o.h&&o.cy<end-.3&&o.conf>=85&&o.x0<.8);
    for(const [re,name] of this.CHAINS) if(top.some(o=>re.test(o.t))) return name;
    const ok=top.map(o=>({...o,t:o.t.replace(/[ (（]*(TEL|電話)?[:： ]*0\d{1,4}[-ー(（]\d.*$/i,'').trim()})).filter(o=>(o.t.match(/\p{L}/gu)||[]).length>2&&o.t.length<26&&!/領収|レシート|ありがと|来店|いらっしゃ|[都道府県].*[市区町村]|〒|http|www|営業時間|電話|TEL/i.test(o.t));
    const big=ok.filter(o=>o.h>=1.9).sort((a,b)=>b.h-a.h)[0], s=big||ok.filter(o=>o.t.length>4&&/店$/.test(o.t))[0]; return s?s.t.replace(/([A-Z]{2,})([A-Z][a-z])/g,'$1 $2'):'';
  },
  parse(L,today=new Date()){
    const T=L.map(o=>({...o,t:this.tidy(o.text)})), all=T.map(o=>o.t).join('\n');
    const out={date:'',time:'',regno:'',items:[],subtotal:null,tax:null,taxMode:'',off:null,total:null,check:[],subAlt:[],totAlt:[],taxAlt:[]};
    // 読み直しも合わせて多数決。割れたら「見てね」の印を付ける
    const reads=[...Array(1+Math.max(2,...T.map(o=>o.more?.length||0))).keys()].map(i=>T.map(o=>i?o.more?.[i-1]?this.tidy(o.more[i-1]):'':o.t).join('\n')), pickBy=f=>{ const c=new Map(); reads.map(f).filter(Boolean).forEach(v=>c.set(v,(c.get(v)||0)+1)); const s=[...c].sort((a,b)=>b[1]-a[1]); return {v:s[0]?.[0]||'',n:s[0]?.[1]||0,split:s.length>1&&s[0][1]<=s[1][1]*2}; };
    const day=pickBy(t=>{ t=t.replace(/ /g,''); let m=t.match(/(20\d\d)[年\/.\-](\d{1,2})[月\/.\-](\d{1,2})/), wd=t.match(/日[(（]?([月火水木金土日])[)）]/)?.[1];
      // 年の頭の数字が欠けても、「○○年○月○日」の形なら下2けたで決める
      if(!m&&(m=t.match(/(\d\d)年(\d{1,2})月(\d{1,2})日/))) m=[m[0],'20'+m[1],m[2],m[3]];
      if(!m) return ''; const d=new Date(+m[1],m[2]-1,+m[3]);
      if(d.getMonth()!==m[2]-1||d.getDate()!==+m[3]||d-today>=864e5||wd&&'日月火水木金土'[d.getDay()]!==wd) return '';
      return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`; });
    out.date=day.v; if(day.split) out.check.push('date');
    const clock=two=>pickBy(t=>{ const m=two?t.match(/(?:^|[^\d])([01]\d|2[0-3]) ?[:：] ?([0-5]\d)(?!\d)/):t.match(/(?:^|[^\d])([01]?\d|2[0-3]) ?[:：] ?([0-5]\d)(?!\d)/)||t.replace(/ /g,'').match(/\d日(?:[(（].[)）])?([01]?\d|2[0-3])[.,・]([0-5]\d)(?!\d)/); return m?m[1].padStart(2,'0')+':'+m[2]:''; }), two=clock(true), one=clock(false);
    out.time=two.v||(one.n>1||reads.length<4?one.v:''); // 「10:01」の1が欠けて「1:01」になった読みより、2けたの読みを先に
    out.regno=pickBy(t=>{ t=t.replace(/ /g,''); const l=t.match(/(?:^|[^\d])[1I](\d{13})(?!\d)/); if(l&&this.regOk(l[1])) return 'T'+l[1]; // 「T」が1に見えた時
      let m=t.match(/T(\d{13})(?!\d)/); if(m&&this.regOk(m[1])) return 'T'+m[1]; for(const q of t.matchAll(/(?:号\D{0,3}\d?|[T「『Γ丁])(\d{13})(?!\d)/g)) if(this.regOk(q[1])) return 'T'+q[1]; return m?'T'+m[1]:''; }).v;
    // 検算が合わない番号は、どの読みでも同じ数字だった時だけ使う（違う店の名前が入らないように）
    if(out.regno&&!this.regOk(out.regno.slice(1))){ const d=new Set(L.flatMap(o=>[o.text,...(o.reads||[]).map(r=>r.text),...(o.more||[]).map(r=>r.text||'')]).flatMap(t=>(t||'').replace(/ /g,'').match(/\d{13}(?!\d)/g)||[]).filter(n=>{ let k=0; for(let i=0;i<13;i++) k+=n[i]===out.regno[i+1]; return k>8; })); if(d.size>1) out.regno=''; }
    out.store=this.shop(T);
    const P=[],N=[]; for(const o of T){ const v=this.isPrice(o)&&this.vote(o); v?P.push({...o,...v}):N.push(o); }
    // 同じ行に値段が2つある時は、右の方が払った金額。「(元 ¥1,290)」のような左の数字は説明
    for(const p of [...P]) if(/[)）]$/.test(p.t)&&P.some(q=>q.x0>p.x1&&Math.abs(q.cy-p.cy)<.6)){ P.splice(P.indexOf(p),1); N.push(p); }
    // 左の文字を行にまとめる
    const rows=[]; for(const o of N){ if(!o.t||o.conf<15&&o.t.length<2&&o.x0>.85) continue; const r=rows.find(r=>Math.abs(r.cy-o.cy)<.6&&(o.x0>=r.x1-.02||o.x1<=r.x0+.02)); if(r){ r.p.push(o); r.x0=Math.min(r.x0,o.x0); r.x1=Math.max(r.x1,o.x1); } else rows.push({cy:o.cy,x0:o.x0,x1:o.x1,p:[o]}); }
    for(const r of rows){ r.t=this.tidy(r.p.sort((a,b)=>a.x0-b.x0).map(o=>o.t).join(' ')); if(/^(担当|責任?者?N|店 ?[:：]|レジ ?[:：N\d]|電話|TEL|取引)/i.test(r.t)) r.used=true; }
    const legend=/軽減|軽滅|[減滅]税率/.test(all), isOff=/割引|値引|引き|クーポン/, down=/^.?[値偵植直]下|^.{0,2}下[(（].{0,2}[¥\d]/;
    let tail=false, tailP=[], parts=[], taxSum=null, kind='';
    const near=(p,lo,hi)=>rows.filter(r=>!r.used&&r.cy-p.cy>=lo&&r.cy-p.cy<=hi).sort((a,b)=>Math.abs(a.cy-p.cy)-Math.abs(b.cy-p.cy))[0];
    // 左の文字が読めなくても、「A ＋ その5〜11%（税）＝ 合計」と並んでいれば、Aから下は小計・税・合計
    const vs=p=>[p.v,...p.alt]; let cutAt=null;
    find: for(let i=1;i<P.length;i++) for(let j=i+1;j<Math.min(P.length,i+5);j++) for(let k=j+1;k<Math.min(P.length,j+3);k++) for(const a of vs(P[i])) for(const b of vs(P[j])) if(a>=100&&b/a>.05&&b/a<.11&&vs(P[k]).includes(a+b)&&P.slice(0,i).every(q=>q.v<=a)){ cutAt={p:P[i],a,b,g:a+b}; break find; }
    for(const p of P){
      let r=near(p,-.62,.62);
      let sub=false;
      if(!tail&&cutAt?.p===p&&(!r||!this.isTail(r.t.replace(/ /g,'')))){ tail=sub=true; }
      if(!tail){
        const rt=r?r.t.replace(/ /g,''):'', sofar=out.items.reduce((a,i)=>a+i.amount-(i.off||0),0);
        if(r&&this.isTail(rt)){ tail=true; sub=/^[^\d合]?計$/.test(rt); }
        // 名前が読めなくても、そこまでの商品の合計とぴったり同じなら小計
        else if(out.items.length>2&&rt.length<5&&p.v===sofar){ tail=sub=true; }
      }
      if(!tail){
        if(!r) r=near(p,-1.75,-.6);
        const last=out.items.at(-1);
        if(!r&&!/¥/.test(p.t)&&p.v>=0) continue;
        if(r) r.used=true;
        let t=r?r.t:'';
        // 「値下(元 ¥1,290) ¥500」は、上の行の商品の値下げ後の金額
        if(down.test(t.replace(/ /g,''))&&p.v>=0){ const up=rows.filter(x=>!x.used&&x.cy<r.cy-.6&&x.cy>r.cy-1.9).sort((a,b)=>b.cy-a.cy)[0]; if(up){ up.used=true; t=up.t; } else t=''; }
        if(p.v<0||isOff.test(t)){ if(last){ last.off=(last.off||0)+Math.abs(p.v); if(!p.sure) last.check.push('off'); } else { out.off=Math.abs(p.v); out.check.push('off'); } continue; }
        const it={name:t,unit:null,qty:null,off:null,amount:p.v,tax:'',check:[],alt:p.alt,n:p.n};
        const q=this.qty(t);
        if(q&&q[0]*q[1]===p.v||q&&/^\W*\d+ ?(コ|個|点|ケ)? ?[xX*]/.test(t)){
          const up=rows.filter(x=>!x.used&&x.cy<r.cy-.6&&x.cy>r.cy-2.8).sort((a,b)=>b.cy-a.cy)[0];
          it.qty=q[0]; it.unit=q[1]; if(q[0]*q[1]!==p.v) it.check.push('unit','qty','amount');
          if(up){ up.used=true; it.name=up.t; } else it.name='';
        }
        // 「2個 x 98」だけの行が、前か後ろにある書き方
        if(it.qty===null&&r){ const x=rows.find(x=>{ const q=!x.used&&Math.abs(x.cy-r.cy)<2.8&&this.qty(x.t); return q&&q[0]*q[1]===p.v; }); if(x){ x.used=true; [it.qty,it.unit]=this.qty(x.t); } }
        const code=it.name.match(/^(\d{4,8})(?=\D)/)?.[1]||'', mark=/^\d{4,} ?[*※%]|[*※]|^軽| 軽$|^[xX]\d\d/.test(it.name)||/[※*軽]/.test(p.t);
        if(legend&&!mark&&/^\d{4,8} ?[ネホ米水末キオ本]/.test(it.name)) it.star=true; // 「*」がカナに化けたかもしれない
        it.name=it.name.replace(/^[0-9A-Z]{5,8} ?(?=[*※])/,'').replace(/^\d{4,}(?=\D) ?/,'').replace(/^[*※%xX ]+|[*※ ]+$/g,'').trim();
        if(legend||mark) it.tax=mark?'8':legend?'10':'';
        it.name=this.mend(it.name); if(code) it.code=code; it.raw=it.name;
        if(!p.sure) it.check.push('amount');
        out.items.push(it); continue;
      }
      tailP.push(p); if(!r&&!sub) continue; if(r) r.used=true;
      let t=(r?r.t:'').replace(/ /g,'');
      // 「消費税額」の見出しの下に「8% 5点 ¥362」と書く形は、見出しとつなげて読む
      if(r&&(/^\D?(8|10)[%％]/.test(t)||/^\D?(8|10).?(\d+点)?$/.test(t))){ const hd=rows.filter(x=>x!==r&&x.cy<r.cy-.6&&x.cy>r.cy-4&&/対象|税/.test(x.t)&&!P.some(q=>Math.abs(q.cy-x.cy)<.6)).sort((a,b)=>b.cy-a.cy)[0]; if(hd){ hd.used=true; t=hd.t.replace(/ /g,'')+t; } }
      const note=x=>{ if(!p.sure) out.check.push(x); };
      if(/外/.test(t)) kind||='ex'; if(/内/.test(t)&&/税|%/.test(t)) kind||='in';
      if(sub||/小計/.test(t)){ if(out.subtotal===null){ out.subtotal=p.v; out.subAlt=p.alt; } }
      else if(/税合計|税計|税額計|消費税/.test(t)&&!/対象|%/.test(t)){ if(taxSum===null){ taxSum=p.v; out.taxAlt=p.alt; note('tax'); } }
      else if(/合計|^[合台]言/.test(t)&&!/税|点/.test(t)&&!(out.subtotal!==null&&p.v<out.subtotal-(out.off||0))){ if(out.total===null){ out.total=p.v; out.totAlt=p.alt; note('total'); } }
      else if(/(^|\D)(8|10)%/.test(t)){ if(!/対象|タイ|^\(|\)$/.test(t)&&!/\)$/.test(p.t)) parts.push(p); }
      else if(isOff.test(t)&&out.total===null){ out.off=(out.off||0)+Math.abs(p.v); note('off'); }
    }
    if(taxSum!==null) out.tax=taxSum; else if(parts.length){ out.tax=parts.reduce((a,p)=>a+p.v,0); if(parts.length===1) out.taxAlt=parts[0].alt; if(parts.some(p=>!p.sure)) out.check.push('tax'); }
    if(cutAt&&(out.subtotal===null||out.subtotal===cutAt.a||cutAt.p.alt.includes(out.subtotal))&&(out.tax===null||out.total===null)){ out.subtotal=cutAt.a; if(out.tax===null) out.tax=cutAt.b; if(out.total===null) out.total=cutAt.g; }
    const weak=[]; // 多数決で負けた読みを使った所。計算が合っても「見てね」を残す
    // 商品の合計とぴったり同じ読みがあれば、それが小計
    const got=out.items.reduce((a,i)=>a+i.amount-(i.off||0),0); if(out.subtotal!==null&&out.subtotal!==got&&out.items.length>1&&out.subAlt.includes(got)) out.subtotal=got;
    // 商品の合計＋税＝合計がぴったりなら、小計の読み違い
    if(out.subtotal!==null&&out.subtotal!==got&&out.items.length>1&&out.tax!==null&&out.total!==null&&!out.off&&out.subtotal+out.tax!==out.total){ const t=[out.tax,...(out.taxAlt||[])].find(v=>got+v===out.total); if(t!==undefined){ out.subtotal=got; out.tax=t; } }
    // 下の方で読めた数字の中に「小計＋税＝合計」がぴったりの組が1つだけあれば、それを使う
    if(!out.off&&!(out.subtotal!==null&&out.tax!==null&&out.total===out.subtotal+out.tax)){ const V=[...new Set(tailP.flatMap(p=>[p.v,...p.alt]))], most=Math.max(0,...out.items.map(i=>i.amount)), T=[];
      for(const a of V) for(const b of V) if(a>=most&&b>a*.05&&b<a*.11&&V.includes(a+b)) T.push([a,b]); if(T.length===1){ [out.subtotal,out.tax]=T[0]; out.total=out.subtotal+out.tax; out.taxMode='ex'; out.check=out.check.filter(c=>c!=='tax'&&c!=='total'); } }
    // 商品の合計に、下の方で読めた税を足すと、同じく下で読めた合計になるなら、それで決まり
    if(out.items.length>1&&!out.off&&!(out.subtotal!==null&&out.tax!==null&&out.total===out.subtotal+out.tax)){ const seen=new Set(tailP.flatMap(p=>[p.v,...p.alt]).concat([out.tax,out.total].filter(v=>v!==null)));
      const g=[...seen].find(v=>v-got>got*.05&&v-got<got*.11&&seen.has(v-got)); if(g!==undefined){ out.subtotal=got; out.tax=g-got; out.total=g; } }
    // 読みが割れた小計・合計は、小計＋税＝合計になる方を選ぶ
    if(out.subtotal!==null&&out.tax!==null&&out.total!==null&&out.subtotal!==out.total){ const f=out.off||0, hit=[]; for(const a of [out.subtotal,...out.subAlt]) for(const b of [out.total,...out.totAlt]) if(a-f+out.tax===b) hit.push([a,b]); if(hit.length===1){ if(hit[0][1]!==out.total) weak.push('total','tax'); [out.subtotal,out.total]=hit[0]; } }
    // 税の読みが割れて合わない時は、合計とぴったり合う読みを使う
    if(out.subtotal!==null&&out.tax!==null&&out.taxAlt?.length){ const b=out.subtotal-(out.off||0), can=v=>out.total!==null?b+v===out.total:tailP.some(p=>p.v===b+v); if(!can(out.tax)){ const h=out.taxAlt.filter(can); if(h.length===1){ out.tax=h[0]; if(out.total!==null) out.check=out.check.filter(c=>c!=='tax'); } } }
    // 「合計」の文字が読めなくても、小計＋税と同じ金額が下にあれば合計
    if(out.total===null&&out.subtotal!==null&&out.tax!==null){ const v=out.subtotal-(out.off||0)+out.tax; const q=tailP.find(p=>p.v===v)||tailP.find(p=>p.alt.includes(v)); if(q){ out.total=v; if(q.v!==v) weak.push('total','tax'); } }
    // 小計・税・合計のつじつまで、税が外か内かを決める
    const {subtotal:s,tax:x,total:g,off:f}=out;
    if(s!==null&&g!==null&&x!==null&&s-(f||0)+x===g) out.taxMode='ex'; else if(s!==null&&s-(f||0)===g) out.taxMode='in'; else out.taxMode=kind;
    if(out.taxMode==='ex'&&s-(f||0)+x===g) out.check=out.check.filter(c=>c!=='tax'&&c!=='total');
    out.check=[...new Set([...out.check,...weak])];
    // 商品を足して小計になる読み方が1通りだけなら、それに決める
    const net=out.items.reduce((a,i)=>a+i.amount-(i.off||0),0), goal=s??(out.taxMode==='in'?g:null);
    if(goal!==null&&out.items.length){
      if(net===goal) out.items.forEach(i=>i.check=i.check.filter(c=>c!=='amount'));
      else { const hits=[], go=(i,sum,pick)=>{ if(hits.length>1) return; if(i===out.items.length){ if(sum===goal) hits.push(pick); return; }
          const it=out.items[i]; for(const v of [it.amount,...it.alt.filter(v=>v>0).slice(0,2)]) go(i+1,sum+v-(it.off||0),[...pick,v]); };
        if(out.items.filter(i=>i.alt.length).length<=9) go(0,0,[]);
        if(hits.length===1) out.items.forEach((i,k)=>{ i.amount=hits[0][k]; i.check=i.check.filter(c=>c!=='amount'); }); }
      // 先頭の桁が欠けた金額は、小計と合う直し方が1通りの時だけ直し、「見てね」の印を残す
      const gap=goal-out.items.reduce((a,i)=>a+i.amount-(i.off||0),0), C=[];
      if(gap>0){ out.items.forEach((i,k)=>{ if(this.lost(i.amount,i.n)){ const u=10**String(i.amount).length; for(let d=1;d<10;d++) C.push([k,d*u]); } });
        const fix=[...C.filter(a=>a[1]===gap).map(a=>[a]),...C.flatMap((a,x)=>C.slice(x+1).filter(b=>b[0]!==a[0]&&a[1]+b[1]===gap).map(b=>[a,b]))];
        if(fix.length===1) for(const [k,d] of fix[0]){ const i=out.items[k]; i.amount+=d; if(!i.check.includes('amount')) i.check.push('amount'); } }
    }
    // 税の行が8%しかないレシートは、全部8%
    const rate=rows.filter(r=>r.cy>(tailP[0]?.cy??1e9)-1).map(r=>r.t.replace(/ /g,'')).filter(t=>/[外内分税(（]|^\D?(8|10)%/.test(t));
    if(legend&&rate.some(t=>/(^|\D)8%/.test(t))&&!rate.some(t=>/10%/.test(t))) out.items.forEach(i=>i.tax='8');
    // 軽減税率の印が1つも読めず、10%で計算しても税額と合わない時は、税率を決めつけない
    if(legend&&out.items.length&&out.items.every(i=>i.tax==='10')){ const b=out.items.reduce((a,i)=>a+i.amount-(i.off||0),0)-(out.off||0), t=out.taxMode==='in'?b*10/110:b*.1; if(out.tax===null||Math.abs(t-out.tax)>1) out.items.forEach(i=>i.tax=''); }
    // 「*」が「ネ」などに化けて10%になった物は、8%にすると税額がぴったり合う時だけ直す
    const star=out.items.filter(i=>i.star&&i.tax==='10');
    if(star.length&&out.tax!==null&&out.taxMode==='ex'){ const fits=()=>{ const b=k=>out.items.filter(i=>i.tax===k).reduce((a,i)=>a+i.amount-(i.off||0),0), e=b('8')*8, t=b('10')*10; return [Math.floor,Math.round,Math.ceil].some(f=>f(e/100)+f(t/100)===out.tax); };
      if(!fits()){ star.forEach(i=>i.tax='8'); if(fits()) star.forEach(i=>i.raw=i.name=i.name.slice(1).trim()); else star.forEach(i=>i.tax='10'); } }
    // ほとんどの商品名の前に付く2けたの番号は、売り場の番号なので外す
    const dept=/^[^\d\p{L}]{0,2}\d[\dOQ]{1,2} ?(?=[^\d%.,])/u; if(out.items.length>1&&out.items.filter(i=>dept.test(i.name)).length>out.items.length*.6) out.items.forEach(i=>{ i.name=i.name.replace(dept,'').trim(); i.raw=i.name; });
    out.items.forEach(i=>{ if(/^\d+$/.test(i.name)) i.name=i.raw=''; delete i.alt; delete i.n; delete i.star; }); delete out.subAlt; delete out.totAlt; delete out.taxAlt;
    return out;
  },
  // 長いレシートの2枚目を足す。重なって写った商品は1回だけにする
  join(a,b){
    const same=(x,y)=>{ if(x.amount!==y.amount) return 0; const g=s=>new Set([...s].map((c,i)=>s.slice(i,i+2))), p=g(x.name),q=g(y.name); let n=0; p.forEach(c=>q.has(c)&&n++); return p.size+q.size?2*n/(p.size+q.size):0; };
    let k=Math.min(a.length,b.length); for(;k>0;k--){ let ok=0; for(let i=0;i<k;i++){ const v=same(a[a.length-k+i],b[i]); if(a[a.length-k+i].amount!==b[i].amount){ ok=-1; break; } ok+=v; } if(ok/k>.45) break; }
    return {items:[...a,...b.slice(k)],over:k};
  },
};
