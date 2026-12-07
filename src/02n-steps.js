
/* ---------- step order, and ready-made steps ----------
   Steps read as a timeline: what is done, in the order it was done, then what is next, in the order work goes:
   plan, gather, check, make, review, send, follow up, close. The board does not shuffle a list the person laid out.
   It only finds the place of a step that changed: one just ticked, one opened again, one added. "Sort" puts the
   whole list in order on request. A card whose steps the person moved by hand keeps their order until they sort. */
const PH_W={plan:0,scope:0,define:0,agree:0,clarify:0,outline:0,list:0,
  pull:1,get:1,collect:1,find:1,gather:1,download:1,export:1,read:1,ask:1,request:1,book:1,open:1,look:1,
  check:2,compare:2,chart:2,analyse:2,analyze:2,measure:2,test:2,count:2,sort:2,verify:2,inspect:2,calculate:2,score:2,
  write:3,draft:3,build:3,make:3,create:3,prepare:3,fix:3,update:3,design:3,summarise:3,summarize:3,
  review:4,approve:4,sign:4,pick:4,decide:4,proofread:4,
  send:5,share:5,email:5,message:5,post:5,publish:5,submit:5,present:5,deliver:5,ship:5,release:5,notify:5,tell:5,
  follow:6,chase:6,remind:6,nudge:6,wait:6,
  close:7,file:7,archive:7,log:7,record:7,save:7,thank:7};
const PH_NAME=['Plan','Gather','Check','Make','Review','Send','Follow up','Close'];
/* The stage of work a step belongs to, from its first words. -1 when the board cannot tell. */
function stepPhase(t){
  const s=String(t||'').toLowerCase().replace(/^(?:then|next|and|finally|first|\d+[.)])[\s,]+/,'').trim();
  if(/^check back\b/.test(s))return 6;
  if(/^get (?:the |an? )?(?:approval|sign-?off|go-ahead)\b/.test(s)||/^ask .*\b(?:approve|approval|sign-?off)\b/.test(s))return 4;
  if(/^write (?:down|up) what (?:was|we) learned\b/.test(s))return 7;
  const w=(s.match(/^[a-z]+/)||[''])[0],l=ORD.w[w];
  /* The person's own habit beats the table, once they placed that first word by hand three times. */
  if(l&&l[1]>=3)return Math.max(0,Math.min(7,Math.round(l[0]/l[1]*7)));
  return w in PH_W?PH_W[w]:-1;
}
/* What the board learns from steps the person moves by hand: for each first word, where in the open steps they
   put it, from 0 for first to 1 for last. Kept in this browser. */
const ORD={w:{},n:0};
function loadOrder(){const r=store.read(KEY.order),o=r&&typeof r==='object'&&r.w&&typeof r.w==='object'?r.w:{};ORD.w={};ORD.n=r&&r.n>0?Math.floor(r.n):0;
  for(const [k,v] of Object.entries(o).slice(0,300))if(/^[a-z]{2,24}$/.test(k)&&Array.isArray(v)&&v[1]>0&&v[0]>=0&&v[0]<=v[1])ORD.w[k]=[+v[0],Math.floor(+v[1])];}
function learnOrder(steps){
  const open=(steps||[]).filter(s=>!s.d);if(open.length<3||store.ro)return;
  open.forEach((s,i)=>{const w=(String(s.t).toLowerCase().match(/^[a-z]{2,24}/)||[''])[0];if(!w)return;const l=ORD.w[w]||(ORD.w[w]=[0,0]);
    /* Old habits fade: past 12 samples each new one counts for more. */
    if(l[1]>=12){l[0]*=11/12;l[1]=11;}l[0]+=i/(open.length-1);l[1]++;});
  ORD.n++;store.write(KEY.order,{v:1,n:ORD.n,w:ORD.w});
}
/* A date written in a step, as a number that sorts: 2026-12-15, 12/15 or 12-15. */
function stepDate(t){
  let m=/\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(t);if(m)return+m[1]*10000+ +m[2]*100+ +m[3];
  m=/\b(\d{1,2})[\/-](\d{1,2})\b/.exec(t);return m&&+m[1]>=1&&+m[1]<=12&&+m[2]>=1&&+m[2]<=31?+m[1]*100+ +m[2]:0;
}
/* Stages of the open steps in a list. A step the board cannot place takes the stage of the step before it. */
function phasesOf(list){let last=0;return list.map(s=>{if(s.d)return-1;const p=stepPhase(s.t);if(p>=0)last=p;return last;});}
/* The whole list in order: done steps by when they were done, then open steps by stage, dated ones first. */
function sortSteps(steps){
  const done=[],open=[],ph=phasesOf(steps);
  steps.forEach((s,i)=>(s.d?done:open).push({s,i,ph:ph[i],dt:stepDate(s.t)}));
  done.sort((a,b)=>(a.s.at||'').localeCompare(b.s.at||'')||a.i-b.i);
  open.sort((a,b)=>a.ph-b.ph||((a.dt||9e9)-(b.dt||9e9))||a.i-b.i);
  return[...done,...open].map(x=>({...x.s}));
}
/* Find the place of each step that changed since "prev". A new layout, where most steps are new, is left alone. */
function orderSteps(prev,steps){
  const was=new Map((prev||[]).map(s=>[s.t,!!s.d])),moved=steps.filter(s=>!was.has(s.t)||was.get(s.t)!==!!s.d);
  if(!moved.length||moved.length>Math.max(2,steps.length/2))return steps;
  const out=steps.filter(s=>!moved.includes(s)).map(s=>({...s}));
  for(const s of moved){
    let j=-1;
    if(s.d)out.forEach((x,k)=>{if(x.d)j=k;});
    else{const p=stepPhase(s.t);if(p<0){out.push({...s});continue;}const ph=phasesOf(out);
      /* A step opened again is work to redo: it goes first in its stage. A new step goes last in its stage. */
      if(was.has(s.t)){const k=out.findIndex((x,i)=>!x.d&&ph[i]>=p);j=k<0?out.length-1:k-1;}
      else out.forEach((x,k)=>{if(x.d||ph[k]<=p)j=k;});}
    out.splice(j+1,0,{...s});
  }
  return out;
}
function sameOrder(a,b){return a.length===b.length&&a.every((s,i)=>s.t===b[i].t);}
function orderOn(c){return CFG.order==='auto'&&!(c.crew&&c.crew.so)&&c.status!=='done';}

