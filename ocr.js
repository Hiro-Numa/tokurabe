// 写真の文字読み取り。全部この端末の中で動く（写真はどこにも送らない）
let workerP=null;
function getWorker(){
  if(workerP) return workerP;
  const load=(async()=>{
    await new Promise((ok,ng)=>{ const s=document.createElement('script'); s.src='vendor/tesseract.min.js'; s.onload=ok; s.onerror=()=>ng(new Error('load')); document.head.append(s); });
    const v=new URL('vendor/',location.href).href;
    const w=await Tesseract.createWorker('jpn',1,{ workerPath:v+'worker.min.js', corePath:v.slice(0,-1), langPath:v.slice(0,-1), workerBlobURL:false });
    await w.setParameters({ tessedit_pageseg_mode:'11', user_defined_dpi:'200' });
    return w;
  })();
  // 通信が途中で止まった時に、待たせっぱなしにしない
  const limit=new Promise((_,ng)=>setTimeout(()=>ng(new Error('timeout')),90000));
  return workerP=Promise.race([load,limit]).catch(e=>{ workerP=null; throw e; });
}
// r＝読む範囲（元の写真の座標）
function prep(bmp,r){
  const k=Math.min(3, 1600/Math.max(r.w,r.h));
  const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(r.w*k)); c.height=Math.max(1,Math.round(r.h*k));
  const g=c.getContext('2d',{willReadFrequently:true}); g.imageSmoothingQuality='high';
  g.drawImage(bmp,r.x,r.y,r.w,r.h,0,0,c.width,c.height);
  const im=g.getImageData(0,0,c.width,c.height), d=im.data, h=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){ const y=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8; d[i]=y; h[y]++; }
  const n=d.length/4; let lo=0,hi=255,s=0;
  while(lo<254 && (s+=h[lo])<n*.02) lo++;
  s=0; while(hi>lo+1 && (s+=h[hi])<n*.02) hi--;
  for(let i=0;i<d.length;i+=4){ d[i]=d[i+1]=d[i+2]=(d[i]-lo)*255/(hi-lo); }
  g.putImageData(im,0,0); return c;
}
async function readPhoto(bmp,r,note=()=>{},live=()=>true){
  // 新しい読み取り（reader.js）を使い、動かない端末では前の読み取りにする
  try{ return await Reader.tag(bmp,r,()=>{},note,live); }catch(e){ if(!live()) return ''; console.warn('前の読み取りを使う',e); note(1); }
  return readOld(bmp,r);
}
async function readOld(bmp,r){
  const w=await getWorker(); await w.setParameters({ tessedit_pageseg_mode:'11', tessedit_char_whitelist:'' });
  return (await w.recognize(prep(bmp,r))).data.text;
}
