
/* ---------- the crew: reliable work from helpers that are not ----------
   A model gets a step wrong some share of the time, and it cannot tell when. So no single helper's word decides
   anything here. The design follows von Neumann's 1956 answer to the same problem in circuits:
     many copies    the same job goes to several helpers at once (he called it multiplexing)
     a vote         the board keeps what most of them agree on (his majority organ)
     restoring      after every stage the result is put back in order before the next stage builds on it:
                    the board's own checks, a second helper's check, or the person (his restoring organ)
     a threshold    past a certain error rate more copies stop helping, and the person has to be in the loop
   The board is the one part that is plain code and does not guess. It counts the votes, hands out the steps and
   keeps each helper's record. The record sets how many votes a card gets and how closely the person looks.

   On a card:  crew.n     votes wanted: 1, 2, 3 or 5
               crew.dfs   drafts of the steps that wait for the vote
               crew.by, crew.k, crew.at, crew.cut   who drafted, how many drafts, when merged, what was left out
               crew.talk  short lines the helpers leave for each other
   On a step:  w   who it is for: a helper's name, or "you" for the person. None: the helper holding the card.
               dr  drafted by helpers, and the person has not kept or changed it yet
               ck  checks by other helpers: who, ok or not, why
               x   how often a vote sent it back */
const CREW={steps:15,stepChars:140,waitMs:600000,talk:12,prior:.1,priorN:10,target:.05,sim:.6,skipEvery:4};
const CW={h:{}};
function loadCrew(){
  const r=store.read(KEY.crew),o=r&&typeof r==='object'&&r.h&&typeof r.h==='object'?r.h:{},n=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0;CW.h={};
  for(const [k,v] of Object.entries(o).slice(0,80))if(v&&typeof v==='object'&&typeof v.name==='string'&&v.name.trim())
    CW.h[k.toLowerCase().slice(0,40)]={name:v.name.trim().slice(0,40),st:n(v.st),df:Math.min(n(v.df),n(v.st)+50),lots:typeof v.lots==='string'?v.lots.replace(/[^01]/g,'').slice(-10):'',insp:v.insp==='tight'||v.insp==='reduced'?v.insp:'normal'};
}
function saveCrew(){if(!store.ro)store.write(KEY.crew,{v:1,h:CW.h});if(pn&&pn.kind==='set')paintCrewStats();}
function crewRec(name){const k=String(name).toLowerCase().slice(0,40);return CW.h[k]||(CW.h[k]={name:String(name).slice(0,40),st:0,df:0,lots:'',insp:'normal'});}
/* How often one helper's closed step was wrong, with a starting belief of one in ten until there is a record. */
function crewErr(name){const r=name?CW.h[String(name).toLowerCase()]:null;return r?(r.df+CREW.prior*CREW.priorN)/(r.st+CREW.priorN):CREW.prior;}
function crewRate(){let st=0,df=0;for(const r of Object.values(CW.h)){st+=r.st;df+=r.df;}return{e:(df+CREW.prior*CREW.priorN)/(st+CREW.priorN),st,df};}
/* The chance that most of n helpers are wrong at once, each wrong e of the time and none copying another. */
function pMaj(n,e){return n<=1?e:n===3?3*e*e-2*e**3:10*e**3-15*e**4+6*e**5;}
/* How many votes a card gets. Auto: the fewest that bring the chance of a wrong majority under the target, from
   the helpers' own record. Never more than the helpers the board has seen this week. */
function crewVotes(){
  const have=Math.max(1,seenHelpers().length),{e}=crewRate(),auto=CFG.votes==='auto';
  const want=auto?(e<=CREW.target?1:pMaj(3,e)<=CREW.target?3:5):+CFG.votes;
  return{n:want<=have?want:have>=3?3:have===2?2:1,want,have,e,human:pMaj(5,e)>CREW.target};
}
function workLane(c){return c.status==='next'||c.status==='doing';}
function crewN(c){return(c.crew&&c.crew.n)||1;}
function gateAt(c){return c.steps.findIndex(s=>!s.d&&s.w==='you');}
/* The open steps one helper may work on now: its own, before the first open step that is the person's. */
function openFor(c,name){
  const g=gateAt(c),end=g<0?c.steps.length:g,out=[];
  for(let i=0;i<end;i++){const s=c.steps[i];if(!s.d&&(s.w?sameName(s.w,name):sameName(c.who,name)))out.push(s);}
  return out;
}
function crewMember(c,name){return c.steps.some(s=>s.w&&s.w!=='you'&&sameName(s.w,name));}
/* open, person (open and the person's), done, check (closed by a helper and short of votes), ok (voted right). */
function stepState(c,s){
  if(!s.d)return s.w==='you'?'person':'open';
  const n=crewN(c);if(!s.by||n<2)return'done';
  return 1+(s.ck||[]).filter(x=>x.ok).length>=(n===2?2:(n+1)/2)?'ok':'check';
}
function uncheckedOf(c){return c.steps.filter(s=>stepState(c,s)==='check');}

