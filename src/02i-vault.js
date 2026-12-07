/* ---------- the vault: the guard on stored data, backups, and the archive ----------
   Cards live in the browser's local storage, which is small and which any copy of the board can write.
   This part keeps that safe in three ways, all inside the browser and the linked folder:

   1. The guard. Every save stamps the stored cards. A save by anything else, such as an older copy of the board
      left open in another tab, is noticed, and what that copy dropped is put back. A board that finds data from a
      newer version shows it and does not save.
   2. Backups. A copy of the cards is kept each day, and before anything that replaces them, in a database of this
      browser. With a linked folder, a full export also goes to backups/ once a day.
   3. The archive. Done cards older than a set number of days move out of local storage into that database.
      A short row stays behind for each, so XP, hours back and the Done count stay right.

   Nothing here is on a card or in board.json, so helpers read what they read before. */
const VAULT_OK=typeof indexedDB!=='undefined';
const vault={
  db:null,
  open(){
    if(this.db)return Promise.resolve(this.db);
    return new Promise((res,rej)=>{
      const r=indexedDB.open('work-kanban-vault',1);
      r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('snaps',{keyPath:'t'});d.createObjectStore('archive',{keyPath:'id'});d.createObjectStore('kv');};
      r.onsuccess=()=>{this.db=r.result;this.db.onversionchange=()=>{this.db.close();this.db=null;};res(this.db);};
      r.onerror=()=>rej(r.error);
    });
  },
  async tx(name,mode,fn){
    const db=await this.open();
    return new Promise((res,rej)=>{
      const t=db.transaction(name,mode);let q;
      try{q=fn(t.objectStore(name));}catch(e){rej(e);return;}
      t.oncomplete=()=>res(q?q.result:undefined);t.onerror=t.onabort=()=>rej(t.error);
    });
  },
  get(s,k){return this.tx(s,'readonly',o=>o.get(k));},
  all(s){return this.tx(s,'readonly',o=>o.getAll());},
  keys(s){return this.tx(s,'readonly',o=>o.getAllKeys());},
  put(s,v,k){return this.tx(s,'readwrite',o=>k===undefined?o.put(v):o.put(v,k));},
  putAll(s,list){return this.tx(s,'readwrite',o=>{for(const v of list)o.put(v);});},
  delAll(s,keys){return this.tx(s,'readwrite',o=>{for(const k of keys)o.delete(k);});}
};

