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
    const add=(raw,w)=>{ const t=raw.normalize('NFKC').replace(/\s/g,''), m=t.match(/(-|▲|△)?[¥\\]?(-|▲|△)?((?:\d[\d,.]*)?\d)[^\d]*$/); if(!m) return;
      const d=m[3].replace(/[,.]/g,''); if(d.length>7||(d.length>1&&d[0]==='0')) return;
      if(o.n&&d.length<o.n-1) w*=.35; // 見えている文字より桁が少ない読みは弱くする
      const v=(m[1]||m[2]?-1:1)*+d; pt.set(v,(pt.get(v)||0)+w); n++; };
    if(/^\D{0,4}[\d,. /]+\D{0,3}$/.test(o.text.normalize('NFKC'))&&!/\//.test(o.text)) add(o.text,/[¥\\]/.test(o.text)?40:10);
    o.nums.forEach(([t,c])=>add(t,c<15?4:c+25));
    if(!pt.size) return null;
    const s=[...pt].sort((a,b)=>b[1]-a[1]), sum=s.reduce((a,b)=>a+b[1],0);
    return {v:s[0][0],alt:s.slice(1).filter(x=>x[1]>sum*.08).map(x=>x[0]),sure:s[0][1]/sum>.75&&n>2&&!(this.lost(s[0][0],o.n)&&!/[^\d,.¥\\]\s*$/.test(o.text)),n:o.n};
  },
  lost:(v,n)=>!!n&&String(Math.abs(v)).length<n-1,
  // 「外8%」「(分10%タイショ」「合計」など、商品ではない行。1文字読み違えても見分ける
  isTail:t=>/小計|合計|[外内]税|お預|お釣|釣り|現金|税計|クレジット/.test(t)||/^[^\d時]?計$/.test(t)||/^[(（]?[^\d]{0,2}(8|10)[%タ]/.test(t)&&!/引/.test(t)||/(8|10)%?(対象|タイシ|タイッ)/.test(t),
  isPrice(o){
    if(o.x1<.68||!o.nums.length) return false;
    const t=this.tidy(o.text).replace(/ /g,'');
    // 右まで届いた商品名を値段と間違えない。かな・漢字が2つ以上あれば、数字だけの読みがはっきりしている時だけ値段
    if((t.match(/[\p{L}ー]/gu)||[]).length>1&&!o.nums.some(([s,c])=>c>=50&&/\d{2}/.test(s))) return false;
    return /[¥]/.test(t)||/^[^\d\-]{0,2}[-▲△]?[\d,.]+[^\d]{0,3}$/.test(t);
  },
  qty(t){
    let m=t.match(/(\d+) ?(?:コ|個|点|ケ|本|ヶ|袋|枚)? ?[xX*] ?単? ?[@¥]? ?(\d[\d,]*)/); if(m) return [+m[1],+m[2].replace(/,/g,'')];
    return null;
  },
  parse(L,today=new Date()){
    const T=L.map(o=>({...o,t:this.tidy(o.text)})), all=T.map(o=>o.t).join('\n');
    const out={date:'',time:'',regno:'',items:[],subtotal:null,tax:null,taxMode:'',off:null,total:null,check:[]};
    let m=all.replace(/ /g,'').match(/(20\d\d)[年\/.\-](\d{1,2})[月\/.\-](\d{1,2})/);
    // 年の頭の数字が欠けても、「○○年○月○日」の形なら下2けたで決める
    if(!m&&(m=all.replace(/ /g,'').match(/(\d\d)年(\d{1,2})月(\d{1,2})日/))) m=[m[0],'20'+m[1],m[2],m[3]];
    if(m){ const d=new Date(+m[1],m[2]-1,+m[3]); if(d.getMonth()===m[2]-1&&d.getDate()===+m[3]&&d-today<864e5) out.date=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`; }
    m=all.match(/(?:^|[^\d])([01]?\d|2[0-3]) ?[:：] ?([0-5]\d)(?!\d)/); if(m) out.time=m[1].padStart(2,'0')+':'+m[2];
    m=all.replace(/ /g,'').match(/T(\d{13})(?!\d)/); if(m) out.regno='T'+m[1];

    const P=[],N=[]; for(const o of T){ const v=this.isPrice(o)&&this.vote(o); v?P.push({...o,...v}):N.push(o); }
    // 左の文字を行にまとめる
    const rows=[]; for(const o of N){ if(!o.t) continue; const r=rows.find(r=>Math.abs(r.cy-o.cy)<.6&&(o.x0>=r.x1-.02||o.x1<=r.x0+.02)); if(r){ r.p.push(o); r.x0=Math.min(r.x0,o.x0); r.x1=Math.max(r.x1,o.x1); } else rows.push({cy:o.cy,x0:o.x0,x1:o.x1,p:[o]}); }
    for(const r of rows) r.t=this.tidy(r.p.sort((a,b)=>a.x0-b.x0).map(o=>o.t).join(' '));
    const legend=/軽減|軽滅/.test(all), isOff=/割引|値引|引き|クーポン/;
    let tail=false, tailP=[], parts=[], taxSum=null, kind='';
    const near=(p,lo,hi)=>rows.filter(r=>!r.used&&r.cy-p.cy>=lo&&r.cy-p.cy<=hi).sort((a,b)=>Math.abs(a.cy-p.cy)-Math.abs(b.cy-p.cy))[0];
    for(const p of P){
      let r=near(p,-.62,.62);
      let sub=false;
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
        const t=r?r.t:'';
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
        const code=it.name.match(/^(\d{4,8})(?=\D)/)?.[1]||'', mark=/^\d{4,} ?[*※%]|[*※]|^軽| 軽$/.test(it.name)||/[※*軽]/.test(p.t);
        it.name=it.name.replace(/^[0-9A-Z]{5,8} ?(?=[*※])/,'').replace(/^\d{4,}(?=\D) ?/,'').replace(/^[*※%xX ]+|[*※ ]+$/g,'').trim();
        if(legend||mark) it.tax=mark?'8':legend?'10':'';
        it.name=this.mend(it.name); if(code) it.code=code; it.raw=it.name;
        if(!p.sure) it.check.push('amount');
        out.items.push(it); continue;
      }
      tailP.push(p); if(!r&&!sub) continue; if(r) r.used=true;
      const t=(r?r.t:'').replace(/ /g,''), note=x=>{ if(!p.sure) out.check.push(x); };
      if(/外/.test(t)) kind||='ex'; if(/内/.test(t)&&/税|%/.test(t)) kind||='in';
      if(sub||/小計/.test(t)){ if(out.subtotal===null){ out.subtotal=p.v; out.subAlt=p.alt; } }
      else if(/税合計|税計|税額計|消費税/.test(t)&&!/対象|%/.test(t)){ if(taxSum===null){ taxSum=p.v; note('tax'); } }
      else if(/合計/.test(t)&&!/税|点/.test(t)&&!(out.subtotal!==null&&p.v<out.subtotal-(out.off||0))){ if(out.total===null){ out.total=p.v; out.totAlt=p.alt; note('total'); } }
      else if(/(^|\D)(8|10)%/.test(t)){ if(!/対象|タイ|^\(|\)$/.test(t)&&!/\)$/.test(p.t)) parts.push(p); }
      else if(isOff.test(t)&&out.total===null){ out.off=(out.off||0)+Math.abs(p.v); note('off'); }
    }
    if(taxSum!==null) out.tax=taxSum; else if(parts.length){ out.tax=parts.reduce((a,p)=>a+p.v,0); if(parts.some(p=>!p.sure)) out.check.push('tax'); }
    const weak=[]; // 多数決で負けた読みを使った所。計算が合っても「見てね」を残す
    // 読みが割れた小計・合計は、小計＋税＝合計になる方を選ぶ
    if(out.subtotal!==null&&out.tax!==null&&out.total!==null&&out.subtotal!==out.total){ const f=out.off||0, hit=[]; for(const a of [out.subtotal,...out.subAlt]) for(const b of [out.total,...out.totAlt]) if(a-f+out.tax===b) hit.push([a,b]); if(hit.length===1){ if(hit[0][1]!==out.total) weak.push('total','tax'); [out.subtotal,out.total]=hit[0]; } }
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
    const rate=rows.filter(r=>r.cy>(tailP[0]?.cy??1e9)-1).map(r=>r.t.replace(/ /g,'')).filter(t=>/[外内分税(（]/.test(t));
    if(legend&&rate.some(t=>/(^|\D)8%/.test(t))&&!rate.some(t=>/10%/.test(t))) out.items.forEach(i=>i.tax='8');
    out.items.forEach(i=>{ delete i.alt; delete i.n; }); delete out.subAlt; delete out.totAlt;
    return out;
  },
  // 長いレシートの2枚目を足す。重なって写った商品は1回だけにする
  join(a,b){
    const same=(x,y)=>{ if(x.amount!==y.amount) return 0; const g=s=>new Set([...s].map((c,i)=>s.slice(i,i+2))), p=g(x.name),q=g(y.name); let n=0; p.forEach(c=>q.has(c)&&n++); return p.size+q.size?2*n/(p.size+q.size):0; };
    let k=Math.min(a.length,b.length); for(;k>0;k--){ let ok=0; for(let i=0;i<k;i++){ const v=same(a[a.length-k+i],b[i]); if(a[a.length-k+i].amount!==b[i].amount){ ok=-1; break; } ok+=v; } if(ok/k>.45) break; }
    return {items:[...a,...b.slice(k)],over:k};
  },
};