/* ---------- drafting the steps ---------- */
function draftWanted(c){
  return CFG.draft!=='off'&&['inbox','next','doing'].includes(c.status)&&!c.steps.length&&!(c.crew&&c.crew.at)&&!backOpen(c)&&!c.sample&&!isSample(c);
}
/* A draft as a helper sent it: lines of text, or objects with a step and who it is for. */
function draftIn(v){
  const arr=Array.isArray(v)?v:typeof v==='string'?v.split(/\n+/):v&&typeof v==='object'&&Array.isArray(v.steps)?v.steps:[],out=[];
  for(const x of arr){
    const o=x&&typeof x==='object'?x:null,who=o?String(o.for||o.who||o.w||o.owner||o.by||'').toLowerCase().trim():'';
    let t=tidyLine(o?(o.t||o.text||o.step||o.title||o.name||''):x),p=/^(?:the )?(?:person|you|human|user|owner)$/.test(who);
    const m=/^\[?(?:person|you|human)\]?\s*[:\-]\s+/i.exec(t);if(m){t=t.slice(m[0].length).trim();p=true;}
    if(!t||tplWords(t)||isPlaceholder(t))continue;
    if(/^[a-z]/.test(t))t=t[0].toUpperCase()+t.slice(1);
    if(!out.some(y=>y.t.toLowerCase()===t.toLowerCase()))out.push(p?{t:t.slice(0,300),p:1}:{t:t.slice(0,300)});
    if(out.length>=40)break;
  }
  return out;
}
const SIM_STOP=new Set('the and for with from into onto each then that this all any out per via'.split(' '));
/* How alike two steps are: the share of the shorter one's words that the other has too. */
function stepSim(a,b){
  const w=t=>new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2&&!SIM_STOP.has(x))),A=w(a),B=w(b);
  if(!A.size||!B.size)return a.trim().toLowerCase()===b.trim().toLowerCase()?1:0;
  let n=0;for(const x of A)if(B.has(x))n++;return n/Math.min(A.size,B.size);
}
/* The vote. Steps from different drafts that say the same thing are one step. With three drafts or more, a step
   stays when most drafts have it, worded as the helper with the best record wrote it, in the average place the
   drafts gave it. With fewer there is no majority to take, so the draft of the helper with the best record stands. */
function draftMerge(dfs){
  const k=dfs.length,order=[...dfs].sort((a,b)=>crewErr(a.by)-crewErr(b.by)||(a.at||'').localeCompare(b.at||'')),by=order.map(d=>d.by);
  if(k<3)return{steps:order[0].s.map(x=>({t:x.t,p:x.p?1:0})),cut:[],k,by,split:false};
  const cl=[],avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  for(const d of order)d.s.forEach((x,i)=>{
    let hit=null,best=CREW.sim;
    for(const c of cl){if(c.some(y=>y.by===d.by))continue;const s=Math.max(...c.map(y=>stepSim(y.t,x.t)));if(s>=best){best=s;hit=c;}}
    if(!hit)cl.push(hit=[]);
    hit.push({t:x.t,p:x.p?1:0,pos:d.s.length>1?i/(d.s.length-1):0,by:d.by});});
  const need=Math.floor(k/2)+1,keep=cl.filter(c=>c.length>=need).sort((a,b)=>avg(a.map(y=>y.pos))-avg(b.map(y=>y.pos)));
  if(!keep.length)return{steps:order[0].s.map(x=>({t:x.t,p:x.p?1:0})),cut:[],k,by,split:true};
  return{steps:keep.map(c=>({t:c[0].t,p:c.filter(y=>y.p).length*2>c.length?1:0})),cut:cl.filter(c=>c.length<need).map(c=>c[0].t).slice(0,8),k,by,split:false};
}
function crewTalk(c,by,text){return[...((c.crew&&c.crew.talk)||[]),{by,t:new Date().toISOString(),text:String(text).slice(0,200)}].slice(-CREW.talk);}
function crewMergeNow(id,live){
  const c=S.cards.get(id);if(!c||!c.crew||!c.crew.dfs||!c.crew.dfs.length)return false;
  if(c.steps.length){S.cards.set(id,{...c,crew:normCrew({...c.crew,dfs:[]})});return false;}
  const m=draftMerge(c.crew.dfs),at=new Date().toISOString();
  const steps=m.steps.slice(0,CREW.steps).map(x=>({t:x.t,d:false,dr:1,...(x.p?{w:'you'}:{})}));
  const talk=m.split?crewTalk(c,'The board','The '+m.k+' drafts did not agree on any step. These are '+m.by[0]+'’s steps. Check them.'):(c.crew.talk||[]);
  S.cards.set(id,norm(id,{...c,steps,crew:{...c.crew,dfs:[],by:m.by,k:m.k,at,cut:m.cut,talk},updatedAt:at,ext:{at,in:at,by:m.by[0]}}));
  if(live)logAct('draft',S.cards.get(id),steps.length+(steps.length===1?' step':' steps'),m.by.join(', '),at);
  return true;
}
/* A helper under tightened inspection, or helpers too unreliable for votes to settle: the person looks at the
   work half way, before the second half builds on it. Once for a card. */