/* ---------- the guard ---------- */
/* A short signature of the stored cards: their length and a hash over an even sample of the text. */
function sigOf(text){
  if(typeof text!=='string')return'0';
  let x=2166136261;const n=text.length,step=Math.max(1,Math.floor(n/4096));
  for(let i=0;i<n;i+=step){x^=text.charCodeAt(i);x=Math.imul(x,16777619);}
  return n+':'+(x>>>0).toString(36);
}
let shadowTimer=0;
function stampWrite(text){
  store.write(KEY.stamp,{v:DATA_V,sig:sigOf(text),at:new Date().toISOString(),app:APP_VERSION});
  clearTimeout(shadowTimer);shadowTimer=setTimeout(shadowSave,800);
}
function stampOf(){const st=store.read(KEY.stamp);return st&&typeof st==='object'?st:null;}
const RO_TEXT='A newer version of the board saved this data. This older copy shows it and does not save, so nothing is written over. Open the newer index.html.';
let roTold=false;
function roSay(){if(roTold)return;roTold=true;toast('This copy of the board does not save. Open the newer index.html.');}
/* What a card holds that a board from before 2.0 does not know, and so drops when it saves. */
function extOf(c){
  const e={},sb=c.steps.filter(s=>s.by).map(s=>[s.t,s.by,s.at||'']);
  if(c.links.length>1)e.links=c.links;
  if(c.context.length)e.context=c.context;
  if(c.blockers.length)e.blockers=c.blockers;
  if(c.team.length)e.team=c.team;
  if(c.sources.length)e.sources=c.sources;
  if(sb.length)e.sb=sb;
  if(c.back)e.back=c.back;
  if(Object.keys(c.track).length)e.track=c.track;
  if(c.tidy)e.tidy=c.tidy;
  /* Since 2.3: the crew record, and what a step holds beyond its text, tick and closer. A 2.2 board drops both. */
  if(c.crew)e.crew=c.crew;
  const sx=c.steps.filter(s=>s.w||s.dr||s.x||s.ck).map(s=>[s.t,s.w||'',s.dr?1:0,s.x||0,s.ck||null]);if(sx.length)e.sx=sx;
  return Object.keys(e).length?e:null;
}
function extAll(){const m={};for(const c of S.cards.values()){const e=extOf(c);if(e)m[c.id]=e;}return m;}
function shadowSave(){
  if(!VAULT_OK||store.ro)return;
  const t=new Date().toISOString(),ext=extAll(),tidy={};
  for(const id of Object.keys(ext))if(ext[id].tidy)tidy[id]=ext[id].tidy;
  vault.put('kv',{t,ext},'shadow').catch(()=>{});
  /* 2.0 and 2.1 also write "shadow", and theirs has no tidy records. This one only 2.2 and later write. */
  vault.put('kv',{t,tidy},'shadow3').catch(()=>{});
  /* 2.2 writes "shadow" and "shadow3" too, without the crew parts. This one only 2.3 and later write. */
  const crew={};for(const id of Object.keys(ext))if(ext[id].crew||ext[id].sx)crew[id]={...(ext[id].crew?{crew:ext[id].crew}:{}),...(ext[id].sx?{sx:ext[id].sx}:{})};
  vault.put('kv',{t,crew},'shadow4').catch(()=>{});
}
/* The copy to repair from: the fields an older board drops, with the tidy records from this version's own copy. */
async function shadowGet(){
  let sh=null,s3=null,s4=null;try{sh=await vault.get('kv','shadow');s3=await vault.get('kv','shadow3');s4=await vault.get('kv','shadow4');}catch(e){}
  const ext={};
  if(sh&&sh.ext&&typeof sh.ext==='object')for(const id of Object.keys(sh.ext))ext[id]={...sh.ext[id]};
  if(s3&&s3.tidy&&typeof s3.tidy==='object')for(const id of Object.keys(s3.tidy))if(!(ext[id]&&ext[id].tidy))ext[id]={...(ext[id]||{}),tidy:s3.tidy[id]};
  if(s4&&s4.crew&&typeof s4.crew==='object')for(const id of Object.keys(s4.crew)){const x=s4.crew[id]||{},o=ext[id]={...(ext[id]||{})};if(x.crew&&!o.crew)o.crew=x.crew;if(x.sx&&!o.sx)o.sx=x.sx;}
  return ext;
}
/* Which cards in a stored text an older board wrote, and how old. Every board from 2.0 on stores a "links" list on
   each card, empty or not, and no 1.x board does: those cards are generation 1. Every board from 2.2 on stores a
   "tidy" key on each card, null or not: a card with "links" and without it is generation 2, written by 2.0 or 2.1.
   Every board from 2.3 on stores a "crew" key the same way: a card with "tidy" and without it is generation 3,
   written by 2.2. A card with all three was written by this generation and is never "repaired": what it holds is
   the person's own change. */
function oldWrote(text){
  const ids=new Map();
  try{const a=JSON.parse(text);if(Array.isArray(a))for(const c of a)if(c&&typeof c==='object'&&typeof c.id==='string'){
    if(!('links' in c))ids.set(c.id,1);else if(!('tidy' in c))ids.set(c.id,2);else if(!('crew' in c))ids.set(c.id,3);}}catch(e){}
  return ids;
}
/* Put back what an older writer dropped, on the cards it wrote. Each test matches the mark such a writer leaves: the
   whole list gone, or only the first link kept. A 2.0 or 2.1 board drops one thing only, the tidy record. */
