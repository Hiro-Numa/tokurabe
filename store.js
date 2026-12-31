// 家計簿の保存場所（IndexedDB）。比較とメモの保存（localStorage）とは別
// 形を変える時は VER を上げて、up に足す。前の版のデータは消さない
const Store={
  VER:1, dbp:null,
  open(){ return this.dbp ||= new Promise((ok,ng)=>{
    const r=indexedDB.open('tokurabe',this.VER);
    r.onupgradeneeded=e=>{ const d=r.result; if(e.oldVersion<1){ d.createObjectStore('receipts',{keyPath:'id'}); d.createObjectStore('images',{keyPath:'id'}); } };
    r.onsuccess=()=>{ r.result.onversionchange=()=>{ r.result.close(); this.dbp=null; }; ok(r.result); }; r.onerror=()=>ng(r.error); r.onblocked=()=>ng(new Error('blocked'));
  }).catch(e=>{ this.dbp=null; throw e; }); },
  async run(names,mode,fn){ const d=await this.open(); return new Promise((ok,ng)=>{ const t=d.transaction(names,mode); let v; const q=fn(...names.map(n=>t.objectStore(n))); if(q) q.onsuccess=()=>v=q.result; t.oncomplete=()=>ok(v); t.onerror=t.onabort=()=>ng(t.error||new Error('abort')); }); },
  all(){ return this.run(['receipts'],'readonly',s=>s.getAll()); },
  image(id){ return this.run(['images'],'readonly',s=>s.get(id)); },
  // 写真と中身は一緒に保存する。片方だけ残ることはない
  put(r,shots){ return this.run(['receipts','images'],'readwrite',(s,i)=>{ s.put(r); shots?.length?i.put({id:r.id,shots}):i.delete(r.id); }); },
  putMany(l){ return this.run(['receipts'],'readwrite',s=>{ l.forEach(r=>s.put(r)); }); },
  del(id){ return this.run(['receipts','images'],'readwrite',(s,i)=>{ s.delete(id); i.delete(id); }); },
  // 商品の code＝レシートの商品番号、raw＝読み取ったままの名前（次に同じ商品を読んだ時に、直した名前を使うため）
  // 1個の中身：量 n・単位 u・入り数 c。おかしい物は null
  size(v){ const ok=x=>typeof x==='number'&&x>0&&x<1e6; return v&&ok(v.n)&&ok(v.c)&&Object.hasOwn(FREE,v.u)?{n:v.n,u:v.u,c:v.c}:null; },
  // 外から来たデータ（控え・途中の下書き）を、決まった形にそろえる。おかしい物は null
  clean(r){
    if(!r||typeof r!=='object') return null;
    const str=(v,n=100)=>typeof v==='string'?v.slice(0,n):'', num=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e8?v:null;
    const id=v=>typeof v==='string'&&/^[\w-]{1,30}$/.test(v)?v:'';
    const day=str(r.date,10); if(!/^\d{4}-\d\d-\d\d$/.test(day)||Number.isNaN(Date.parse(day))) return null;
    if(num(r.total)===null||!/^[\w-]{1,60}$/.test(r.id||'')) return null;
    return {id:r.id,date:day,time:/^\d\d:\d\d$/.test(r.time)?r.time:'',store:str(r.store),regno:/^T\d{13}$/.test(r.regno)?r.regno:'',total:r.total,tax:num(r.tax),taxMode:['ex','in'].includes(r.taxMode)?r.taxMode:'',off:num(r.off),cat:id(r.cat),book:r.book==='my'?'my':'our', // 印のない前のレシートは OUR
      items:(Array.isArray(r.items)?r.items:[]).slice(0,300).map(i=>({name:str(i?.name),unit:num(i?.unit),qty:num(i?.qty),off:num(i?.off),amount:num(i?.amount),tax:['8','10'].includes(i?.tax)?i.tax:'',cat:id(i?.cat),...(/^\d{4,8}$/.test(i?.code)?{code:i.code}:{}),...(str(i?.raw)?{raw:str(i.raw)}:{}),...(this.size(i?.size)?{size:this.size(i.size)}:{})})),
      createdAt:num(r.createdAt/1e6)!==null?r.createdAt:Date.now(),updatedAt:num(r.updatedAt/1e6)!==null?r.updatedAt:0};
  },
};