function crewTighten(id){
  const c=S.cards.get(id);if(!c||c.owner==='you'||!c.who||c.status==='done'||(c.crew&&c.crew.tg))return false;
  if(crewRec(c.who).insp!=='tight'&&!(CFG.votes==='auto'&&crewVotes().human))return false;
  const open=c.steps.filter(s=>!s.d&&s.w!=='you');if(open.length<3||c.steps.some(s=>s.w==='you'&&!s.d))return false;
  const at=c.steps.indexOf(open[Math.ceil(open.length/2)-1])+1,steps=c.steps.map(s=>({...s}));
  steps.splice(at,0,{t:'Check the work so far',d:false,w:'you'});
  S.cards.set(id,norm(id,{...c,steps,crew:{...(c.crew||{}),tg:1},updatedAt:new Date().toISOString()}));
  return true;
}
/* The first open step is the person's: the card goes to them, the same way a helper hands a card back. */
function crewGate(id,live){
  const c=S.cards.get(id);if(!c||c.owner==='you'||!c.who||!workLane(c))return false;
  const s=c.steps.find(x=>!x.d);if(!s||s.w!=='you')return false;
  return applyBack({id,title:c.title,why:'need',ask:('Your step: "'+clipW(s.t,220)+'"'+(s.x?'. The helpers did not agree on it. Their reasons are in the crew talk.':'')).slice(0,400),by:c.who,was:c.owner==='both'?'both':'ai',from:'gate'},live);
}
/* The person handed a gate back: their step is done. */
function crewGateDone(id){
  const c=S.cards.get(id);if(!c||!c.back||c.back.from!=='gate')return;
  const i=c.steps.findIndex(s=>!s.d);if(i<0||c.steps[i].w!=='you')return;
  const steps=c.steps.map(s=>({...s}));steps[i].d=true;steps[i].at=new Date().toISOString();save(id,{steps});
}