function repairFrom(ext,old){
  const undo=[];
  for(const id of Object.keys(ext||{})){
    const c=S.cards.get(id),e=ext[id],gen=old?old.get(id):0;if(!c||!e||!gen)continue;
    const fix={};
    if(gen<=2&&e.tidy&&!c.tidy)fix.tidy=e.tidy;
    if(e.crew&&!c.crew)fix.crew=e.crew;
    /* Step extras go back by step text, onto steps that are still there, and only when the card has none left. */
    const sxFix=steps=>{if(!e.sx||steps.some(s=>s.w||s.dr||s.x||s.ck))return null;const m=new Map(e.sx.map(x=>[x[0],x]));let hit=false;
      const out=steps.map(s=>{const x=m.get(s.t);if(!x)return s;const o={...s};if(x[1])o.w=x[1];if(x[2])o.dr=1;if(x[3])o.x=x[3];if(x[4]&&s.d)o.ck=x[4];hit=true;return o;});return hit?out:null;};
    if(gen>=2){const st=sxFix(c.steps);if(st)fix.steps=st;if(!Object.keys(fix).length)continue;undo.push(c);S.cards.set(id,norm(id,{...c,...fix}));continue;}
    if(e.links&&c.links.length===1&&e.links[0]&&c.links[0].u===e.links[0].u)fix.links=e.links;
    if(e.context&&!c.context.length)fix.context=e.context;
    if(e.blockers&&!c.blockers.length)fix.blockers=e.blockers;
    if(e.team&&!c.team.length)fix.team=e.team;
    if(e.sources&&!c.sources.length)fix.sources=e.sources;
    if(e.back&&!c.back)fix.back=e.back;
    if(e.track){const tk={...e.track,...c.track};if(JSON.stringify(tk)!==JSON.stringify(c.track))fix.track=tk;}
    if(e.sb&&c.steps.some(s=>s.d)&&!c.steps.some(s=>s.by)){
      const by=new Map(e.sb.map(x=>[x[0],x]));
      fix.steps=c.steps.map(s=>{const x=by.get(s.t);return s.d&&x?{...s,by:x[1],at:x[2]||undefined}:s;});
      if(!fix.steps.some(s=>s.by))delete fix.steps;
    }
    {const st=sxFix(fix.steps||c.steps);if(st)fix.steps=st;}
    if(!Object.keys(fix).length)continue;
    undo.push(c);S.cards.set(id,norm(id,{...c,...fix}));
  }
  return undo;
}
function guardTell(undo){
  if(!undo.length)return;
  const n=undo.length;
  persist();render();
  notes.guard={text:'An older copy of the board saved over '+n+(n===1?' card':' cards')+'. The board put back what that copy dropped. If an older tab is open, close it.',
    act:{label:'Got it',fn:()=>{notes.guard=null;paintNotice();}}};
  paintNotice();logGuard(n);
}
function logGuard(n){try{const g=store.read('wk-guard-log')||[];g.push({t:new Date().toISOString(),n});store.write('wk-guard-log',g.slice(-20));}catch(e){}}
function stampNow(){const raw=store.raw(KEY.cards);if(raw!=null&&!dirty)store.write(KEY.stamp,{v:DATA_V,sig:sigOf(raw),at:new Date().toISOString(),app:APP_VERSION});}
/* At start: was the stored board last written by this version? raw and st are the stored cards and their stamp as
   they stood before this page changed anything. If something else wrote the cards, repair from the copy in the vault. */
async function guardBoot(raw,st){
  if(store.ro){notes.conn=RO_TEXT;paintNotice();return;}
  if(!st){
    /* First run of this version on this data. Keep the stored text exactly as the older version left it. */
    if(raw&&raw.length>2)await snap('upgrade',raw);
    if(!stampOf())stampNow();
    shadowSave();return;
  }
  const older=raw&&raw.length>2&&verLess(st.app,APP_VERSION);
  if(raw!=null&&(st.sig!==sigOf(raw)||older)&&VAULT_OK){
    /* Something else wrote the cards, or an older version that stamps its saves, such as 2.1, wrote them last.
       Keep the text as it was left, then put back what that writer drops. On a first upgrade there is nothing in
       this version's own copy yet, so nothing is put back and no notice shows. */
    if(older)await snap('upgrade',raw);
    const undo=repairFrom(await shadowGet(),oldWrote(raw));
    if(undo.length){await snap('before repair',raw);guardTell(undo);}
    else stampNow();
  }
  shadowSave();
}
function verLess(a,b){
  const p=v=>String(v||'').split('.').map(x=>parseInt(x,10)||0),x=p(a),y=p(b);
  for(let i=0;i<3;i++){if((x[i]||0)<(y[i]||0))return true;if((x[i]||0)>(y[i]||0))return false;}
  return false;
}
/* While open: another writer saved. If it did not stamp its save, it is an older copy. The cards as they stood in
   this tab just before are the reference. */
