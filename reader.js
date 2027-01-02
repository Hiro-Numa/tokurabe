// 裏側の読み取り（paddle.js）とのやり取りと、何通りかの読みを1つにまとめる所
const Reader={
  w:null, n:0, idle:0, jobs:new Map(),
  // 裏側に1つ頼んで、返事を待つ。note＝準備の進み具合（0〜1、最初の1回だけダウンロードがある）
  async ask(msg,move,tick,note,live){
    clearTimeout(this.idle); const ver=document.scripts[0].src.split('?')[1]||'', w=this.w||=new Worker('paddle.js?'+ver), id=++this.n; let t;
    try{ return await new Promise((ok,ng)=>{
      // 進まなくなったら、待たせっぱなしにしない
      const wait=()=>{ clearTimeout(t); t=setTimeout(()=>ng(Error('timeout')),45000); }; wait();
      w.onerror=e=>{ e.preventDefault?.(); ng(Error('worker')); };
      w.onmessage=({data:d})=>{ wait(); if(!live()) return ng(Error('stop')); if(d.load!==undefined) return note(d.load); if(d.id!==id) return; if(d.tick) tick(d.tick); if(d.error) ng(Error(d.error)); if(d.done) ok(d.done); };
      w.postMessage({id,...msg},move); }); }
    catch(e){ w.terminate(); if(this.w===w) this.w=null; throw e; }
    finally{ clearTimeout(t); clearTimeout(this.idle); this.idle=setTimeout(()=>{ this.w?.terminate(); this.w=null; },60000); } // しばらく使わなければメモリーを空ける
  },
  async lines(bmp,side,tick=()=>{},note=()=>{},live=()=>true){
    if(!window.Worker||!window.OffscreenCanvas) throw Error('old');
    const k=Math.min(1,2600/Math.max(bmp.width,bmp.height)), b=await createImageBitmap(bmp,{resizeWidth:Math.round(bmp.width*k),resizeHeight:Math.round(bmp.height*k),resizeQuality:'high'});
    return this.ask({bmp:b,side},[b],tick,note,live);
  },
  // 頼んだ行だけ、切り方を変えて読み直す
  async again(L,ways,tick,live){ if(!L.length) return; const R=await this.ask({more:L.map(({x,y,w,h,t})=>({x,y,w,h,t,ways}))},[],tick,()=>{},live); L.forEach((o,i)=>o.alts.push(...R[i])); },
  // 中国の字体や、カタカナとよく似た漢字を直す
  kana(t){
    const M={单:'単',值:'値',额:'額',对:'対',酱:'醤',荣:'栄',绿:'緑',贵:'貴',收:'収',证:'証',鸡:'鶏',鸭:'鴨',鱼:'魚',鲜:'鮮',饭:'飯',饼:'餅',饮:'飲',热:'熱',冻:'凍',盐:'塩',红:'紅',药:'薬',纸:'紙',银:'銀',费:'費',员:'員',间:'間',东:'東',岛:'島',买:'買',卖:'売',选:'選',节:'節',样:'様',毂:'穀',户:'戸',黑:'黒',谷:'谷'}, K={二:'ニ',力:'カ',口:'ロ',卜:'ト',工:'エ',夕:'タ',八:'ハ',一:'ー',丿:'ノ','—':'ー','－':'ー'};
    const isK=c=>c&&/[ァ-ヺー]/.test(c); let c=[...t].map(x=>M[x]||x);
    for(let r=0;r<2;r++) c=c.map((x,i)=>K[x]&&(isK(c[i-1])&&(isK(c[i+1])||!c[i+1]||/[^\p{L}]/u.test(c[i+1]))||isK(c[i+1])&&x!=='一'&&x!=='—'&&x!=='－'&&(!c[i-1]||/[^\p{L}]/u.test(c[i-1])))?K[x]:x);
    return c.join('').replace(/[·•]/g,'・').replace(/※|米(?=\d\d)/g,'※');
  },
  // 2つの読みを並べて、対になる字の組を作る
  pair(a,b){ const n=a.length,m=b.length,D=Array.from({length:n+1},(_,i)=>Array.from({length:m+1},(_,j)=>i&&j?0:i+j)); for(let i=1;i<=n;i++) for(let j=1;j<=m;j++) D[i][j]=Math.min(D[i-1][j-1]+(a[i-1]===b[j-1]?0:1.2),D[i-1][j]+1,D[i][j-1]+1);
    const out=[]; let i=n,j=m; while(i||j){ if(i&&j&&Math.abs(D[i][j]-D[i-1][j-1]-(a[i-1]===b[j-1]?0:1.2))<1e-9) out.push([--i,--j]); else if(i&&Math.abs(D[i][j]-D[i-1][j]-1)<1e-9) out.push([--i,-1]); else out.push([-1,--j]); } return [out.reverse(),D[n][m]]; },
  // 何通りかの読みの多数決。字が抜ける間違いが多いので、2つ以上の読みにある字は残す
  vote(R){
    R=R.filter(r=>r.text); if(R.length<2) return R[0]?.text||'';
    const S=R.map(r=>[...r.text]), W=R.map(r=>r.w??r.conf/100), far=S.map((a,i)=>S.reduce((t,b,j)=>t+(i===j?0:this.pair(a,b)[1]*W[j]),0)-a.length*.01), p=far.indexOf(Math.min(...far)), P=S[p];
    const slot=P.map(c=>new Map([[c,W[p]]])), ins=Array.from({length:P.length+1},()=>[]), tot=W.reduce((a,b)=>a+b,0);
    S.forEach((s,k)=>{ if(k===p) return; let at=0, run=''; const end=()=>{ if(run) ins[at].push([run,W[k]]); run=''; }; for(const [i,j] of this.pair(P,s)[0]){ if(i<0){ run+=s[j]; continue; } end(); const c=j<0?'':s[j]; slot[i].set(c,(slot[i].get(c)||0)+W[k]); at=i+1; } end(); });
    let out=''; for(let i=0;i<=P.length;i++){ const m=new Map(); ins[i].forEach(([t,w])=>m.set(t,(m.get(t)||0)+w)); const t=[...m].sort((a,b)=>b[1]-a[1])[0]; if(t&&t[1]>=Math.min(1.5,tot*.45)) out+=t[0];
      if(i<P.length){ const q=[...slot[i]].filter(x=>x[0]).sort((a,b)=>b[1]-a[1])[0], no=slot[i].get('')||0; if(q[1]>no*.6) out+=q[0]; } }
    return out;
  },
  money:t=>/^[^\d]{0,2}[-▲△]?[¥￥]?[\d,. ]+[^\d]{0,3}$/.test(t)&&!/%/.test(t),
  // 数字の行でよくある読み違い。「¥」が4やHに、「1」がLに、「,」が「、」になる
  digits(t){ const u=t.replace(/[、，]|[:：](?=\d{3}(?!\d))/g,',').replace(/^[HKYWV](?=\d)/,'¥').replace(/(?<=[¥￥\d,.])[LlI|](?=[\d,.])/g,'1').replace(/(?<=\d)[OoＯ](?=[\d,.]|$)/g,'0').replace(/^[¥￥][OoＯ]$/,'¥0'); return /^[¥￥]?[\d,. ]+\D{0,3}$/.test(u)?u:t; },
  // 読んだ行を、レシートの組み立て（receipt.js）が使う形にする
  blocks(L){
    const head=t=>t.replace(/^小 ?(?:[十计針叶]|言十|[营営][十叶]?)(?=$|\d|[^\p{L}])/u,'小計').replace(/^合 ?(?:[十计針]|言十|[营営][十叶]?)(?=$|\d|[^\p{L}])/u,'合計').replace(/税(?:言十|[营営][十叶]?|十|计|針)$/,'税計').replace(/^小$/,'小計')
      .replace(/(日 ?[(（]?.?[)）]?)([01]?\d|2[0-3])[:：]([0-5]\d)(?=\S)/,'$1$2:$3 ');
    L=L.map(o=>({...o,reads:[o,...o.alts].filter(r=>r.text).map(r=>({text:this.digits(head(this.kana(r.text))),conf:r.conf}))}));
    const all=L.map(o=>o.h).sort((a,b)=>a-b), H=all[all.length>>1]*.72, big=L.filter(o=>o.w>o.h*3&&Math.abs(o.t)<.6), mid=L.reduce((a,o)=>a+o.x,0)/L.length, tail=/^(.*[ぁ-んァ-ヶー一-龠].*?)([¥￥][\d,.]+ ?[A-Z※*軽]?)$/, loose=/^(.*[ぁ-んァ-ヶー一-龠])[*]?()(\d[\d,.]{2,} ?[A-Z※*軽]?)$/;
    // 紙の曲がりに合わせて、近くの行の傾きの平均で高さを直す
    const tilt=y=>{ let a=0,c=0; for(const o of big){ const q=o.w*Math.exp(-(((o.y-y)/(H*7))**2))+1e-6; a+=q*o.t; c+=q; } return c?a/c:0; };
    const ends=L.map(o=>{ const c=Math.abs(Math.cos(o.t))*o.w/2, a=tilt(o.y), f=(x,y)=>x+(y-L[0].y)*a; return [f(o.x-c,o.y),f(o.x+c,o.y)]; }), x0=Math.min(...ends.map(e=>e[0])), x1=Math.max(...ends.map(e=>e[1])), F=x=>(x-x0)/(x1-x0);
    let two=[];
    L.forEach((o,i)=>{ const a=F(ends[i][0]), z=F(ends[i][1]), cy=(o.y-Math.tan(tilt(o.y))*(o.x-mid))/H, t=o.w>o.h*3?o.t:tilt(o.y), e={o,t,cy};
      // 商品名と値段が1つの枠に入っていたら分ける。1つでも「¥」が読めていれば、ほかの読みは「¥」なしでも分ける
      const m=z>.68&&o.reads.map(r=>r.text.match(tail)); if(m&&m.some(Boolean)){ const ok=o.reads.map((r,k)=>{ const q=m[k]||r.text.match(loose); return q&&{n:q[1],p:m[k]?q[2]:'¥'+q[3],l:r.text.length,c:r.conf}; }).filter(Boolean), cut=z-(z-a)*ok[0].p.length/(ok[0].l*1.35);
        two.push({...e,a,z:cut,name:1,reads:ok.map(x=>({text:x.n,conf:x.c}))},{...e,a:cut,z,reads:ok.map(x=>({text:x.p,conf:x.c}))}); }
      else two.push({...e,a,z,reads:o.reads}); });
    // 「¥4.」と「888」のように切れた金額をつなぐ
    for(const p of [...two]){ const q=/^[¥￥][\d,. ]+$/.test(p.reads[0]?.text||'')&&two.find(q=>q!==p&&q.a>p.a&&q.a-p.z<.05&&q.a-p.z>-.03&&Math.abs(q.cy-p.cy)<.4&&/^\d[\d,.]*\D?$/.test(q.reads[0]?.text||'')); if(q){ p.reads=p.reads.slice(0,Math.min(p.reads.length,q.reads.length)).map((r,k)=>({text:r.text+q.reads[k].text,conf:Math.min(r.conf,q.reads[k].conf)})).filter(r=>this.money(r.text)); p.z=q.z; two=two.filter(x=>x!==q); } }
    // 値段の書き方はレシートの中でそろっている。「¥」が付く店か、後ろに印の文字が付く店か
    const pr=two.filter(p=>p.z>.68&&p.reads.length&&this.money(p.reads[0].text)&&p.reads[0].text.replace(/\D/g,'').length<7), yen=pr.filter(p=>p.reads.some(r=>/[¥￥]/.test(r.text))).length>pr.length*.6, goods=pr.filter(p=>!/[)）]/.test(p.reads[0].text)), tag=goods.filter(p=>/\d ?[A-Z]$/.test(p.reads[0].text)), lastTag=Math.max(...tag.map(p=>p.cy)), edge=tag.length?Math.max(...tag.map(p=>p.z)):0;
    for(const p of pr){ const more=[]; for(const r of p.reads){ const was=r.text;
        if(yen&&/^4\d{2,}/.test(r.text)) r.text='¥'+r.text.slice(1);
        if(tag.length>1&&p.cy<lastTag+2&&p.z>edge-.03&&/\d{2}0$/.test(r.text)&&!/[)）]/.test(r.text)) r.text=r.text.slice(0,-1)+'C';
        if(r.text!==was) more.push({text:was,conf:12});
        else if(tag.length>1&&p.cy<lastTag+2&&/\d{2}0$/.test(was)) more.push({text:was.slice(0,-1)+'C',conf:12}); } // 印の「C」が0に見えたかもしれない。計算が合うほうを使う

      // 「¥」が見えない金額は、先頭の数字も切れているかもしれない
      if(yen&&!tag.includes(p)&&p.reads.filter(r=>/[¥￥]/.test(r.text)).length<p.reads.length/2) p.cut=1;
      p.more=more; }
    // 波打った紙でも、すぐ右どなりの文字は同じ行とみなす
    const S=[...two].sort((p,q)=>p.a-q.a), W=(x1-x0);
    for(const p of S){ const s=p.o, c=S.filter(q=>q!==p&&q.o!==s&&q.a>=p.z-.015&&(q.a-p.z)*W<H*4).map(q=>{ const g=Math.cos(s.t)*s.w/2, h=Math.cos(q.o.t)*q.o.w/2, m=((s.x+g)+(q.o.x-h))/2, d=(s.y+Math.tan(p.t)*(m-s.x))-(q.o.y+Math.tan(q.t)*(m-q.o.x)); return {q,d:Math.abs(d)/H,g:q.a-p.z}; }).filter(x=>x.d<.4).sort((a,b)=>a.g-b.g)[0]; if(c) c.q.up=p; }
    const root=p=>{ let n=0; while(p.up&&n++<9) p=p.up; return p; }, G=new Map(); for(const p of two){ const r=root(p); G.has(r)?G.get(r).push(p):G.set(r,[p]); }
    for(const g of G.values()) if(g.length>1){ const w=g.reduce((a,p)=>a+p.z-p.a,0), c=g.reduce((a,p)=>a+p.cy*(p.z-p.a),0)/w; g.forEach(p=>p.cy=c); }
    return two.filter(p=>p.reads.length).map(({o:o0,a,z,cy,reads,cut,more=[]})=>{ const text=this.vote(reads), nums=reads.filter(r=>this.money(r.text)).map(r=>[r.text.normalize('NFKC'),r.conf]), ok=nums.length>reads.length/3;
      const o={x0:a,x1:z,cy,text,conf:Math.max(...reads.map(r=>r.conf)),h:(o0.h||0)/H,nums:ok?[...nums,...more.map(r=>[r.text.normalize('NFKC'),r.conf])]:[],n:reads.map(r=>r.text.replace(/[\s]/g,'').length).sort((p,q)=>p-q)[reads.length>>1],reads};
      if(cut) o.n=Math.max(o.n,text.replace(/\D/g,'').length+2);
      if(reads.length>2) o.more=reads.slice(1).map(r=>r.text); return o; }).sort((p,q)=>p.cy-q.cy);
  },
  async receipt(bmp,tick,live,note){
    const D=o=>/20\d\d ?[年\/.\-]/.test(o.text), L=await this.lines(bmp,1280,v=>tick(v*.65),note,live); if(!L.length) return [];
    const r=Receipt.parse(this.blocks(L)), goods=r.items.reduce((a,i)=>a+i.amount-(i.off||0),0)-(r.off||0), fit=r.items.length&&r.total!==null&&(goods===r.total||r.tax!==null&&goods+r.tax===r.total);
    // 商品名は、字が抜けやすいので読み直す。金額は、計算が合わない時だけ読み直す
    const tailY=Math.min(1e9,...L.filter(o=>/^[(（]?(小計|合計|[外内]税|[外内]\d)/.test(o.text)).map(o=>o.y)), H=[...L].map(o=>o.h).sort((a,b)=>a-b)[L.length>>1], x1=Math.max(...L.map(o=>o.x+o.w/2)), x0=Math.min(...L.map(o=>o.x-o.w/2));
    const price=o=>this.money(this.digits(o.text))&&o.x+o.w/2>x0+(x1-x0)*.66, first=Math.min(1e9,...L.filter(o=>price(o)&&/[¥￥]/.test(o.text)).map(o=>o.y));
    const N=L.filter(o=>!price(o)&&o.y>first-H*3.2&&o.y<tailY-H*.4||/登録|T\d{9}/.test(o.text)&&!r.regno||/税率|軽/.test(o.text)&&!/軽減/.test(o.text)), P=fit?[]:L.filter(o=>o.y>first-H&&o.y<(tailY<1e9?tailY+H*14:1e9)&&(price(o)||o.y>=tailY-H*.4));
    await this.again(L.filter(D),[1,2,3,5],()=>{},live); // 日付の行は長いので、左側だけでも読む
    // 登録番号は0が続いて抜けやすいので、番号の所だけを横にのばして読み直す
    if(!r.regno) for(const [q,w] of [[o=>/[番备緑録绿]?.?号.*\d{6}/.test(o.text),[6,7,8,9]],[o=>/^[T1I]?\d{11,14}$/.test(o.text.trim())&&o.y<first,[10,11]]]){ const R=L.filter(o=>q(o)&&o.y<first), n=R.map(o=>o.alts.length); await this.again(R,w,()=>{},live); R.forEach((o,i)=>{ o.alts=o.alts.filter((x,j)=>j<n[i]||/\d{13}/.test(x.text)); }); } // 切れはしは値段と間違えるので捨てる
    await this.again(N,[1,2,3],v=>tick(.65+v*(fit?.35:.2)),live); await this.again(P,[1,2,3],v=>tick(.85+v*.1),live);
    // 「¥」が付く店なのに「¥」が読めない金額は、左はしが切れているかもしれないので、左を広げて読む
    const cash=L.filter(price); if(!fit&&cash.filter(o=>/[¥￥]/.test(o.text)).length>cash.length*.6) await this.again(P.filter(o=>price(o)&&![o,...o.alts].some(r=>/[¥￥]/.test(r.text))),[4,4,4],v=>tick(.95+v*.05),live);
    return this.blocks(L);
  },
  // 値札やパッケージ。r＝読む範囲。行ごとの文字にして返す
  async tag(bmp,r,tick=()=>{},note=()=>{},live=()=>true){
    const c=await createImageBitmap(bmp,Math.round(r.x),Math.round(r.y),Math.max(1,Math.round(r.w)),Math.max(1,Math.round(r.h))); let L;
    try{ L=await this.lines(c,960,v=>tick(v*.6),note,live); } finally{ c.close(); }
    await this.again(L.filter(o=>/\d/.test(o.text)).sort((a,b)=>b.h-a.h).slice(0,16),[1,2],v=>tick(.6+v*.4),live);
    const P=L.map(o=>({...o,s:this.vote([o,...o.alts].map(x=>({text:this.kana(x.text),conf:x.conf}))).normalize('NFKC').replace(/、(?=\d{3})/g,',')})).filter(o=>o.s).sort((a,b)=>a.y-b.y), rows=[];
    // 一番大きい数字に「円」が付いていなければ、それが値段
    const top=[...P].sort((a,b)=>b.h-a.h)[0]; if(top&&P.length>1&&/^\d{2,3}(,?\d{3})?$/.test(top.s)) top.s='¥'+top.s;
    for(const o of P){ const q=rows.find(q=>q.some(p=>Math.abs(p.y+Math.tan(p.t)*(o.x-p.x)-o.y)<Math.min(p.h,o.h)*.5)); q?q.push(o):rows.push([o]); }
    return rows.map(q=>q.sort((a,b)=>a.x-b.x).map(o=>o.s).join(' ')).join('\n');
  },
};
// 準備の進み具合の言葉
const readyText=v=>v<1?`読み取りの準備中… ${Math.round(v*100)}%（最初の1回だけ、約35MBのダウンロード。Wi-Fiがおすすめ）`:'読み取り中…';