/* ---------- what a helper's file asks of the crew ---------- */
function crewTake(d){
  const v={};
  if(d.draftSteps!=null){v.draft=d.draftSteps;delete d.draftSteps;}
  if(d.claimSteps!=null){v.claim=d.claimSteps;delete d.claimSteps;}
  if(d.checkSteps!=null){v.check=d.checkSteps;delete d.checkSteps;}
  if(typeof d.say==='string'&&d.say.trim()){v.say=d.say.replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,200);}
  delete d.say;delete d.crew;
  return Object.keys(v).length?v:null;
}
function checkIn(v){
  const arr=Array.isArray(v)?v:v&&typeof v==='object'?[v]:typeof v==='string'?[v]:[],out=[];
  for(const x of arr){
    const o=x&&typeof x==='object'?x:{step:x,ok:true},step=tidyLine(o.step||o.t||o.text||''),raw=o.ok!=null?o.ok:o.pass!=null?o.pass:o.right!=null?o.right:o.verdict;
    const ok=raw===true||/^(?:true|ok|yes|pass|right|correct)$/i.test(String(raw).trim()),no=raw===false||/^(?:false|no|fail|wrong|not ok)$/i.test(String(raw).trim());
    const why=typeof(o.why||o.reason||o.note)==='string'?String(o.why||o.reason||o.note).replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,200):'';
    if(step)out.push({step,ok:ok&&!no,said:ok||no,why:tplWords(why)||isPlaceholder(why)?'':why});
  }
  return out.slice(0,10);
}
/* Works out what would happen and what to tell the helper. Changes nothing. */
function crewPlan(plan,cur,v,o){
  const say=t=>o.warn(cur.title,t),by=o.by,push=x=>plan.crews.push({id:cur.id,title:cur.title,by,...x});
  if(v.draft!=null){
    const steps=draftIn(v.draft),c=cur.crew||{},dfs=c.dfs||[];
    if(CFG.draft==='off')say('The person turned step drafts off on this board.');
    else if(cur.steps.length||c.at)say('This card has its steps already, so your draft was left out.');
    else if(!draftWanted(cur))say('This card does not ask for a draft now.');
    else if(dfs.some(d=>sameName(d.by,by)))say('Your draft for this card is in already. Send one draft only.');
    else if(!steps.length)say('S1: A draft needs steps: the work as short steps, a verb first in each. Copy the "draft" template.');
    else if(steps.length>CREW.steps)say('S1: You sent '+steps.length+' steps. Lay the work out in '+CREW.steps+' at most.');
    else if(steps.some(x=>x.t.length>CREW.stepChars))say('S2: A step is longer than '+CREW.stepChars+' characters. Write one action in each step.');
    else{
      for(const t of styleHints(steps.filter(x=>!x.p).map(x=>x.t)))say(t);
      const need=Math.max(1,c.n||crewVotes().n),have=dfs.length+1;
      push({k:'draft',steps,n:need,say:have>=need?(need>=3?'took your draft. With '+need+' drafts in, the board kept the steps most of them agree on.':'took your draft of '+steps.length+(steps.length===1?' step.':' steps.'))
        :'took your draft of '+steps.length+(steps.length===1?' step':' steps')+'. The board waits for '+(need-have)+' more before it sets the steps.'});
    }
  }
  if(v.claim==null&&v.check==null&&!v.say)return;
  if(cur.owner==='you'){say('The person owns this card. Only a draft of its steps is taken.');return;}
  if(cur.status==='done'){say('The card is done. Leave it.');return;}
  if(v.claim!=null){
    const texts=(Array.isArray(v.claim)?v.claim:[v.claim]).map(x=>tidyLine(x)).filter(Boolean).slice(0,20),msgs=[];
    if(!cur.who)say('Nobody holds this card yet. Take it first with the "take" template, or wait until a helper has.');
    else{const r=crewClaim(cur,by,texts,t=>msgs.push(t));for(const t of msgs)say(t);
      if(r.got.length)push({k:'claim',texts:r.got,say:'gave you '+r.got.length+(r.got.length===1?' step: ':' steps: ')+r.got.map(t=>'"'+clipW(t,50)+'"').join(', ')+'.'});}
  }
  if(v.check!=null){
    const list=checkIn(v.check),msgs=[],good=[];
    for(const x of list){
      if(!x.said)msgs.push('A check needs "ok": true or false.');
      else if(x.why.length<8)msgs.push('A check needs "why": what you looked at and what you found. Yours for "'+clipW(x.step,50)+'" was left out.');
      else good.push(x);}
    const r=crewCheck(cur,by,good,t=>msgs.push(t));for(const t of msgs)say(t);
    if(r.out.length)push({k:'check',list:good,say:r.out.map(x=>x.res==='ok'?'your check settled "'+clipW(x.t,50)+'": it stands.':x.res==='redo'?'the votes sent "'+clipW(x.t,50)+'" back to '+x.doer+' to do again.'
      :x.res==='person'?'"'+clipW(x.t,50)+'" goes to the person to decide.':'took your check of "'+clipW(x.t,50)+'". One more vote settles it.').join(' ')});
  }
  if(v.say&&(v.claim!=null||v.check!=null||crewMember(cur,by)||sameName(cur.who,by)))push({k:'say',text:v.say,say:'added your line to the crew talk.'});
  else if(v.say)say('Only a helper with a step on this card adds to its crew talk.');
}
/* Who gets which step. A helper may claim open steps nobody has, up to its fair share of the card. The helper
   holding the card does whatever nobody claims. */
function crewClaim(c,by,texts,warn){
  const steps=c.steps.map(s=>({...s})),mineOf=()=>steps.filter(s=>s.w&&sameName(s.w,by)).length;
  const all=steps.filter(s=>s.w!=='you').length,cap=Math.max(1,Math.ceil(all/Math.max(1,seenHelpers().length))),got=[];
  for(const t of texts){
    const s=steps.find(x=>x.t.trim().toLowerCase()===t.trim().toLowerCase());
    if(!s){warn('No step is called "'+clipW(t,60)+'". Copy the step text from board.json.');continue;}
    if(s.d){warn('"'+clipW(s.t,60)+'" is done already.');continue;}
    if(s.w==='you'){warn('"'+clipW(s.t,60)+'" is the person\'s step.');continue;}
    if(s.w&&!sameName(s.w,by)){warn('"'+clipW(s.t,60)+'" is '+s.w+'\'s step.');continue;}
    if(s.w)continue;
    if(!sameName(c.who,by)&&mineOf()>=cap){warn('You have your share of this card: '+mineOf()+' of '+all+' steps. Leave the rest for the other helpers.');continue;}
    s.w=by;got.push(s.t);
  }
  return{steps,got};
}
/* A second helper looked at a step. With two votes: a yes settles it, and a no sends it to the person, because two
   cannot outvote each other. With three or five: most yes settles it, and most no sends it back to be done again.
   A step voted down twice goes to the person. */