let foreign=null,foreignTimer=0,foreignText='';const stampSeen=new Set(),foreignSigs=[];
/* Another tab stamped a save. A stamp from a newer version makes this copy stop saving at once. */
function stampHeard(text){
  let v=null;try{v=JSON.parse(text);}catch(e){}
  if(!v||typeof v!=='object')return;
  /* A stamp from an older version, such as 2.1 open in another tab, does not vouch for its save: that writer drops the
     tidy record, so its save is checked like an unstamped one. */
  if(typeof v.sig==='string'&&!verLess(v.app,APP_VERSION)){stampSeen.add(v.sig);if(stampSeen.size>200)stampSeen.delete(stampSeen.values().next().value);}
  if(+v.v>DATA_V&&!store.ro){store.ro=true;notes.conn=RO_TEXT;paintNotice();}
}
function guardBefore(){if(!foreign)foreign=extAll();}
function guardAfter(text){
  foreignSigs.push(sigOf(text));foreignText=text;
  clearTimeout(foreignTimer);
  foreignTimer=setTimeout(()=>{
    const ref=foreign,sigs=foreignSigs.splice(0),text=foreignText;foreign=null;foreignText='';if(!ref||store.ro)return;
    /* A save by this version is followed by its stamp. A save with no stamp came from an older copy. */
    if(sigs.every(s=>stampSeen.has(s)))return;
    const undo=repairFrom(ref,oldWrote(text));
    if(undo.length)guardTell(undo);else stampNow();
  },300);
}

/* ---------- backups in this browser ---------- */
const SNAP_KEEP={daily:10,other:10};
let snapList=[];
async function snap(why,raw){
  if(!VAULT_OK)return null;
  const text=typeof raw==='string'?raw:JSON.stringify([...S.cards.values()]);
  let n=0;try{const a=JSON.parse(text);n=Array.isArray(a)?a.length:0;}catch(e){}
  const rec={t:new Date().toISOString(),why,n,app:APP_VERSION,cards:text};
  try{
    await vault.put('snaps',rec);
    const all=(await vault.all('snaps')).sort((a,b)=>b.t.localeCompare(a.t)),drop=[];let d=0,o=0;
    for(const s of all){if(s.why==='daily'?++d>SNAP_KEEP.daily:++o>SNAP_KEEP.other)drop.push(s.t);}
    if(drop.length)await vault.delAll('snaps',drop);
    snapList=all.filter(s=>!drop.includes(s.t)).map(s=>({t:s.t,why:s.why,n:s.n,app:s.app,size:s.cards.length}));
    return rec.t;
  }catch(e){return null;}
}
async function loadSnaps(){
  if(!VAULT_OK)return[];
  try{snapList=(await vault.all('snaps')).sort((a,b)=>b.t.localeCompare(a.t)).map(s=>({t:s.t,why:s.why,n:s.n,app:s.app,size:s.cards.length}));}catch(e){snapList=[];}
  return snapList;
}
async function dailySnap(){
  if(!VAULT_OK||store.ro||!S.cards.size)return;
  await loadSnaps();
  const last=snapList.find(s=>s.why==='daily');
  if(!last||Date.now()-Date.parse(last.t)>20*3600e3)await snap('daily');
}
/* Put the board back as a backup has it. The board as it is now is kept first, so this can be undone. */
async function restoreSnap(t){
  let rec=null;try{rec=await vault.get('snaps',t);}catch(e){}
  if(!rec){toast('That backup could not be read.');return false;}
  let list=null;try{list=JSON.parse(rec.cards);}catch(e){}
  if(!Array.isArray(list)){toast('That backup could not be read.');return false;}
  flush();
  const undoT=await snap('before restore');
  /* A card that differs from the backup is put back and marked as changed now, so every open tab takes it. */
  const keep=new Set(),now=new Date().toISOString();
  for(const d of list){
    if(!d||typeof d!=='object')continue;const id=okId(d.id);if(!id||keep.has(id))continue;keep.add(id);S.gone.delete(id);
    const next=norm(id,d),cur=S.cards.get(id);
    if(!cur||JSON.stringify(cur)!==JSON.stringify(next))S.cards.set(id,{...next,updatedAt:now});
  }
  for(const id of [...S.cards.keys()])if(!keep.has(id))forget(id);
  if(ed)closeSheet(true);
  dirty=true;flush();render();paintHeld();syncDirty();
  toast('Board put back as it was on '+fmtWhen(rec.t)+'.',undoT?{label:'Undo',id:'toast-unrestore',fn:()=>restoreSnap(undoT)}:null);
  if(pn&&pn.kind==='set')paintSettings();
  return true;
}
async function downloadSnap(t){
  let rec=null;try{rec=await vault.get('snaps',t);}catch(e){}
  if(!rec)return;
  let cards=[];try{cards=JSON.parse(rec.cards);}catch(e){}
  const f={app:'work-kanban',version:1,kind:'export',exportedAt:rec.t,board:{name:CFG.name,unit:CFG.unit,areas:CFG.areas.map(a=>({key:a.key,name:a.name,c:a.c,ico:a.ico,was:a.was||[]}))},cards};
  saveFile(JSON.stringify(f,null,2),slug(CFG.name)+'-backup-'+rec.t.slice(0,16).replace(/[:T]/g,'-')+'.json');
}
function saveFile(text,name){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const a=h('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function fmtWhen(iso){const d=new Date(iso);return isNaN(d)?'':d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}

/* ---------- how full the browser's storage is ---------- */
/* Browsers give a page about 5 million characters of local storage. Pages opened as files share one store. */
const SPACE_MAX=5200000;
function spaceUsed(){
  let n=0;
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);n+=k.length+(localStorage.getItem(k)||'').length;}}catch(e){}
  return{chars:n,share:Math.min(1,n/SPACE_MAX)};
}
function paintSpace(){
  const u=spaceUsed(),pct=Math.round(u.share*100);
  const was=notes.space?notes.space.text:'';
  notes.space=u.share>=.7?{text:'The board has used '+pct+' % of the space this browser gives it. Move older Done cards to the archive, or export and clear cards you no longer need.',
    act:{label:'Open Settings',fn:()=>openSettings()}}:null;
  if(was!==(notes.space?notes.space.text:''))paintNotice();
  return u;
}

