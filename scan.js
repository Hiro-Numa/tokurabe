// レシートの写真を文字のかたまりに分けて読む。全部この端末の中で動く
const Scan={
  // 紙の場所。はっきり明るい所を紙の中心とし、行ごとに外へたどって急に暗くなる所をふちにする（机が光っていても紙と混ぜない）
  paper(b){
    const k=200/Math.max(b.width,b.height), w=Math.max(1,Math.round(b.width*k)), h=Math.max(1,Math.round(b.height*k)), n=w*h, whole={x:0,y:0,w:b.width,h:b.height};
    const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d',{willReadFrequently:true}); g.imageSmoothingQuality='high'; g.drawImage(b,0,0,w,h);
    const d=g.getImageData(0,0,w,h).data, y=new Uint8Array(n), D=new Uint8Array(n), hist=new Array(256).fill(0);
    for(let i=0;i<n;i++) y[i]=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8;
    // まわりの一番明るい所を取ると、文字が消えて紙の色だけになる
    for(let v=0;v<h;v++) for(let u=0;u<w;u++){ let m=0; for(let q=Math.max(0,v-2);q<=Math.min(h-1,v+2);q++) for(let p=Math.max(0,u-1);p<=Math.min(w-1,u+1);p++) m=Math.max(m,y[q*w+p]); D[v*w+u]=m; hist[m]++; }
    // 紙らしさ：ざらつきがなく、色も紙と同じ。影の中の紙と、光った机はこれで見分ける
    const z4=document.createElement('canvas'); z4.width=w*4; z4.height=h*4; const g4=z4.getContext('2d',{willReadFrequently:true}); g4.imageSmoothingQuality='high'; g4.drawImage(b,0,0,w*4,h*4);
    const d4=g4.getImageData(0,0,w*4,h*4).data, flat=new Uint8Array(n), hue=new Float32Array(n);
    for(let v=0;v<h;v++) for(let u=0;u<w;u++){ let a=0,q=0,cr=0; for(let j=0;j<4;j++) for(let i=0;i<4;i++){ const p=((v*4+j)*w*4+u*4+i)*4, l=d4[p]*.3+d4[p+1]*.59+d4[p+2]*.11; a+=l; q+=l*l; cr+=d4[p]-d4[p+2]; } a/=16; flat[v*w+u]=Math.sqrt(Math.max(0,q/16-a*a))<a*.028+.4?1:0; hue[v*w+u]=cr/16/Math.max(8,a); }
    let top=255; for(let s=0;top>0&&(s+=hist[top])<n*.05;) top--;
    const seen=new Uint8Array(n); let best=[];
    for(let s=0;s<n;s++){ if(seen[s]||D[s]<=top*.8) continue; const st=[s], all=[]; seen[s]=1;
      while(st.length){ const p=st.pop(), px=p%w; all.push(p); for(const q of [px?p-1:-1,px<w-1?p+1:-1,p-w,p+w]) if(q>=0&&q<n&&!seen[q]&&D[q]>top*.8){ seen[q]=1; st.push(q); } }
      if(all.length>best.length) best=all; }
    if(best.length<n*.04) return whole;
    const hs=best.map(p=>hue[p]).sort((a,b)=>a-b), hue0=hs[hs.length>>1];
    const paperish=(v,u0,u1)=>{ let ok=0,all=0; for(let q=Math.max(0,v-2);q<=Math.min(h-1,v+2);q++) for(let p=Math.max(0,Math.min(u0,u1));p<=Math.min(w-1,Math.max(u0,u1));p++){ all++; if(flat[q*w+p]&&Math.abs(hue[q*w+p]-hue0)<.12) ok++; } return all>=15&&ok/all>.3; };
    const mid=new Array(h).fill(null), by=Array.from({length:h},()=>[]); best.forEach(p=>by[(p/w)|0].push(p%w));
    by.forEach((a,v)=>{ if(a.length>w*.05){ a.sort((p,q)=>p-q); mid[v]=a[a.length>>1]; } });
    const have=mid.map((m,v)=>m===null?-1:v).filter(v=>v>=0); if(have.length<h*.1) return whole;
    const cx=v=>{ if(mid[v]!==null) return mid[v]; const a=have.filter(q=>q<v).pop()??have[0], z=have.find(q=>q>v)??have.at(-1); return a===z?mid[a]:Math.round(mid[a]+(mid[z]-mid[a])*Math.max(0,Math.min(1,(v-a)/(z-a)))); };
    // 上下は、中心が暗くなって戻らない所まで
    const isP=v=>D[v*w+cx(v)]>top*.4||paperish(v,cx(v)-6,cx(v)+6); let y0=have[have.length>>1], y1=y0; const jump=Math.round(h*.07);
    for(let v=y0;v>=0&&y0-v<=jump;v--) if(isP(v)) y0=v; for(let v=y1;v<h&&v-y1<=jump;v++) if(isP(v)) y1=v;
    const edge=(v,dir)=>{ let x=cx(v), lv=D[v*w+x]; for(;x>=0&&x<w;x+=dir){ const q=D[v*w+x]; lv=Math.max(q,lv*.985); let m=0, z=0; for(let i=2;i<9;i++){ const X=x+dir*i; if(X<0||X>=w) break; z++; m=Math.max(m,D[v*w+X]); } if(!z) return dir<0?-1:w; if(m<lv*.76){ if(paperish(v,x+dir*4,x+dir*14)){ x+=dir*3; lv=0; continue; } return x+dir*(q<lv*.76?-1:1); } } return dir<0?-1:w; };
    const E=[-1,1].map(dir=>{ const e=[]; for(let v=y0;v<=y1;v++) e.push(edge(v,dir)); const r=Math.max(3,Math.round(h*.07)); return e.map((_,i)=>{ const a=e.slice(Math.max(0,i-r),i+r+1).sort((p,q)=>p-q); return a[Math.round((a.length-1)*(dir<0?.3:.7))]; }); });
    const x0=Math.max(0,Math.min(...E[0])), x1=Math.min(w,Math.max(...E[1])+1), at=(e,Y)=>{ const v=Math.max(0,Math.min(e.length-1,Y*k-y0)), a=Math.floor(v), z=Math.min(e.length-1,a+1); return e[a]+(e[z]-e[a])*(v-a); };
    if((x1-x0)*(y1-y0)<n*.06) return whole;
    const R={x:x0/k,y:y0/k,w:Math.min(b.width-x0/k,(x1-x0)/k),h:Math.min(b.height-y0/k,(y1-y0+1)/k)};
    R.left=Y=>{ const v=at(E[0],Y); return v<1?0:(v+.5)/k; }; R.right=Y=>{ const v=at(E[1],Y); return v>w-2?b.width:(v+.5)/k; };
    return R;
  },
  // 影があっても文字が浮くように、まわりの明るさで割る。gray＝読む用、on＝文字の場所
  flatten(b,r){
    const W=Math.round(Math.min(1400,Math.sqrt(8e6*r.w/r.h))), c=document.createElement('canvas'); c.width=W; c.height=Math.max(1,Math.round(r.h*W/r.w));
    const g=c.getContext('2d',{willReadFrequently:true}); g.imageSmoothingQuality='high'; g.drawImage(b,r.x,r.y,r.w,r.h,0,0,c.width,c.height);
    const im=g.getImageData(0,0,c.width,c.height), d=im.data, w=c.width, h=c.height, I=new Uint32Array((w+1)*(h+1)), Y=new Uint8Array(w*h), on=new Uint8Array(w*h);
    // 紙の外は、ふちのすぐ内側の明るさで塗る。机の木目を文字と間違えない
    const lim=[]; if(r.left) for(let y=0;y<h;y++){ const sy=r.y+y*r.h/h, a=Math.max(0,Math.min(w-9,Math.round((r.left(sy)-r.x)*w/r.w))), z=Math.max(a+8,Math.min(w,Math.round((r.right(sy)-r.x)*w/r.w)));
      lim[y]=[a?a+Math.round(w*.008):0,z<w?z-Math.round(w*.012):w];
      const fill=(f,t,s)=>{ if(t<=f) return; const q=[]; for(let x=s;x<s+8;x++) q.push((d[(y*w+x)*4]*77+d[(y*w+x)*4+1]*150+d[(y*w+x)*4+2]*29)>>8); q.sort((a,b)=>a-b); for(let x=f;x<t;x++){ const i=(y*w+x)*4; d[i]=d[i+1]=d[i+2]=q[5]; } };
      fill(0,a,a); fill(z,w,z-8); }
    for(let y=0;y<h;y++){ let s=0; for(let x=0;x<w;x++){ const i=y*w+x, v=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8; Y[i]=v; s+=v; I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+s; } }
    // 紙の明るさ＝文字の太さより広い範囲で一番明るい所をとり、次に暗い所をとる。影の境目はそのまま残る
    const K=4, sw=Math.ceil(w/K), sh=Math.ceil(h/K), B=new Float32Array(sw*sh), rad=Math.max(3,Math.round(w/K/42));
    for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ const x0=x*K,y0=y*K,x1=Math.min(w,x0+K),y1=Math.min(h,y0+K); B[y*sw+x]=(I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0])/((x1-x0)*(y1-y0)); }
    const slide=(A,f)=>{ const T=new Float32Array(sw*sh), O=new Float32Array(sw*sh); for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ let m=A[y*sw+x]; for(let q=Math.max(0,x-rad);q<=Math.min(sw-1,x+rad);q++) m=f(m,A[y*sw+q]); T[y*sw+x]=m; } for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ let m=T[y*sw+x]; for(let q=Math.max(0,y-rad);q<=Math.min(sh-1,y+rad);q++) m=f(m,T[q*sw+x]); O[y*sw+x]=m; } return O; };
    const M=slide(slide(B,Math.max),Math.min);
    for(let y=0;y<h;y++){ const fy=Math.max(0,Math.min(sh-1,(y+.5)/K-.5)), a=fy|0, b2=Math.min(sh-1,a+1), ty=fy-a; for(let x=0;x<w;x++){ const fx=Math.max(0,Math.min(sw-1,(x+.5)/K-.5)), e=fx|0, f2=Math.min(sw-1,e+1), tx=fx-e;
      const m=((M[a*sw+e]*(1-tx)+M[a*sw+f2]*tx)*(1-ty)+(M[b2*sw+e]*(1-tx)+M[b2*sw+f2]*tx)*ty)||1, i=y*w+x, q=lim[y]&&(x<lim[y][0]||x>=lim[y][1])?1:Y[i]/m;
      on[i]=q<.74?1:0; d[i*4]=d[i*4+1]=d[i*4+2]=Math.max(0,Math.min(255,(q-.4)/.5*255)); } }
    g.putImageData(im,0,0); return this.level({c,on,w,h},r,lim);
  },
  // 写真が傾いていたら、行が一番くっきり分かれる角度を探して回す
  level(o,r,lim){
    const {c,on,w,h}=o, P=[], st=Math.max(2,Math.round(w/450)); for(let y=0;y<h;y++) for(let x=y%(st*2);x<w;x+=st*2) { const a=lim?.[y]?.[0]||0, z=lim?.[y]?.[1]||w; if(on[y*w+x]&&x>a+(z-a)*.06&&x<z-(z-a)*.06) P.push(x-w/2,y); }
    if(P.length<400) return o;
    const bin=Math.max(3,w/280), score=a=>{ const t=Math.tan(a*Math.PI/180), H=new Float64Array(Math.ceil((h+w)/bin)+2); for(let i=0;i<P.length;i+=2) H[((P[i+1]-P[i]*t+w/2)/bin)|0]++; let s=0; for(let i=1;i<H.length;i++) s+=(H[i]-H[i-1])**2; return s; };
    let A=0,m=score(0)*1.08; for(let a=-16;a<=16;a+=.5){ const v=score(a); if(v>m){ m=v; A=a; } } if(Math.abs(A)<1.5) return o;
    const t=A*Math.PI/180, cs=Math.cos(t), sn=Math.sin(t), W=Math.ceil(w*cs+h*Math.abs(sn)), T=Math.ceil(h*cs+w*Math.abs(sn));
    // 回した後の紙の左右を求め、そこだけ切り取る
    let x0=[],x1=[]; for(let i=0;i<=20;i++){ const y=h*i/20, sy=r.y+y*r.h/h, a=r.left?(r.left(sy)-r.x)*w/r.w:0, z=r.right?(r.right(sy)-r.x)*w/r.w:w; x0.push((a-w/2)*cs+(y-h/2)*sn+W/2); x1.push((z-w/2)*cs+(y-h/2)*sn+W/2); }
    x0=Math.max(0,Math.round(Math.min(...x0))); x1=Math.min(W,Math.round(Math.max(...x1)));
    const e=document.createElement('canvas'); e.width=x1-x0; e.height=T; const g=e.getContext('2d',{willReadFrequently:true}); g.fillStyle='#fff'; g.fillRect(0,0,e.width,T); g.imageSmoothingQuality='high'; g.translate(W/2-x0,T/2); g.rotate(-t); g.drawImage(c,-w/2,-h/2);
    const q=g.getImageData(0,0,e.width,T).data, n=new Uint8Array(e.width*T); for(let i=0;i<n.length;i++) n[i]=q[i*4]<173?1:0;
    return {c:e,on:n,w:e.width,h:T};
  },
  // つながった黒い点を集めて文字に、近い文字を集めてかたまりにする
  blocks({on,w,h}){
    const box=[];
    for(let s=0;s<w*h;s++){ if(!on[s]) continue; on[s]=0; const st=[s]; let n=0,x0=w,x1=0,y0=h,y1=0;
      while(st.length){ const p=st.pop(),x=p%w,y=(p/w)|0; n++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
        for(let a=-1;a<2;a++) for(let b=-1;b<2;b++){ const X=x+a,Z=y+b,q=Z*w+X; if(X>=0&&X<w&&Z>=0&&Z<h&&on[q]){ on[q]=0; st.push(q); } } }
      if(n>12) box.push({x0,x1,y0,y1,w:x1-x0+1,h:y1-y0+1,cy:(y0+y1)/2}); }
    const hs=box.filter(b=>b.h>w*.018&&b.h<w*.07&&b.w<w*.08).map(b=>b.h).sort((a,b)=>a-b), H=hs[(hs.length*.6)|0]||w*.04;
    const ok=box.filter(b=>b.h<H*2.2&&b.w<H*4&&b.x0>w*.005&&b.x1<w*.997).sort((a,b)=>a.y0-b.y0), big=ok.filter(b=>b.h>H*.55), par=big.map((_,i)=>i);
    const root=i=>{ while(par[i]!==i) i=par[i]=par[par[i]]; return i; };
    for(let i=0;i<big.length;i++) for(let j=i+1;j<big.length&&big[j].y0<big[i].y1+H;j++){
      const gap=Math.max(big[i].x0,big[j].x0)-Math.min(big[i].x1,big[j].x1);
      if(gap<H*1.15&&Math.abs(big[i].cy-big[j].cy)<H*.42) par[root(i)]=root(j); }
    const G=new Map(); big.forEach((b,i)=>{ const r=root(i); G.has(r)?G.get(r).push(b):G.set(r,[b]); });
    const make=a=>{ const t=a.filter(b=>b.h>H*.55); return {box:a,x0:Math.min(...a.map(b=>b.x0)),x1:Math.max(...a.map(b=>b.x1)),y0:Math.min(...a.map(b=>b.y0)),y1:Math.max(...a.map(b=>b.y1)),cy:t.reduce((s,b)=>s+b.cy,0)/t.length}; };
    let L=[...G.values()];
    // 点やハイフンなどの小さい物は、一番近いかたまりへ
    for(const s of ok.filter(b=>b.h<=H*.55)){ let to=null,m=1e9;
      for(const g of L) for(const b of g){ const gx=Math.max(0,b.x0-s.x1,s.x0-b.x1),gy=Math.max(0,b.y0-s.y1,s.y0-b.y1); if(gx<H*1.1&&gy<H*.25&&gx+gy*3<m){ m=gx+gy*3; to=g; } }
      if(to) to.push(s); }
    L=L.map(make);
    // 「チーズ」の「ー」のような低い文字をはさんで切れた行を、つなぎ直す
    for(let again=true;again;){ again=false;
      outer: for(const a of L) for(const b of L) if(a!==b&&b.x0>a.x0&&b.x1>a.x1){ const gap=b.x0-a.x1; if(gap>H*.8||gap<-H*.5) continue;
        const e=a.box.filter(q=>q.h>H*.55).sort((p,q)=>q.x1-p.x1)[0], f=b.box.filter(q=>q.h>H*.55).sort((p,q)=>p.x0-q.x0)[0]; if(!e||!f||Math.abs(e.cy-f.cy)>H*.4) continue;
        L=L.filter(x=>x!==a&&x!==b); L.push(make([...a.box,...b.box])); again=true; break outer; } }
    // 合計などの横に広い数字は間があくので、右側だけもう一度つなぐ
    for(let again=true;again;){ again=false;
      outer: for(const a of L) for(const b of L) if(a!==b&&a.x0>w*.5&&b.x0>a.x0){ const gap=b.x0-a.x1, wd=z=>{ const v=z.box.filter(q=>q.h>H*.55).map(q=>q.w/q.h).sort((p,q)=>p-q); return v[v.length>>1]>.85; }, far=wd(a)&&wd(b)?1.9:1.35; if(gap<H*far&&Math.abs(a.cy-b.cy)<H*(far>1.5?.75:.5)){ L=L.filter(x=>x!==a&&x!==b); L.push(make([...a.box,...b.box])); again=true; break outer; } } }
    return {H,L:L.filter(s=>s.x1-s.x0>H*.4).sort((a,b)=>a.cy-b.cy)};
  },
  // かたまり1つを、傾きを取って白い紙に写す。to＝文字の高さ
  cut(src,s,H,to,part=false){
    const p=Math.round(H*.45), t=s.box.filter(b=>b.h>H*.55), k=to/H, m=2;
    const ws=t.map(b=>b.w/b.h).sort((a,b)=>a-b), mw=ws[t.length>>1], wide=t.length>2&&mw>.85&&s.x0>src.width*.5||s.slim?.55:1; // 横に伸びた数字は縮める
    const c=document.createElement('canvas'); c.width=Math.ceil((s.x1-s.x0+1+p*2)*k*wide); c.height=Math.ceil((s.y1-s.y0+1+p*2)*k);
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.imageSmoothingQuality='high';
    if(t.length>3){ const n=t.length,mx=t.reduce((a,b)=>a+b.x0,0)/n,my=t.reduce((a,b)=>a+b.cy,0)/n; let u=0,v=0; for(const b of t){ u+=(b.x0-mx)*(b.cy-my); v+=(b.x0-mx)**2; }
      const r=Math.atan(u/v); if(Math.abs(r)>.004&&Math.abs(r)<.12){ g.translate(c.width/2,c.height/2); g.rotate(-r); g.translate(-c.width/2,-c.height/2); } }
    let box=s.box;
    // 紙の反りで曲がった行は、文字ごとに上下へ動かしてまっすぐにする
    if(t.length>5){ const fit=(x,W)=>{ let q=0,a=0,c=0,u=0,v=0; for(const b of t){ const X=b.x0+b.w/2, e=W?Math.exp(-(((X-x)/W)**2)):1; q+=e; a+=e*X; c+=e*b.cy; u+=e*X*X; v+=e*X*b.cy; } const D=q*u-a*a; return Math.abs(D)<1e-6?c/q:((c*u-a*v)+(q*v-a*c)*x)/D; };
      const off=b=>{ const x=b.x0+b.w/2; return fit(x,H*3.5)-fit(x,0); }, o=box.map(off); if(Math.max(...o.map(Math.abs))>H*.12) box=box.map((b,i)=>({...b,up:o[i]})); }
    // くっついて1つになった数字は、一番すき間らしい所で切り離す
    if(part&&t.length){ const mw=t.map(b=>b.w).sort((a,b)=>a-b)[t.length>>1]; let add=0; const from=box; box=[];
      for(const b of [...from].sort((a,b)=>a.x0-b.x0)){
        if(b.h>H*.55&&b.w>mw*1.4&&b.w>b.h*.75){ const d=src.getContext('2d').getImageData(b.x0,b.y0,b.w,b.h).data; let at=0,lo=1e9;
          for(let x=Math.round(b.w*.3);x<b.w*.7;x++){ let v=0; for(let y=0;y<b.h;y++) v+=255-d[(y*b.w+x)*4]; if(v<lo){ lo=v; at=x; } }
          box.push({...b,w:at,cutR:1,add},{...b,x0:b.x0+at,w:b.w-at,cutL:1,add:add+H*.16}); add+=H*.16; }
        else box.push({...b,add}); } }
    if(part) for(const b of box) g.drawImage(src,b.x0-(b.cutL?0:m),b.y0-m,b.w+(b.cutL?0:m)+(b.cutR?0:m),b.h+m*2,(b.x0-(b.cutL?0:m)-s.x0+p+b.add-H*.2)*k*wide,(b.y0-m-s.y0+p-(b.up||0))*k,(b.w+(b.cutL?0:m)+(b.cutR?0:m))*k*wide,(b.h+m*2)*k);
    else for(const b of box) g.drawImage(src,b.x0-m,b.y0-m,b.w+m*2,b.h+m*2,(b.x0-m-s.x0+p)*k*wide,(b.y0-m-s.y0+p-(b.up||0))*k,(b.w+m*2)*k*wide,(b.h+m*2)*k);
    return c;
  },
  // 写真1枚 → [{x0,x1(0〜1),cy(文字の高さが1),text,nums:[読めた数字の候補]}]
  // 新しい読み取り（reader.js）を使い、動かない端末では前の読み取りにする
  async read(bmp,tick=()=>{},live=()=>true,note=()=>{}){
    try{ return await Reader.receipt(bmp,tick,live,note); }catch(e){ if(!live()) return null; console.warn('前の読み取りを使う',e); note(1); return this.old(bmp,tick,live); }
  },
  async old(bmp,tick=()=>{},live=()=>true){
    const w=await getWorker(), flat=this.flatten(bmp,this.paper(bmp)), {H,L}=this.blocks(flat), out=[];
    try{
      await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
      let done=0; const all=L.length*1.6;
      for(const s of L){ if(!live()) return null;
        let r=(await w.recognize(this.cut(flat.c,s,H,44))).data;
        // 横に伸びた「合計」などは、うまく読めない時だけ縮めて読み直す
        const wide=s.box.filter(b=>b.h>H*.55).map(b=>b.w/b.h).sort((a,b)=>a-b);
        if(r.confidence<60&&wide.length<7&&wide[wide.length>>1]>1.1){ const q=(await w.recognize(this.cut(flat.c,{...s,slim:true},H,44))).data; if(q.confidence>r.confidence) r=q; }
        out.push({s,x0:s.x0/flat.w,x1:s.x1/flat.w,cy:s.cy/H,text:r.text.trim(),conf:r.confidence,nums:[]}); tick(++done/all); }
      // 商品名と値段がくっついて1つになった物は、一番広いすき間で分けて読み直す
      for(const o of [...out]){ const m=o.text.replace(/ /g,'').match(/[ぁ-んァ-ヶー一-龠]{2}.*[\\¥￥]([\dA-Z][\d,.A-Z]*)$/); if(!m||o.x1<.68||!live()) continue;
        const t=o.s.box.filter(b=>b.h>H*.55).sort((a,b)=>a.x0-b.x0); let at=-1, wide=H*.7; for(let i=Math.max(1,t.length-9);i<t.length-1;i++){ const g=t[i].x0-Math.max(...t.slice(0,i).map(b=>b.x1)); if(g>wide){ wide=g; at=t[i].x0; } }
        if(at<0) continue; const two=[];
        for(const box of [o.s.box.filter(b=>b.x0<at-2),o.s.box.filter(b=>b.x0>=at-2)]){ const q=box.filter(b=>b.h>H*.55), s={box,x0:Math.min(...box.map(b=>b.x0)),x1:Math.max(...box.map(b=>b.x1)),y0:Math.min(...box.map(b=>b.y0)),y1:Math.max(...box.map(b=>b.y1)),cy:q.reduce((a,b)=>a+b.cy,0)/q.length};
          const r=(await w.recognize(this.cut(flat.c,s,H,44))).data; two.push({s,x0:s.x0/flat.w,x1:s.x1/flat.w,cy:s.cy/H,text:r.text.trim(),conf:r.confidence,nums:[]}); }
        out.splice(out.indexOf(o),1,...two); }
      // 日付と登録番号は1文字違うと困るので、大きさを変えて読み直す
      for(const o of out) if(/\d ?[年月]|\d ?:\d\d|\d{9}/.test(o.text)){ if(!live()) return null; o.more=[]; for(const to of [34,56]) o.more.push((await w.recognize(this.cut(flat.c,o.s,H,to))).data.text.trim()); }
      // 右側の短いかたまりは金額かもしれないので、数字だけとして大きさを変えて読み直す
      await w.setParameters({tessedit_char_whitelist:'0123456789,.\\()-%'});
      const P=out.filter(o=>o.x1>.68&&o.x0>.45&&o.s.x1-o.s.x0<H*11);
      // 「¥298C」のように値段の後ろに1文字の印が付く店では、その文字を外して数字だけ読む
      const bigs=s=>s.box.filter(b=>b.h>H*.55).sort((a,b)=>a.x0-b.x0), tagged=P.filter(o=>/\d ?[A-Z]$/.test(o.text)&&bigs(o.s).length>2);
      if(tagged.length>1){ const ends=tagged.map(o=>bigs(o.s).at(-1)).map(b=>[b.cy,b.x0+b.w/2]).sort((a,b)=>a[0]-b[0]);
        // 斜めから撮ると、印の列も斜めになる
        const sl=[]; ends.forEach((a,i)=>ends.slice(i+1).forEach(b=>{ if(b[0]-a[0]>H*2) sl.push((b[1]-a[1])/(b[0]-a[0])); })); const k=sl.length>2?sl.sort((a,b)=>a-b)[sl.length>>1]:0, c0=ends.map(a=>a[1]-k*a[0]).sort((a,b)=>a-b)[ends.length>>1], col=y=>k*y+c0;
        for(const o of P){ const t=bigs(o.s), z=t.at(-1); if(t.length>2&&/[\dOo]/.test(o.text)&&Math.abs(z.x0+z.w/2-col(z.cy))<H*.4&&!/[)）]$/.test(o.text)){ const box=o.s.box.filter(b=>b.x1<z.x0+2); if(box.length>1){ o.s={...o.s,box,x1:Math.max(...box.map(b=>b.x1))}; o.text=o.text.replace(/ ?\S$/,''); } } } }
      for(const o of P){ if(!live()) return null;
        for(const to of Scan.sizes){ const r=(await w.recognize(this.cut(flat.c,o.s,H,to))).data; o.nums.push([r.text.trim(),Math.round(r.confidence)]); }
        const r=(await w.recognize(this.cut(flat.c,o.s,H,44,true))).data; o.nums.push([r.text.trim(),Math.round(r.confidence)]);
        // 文字の数より読めた数字が少ない時は、先頭の「¥」を外して読み直す
        const big=o.s.box.filter(b=>b.h>H*.55).sort((a,b)=>a.x0-b.x0), seen=(o.text.match(/\d/g)||[]).length;
        o.n=big.length;
        if(big.length>seen+1&&big.length>2){ const box=o.s.box.filter(b=>b.x0>=big[1].x0-2); const q=(await w.recognize(this.cut(flat.c,{...o.s,box,x0:big[1].x0},H,44))).data; o.nums.push([q.text.trim(),Math.round(q.confidence)]); }
        done+=L.length*.6/P.length; tick(Math.min(1,done/all)); }
    } finally { await w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''}); }
    // 文字の並びから紙の曲がり方を求め、右の金額と左の商品名の高さをそろえる
    const Q=[]; for(const s of L){ const t=s.box.filter(b=>b.h>H*.6).sort((a,b)=>a.x0-b.x0); for(let i=0;i+4<t.length;i+=2){ const v=t.slice(i,i+5), mx=v.reduce((a,b)=>a+(b.x0+b.x1)/2,0)/5, my=v.reduce((a,b)=>a+b.cy,0)/5; let p=0,q=0; for(const b of v){ const X=(b.x0+b.x1)/2-mx; p+=X*(b.cy-my); q+=X*X; } const sl=p/q; if(v[4].x1-v[0].x0>H*2.4&&Math.abs(sl)<.35) Q.push([(mx-flat.w/2)/(flat.w/2),(my-flat.h/2)/(flat.h/2),sl]); } }
    const f=(x,y)=>[1,x,x*x,y,x*y], solve=S=>{ const n=5, M=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>i===j&&i?S.length*.02+.5:0)); for(const [x,y,v] of S){ const a=f(x,y); for(let i=0;i<n;i++){ for(let j=0;j<n;j++) M[i][j]+=a[i]*a[j]; M[i][n]+=a[i]*v; } }
      for(let i=0;i<n;i++){ let p=i; for(let k=i+1;k<n;k++) if(Math.abs(M[k][i])>Math.abs(M[p][i])) p=k; [M[i],M[p]]=[M[p],M[i]]; if(Math.abs(M[i][i])<1e-9) return [0,0,0,0,0]; for(let k=0;k<n;k++) if(k!==i){ const e=M[k][i]/M[i][i]; for(let j=i;j<=n;j++) M[k][j]-=e*M[i][j]; } } return M.map((a,i)=>a[n]/a[i]); };
    let K=[0,0,0,0,0]; if(Q.length>7){ let S=Q; const md=Q.map(q=>q[2]).sort((a,b)=>a-b)[Q.length>>1]; S=Q.filter(q=>Math.abs(q[2]-md)<.15); K=solve(S); for(let i=0;i<3;i++){ const e=Q.map(q=>Math.abs(q[2]-f(q[0],q[1]).reduce((a,v,k)=>a+v*K[k],0))), lim=Math.max(.02,[...e].sort((a,b)=>a-b)[e.length>>1]*2.5); S=Q.filter((_,k)=>e[k]<=lim); if(S.length>7) K=solve(S); } }
    // 傾きを紙の中央から x まで足し合わせた分だけ、上下に動かす
    const lift=(x,y)=>{ const X=(x-flat.w/2)/(flat.w/2), Y=(y-flat.h/2)/(flat.h/2); return (K[0]*X+K[1]*X*X/2+K[2]*X**3/3+Y*(K[3]*X+K[4]*X*X/2))*flat.w/2; };
    return out.map(({s,...o})=>{ const t=s.box.filter(b=>b.h>H*.55), c=t.reduce((a,b)=>a+b.cy-lift((b.x0+b.x1)/2,b.cy),0)/t.length; return {...o,x1:Math.max(o.x1,s.x1/flat.w),cy:c/H}; }).sort((p,q)=>p.cy-q.cy);
  },
  sizes:[30,36,44,56],
};