function crewCheck(c,by,list,warn,count){
  const steps=c.steps.map(s=>({...s,...(s.ck?{ck:s.ck.map(x=>({...x}))}:{})})),n=crewN(c),out=[],talk=[];
  for(const v of list){
    const s=steps.find(x=>x.t.trim().toLowerCase()===v.step.trim().toLowerCase());
    if(!s){warn('No step is called "'+clipW(v.step,60)+'". Copy the step text from board.json.');continue;}
    if(!s.d||!s.by){warn('"'+clipW(s.t,60)+'" is not a step a helper closed, so there is nothing to check.');continue;}
    if(sameName(s.by,by)){warn('You closed "'+clipW(s.t,60)+'" yourself. Another helper checks it.');continue;}
    if(n<2){warn('This card does not ask for checks.');continue;}
    if((s.ck||[]).some(x=>sameName(x.by,by))){warn('You checked "'+clipW(s.t,60)+'" already.');continue;}
    if(stepState(c,s)==='ok'){warn('"'+clipW(s.t,60)+'" has its votes already.');continue;}
    (s.ck=s.ck||[]).push({by,ok:v.ok,why:v.why});
    const yes=1+s.ck.filter(x=>x.ok).length,no=s.ck.filter(x=>!x.ok).length,need=n===2?2:(n+1)/2;
    if(yes>=need){out.push({t:s.t,res:'ok'});continue;}
    if(n===2?no<1:no<need){out.push({t:s.t,res:'wait'});continue;}
    const doer=s.by,twice=(s.x||0)>=1;if(count)crewRec(doer).df++;
    talk.push('On "'+clipW(s.t,70)+'": '+v.why);
    s.d=false;delete s.by;delete s.at;delete s.ck;s.x=(s.x||0)+1;s.w=n===2||twice?'you':doer;
    out.push({t:s.t,res:n===2||twice?'person':'redo',doer});
  }
  return{steps,out,talk};
}
function crewApply(x,live){
  const c=S.cards.get(x.id);if(!c)return false;const at=new Date().toISOString();
  if(x.k==='draft'){
    if(!draftWanted(c)||((c.crew&&c.crew.dfs)||[]).some(d=>sameName(d.by,x.by)))return false;
    const crew={...(c.crew||{}),n:(c.crew&&c.crew.n)||x.n,dfs:[...((c.crew&&c.crew.dfs)||[]),{by:x.by,at,s:x.steps}]};
    S.cards.set(x.id,{...c,crew:normCrew(crew)});return true;
  }
  if(x.k==='claim'){
    const r=crewClaim(c,x.by,x.texts,()=>{});if(!r.got.length)return false;
    S.cards.set(x.id,norm(x.id,{...c,steps:r.steps,crew:{...(c.crew||{}),n:crewN(c)>1?crewN(c):crewVotes().n},updatedAt:at}));
    if(live)logAct('assign',S.cards.get(x.id),r.got.length+(r.got.length===1?' step':' steps'),x.by,at);return true;
  }
  if(x.k==='check'){
    const r=crewCheck(c,x.by,x.list,()=>{},live);if(!r.out.length)return false;
    let talk=(c.crew&&c.crew.talk)||[];for(const t of r.talk)talk=[...talk,{by:x.by,t:at,text:t.slice(0,200)}].slice(-CREW.talk);
    S.cards.set(x.id,norm(x.id,{...c,steps:r.steps,crew:{...(c.crew||{}),talk},updatedAt:at}));
    if(live){logAct('check',S.cards.get(x.id),r.out.map(o=>o.res).join(', '),x.by,at);saveCrew();}return true;
  }
  if(x.k==='say'){S.cards.set(x.id,{...c,crew:normCrew({...(c.crew||{}),talk:crewTalk(c,x.by,x.text)})});return true;}
  return false;
}
/* Before and after a helper's file is applied: count the steps it closed, take the vote on drafts that are
   complete, and stop the card at a step that is the person's. */