/* ---------- the archive ---------- */
/* One short row stays in local storage for each archived card: enough to count it and to find it again. */
const LED={rows:new Map(),keep:{},told:false};
function ledRow(c){
  const w=helperWork(c),cyc=c.track.k&&c.track.f?Math.max(0,(Date.parse(c.track.f)-Date.parse(c.track.k))/3600e3):-1;
  return{id:c.id,title:c.title,doneAt:c.doneAt,type:c.type,area:c.area,xp:c.xp,value:c.value,hs:w.steps,hf:w.files,hn:w.notes,who:(c.back&&c.back.why==='done'?c.back.by:'')||c.track.by||c.who||'',cyc:Math.round(cyc*100)/100,
    ds:c.steps.filter(s=>s.d).length,sn:c.steps.length};
}
function loadLedger(){
  const raw=store.read(KEY.ledger);LED.rows=new Map();LED.keep={};LED.told=false;
  if(!raw||typeof raw!=='object')return;
  const s=(v,m)=>typeof v==='string'?v.slice(0,m):'',n=v=>Number.isFinite(+v)?+v:0;
  if(Array.isArray(raw.rows))for(const r of raw.rows){
    if(!Array.isArray(r))continue;const id=okId(r[0]);if(!id)continue;
    LED.rows.set(id,{id,title:s(r[1],300)||'Untitled',doneAt:s(r[2],40),type:TY[r[3]]?r[3]:'action',area:s(r[4],40),xp:Math.max(0,n(r[5])),value:Math.max(0,n(r[6])),hs:Math.max(0,n(r[7])),hf:Math.max(0,n(r[8])),hn:Math.max(0,n(r[9])),who:s(r[10],40),cyc:n(r[11]),
      /* since 2.3: steps closed and steps in all. A line from before has neither, and counts as before. */
      ds:r.length>12?Math.max(0,n(r[12])):-1,sn:r.length>13?Math.max(0,n(r[13])):0});
  }
  if(raw.keep&&typeof raw.keep==='object')for(const [k,v] of Object.entries(raw.keep).slice(0,500))if(typeof v==='string')LED.keep[k]=v;
  LED.told=!!raw.told;
}
function saveLedger(){
  return store.write(KEY.ledger,{v:1,told:LED.told,keep:LED.keep,
    rows:[...LED.rows.values()].map(r=>[r.id,r.title,r.doneAt,r.type,r.area,r.xp,r.value,r.hs,r.hf,r.hn,r.who,r.cyc,...(r.ds>=0?[r.ds,r.sn]:[])])});
}
function heldIds(){const m=new Set();for(const x of S.held||[])if(x&&x.id)m.add(x.id);return m;}
let sweeping=false;
/* Move Done cards older than the set number of days into the archive. A card leaves the board only after its copy
   in the archive has been read back. */
