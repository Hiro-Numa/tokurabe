// 読めた文字のかたまりから、日付・商品・税・合計を組み立てる（画面には触らない）
const Receipt={
  tidy:t=>t.normalize('NFKC').replace(/[￥\\]/g,'¥').replace(/[✕✖×]/g,'x').replace(/ +/g,' ').replace(/([^\x21-\x7e]) (?=\S)/g,'$1').replace(/(\S) (?=[^\x21-\x7e])/g,'$1').trim(),
  // 何回か読んだ数字を多数決にする。割れた時は alt に残して「見てね」の印をつける
  vote(o){
    const pt=new Map(); let n=0;
    const add=(raw,w)=>{ const t=raw.normalize('NFKC').replace(/\s/g,''), m=t.match(/(-|▲|△)?[¥\\]?(-|▲|△)?((?:\d[\d,.]*)?\d)[^\d]*$/); if(!m) return;
      const d=m[3].replace(/[,.]/g,''); if(d.length>7||(d.length>1&&d[0]==='0')) return;
      const v=(m[1]||m[2]?-1:1)*+d; pt.set(v,(pt.get(v)||0)+w); n++; };
    if(/^\D{0,4}[\d,. /]+\D{0,3}$/.test(o.text.normalize('NFKC'))&&!/\//.test(o.text)) add(o.text,/[¥\\]/.test(o.text)?40:10);
    o.nums.forEach(([t,c])=>add(t,c<15?4:c+25));
    if(!pt.size) return null;
    const s=[...pt].sort((a,b)=>b[1]-a[1]), sum=s.reduce((a,b)=>a+b[1],0);
    return {v:s[0][0],alt:s.slice(1).filter(x=>x[1]>sum*.08).map(x=>x[0]),sure:s[0][1]/sum>.75&&n>2};
  },
  isPrice(o){
    if(o.x1<.68||!o.nums.length) return false;
    const t=this.tidy(o.text).replace(/ /g,'');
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
    if(m){ const d=new Date(+m[1],m[2]-1,+m[3]); if(d.getMonth()===m[2]-1&&d.getDate()===+m[3]&&d-today<864e5) out.date=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`; }
    m=all.match(/(?:^|[^\d])([01]?\d|2[0-3]) ?[:：] ?([0-5]\d)(?!\d)/); if(m) out.time=m[1].padStart(2,'0')+':'+m[2];
    m=all.replace(/ /g,'').match(/T(\d{13})(?!\d)/); if(m) out.regno='T'+m[1];

    const P=[],N=[]; for(const o of T){ const v=this.isPrice(o)&&this.vote(o); v?P.push({...o,...v}):N.push(o); }
    // 左の文字を行にまとめる
    const rows=[]; for(const o of N){ if(!o.t) continue; const r=rows.find(r=>Math.abs(r.cy-o.cy)<.6&&(o.x0>=r.x1-.02||o.x1<=r.x0+.02)); if(r){ r.p.push(o); r.x0=Math.min(r.x0,o.x0); r.x1=Math.max(r.x1,o.x1); } else rows.push({cy:o.cy,x0:o.x0,x1:o.x1,p:[o]}); }
    for(const r of rows) r.t=this.tidy(r.p.sort((a,b)=>a.x0-b.x0).map(o=>o.t).join(' '));
    const legend=/軽減|軽滅/.test(all), END=/小計|合計|[外内]税|お預|お釣|釣り|現金|税計|クレジット/, isOff=/割引|値引|引き|クーポン/;
    let tail=false, parts=[], taxSum=null, kind='';
    const near=(p,lo,hi)=>rows.filter(r=>!r.used&&r.cy-p.cy>=lo&&r.cy-p.cy<=hi).sort((a,b)=>Math.abs(a.cy-p.cy)-Math.abs(b.cy-p.cy))[0];
    for(const p of P){
      let r=near(p,-.62,.62);
      if(r&&END.test(r.t.replace(/ /g,''))) tail=true;
      if(!tail){
        if(!r) r=near(p,-1.75,-.6);
        const last=out.items.at(-1);
        if(!r&&!/¥/.test(p.t)&&p.v>=0) continue;
        if(r) r.used=true;
        const t=r?r.t:'';
        if(p.v<0||isOff.test(t)){ if(last){ last.off=(last.off||0)+Math.abs(p.v); if(!p.sure) last.check.push('off'); } else { out.off=Math.abs(p.v); out.check.push('off'); } continue; }
        const it={name:t,unit:null,qty:null,off:null,amount:p.v,tax:'',check:[],alt:p.alt};
        const q=this.qty(t);
        if(q&&q[0]*q[1]===p.v||q&&/^\W*\d+ ?(コ|個|点|ケ)? ?[xX*]/.test(t)){
          const up=rows.filter(x=>!x.used&&x.cy<r.cy-.6&&x.cy>r.cy-2.8).sort((a,b)=>b.cy-a.cy)[0];
          it.qty=q[0]; it.unit=q[1]; if(q[0]*q[1]!==p.v) it.check.push('unit','qty','amount');
          if(up){ up.used=true; it.name=up.t; } else it.name='';
        }
        // 「2個 x 98」だけの行が、前か後ろにある書き方
        if(it.qty===null&&r){ const x=rows.find(x=>{ const q=!x.used&&Math.abs(x.cy-r.cy)<2.8&&this.qty(x.t); return q&&q[0]*q[1]===p.v; }); if(x){ x.used=true; [it.qty,it.unit]=this.qty(x.t); } }
        const mark=/^\d{4,} ?[*※]|[*※]|^軽| 軽$/.test(it.name)||/[※*軽]/.test(p.t);
        it.name=it.name.replace(/^[0-9A-Z]{5,8} ?(?=[*※])/,'').replace(/^\d{4,}(?=\D) ?/,'').replace(/^[*※%xX ]+|[*※ ]+$/g,'').trim();
        if(legend||mark) it.tax=mark?'8':legend?'10':'';
        if(!p.sure) it.check.push('amount');
        out.items.push(it); continue;
      }
      if(!r) continue; r.used=true;
      const t=r.t.replace(/ /g,''), note=x=>{ if(!p.sure) out.check.push(x); };
      if(/外/.test(t)) kind||='ex'; if(/内/.test(t)&&/税|%/.test(t)) kind||='in';
      if(/小計/.test(t)){ if(out.subtotal===null){ out.subtotal=p.v; out.subAlt=p.alt; } }
      else if(/税合計|税計|税額計|消費税/.test(t)&&!/対象|%/.test(t)){ if(taxSum===null){ taxSum=p.v; note('tax'); } }
      else if(/合計/.test(t)&&!/税|点/.test(t)){ if(out.total===null){ out.total=p.v; out.totAlt=p.alt; note('total'); } }
      else if(/(^|\D)(8|10)%/.test(t)){ if(!/対象|タイ|^\(|\)$/.test(t)&&!/\)$/.test(p.t)) parts.push(p); }
      else if(isOff.test(t)&&out.total===null){ out.off=(out.off||0)+Math.abs(p.v); note('off'); }
    }
    if(taxSum!==null) out.tax=taxSum; else if(parts.length){ out.tax=parts.reduce((a,p)=>a+p.v,0); if(parts.some(p=>!p.sure)) out.check.push('tax'); }
    // 小計・税・合計のつじつまで、税が外か内かを決める
    const {subtotal:s,tax:x,total:g,off:f}=out;
    if(s!==null&&g!==null&&x!==null&&s-(f||0)+x===g) out.taxMode='ex'; else if(s!==null&&s-(f||0)===g) out.taxMode='in'; else out.taxMode=kind;
    if(out.taxMode==='ex'&&s-(f||0)+x===g) out.check=out.check.filter(c=>c!=='tax'&&c!=='total');
    // 商品を足して小計になる読み方が1通りだけなら、それに決める
    const net=out.items.reduce((a,i)=>a+i.amount-(i.off||0),0), goal=s??(out.taxMode==='in'?g:null);
    if(goal!==null&&out.items.length){
      if(net===goal) out.items.forEach(i=>i.check=i.check.filter(c=>c!=='amount'));
      else { const hits=[], go=(i,sum,pick)=>{ if(hits.length>1) return; if(i===out.items.length){ if(sum===goal) hits.push(pick); return; }
          const it=out.items[i]; for(const v of [it.amount,...it.alt.filter(v=>v>0).slice(0,2)]) go(i+1,sum+v-(it.off||0),[...pick,v]); };
        if(out.items.filter(i=>i.alt.length).length<=9) go(0,0,[]);
        if(hits.length===1) out.items.forEach((i,k)=>{ i.amount=hits[0][k]; i.check=i.check.filter(c=>c!=='amount'); }); }
    }
    out.items.forEach(i=>delete i.alt); delete out.subAlt; delete out.totAlt;
    return out;
  },
  // 長いレシートの2枚目を足す。重なって写った商品は1回だけにする
  join(a,b){
    const same=(x,y)=>{ if(x.amount!==y.amount) return 0; const g=s=>new Set([...s].map((c,i)=>s.slice(i,i+2))), p=g(x.name),q=g(y.name); let n=0; p.forEach(c=>q.has(c)&&n++); return p.size+q.size?2*n/(p.size+q.size):0; };
    let k=Math.min(a.length,b.length); for(;k>0;k--){ let ok=0; for(let i=0;i<k;i++){ const v=same(a[a.length-k+i],b[i]); if(a[a.length-k+i].amount!==b[i].amount){ ok=-1; break; } ok+=v; } if(ok/k>.45) break; }
    return {items:[...a,...b.slice(k)],over:k};
  },
};