function crewSnap(plan){
  const ids=new Set();for(const k of ['upd','conf','tidies','crews','anotes','backs'])for(const x of plan[k]||[])if(x&&x.id)ids.add(x.id);
  const m=new Map();for(const id of ids){const c=S.cards.get(id),was=c?new Set(c.steps.filter(s=>s.d&&s.by).map(s=>s.t+'\u0000'+s.by)):new Set();was.steps=c?c.steps.map(s=>({t:s.t,d:s.d})):[];m.set(id,was);}
  return m;
}
function crewAfter(snap,live){
  let ch=false;
  for(const [id,was] of snap){
    const c=S.cards.get(id);if(!c)continue;
    if(live)for(const s of c.steps)if(s.d&&s.by&&!was.has(s.t+'\u0000'+s.by)){crewRec(s.by).st++;ch=true;}
    if(c.crew&&c.crew.dfs&&c.crew.dfs.length&&(c.steps.length||c.crew.dfs.length>=crewN(c)))crewMergeNow(id,live);
    /* The first helper to take a card with open steps sets how many votes it gets. */
    const d=S.cards.get(id);if(d.owner!=='you'&&d.who&&!(d.crew&&d.crew.n)&&d.steps.length)S.cards.set(id,{...d,crew:normCrew({...(d.crew||{}),n:crewVotes().n})});
    /* A step a helper ticked, added or had opened again finds its place. Then the board adds its own half-way check, which stays where it is put. */
    {const e=S.cards.get(id);if(orderOn(e)){const st=orderSteps(was.steps,e.steps);if(!sameOrder(st,e.steps))S.cards.set(id,norm(id,{...e,steps:st}));}}
    crewTighten(id);crewGate(id,live);
  }
  if(ch)saveCrew();
}
/* A draft that waited long enough for the others is merged alone, so one absent helper holds nothing up. */
function crewTick(now){
  if(store.ro)return false;let ch=false;const t=now||Date.now();
  for(const c of [...S.cards.values()]){const d=c.crew&&c.crew.dfs;
    if(d&&d.length&&(c.steps.length||t-Date.parse(d[0].at||0)>=CREW.waitMs)){if(crewMergeNow(c.id,true))ch=true;crewTighten(c.id);}
    /* A step the person gave themselves while a helper holds the card stops the card too. */
    if(crewGate(c.id,true))ch=true;}
  if(ch){persist();render();}
  return ch;
}

/* ---------- each helper's record, and how closely the person looks ----------
   A finished card the person takes with "Got it" is a lot accepted. One they hand back is a lot rejected.
   The switching rules are the ones a receiving inspection uses:
     normal to tightened   2 of the last 5 lots rejected
     tightened to normal   5 lots in a row accepted
     normal to reduced     10 lots in a row accepted
     reduced to normal     1 lot rejected */
function crewLot(name,ok){
  if(!name||store.ro)return;const r=crewRec(name);r.lots=(r.lots+(ok?'1':'0')).slice(-10);if(!ok)r.df++;
  const run=(r.lots.match(/1*$/)||[''])[0].length,bad5=(r.lots.slice(-5).match(/0/g)||[]).length;
  if(r.insp==='reduced'){if(!ok)r.insp='normal';}
  else if(r.insp==='tight'){if(run>=5)r.insp='normal';}
  else if(bad5>=2)r.insp='tight';
  else if(run>=10)r.insp='reduced';
  saveCrew();
}
/* The person unticked a step a helper had closed: that step was not right. */
function crewRework(name){if(!name||store.ro)return;crewRec(name).df++;saveCrew();}
/* Reduced inspection, when the person allows it: a finished card from a helper with ten clean lots in a row is
   taken without review, except one card in four, and any card with a step short of votes or voted down. */
function crewSkipReview(c,by){
  if(CFG.inspect!=='earned'||crewRec(by).insp!=='reduced')return false;
  if(uncheckedOf(c).length||c.steps.some(s=>s.x))return false;
  let x=0;for(let i=0;i<c.id.length;i++)x=(x*31+c.id.charCodeAt(i))>>>0;return x%CREW.skipEvery!==0;
}