async function sweepArchive(manual){
  if(sweeping||!VAULT_OK||store.ro||!CFG.keepDays)return 0;
  const run=async()=>{
    const now=Date.now(),cut=now-CFG.keepDays*864e5,held=heldIds();
    for(const [id,t] of Object.entries(LED.keep))if(now-Date.parse(t)>CFG.keepDays*864e5)delete LED.keep[id];
    const pick=[...S.cards.values()].filter(c=>c.status==='done'&&c.doneAt&&Date.parse(c.doneAt)<cut&&!backOpen(c)&&!held.has(c.id)&&!LED.keep[c.id]&&!(ed&&ed.id===c.id));
    if(!pick.length)return 0;
    flush();
    const at=new Date().toISOString();
    await vault.putAll('archive',pick.map(c=>({...c,archivedAt:at})));
    const have=new Map((await vault.all('archive')).map(c=>[c.id,c.updatedAt]));
    const ok=pick.filter(c=>{const cur=S.cards.get(c.id);return cur&&cur.updatedAt===c.updatedAt&&cur.status==='done'&&have.get(c.id)===c.updatedAt;});
    if(!ok.length)return 0;
    const first=!LED.told;
    for(const c of ok)LED.rows.set(c.id,ledRow(c));
    LED.told=true;
    if(!saveLedger()){for(const c of ok)LED.rows.delete(c.id);LED.told=!first;return 0;}
    for(const c of ok)forget(c.id);
    dirty=true;flush();render();syncDirty();paintSpace();
    if(first||manual)toast('Moved '+ok.length+(ok.length===1?' Done card':' Done cards')+' older than '+CFG.keepDays+' days to the archive. They still count.',{label:'Open',id:'toast-arch',fn:()=>openArchive('')});
    if(pn&&pn.kind==='set')paintSettings();
    return ok.length;
  };
  sweeping=true;
  try{
    if(navigator.locks&&navigator.locks.request)return await navigator.locks.request('wk-archive',{ifAvailable:true},l=>l?run():0);
    return await run();
  }catch(e){return 0;}
  finally{sweeping=false;}
}
/* Bring a card back from the archive to the Done lane. It stays on the board for the set number of days. */
async function unarchive(id){
  let c=null;try{c=await vault.get('archive',id);}catch(e){}
  if(!c){toast('That card could not be read from the archive.');return false;}
  const {archivedAt,...card}=c;
  LED.rows.delete(id);LED.keep[id]=new Date().toISOString();saveLedger();
  S.gone.delete(id);S.cards.set(id,norm(id,card));persist();render();syncDirty();
  try{await vault.delAll('archive',[id]);}catch(e){}
  return true;
}
async function archivedCards(){
  if(!VAULT_OK)return[];
  try{return(await vault.all('archive')).map(({archivedAt,...c})=>c);}catch(e){return[];}
}
function archiveMatches(q){
  const k=(q||'').toLowerCase();
  return[...LED.rows.values()].filter(r=>!S.cards.has(r.id)&&(!k||(r.title+' '+r.who+' '+(AR[r.area]?AR[r.area].name:'')).toLowerCase().includes(k))).sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||''));
}
/* The row under the Done lane. */
function paintFoot(o,isDone,hidden){
  if(!o.foot)return;
  const arch=isDone?archiveMatches(''):[],hit=isDone&&S.query?archiveMatches(S.query).length:0;
  const sig=isDone?hidden+'|'+arch.length+'|'+hit+'|'+S.query:'';
  if(sig===o.footSig)return;o.footSig=sig;
  o.foot.textContent='';o.foot.hidden=!isDone||(!hidden&&!arch.length);
  /* With a row under it, the lane hands that row the space it keeps clear of the New card button. */
  o.root.classList.toggle('has-foot',!o.foot.hidden);
  if(o.foot.hidden)return;
  if(hidden>0)o.foot.append(h('button',{class:'foot-b',type:'button',id:'done-more',onclick:()=>{S.doneShow+=30;sfx.tap();render();}},'Show '+Math.min(30,hidden)+' more',h('small',{text:hidden+' not shown'})));
  if(arch.length)o.foot.append(h('button',{class:'foot-b',type:'button',id:'done-arch',onclick:()=>{sfx.tap();openArchive(S.query);}},ico(I.inbox,14),
    arch.length.toLocaleString()+' in the archive',S.query?h('small',{text:hit+(hit===1?' matches':' match')+' your search'}):null));
}
let archQ='',archShow=60,archOpen='';
function openArchive(q){
  archQ=q||'';archShow=60;archOpen='';
  openPanel('arch','Archive','Done cards older than '+(CFG.keepDays||30)+' days. They still count toward XP, hours back and Done.');
  paintArchive();
}
function paintArchive(){
  if(!pn||pn.kind!=='arch')return;
  const keepTop=pbody.scrollTop,focus=document.activeElement&&document.activeElement.id==='arch-q';
  pbody.textContent='';
  const q=h('input',{class:'f-in',id:'arch-q',type:'search',placeholder:'Search the archive',value:archQ,'aria-label':'Search the archive'});
  q.addEventListener('input',()=>{archQ=q.value;archShow=60;paintArchive();});
  const rows=archiveMatches(archQ);
  const sec=h('div',{class:'sec'},q,h('p',{class:'hint',id:'arch-count',text:rows.length.toLocaleString()+(rows.length===1?' card':' cards')+(archQ?' match':' in the archive')+'. Restore puts a card back in the Done lane.'}));
  const list=h('div',{class:'lw-list',id:'arch-list'});
  for(const r of rows.slice(0,archShow)){
    const meta=[r.doneAt?'Done '+fmtDate(new Date(r.doneAt)):'',AR[r.area]?AR[r.area].name:'',r.who].filter(Boolean).join(' · ');
    const row=h('div',{class:'lw arch-row','data-id':r.id},
      h('button',{class:'arch-open',type:'button','aria-expanded':archOpen===r.id?'true':'false',onclick:()=>{archOpen=archOpen===r.id?'':r.id;paintArchive();}},h('b',{text:r.title}),h('small',{text:meta})),
      h('button',{class:'btn plain sm',type:'button',onclick:async()=>{if(await unarchive(r.id)){sfx.forward();toast('"'+r.title+'" is back in the Done lane.');paintArchive();}}},ico(I.undo,14),'Restore'));
    list.append(row);
    if(archOpen===r.id){const box=h('div',{class:'arch-card',id:'arch-card',text:'Reading the card…'});list.append(box);showArchived(r.id,box);}
  }
  sec.append(list);
  if(rows.length>archShow)sec.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',onclick:()=>{archShow+=60;paintArchive();}},'Show 60 more')));
  if(!rows.length)sec.append(emptyLine(archQ?'Nothing in the archive matches.':'The archive is empty. Done cards move here after '+(CFG.keepDays||30)+' days.'));
  pbody.append(sec);pbody.scrollTop=keepTop;
  if(focus){const el=$('#arch-q');el.focus();el.setSelectionRange(el.value.length,el.value.length);}
}
/* A plain reading view of one archived card. Text only, so nothing a helper wrote can act as markup. */
async function showArchived(id,box){
  let c=null;try{c=await vault.get('archive',id);}catch(e){}
  if(!box.isConnected)return;
  box.textContent='';
  if(!c){box.textContent='This card could not be read from the archive.';return;}
  const add=(label,text)=>{if(text)box.append(h('div',{class:'arch-f'},h('span',{class:'lab',text:label}),h('div',{class:'arch-t',text})));};
  const n=norm(id,c);
  add('Description',n.note);
  add('Steps',n.steps.map(s=>(s.d?'Done: ':'Open: ')+s.t+(s.by?' ('+s.by+')':'')).join('\n'));
  add('Agent notes',n.agent.map(a=>a.by+', '+fmtWhen(a.t)+'\n'+a.text).join('\n\n'));
  add('Links',n.links.map(l=>l.u).join('\n'));
  add('Folder',n.folder);
  add('Files',n.files.map(f=>f.name).join('\n'));
  add('Sources',n.sources.map(s=>s.id+': '+[s.kind,s.who,s.when,s.where,s.what].filter(Boolean).join(', ')).join('\n'));
  if(!box.children.length)box.textContent='This card has a title and nothing else.';
}