/* Ready-made steps. Each entry is one thing people do again and again, as the steps it takes. A step marked "you"
   is the person's: a helper drafts a message, and the person sends it. */
const STEP_KIT=[
  ['Follow up',[
    ['By email',[['Draft a follow-up email'],['Send the follow-up email',1]]],
    ['By chat',[['Draft a follow-up chat message'],['Send the follow-up chat message',1]]],
    ['Check back',[['Check back if there is no reply in 2 working days']]],
    ['Book a call',[['Book a 15-minute call',1]]]]],
  ['Ask',[
    ['For data',[['Draft a request for the data'],['Send the request for the data',1]]],
    ['For status',[['Draft a request for a status update'],['Send the request for a status update',1]]],
    ['Who owns it',[['Find who owns this']]]]],
  ['Check',[
    ['The numbers',[['Check the numbers against the source']]],
    ['Against last time',[['Compare the result with last time']]],
    ['Second pair of eyes',[['Review the result with a colleague',1]]]]],
  ['Decide',[
    ['Get approval',[['Summarise what needs approval'],['Get approval',1]]],
    ['Pick an option',[['List the options with what speaks for each'],['Pick one option',1]]]]],
  ['Share',[
    ['A summary',[['Write a five-line summary'],['Send the summary',1]]],
    ['Team update',[['Draft the team update'],['Post the team update',1]]],
    ['In a meeting',[['Prepare three slides'],['Present the result at the next meeting',1]]]]],
  ['Close',[
    ['File it',[['Save the result in the card folder']]],
    ['Lessons',[['Write down what was learned']]],
    ['Say thanks',[['Thank the people who helped',1]]]]]
];
/* Groups first that fit the card: a card that waits on someone starts with Follow up, a decision with Decide. */
function kitOrder(c){
  const first=c.status==='waiting'||c.type==='follow'?'Follow up':c.type==='decision'?'Decide':c.type==='issue'?'Check':'';
  return first?[...STEP_KIT.filter(g=>g[0]===first),...STEP_KIT.filter(g=>g[0]!==first)]:STEP_KIT;
}
/* Add a ready-made entry to the open card: at "at" when it was dropped on the list, else each step in its place. */
function kitAdd(gi,ei,at){
  if(!ed)return;const g=kitOrder(ed.draft)[gi],e=g&&g[1][ei];if(!e)return;
  const d=ed.draft,prev=d.steps.map(x=>({...x})),have=new Set(prev.map(s=>s.t.toLowerCase()));
  const add=e[1].filter(x=>!have.has(x[0].toLowerCase())).map(x=>({t:x[0],d:false,...(x[1]&&d.owner!=='you'?{w:'you'}:{})}));
  if(!add.length){toast('Those steps are on the card already.');return;}
  if(prev.length+add.length>40){toast('40 steps is the limit for one card');return;}
  let steps;
  if(at>=0){steps=prev.slice();steps.splice(Math.min(at,steps.length),0,...add);}
  else{steps=prev.slice();for(const s of add)steps=orderOn(d)?orderSteps(steps,[...steps,s]):[...steps,s];}
  ed.touched=true;commit({steps});sfx.tap();haptic(8);paintSteps();
}
function paintKit(){
  const box=$('#kit');if(!box||!ed)return;const open=box.dataset.open==='1';box.textContent='';
  const d=ed.draft,sorted=sortSteps(d.steps),off=!sameOrder(sorted,d.steps);
  box.append(h('div',{class:'kit-bar'},
    h('button',{class:'btn plain',type:'button',id:'kit-btn','aria-expanded':open?'true':'false',onclick:()=>{box.dataset.open=open?'0':'1';sfx.tap();paintKit();}},open?'Hide ready-made steps':'Ready-made steps'),
    off?h('button',{class:'btn plain',type:'button',id:'steps-sort',title:'Done steps first, in the order they were done. Then open steps in the order work goes.',onclick:()=>{
      const cw={...(d.crew||{})};delete cw.so;ed.touched=true;commit({steps:sortSteps(ed.draft.steps),crew:normCrew(cw)});sfx.tap();paintSteps();}},'Sort steps'):null));
  if(d.crew&&d.crew.so&&CFG.order==='auto')box.append(h('p',{class:'hint',id:'steps-pin',text:'You moved a step, so this card keeps your order. Sort steps puts it back in work order.'}));
  if(!open)return;
  box.append(h('p',{class:'hint',text:'Tap one to add it, or drag it onto the list. '+(d.owner==='you'?'':'A step marked You is yours: the helper drafts, and you send.')}));
  kitOrder(d).forEach((g,gi)=>box.append(h('div',{class:'kit-g'},h('span',{class:'lab',text:g[0]}),h('div',{class:'back-picks'},
    g[1].map((e,ei)=>{/* A span, because some browsers do not let a button be dragged. */
      const b=h('span',{class:'chip-f kit-c',role:'button',tabindex:'0',draggable:'true','data-kit':gi+':'+ei,title:e[1].map(x=>x[0]+(x[1]?' (you)':'')).join('. '),onclick:()=>kitAdd(gi,ei,-1)},e[0]);
      b.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();kitAdd(gi,ei,-1);}});
      b.addEventListener('dragstart',ev=>{ev.dataTransfer.setData('text/plain','wk-kit:'+gi+':'+ei);ev.dataTransfer.effectAllowed='copy';});return b;})))));
}
/* The steps list takes a ready-made entry dropped on it, at the row it was dropped on. */
function kitDrop(ul){
  const at=ev=>{const rows=[...ul.children];let i=rows.length;rows.some((li,k)=>{const r=li.getBoundingClientRect();if(ev.clientY<r.top+r.height/2){i=k;return true;}return false;});return i;};
  ul.addEventListener('dragover',ev=>{if([...ev.dataTransfer.types].includes('text/plain')){ev.preventDefault();ev.dataTransfer.dropEffect='copy';}});
  ul.addEventListener('drop',ev=>{const m=/^wk-kit:(\d+):(\d+)$/.exec(ev.dataTransfer.getData('text/plain')||'');if(!m)return;ev.preventDefault();kitAdd(+m[1],+m[2],at(ev));});
}
function stepSettings(){
  const seg=h('div',{class:'own two',id:'set-order'});
  [['auto','Keep them in order'],['mine','Leave my order']].forEach(([v,n])=>seg.append(h('button',{type:'button','aria-pressed':CFG.order===v?'true':'false',text:n,onclick:()=>{if(CFG.order===v)return;CFG.order=v;sfx.tap();saveCfg();syncDirty();paintSettings();}})));
  const own=h('div',{class:'own two',id:'set-newowner'});
  [['you','Me'],['ai','My helpers']].forEach(([v,n])=>own.append(h('button',{type:'button','aria-pressed':CFG.newOwner===v?'true':'false',text:n,onclick:()=>{if(CFG.newOwner===v)return;CFG.newOwner=v;sfx.tap();saveCfg();paintSettings();}})));
  const forget=h('button',{class:'btn plain',type:'button',id:'order-forget',onclick:()=>{ORD.w={};ORD.n=0;store.write(KEY.order,{v:1,n:0,w:{}});sfx.unstep();paintSettings();}},'Forget my step order');
  return h('div',{class:'sec',id:'set-steps-sec'},h('h4',{text:'Step order'}),
    fld('A card you create belongs to',own,CFG.newOwner==='ai'?'New cards start with your helpers. They draft the steps, take the card and work it, and stop at the steps that are yours. Change the owner on any card.':'New cards are yours. Helpers draft the steps and wait until you hand the card over.'),
    h('p',{class:'hint',id:'order-learned',text:ORD.n?'The board learned where you put steps from '+ORD.n+(ORD.n===1?' move':' moves')+' you made by hand. A first word you placed three times goes where you put it.':'Move steps by hand and the board learns where you put each kind of step.'}),ORD.n?forget:null,
    fld('When a step changes',seg,CFG.order==='auto'?'A step you tick moves up to the done steps, in the order things were done. A step you add, or one that is opened again, goes where it belongs in the order work goes: '+PH_NAME.join(', ').toLowerCase()+'. The other steps stay where you put them. Move a step by hand and that card keeps your order.'
      :'Steps stay exactly where they are. Sort steps on a card puts them in order when you ask.'));
}