/* ---------- what each helper is told ---------- */
function crewMoves(c){
  if(c.status==='done'||backOpen(c))return null;
  if(draftWanted(c)){
    if(!seenHelpers().length&&!c.who)return null;
    const got=((c.crew&&c.crew.dfs)||[]).map(d=>d.by),need=Math.max(1,(c.crew&&c.crew.n)||crewVotes().n);
    return{votes:need,any:{do:'draft',use:'draft',need,got,say:'This card has no steps yet. Draft them with the "draft" template'+(got.length?', unless your name is in "got"':'')+'. Mark a step only the person can do, such as an approval, with "for": "person". '
      +(need>=3?'The board keeps the steps most drafts agree on.':'')}};
  }
  if(c.owner==='you'||!workLane(c)||!c.who)return null;
  const f={};
  for(const s of c.steps)if(!s.d&&s.w&&s.w!=='you'&&!sameName(s.w,c.who)&&!f[s.w]){const m=openFor(c,s.w);
    if(m.length)f[s.w]={do:'work',use:'stepDone',step:m[0].t,say:'Your step on this card: "'+clipW(m[0].t,160)+'". Do it, then send "stepDone" and a "note" with what you found.'};}
  let any=null;const un=uncheckedOf(c);
  if(un.length){const s=un[0];any={do:'verify',use:'verify',step:s.t,by:s.by,not:[s.by,...(s.ck||[]).map(x=>x.by)],
    say:s.by+' closed the step "'+clipW(s.t,120)+'". If your name is not in "not", check it: read its note and its files, then send the "verify" template with "ok" true or false, and "why".'};}
  else{const free=c.steps.filter(s=>!s.d&&!s.w);
    if(free.length>=2&&seenHelpers().length>=2)any={do:'claim',use:'claim',steps:free.map(s=>s.t),say:'These steps have no helper yet. Claim the ones you can do best with the "claim" template. '+c.who+' does whatever nobody claims.'};}
  if(!any&&!Object.keys(f).length)return null;
  return{votes:crewN(c),lead:c.who,...(Object.keys(f).length?{for:f}:{}),...(any?{any}:{}),...(c.crew&&c.crew.talk?{talk:c.crew.talk.slice(-6)}:{})};
}
function crewTemplates(c,cm){
  const id=c.id,t={};
  if(cm.any&&cm.any.do==='draft')t.draft={from:ME,cards:[{id,draftSteps:['THE FIRST STEP, A VERB FIRST','THE NEXT STEP',{t:'A STEP ONLY THE PERSON CAN DO, SUCH AS AN APPROVAL. LEAVE IT OUT IF THERE IS NONE',for:'person'}]}]};
  if(cm.any&&cm.any.do==='claim')t.claim={from:ME,cards:[{id,claimSteps:[cm.any.steps[0]],say:'ONE LINE FOR THE OTHER HELPERS ON WHY THESE STEPS ARE YOURS, OR LEAVE "say" OUT'}]};
  if(cm.any&&cm.any.do==='verify')t.verify={from:ME,cards:[{id,checkSteps:[{step:cm.any.step,ok:true,why:'WHAT YOU LOOKED AT AND WHAT YOU FOUND. SET "ok" TO false IF THE STEP IS NOT RIGHT'}]}]};
  return t;
}
/* The top of board.json: crew work by helper name, so a helper finds its part without reading every card. */
function crewBrief(cards){
  const by={},any=[];
  for(const c of cards){const m=crewMoves(c);if(!m)continue;
    for(const k in m.for||{})(by[k]=by[k]||[]).push({id:c.id,title:c.title,do:'work',step:m.for[k].step});
    if(m.any&&any.length<20)any.push({id:c.id,title:c.title,do:m.any.do,...(m.any.got?{got:m.any.got}:{}),...(m.any.not?{not:m.any.not}:{})});}
  if(!any.length&&!Object.keys(by).length)return null;
  return{why:'Work a helper may do on a card it does not hold. Under your name: steps that are yours. Under "any": a draft, a claim or a check that any helper may send, unless the entry names you in "got" or "not". Each card says how under "forHelpers.crew".',
    ...by,...(any.length?{any}:{})};
}