/* ---------- a full export: the cards on the board and the cards in the archive ---------- */
async function fullExport(){
  flush();
  const f=boardFile(false),old=await archivedCards(),have=new Set(f.cards.map(c=>c.id));
  f.cards=f.cards.concat(old.filter(c=>c&&c.id&&!have.has(c.id)).map(c=>norm(c.id,c)));
  return f;
}
/* Once a day, with a linked folder, a full export goes to backups/ there. The newest seven are kept. */
async function folderBackup(){
  if(!SY.dir||store.ro)return false;
  const day=dayKey(new Date());
  if(SY.backupDay===day)return false;
  try{
    const d=await SY.dir.getDirectoryHandle('backups',{create:true}),name='board-'+day+'.json';
    let have=false;const names=[];
    for await(const [n,hd] of d.entries()){if(hd.kind!=='file'||!/^board-\d{4}-\d{2}-\d{2}\.json$/.test(n))continue;names.push(n);if(n===name)have=true;}
    if(!have&&S.cards.size+LED.rows.size>0){await writeText(d,name,JSON.stringify(await fullExport(),null,1));names.push(name);}
    names.sort();for(const n of names.slice(0,Math.max(0,names.length-7)))try{await d.removeEntry(n);}catch(e){}
    SY.backupDay=day;SY.backupName=names.length?names[names.length-1]:'';
    if(pn&&pn.kind==='set')paintSettings();
    return!have;
  }catch(e){return false;}
}

