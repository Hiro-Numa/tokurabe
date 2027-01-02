// 写真の中の行を見つけて読む（PP-OCRv5 mobile）。画面が固まらないように、裏側（Worker）で動かす。写真はどこにも送らない
importScripts('vendor/pd/ort.wasm.min.js');
ort.env.wasm.numThreads=1; ort.env.wasm.wasmPaths=new URL('vendor/pd/',location.href).href;
let det,rec,dict,ready;
const base='vendor/pd/', SIZE={'ort-wasm-simd-threaded.wasm':14848852,'det.onnx':4826518,'rec.onnx':16534782}, ALL=Object.values(SIZE).reduce((a,b)=>a+b,0);
function init(){ return ready||=(async()=>{
  let got=0;
  const load=async f=>{ const r=await fetch(base+f); if(!r.ok) throw Error(f); const rd=r.body.getReader(), P=[]; for(;;){ const {done,value}=await rd.read(); if(done) break; P.push(value); got+=value.length; postMessage({load:Math.min(1,got/ALL)}); } const b=new Uint8Array(await new Blob(P).arrayBuffer()); if(b.length!==SIZE[f]) throw Error(f); return b; };
  const [w,d,r,c]=await Promise.all([...Object.keys(SIZE).map(load),fetch(base+'dict.json').then(x=>x.json())]);
  ort.env.wasm.wasmBinary=w; dict=['',...c,' ']; det=await ort.InferenceSession.create(d); rec=await ort.InferenceSession.create(r);
})(); }
const ctx=(w,h)=>{ const c=new OffscreenCanvas(w,h), g=c.getContext('2d',{willReadFrequently:true}); g.imageSmoothingQuality='high'; return [c,g]; };
// 行の枠（傾いた長方形）を見つける
async function find(b,side){
  const k=Math.min(1.5,side/Math.max(b.width,b.height)), w=Math.max(32,Math.round(b.width*k/32)*32), h=Math.max(32,Math.round(b.height*k/32)*32), n=w*h;
  const [,g]=ctx(w,h); g.drawImage(b,0,0,w,h); const d=g.getImageData(0,0,w,h).data, X=new Float32Array(n*3), M=[.485,.456,.406], S=[.229,.224,.225];
  for(let i=0;i<n;i++) for(let j=0;j<3;j++) X[j*n+i]=(d[i*4+2-j]/255-M[j])/S[j];
  const P=(await det.run({[det.inputNames[0]]:new ort.Tensor('float32',X,[1,3,h,w])}))[det.outputNames[0]].data, seen=new Uint8Array(n), out=[], sx=b.width/w, sy=b.height/h;
  for(let s=0;s<n;s++){ if(seen[s]||P[s]<=.3) continue; const st=[s], row=new Map(); seen[s]=1; let sum=0,cnt=0;
    while(st.length){ const p=st.pop(), x=p%w, y=(p/w)|0; sum+=P[p]; cnt++; const e=row.get(y); if(!e) row.set(y,[x,x]); else { if(x<e[0]) e[0]=x; if(x>e[1]) e[1]=x; }
      for(let a=-1;a<2;a++) for(let q=-1;q<2;q++){ const u=x+a,v=y+q,z=v*w+u; if(u>=0&&u<w&&v>=0&&v<h&&!seen[z]&&P[z]>.3){ seen[z]=1; st.push(z); } } }
    if(cnt<12||sum/cnt<.6) continue;
    const pts=[]; for(const [y,[a,z]] of row) pts.push([a*sx,y*sy],[(z+1)*sx,y*sy],[a*sx,(y+1)*sy],[(z+1)*sx,(y+1)*sy]);
    let m=null; for(let a=-45;a<45;a+=.5){ const t=a*Math.PI/180, C=Math.cos(t), N=Math.sin(t); let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; for(const [x,y] of pts){ const u=x*C+y*N, v=-x*N+y*C; if(u<x0)x0=u; if(u>x1)x1=u; if(v<y0)y0=v; if(v>y1)y1=v; } const A=(x1-x0)*(y1-y0); if(!m||A<m.A*.999) m={A,t,x0,x1,y0,y1}; }
    const W=m.x1-m.x0, H=m.y1-m.y0, e=W*H*.75/(W+H), u=(m.x0+m.x1)/2, v=(m.y0+m.y1)/2, C=Math.cos(m.t), N=Math.sin(m.t);
    if(Math.min(W,H)>=3) out.push({x:u*C-v*N,y:u*N+v*C,w:W+e*2,h:H+e*2,t:m.t}); }
  return out;
}
// 1行を読む。sx＝横に伸び縮み、grow＝まわりを広めに切る、con＝濃くする、left＝左を広く切る、part＝左側だけ、from＝右側だけ。切り方で抜ける字が変わるので、何通りか読んで比べる
const WAYS=[{},{sx:.85},{grow:.25},{con:1},{left:1.3},{part:.62},{from:.34},{from:.34,sx:1.35},{from:.34,sx:1.7},{from:.3,sx:1.5},{sx:1.35},{sx:1.7}];
async function line(b,o,{sx=1,grow=0,con=0,left=0,part=0,from=0}){
  if(part){ const c=o.w*(1-part)/2; o={...o,x:o.x-Math.cos(o.t)*c,y:o.y-Math.sin(o.t)*c,w:o.w*part}; }
  if(from){ const c=o.w*from/2; o={...o,x:o.x+Math.cos(o.t)*c,y:o.y+Math.sin(o.t)*c,w:o.w*(1-from)}; }
  if(left) o={...o,x:o.x-Math.cos(o.t)*o.h*left/2,y:o.y-Math.sin(o.t)*o.h*left/2,w:o.w+o.h*left};
  const H=48, k=H/(o.h*(1+grow)), W=Math.max(8,Math.min(3200,Math.round(k*(o.w+o.h*grow)*sx))), F=Math.max(W<150?160:320,W), n=F*H;
  const [c2,g2]=ctx(W*2,H*2); g2.translate(W,H); g2.scale(k*2*sx,k*2); g2.rotate(-o.t); g2.drawImage(b,-o.x,-o.y);
  const [,g]=ctx(W,H); g.drawImage(c2,0,0,W,H); const d=g.getImageData(0,0,W,H).data, X=new Float32Array(n*3);
  // その行の一番暗い所と明るい所をそろえる
  let lo=0, hi=255; if(con){ const q=[]; for(let i=0;i<d.length;i+=20) q.push(d[i+1]); q.sort((a,b)=>a-b); lo=q[q.length*.03|0]; hi=Math.max(lo+20,q[q.length*.7|0]); }
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) for(let j=0;j<3;j++){ let v=d[(y*W+x)*4+2-j]; if(con) v=Math.max(0,Math.min(255,(v-lo)*255/(hi-lo))); X[j*n+y*F+x]=v/127.5-1; }
  const r=(await rec.run({[rec.inputNames[0]]:new ort.Tensor('float32',X,[1,3,H,F])}))[rec.outputNames[0]], [,T,K]=r.dims, A=r.data; if(K!==dict.length) throw Error('dict');
  let s='',p=0,q=0,prev=0; for(let t=0;t<T;t++){ let m=0,v=-1; for(let i=0;i<K;i++){ const z=A[t*K+i]; if(z>v){ v=z; m=i; } } if(m&&m!==prev){ s+=dict[m]; p+=v; q++; } prev=m; }
  return {text:s,conf:q?Math.round(p/q*100):0};
}
let pic=null;
// find：写真の行を全部1回ずつ読む。more：頼まれた行だけ、切り方を変えて読み直す
onmessage=async({data:{id,bmp,side,more}})=>{
  try{ await init(); postMessage({load:1}); const L=[];
    if(more){ let n=0; for(const o of more){ const r=[]; for(const w of o.ways) r.push(await line(pic,o,WAYS[w])); L.push(r); postMessage({id,tick:++n/more.length}); } }
    else { pic?.close(); pic=bmp; const B=await find(pic,side); B.sort((a,b)=>a.y-b.y); let n=0, end=0, note=false;
      for(const o of B){
        // 合計の下は「軽減税率」の説明だけ分かればいいので、見つかったら終わり
        if(end&&o.y>end&&note) break;
        const r=await line(pic,o,{}); postMessage({id,tick:++n/B.length}); if(!r.text||r.conf<45) continue; L.push({...o,...r,alts:[]});
        if(/軽減|[減滅]税率|軽滅/.test(r.text)) note=true; if(/^合[計言]/.test(r.text)) end=Math.max(end,o.y+o.h*5); } }
    postMessage({id,done:L});
  }catch(e){ postMessage({id,error:String(e)}); }
};