/* ---------- the person's side ---------- */
function stepTagText(c,s){
  const st=stepState(c,s);
  return st==='check'?' · waits for a check':st==='ok'&&s.ck?' · checked by '+s.ck.filter(x=>x.ok).map(x=>x.by).join(', '):'';
}
/* The names a step can be given to: nobody, the person, then the helpers the board knows. */
function whoCycle(c,cur){
  const names=['','you'];for(const n of [c.who,...seenHelpers().map(h=>h.name)])if(n&&!names.some(x=>sameName(x,n)))names.push(n);
  const i=names.findIndex(x=>cur?sameName(x,cur)||(x==='you'&&cur==='you'):x==='');return names[(i+1)%names.length];
}
function paintDraft(){
  const box=$('#draft-sec');if(!box||!ed)return;box.textContent='';const d=ed.draft,n=d.steps.filter(s=>s.dr).length,cw=d.crew;
  if(!n||!cw||!cw.by){box.hidden=true;return;}
  box.hidden=false;const who=cw.by.length>1?cw.by.slice(0,-1).join(', ')+' and '+cw.by[cw.by.length-1]:cw.by[0];
  box.append(h('p',{class:'hint',id:'draft-say',text:who+' drafted '+(n===1?'this step':'these steps')+'. '+(cw.k>=3?'The board kept what most of the '+cw.k+' drafts agree on. ':'')+'Change them like your own. The board learns from what you change.'}),
    cw.cut&&cw.cut.length?h('details',{class:'tidy-d',id:'draft-cut'},h('summary',{text:'Left out: '+cw.cut.length+(cw.cut.length===1?' step':' steps')+' only one draft had'}),h('ul',{class:'style-l'},cw.cut.map(t=>h('li',{text:t})))):null,
    h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'draft-keep',onclick:()=>{commit({steps:ed.draft.steps.map(s=>{const o={...s};delete o.dr;return o;})});sfx.tap();paintSteps();paintDraft();}},'Keep them'),
      h('button',{class:'btn plain',type:'button',id:'draft-drop',onclick:()=>{ed.touched=true;commit({steps:ed.draft.steps.filter(s=>!s.dr)});sfx.unstep();paintSteps();paintDraft();}},'Remove them')));
}
function paintCrew(){
  const box=$('#crew-sec');if(!box||!ed)return;box.textContent='';const d=ed.draft,cw=d.crew,n=crewN(d);
  const talk=(cw&&cw.talk)||[],wait=uncheckedOf(d).length;
  if(d.owner==='you'&&!talk.length||(!talk.length&&n<2&&!d.steps.some(s=>s.w))){box.hidden=true;return;}
  box.hidden=false;
  box.append(h('h4',{text:'Crew'}),h('p',{class:'hint',id:'crew-say',text:(n>=3?n+' helpers vote on each step a helper closes.':n===2?'A second helper checks each step a helper closes. If they disagree, you decide.':'One helper works this card. You are the check.')
    +(wait?' '+wait+(wait===1?' step waits':' steps wait')+' for a check.':'')}));
  if(talk.length)box.append(h('details',{class:'tidy-d',id:'crew-talk'},h('summary',{text:'Crew talk, '+talk.length+(talk.length===1?' line':' lines')}),h('ul',{class:'style-l'},talk.map(x=>h('li',null,h('b',{text:x.by+': '}),x.text)))));
}
function paintCrewStats(){
  const box=$('#set-crew-stats');if(!box)return;box.textContent='';
  const rows=Object.values(CW.h).filter(r=>r.st||r.df||r.lots).sort((a,b)=>b.st-a.st).slice(0,12),name={normal:'Normal',tight:'Tightened',reduced:'Reduced'};
  if(!rows.length){box.append(h('p',{class:'hint',text:'No record yet. It builds as helpers close steps and you take or hand back their finished cards.'}));return;}
  box.append(h('table',{class:'crew-t',id:'crew-table'},h('thead',null,h('tr',null,...['Helper','Steps closed','Not right','Rate','Your review'].map(t=>h('th',{text:t})))),
    h('tbody',null,rows.map(r=>h('tr',{'data-h':r.name},h('td',{text:r.name}),h('td',{text:String(r.st)}),h('td',{text:String(r.df)}),h('td',{text:r.st?Math.round(r.df/r.st*100)+' %':'-'}),h('td',{text:name[r.insp]}))))));
}
function crewSettings(){
  const seg=(id,val,opts,set)=>{const s=h('div',{class:'own',id});opts.forEach(([v,n])=>s.append(h('button',{type:'button','aria-pressed':val===v?'true':'false',text:n,onclick:()=>{if(val===v)return;set(v);sfx.tap();saveCfg();syncDirty();paintSettings();}})));return s;};
  const v=crewVotes(),pct=x=>(Math.round(x*1000)/10)+' %';
  return h('div',{class:'sec',id:'set-crew-sec'},h('h4',{text:'Crew'}),
    fld('When you create a card',seg('set-draft',CFG.draft,[['on','Helpers draft the steps'],['off','Leave it empty']],x=>{CFG.draft=x;}),CFG.draft==='on'?'A card you create with no steps is offered to your helpers. Their steps land on the card marked as a draft, laid out the way you lay out steps. With three helpers or more, a step stays only when most drafts have it.':'New cards keep the steps you write and nothing else.'),
    fld('Votes on a step a helper closes',seg('set-votes',CFG.votes,[['auto','Auto'],[1,'1'],[2,'2'],[3,'3'],[5,'5']],x=>{CFG.votes=x;}),
      (CFG.votes==='auto'?'Auto picks the fewest votes that keep the chance of a wrong majority under '+pct(CREW.target)+'. ':'')+'Your helpers got about '+pct(v.e)+' of their steps wrong so far'+(crewRate().st?'':', a starting guess until there is a record')+'. With '+v.have+(v.have===1?' helper':' helpers')+' seen this week, a card gets '+v.n+(v.n===1?' vote: the helper’s own. You are the check.':' votes.')
      +(v.human?' At that rate votes alone do not settle it, so you get a step to check the work half way.':'')),
    fld('Finished cards',seg('set-inspect',CFG.inspect,[['all','I review every card'],['earned','Skip some once earned']],x=>{CFG.inspect=x;}),CFG.inspect==='earned'?'A helper with 10 finished cards in a row that you took as they were goes on reduced review: you see one of its cards in four. One card handed back ends that.':'Every finished card comes to you. A helper with 2 of its last 5 cards handed back goes on tightened review, and you also check its work half way.'),
    h('div',{class:'fld'},h('span',{class:'lab',text:'Each helper’s record'}),h('div',{id:'set-crew-stats'})));
}