/* ---------- Settings: backups, storage and the archive ---------- */
function vaultSettings(){
  const u=paintSpace(),pct=Math.round(u.share*100),said=pct<1?'Under 1 %':pct+' %';
  const bar=h('div',{class:'meter'+(u.share>=.7?' warn':''),id:'set-space',role:'img','aria-label':'Browser storage '+pct+' % used'},h('i',{style:'width:'+Math.max(1,pct)+'%'}));
  const sec=h('div',{class:'sec',id:'set-vault'},h('h4',{text:'Backups and storage'}),bar,
    h('p',{class:'hint',id:'set-space-t',text:said+' of this browser\'s space for the board is used, by '+S.cards.size.toLocaleString()+' cards on the board'+(LED.rows.size?' and '+LED.rows.size.toLocaleString()+' archived':'')+'. The board warns you at 70 %.'}));
  if(!VAULT_OK){sec.append(h('p',{class:'hint',text:'This browser does not let the board keep backups or an archive. Export a backup by hand.'}));return sec;}
  /* archive */
  const keep=h('select',{class:'f-in',id:'set-keep','aria-label':'Days a Done card stays on the board'},[[14,'14 days'],[30,'30 days'],[60,'60 days'],[90,'90 days'],[0,'Keep every card on the board']].map(([v,n])=>h('option',{value:String(v),text:n})));
  keep.value=String(CFG.keepDays);
  keep.addEventListener('change',()=>{CFG.keepDays=+keep.value;saveCfg();sfx.tap();paintSettings();if(CFG.keepDays)sweepArchive(true);});
  sec.append(fld('Move Done cards to the archive after',keep,'Archived cards leave the board and board.json, and keep counting toward XP, hours back and Done. Open them from the row under the Done lane. An export holds them too.'));
  if(LED.rows.size)sec.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'set-arch',onclick:()=>openArchive('')},ico(I.inbox),'Open the archive ('+LED.rows.size.toLocaleString()+')')));
  /* backups */
  const list=h('div',{class:'lw-list',id:'set-snaps'});
  const why={daily:'daily copy',upgrade:'before the upgrade','before restore':'before a restore','before import':'before an import','before clear':'before the board was cleared','before repair':'before a repair'};
  const fill=()=>{
    list.textContent='';
    for(const s of snapList.slice(0,snapShow)){
      const rb=twoTap(h('button',{class:'btn plain sm',type:'button'},ico(I.undo,14),'Restore'),'Tap again to restore',()=>restoreSnap(s.t));
      list.append(h('div',{class:'lw snap-row','data-t':s.t},h('span',{class:'lw-main'},h('b',{text:fmtWhen(s.t)}),h('small',{text:s.n.toLocaleString()+(s.n===1?' card':' cards')+' · '+(why[s.why]||s.why)})),
        h('span',{class:'acts'},h('button',{class:'btn plain sm',type:'button','aria-label':'Download this backup',onclick:()=>downloadSnap(s.t)},ico(I.down,14)),rb)));
    }
    if(!snapList.length)list.append(emptyLine('No backups yet. The first is made within a minute of opening the board.'));
    if(snapList.length>snapShow)list.append(h('button',{class:'btn plain sm',type:'button',onclick:()=>{snapShow=40;fill();}},'Show all '+snapList.length));
  };
  fill();loadSnaps().then(fill);
  sec.append(fld('Backups in this browser',list),
    h('p',{class:'hint',id:'set-fb',text:CFG.sync.linked?(SY.backupName?'A full export also goes to backups/ in the linked folder once a day. Newest: '+SY.backupName+'.':'A full export also goes to backups/ in the linked folder once a day.')
      :'These backups live in this browser. Link a folder and a full export also goes to backups/ there once a day, outside the browser.'}));
  return sec;
}
let snapShow=5;
function openSettings(){const b=$('#set-btn');if(b)b.click();}

/* ---------- start ---------- */
function vaultBoot(raw,st){
  guardBoot(raw,st).then(()=>dailySnap()).catch(()=>{});
  paintSpace();
  setTimeout(()=>sweepArchive(false),4000);
  setInterval(()=>{dailySnap().catch(()=>{});sweepArchive(false);paintSpace();},3600e3);
}
