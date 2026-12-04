
/* ---------- the assistant panel ----------
   Six jobs. Each works on one card when opened from a card, or on the whole board from the top bar.
   Nothing here builds a prompt for a chat window. Helpers work through the linked folder, and the panel shows
   what they did, what comes next and what they need from the person. The paste bridge is still a Settings
   choice ("Chat app, copy and paste"), and only then do Copy packet and Paste reply appear, in Next packet and the test. */
const TASKS={
  pump:{name:'Next packet',ico:I.play},
  cards:{name:'Notes to cards',ico:I.inbox},
  status:{name:'Status update',ico:I.receipt},
  next:{name:'What next',ico:I.next},
  steps:{name:'Suggest steps',ico:I.spark},
  hello:{name:'Test the assistant',ico:I.gauge}
};
function aiMode(){const m=CFG.ai.mode;return m==='off'||m==='bridge'||m==='team'||connectors[m]?m:'team';}
function aiMeta(){
  const m=aiMode(),hs=liveHelpers().length;
  if(m==='off')return'Turned off';
  if(m==='team')return'Agent team · '+(hs?hs+(hs===1?' helper':' helpers')+' seen today':'no helper seen today')+' · '+(CFG.sync.linked?syncLine().replace(/^Folder sync /,'folder sync '):'no folder linked');
  const pf=CFG.ai.profile,sc=pf?' · check '+pf.score+'/'+pf.total:'';
  if(m==='bridge')return'Chat app, copy and paste · this page sends nothing'+sc;
  return connectors[m].name+(CFG.ai.model?' · '+CFG.ai.model:'')+sc;
}
function openAi(task,cardId,stage){
  openPanel('ai',CFG.ai.label,aiMeta());
  pn.cardId=cardId&&S.cards.has(cardId)?cardId:null;pn.cell=null;pn.hello=null;pn.busy=false;pn.input='';pn.skip=new Set();pn.pin=false;pn.stage='';
  pn.sIdx=0;pn.q='';pn.noteDraft='';pn.pick='';
  /* From the top bar: the board's status. With a chat app or an endpoint, the next packet waiting, as before. */
  pn.task=has(TASKS,task)?task:(pn.cardId?'pump':aiMode()!=='team'&&candidates().length?'pump':'status');
  if(pn.task==='pump'&&pn.cardId){const c=S.cards.get(pn.cardId);pn.pin=true;if(stage&&c.mesh.p&&PATHS[c.mesh.p].stages.includes(stage))pn.stage=stage;}
  paintAi();
}
let aiTimer=0;
function paintAiSoon(){clearTimeout(aiTimer);aiTimer=setTimeout(()=>{if(pn&&pn.kind==='ai'&&!pn.busy)paintAi();},150);}
/* Work from helpers repaints the open panel, so Next packet, Status update and What next stay live.
   It waits while the person types in the panel, and leaves the chat app views and the test alone:
   a repaint there would hide the packet being copied, and the test repaints itself. */
let aiLiveT=0;
function aiLive(){
  if(!pn||pn.kind!=='ai')return;
  clearTimeout(aiLiveT);
  const go=()=>{
    if(!pn||pn.kind!=='ai'||pn.busy||pn.testBusy)return;
    if(pn.task==='hello'||(pn.task==='pump'&&aiMode()!=='team'))return;
    const a=document.activeElement;
    if(a&&pbody.contains(a)&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT')&&a.value){aiLiveT=setTimeout(go,1500);return;}
    paintAi();
  };
  aiLiveT=setTimeout(go,300);
}

/* ---------- small shared pieces ---------- */
function helperNames(){
  const m=new Map(),add=(n,t)=>{if(typeof n!=='string')return;const k=n.trim().toLowerCase();if(!k||k==='you'||k==='helper')return;const v=m.get(k);if(!v||(t||'')>v.t)m.set(k,{name:n.trim(),t:t||''});};
  for(const e of S.act)add(e.by,e.t);
  for(const c of S.cards.values()){for(const x of c.agent)add(x.by,x.t);for(const b of c.blockers)add(b.by,b.t);for(const t of c.team)add(t.by,t.t);}
  for(const r of TR.results)add(r.by,r.t);
  for(const p of S.prompts)if(p.re)add(p.re.by,p.re.t);
  m.delete(CFG.ai.label.toLowerCase());
  return m;
}
function isHelperName(n){return typeof n==='string'&&helperNames().has(n.trim().toLowerCase());}
/* Helpers heard from in the last day, newest first. */
function liveHelpers(){
  const cut=new Date(Date.now()-864e5).toISOString();
  return[...helperNames().values()].filter(x=>x.t>cut).sort((a,b)=>b.t.localeCompare(a.t)).map(x=>x.name);
}
/* Text with https links made clickable. Only text nodes and https hrefs are ever created. */
function linkify(text){
  const out=h('span',{class:'lk'}),re=/https:\/\/[^\s<>"'`]+/g;let i=0,m;
  while((m=re.exec(text))){const u=m[0].replace(/[).,;:!?]+$/,'');if(m.index>i)out.append(text.slice(i,m.index));
    out.append(h('a',{href:u,target:'_blank',rel:'noopener noreferrer',text:u.replace(/^https:\/\//,'')}));i=m.index+u.length;re.lastIndex=i;}
  if(i<text.length)out.append(text.slice(i));
  return out;
}
/* The value of one label in a note, as plain text: "Next" of an update, "Request" of a blocked note. */
function labelVal(x,label){
  const p=parseNote(x.text,x.shape),it=p.items.find(i=>i.label===label);
  return it?it.lines.map(l=>l.replace(/^(?:-\s|\d+\.\s)/,'')).join('; ').replace(/\s*\[S\d+\]/g,'').replace(/`/g,'').trim():'';
}
/* The newest thing a helper itself reported on a card. The person's own moves are left out. */
function lastHelperAct(c){
  const w=c.who?c.who.toLowerCase():'';
  for(let i=S.act.length-1;i>=0;i--){const e=S.act[i];if(e.id!==c.id||!e.by||e.k==='hand'||e.k==='move'||e.k==='new')continue;if(!w||e.by.toLowerCase()===w)return e;}
  return null;
}
/* In agent team mode nothing reaches a helper without a linked folder, unless an add-on reads the page. */
function needsFolder(){return aiMode()==='team'&&!CFG.sync.linked;}
function since(t){return t&&!isNaN(Date.parse(t))?ago(t):'';}
function dur(ms){if(!(ms>=0))return'';const s=Math.round(ms/1000);return s<60?s+' s':s<3600?Math.round(s/60)+' min':s<172800?(s/3600).toFixed(s<36000?1:0).replace(/\.0$/,'')+' h':Math.round(s/86400)+' d';}
function median(a){const v=a.filter(x=>x>=0).sort((x,y)=>x-y);if(!v.length)return NaN;const m=v.length>>1;return v.length%2?v[m]:(v[m-1]+v[m])/2;}
function lockHead(text,lock){return h('h4',{class:'ai-h'},h('span',{text}),lock?h('span',{class:'ai-who'},ico(I.lock,11),lock):null);}
function emptyLine(t){return h('p',{class:'hint',text:t});}
function openCardScope(id,task){if(!pn||pn.kind!=='ai')return;pn.cardId=id;pn.pin=false;pn.stage='';pn.sIdx=0;if(task)pn.task=task;sfx.tap();paintAi();pbody.scrollTop=0;}

/* ---------- undo: the last few things done from the panel ---------- */
const UNDO=[];
function pushUndo(label,fn){UNDO.push({label,fn});if(UNDO.length>20)UNDO.shift();const b=$('#ai-undo');if(b)paintUndoBtn(b);}
function undoLast(){const u=UNDO.pop();if(!u){toast('Nothing to undo');return;}u.fn();sfx.back();toast('Undone: '+u.label);paintAi();}
function undoBtn(){const b=h('button',{class:'btn plain sm',type:'button',id:'ai-undo',onclick:undoLast});paintUndoBtn(b);return b;}
function paintUndoBtn(b){b.textContent='';b.append(ico(I.undo,14),UNDO.length?'Undo: '+clipW(UNDO[UNDO.length-1].label,40):'Undo');b.disabled=!UNDO.length;}

/* ---------- ownership, from the panel or the card ---------- */
function setOwner(id,owner,opt){
  const cur=S.cards.get(id);if(!cur||cur.owner===owner)return;
  opt=opt||{};const L=CFG.ai.label,patch={owner};
  if(owner!=='you'&&!cur.mesh.p&&opt.path!==false)patch.mesh={p:PATH_FOR[cur.type]||'plan',o:{}};
  if(owner==='you'&&cur.who&&isHelperName(cur.who))patch.who='';
  /* Handing over a card a helper handed back: it goes to that helper again, and the hand back is answered. */
  if(owner!=='you'&&backOpen(cur)){patch.back={...cur.back,end:new Date().toISOString(),res:opt.reply?'answered':'returned'};
    if(opt.reply){patch.back.reply=opt.reply.text;patch.back.n=opt.reply.n;}
    if(!opt.who)patch.who=cur.back.by;}
  if(typeof opt.who==='string'&&opt.who)patch.who=opt.who;
  save(id,patch);
  if(owner!=='you'&&(cur.status==='inbox'||cur.status==='later')&&opt.move!==false)moveStatus(S.cards.get(id),'next');
  if(ed&&ed.id===id){Object.assign(ed.draft,patch,{status:S.cards.get(id).status});}
  logAct('hand',S.cards.get(id),owner==='you'?'':(patch.who||L),'');
  if(!opt.quiet)toast(owner==='you'?'Taken back. Helpers can read this card but not change it.'
    :patch.back?'Handed back to '+patch.who+(opt.reply?' with your answer.':'.')
    :'Handed to '+(patch.who||cur.who||L)+(owner==='both'?' to share':'')+'. Helpers can work on it now.'+((cur.status==='inbox'||cur.status==='later')&&opt.move!==false?' Moved to Up next.':''));
}
function ownerSeg(c,onDone){
  const box=h('div',{class:'own',id:'ai-owner'});
  [['you','You'],['ai',CFG.ai.label],['both','Both']].forEach(([k,n])=>box.append(h('button',{type:'button','aria-pressed':c.owner===k?'true':'false',text:n,onclick:()=>{
    if(c.owner===k)return;const was=c.owner;setOwner(c.id,k);sfx.tap();pushUndo('owner set to '+n,()=>setOwner(c.id,was,{quiet:true,move:false,path:false}));if(onDone)onDone();}})));
  return box;
}

/* ---------- who worked on what ---------- */
const DID_NAME={brief:['brief','briefs'],update:['update','updates'],blocked:['blocker report','blocker reports'],question:['question','questions'],finish:['finish','finishes'],
  note:['note','notes'],step:['step ticked','steps ticked'],stage:['pathway step answered','pathway steps answered'],answer:['prompt answered','prompts answered'],files:['file saved','files saved']};
function contributions(c){
  const m=new Map(),get=n=>{const k=n.trim().toLowerCase();if(!m.has(k))m.set(k,{name:n.trim(),role:'',did:new Map(),said:[],last:'',calledBy:''});return m.get(k);};
  const bump=(n,what,t,k)=>{if(!n||n==='you')return;const r=get(n);r.did.set(what,(r.did.get(what)||0)+(k||1));if(t&&t>r.last)r.last=t;};
  for(const x of c.agent)bump(x.by,SHAPES[x.shape]?x.shape:'note',x.t);
  for(const s of c.steps)if(s.d&&s.by)bump(s.by,'step',s.at||'');
  for(const st in c.mesh.o){const o=c.mesh.o[st];for(const b of o.by||[])bump(b,'stage',o.at);}
  for(const p of S.prompts)if(p.card===c.id&&p.re)bump(p.re.by,'answer',p.re.t);
  for(const e of S.act)if(e.id===c.id&&e.by&&e.by!==CFG.ai.label){const r=get(e.by);if(e.t>r.last)r.last=e.t;}
  for(const t of c.team){const r=get(t.name);r.calledBy=t.by||'';if(t.did&&!r.said.includes(t.did))r.said.push(t.did);if(t.t>r.last)r.last=t.t;}
  if(c.who&&m.has(c.who.toLowerCase()))get(c.who).role='holds the card';
  if(backOpen(c)&&m.has(c.back.by.toLowerCase()))get(c.back.by).role='handed it back to you';
  for(const r of m.values())if(!r.role)r.role=r.calledBy?'called by '+r.calledBy:'helper';
  return[...m.values()].sort((a,b)=>(b.role==='holds the card')-(a.role==='holds the card')||b.last.localeCompare(a.last));
}
function didLine(r){
  const parts=[];for(const [k,n] of r.did){const w=DID_NAME[k]||[k,k+'s'];parts.push(n===1&&(k==='brief'||k==='finish')?w[0]:n+' '+(n===1?w[0]:w[1]));}
  return[...parts,...r.said].join(', ')||'No work reported yet';
}

/* ---------- what comes next, in the person's words ---------- */
function moveForPerson(c){
  const L=CFG.ai.label,who=c.who||'A helper',mv=nextMove(c);
  if(backOpen(c))return c.back.why==='need'?c.back.by+' handed it back and needs you'+(c.back.ask?': '+c.back.ask:'.'):c.back.by+' handed it back with its work done. Check it, then close it or hand it back.';
  if(mv.do==='none')return c.status==='done'?'This card is done.':'This card is yours. Hand it to '+L+' and a helper takes it from there.';
  if(mv.do==='answer')return'A helper answers your prompt '+mv.prompt+' first.';
  if(mv.do==='take')return'Waiting for a helper to take it'+(c.track.h?'. Handed over '+ago(c.track.h):'')+'.';
  if(mv.do==='wait'){const b=openBlockers(c).filter(x=>x.by.toLowerCase()===who.toLowerCase()).pop();return who+' is waiting on you: '+(b?(b.need||b.text):'a blocker')+'.';}
  if(mv.do==='brief')return who+' reads the card back first: the goal and how it will know the card is done.';
  if(mv.do==='packet'){const P=PATHS[c.mesh.p],i=P.stages.indexOf(mv.stage);return who+' answers step '+(i+1)+' of '+P.stages.length+' on the '+P.name+' pathway: '+CELLS[mv.stage].name+'.';}
  if(mv.do==='work')return who+' does the next step: '+mv.step;
  return who+' closes it out with the evidence'+(c.owner==='both'?', then you move it to Done.':'.');
}
/* The newest note of one shape from the card's holder, or from anyone if nobody holds it. */
function lastNote(c,shapes){
  const by=c.who?c.who.toLowerCase():'';
  for(let i=c.agent.length-1;i>=0;i--){const x=c.agent[i];if(shapes.includes(x.shape)&&(!by||x.by.toLowerCase()===by))return x;}
  return null;
}
/* Things on a card that wait for the person: blockers, a question, a finish to review. */
function forYou(c){
  const out=[];
  const finHeld=S.held.some(x=>x.k==='conf'&&x.id===c.id&&x.fin);
  if(backOpen(c)&&!(c.back.why==='done'&&finHeld)){const b=c.back;
    /* A question keeps its options and the helper's pick, as the question row did. */
    const q=b.from==='question'?lastNote({...c,who:b.by},['question']):null;
    const qs=q?[labelVal(q,'Options')?'Options: '+labelVal(q,'Options'):'',labelVal(q,'Recommendation')?'Recommended: '+labelVal(q,'Recommendation'):'',labelVal(q,'Default')?'If you do not answer: '+labelVal(q,'Default'):''].filter(Boolean).join(' \u00b7 '):'';
    out.push({k:'back',c,why:b.why,text:b.ask||(b.why==='need'?b.by+' needs you on this card':b.by+' finished its work on this card'),sub:(qs?qs+'. ':'')+(b.why==='need'?b.by+' handed it back ':b.by+' handed it back, work done, ')+since(b.at),t:b.at});}
  if(c.status==='done')return out;
  const bb=backOpen(c)&&!(c.back.why==='done'&&finHeld)?c.back.by.toLowerCase():'';
  for(const b of openBlockers(c))if(b.by.toLowerCase()!==bb)out.push({k:'blocker',c,id:b.id,text:b.need||b.text,sub:b.by+' raised '+b.id+' '+since(b.t)+(b.need&&b.text?'. '+b.text:''),t:b.t});
  const q=lastNote(c,['question']);
  if(q&&!personSince(c,q.t)&&!(backOpen(c)&&c.back.from==='question'))out.push({k:'question',c,text:labelVal(q,'Question')||q.text.split('\n')[0],sub:[labelVal(q,'Options')?'Options: '+labelVal(q,'Options'):'',labelVal(q,'Recommendation')?'Recommended: '+labelVal(q,'Recommendation'):'',labelVal(q,'Default')?'If you do not answer: '+labelVal(q,'Default'):''].filter(Boolean).join(' · '),t:q.t,by:q.by});
  if(!bb)for(const x of S.held)if(x.k==='conf'&&x.id===c.id&&x.fin)out.push({k:'review',c,text:'Review the finished work and move it to Done',sub:x.why||'',t:x.at});
  return out;
}

/* ---------- the panel ---------- */
function paintAi(){
  if(!pn||pn.kind!=='ai')return;
  const keep=pbody.scrollTop,fid=document.activeElement&&pbody.contains(document.activeElement)?document.activeElement.id:'';
  pbody.textContent='';const mode=aiMode(),L=CFG.ai.label;
  const meta=$('#panel .meta');if(meta)meta.textContent=aiMeta();
  if(mode==='off'){
    pbody.append(emptyLine('The assistant is turned off. Turn it on in Settings.'),
      h('div',{class:'acts'},h('button',{class:'btn primary',type:'button',onclick:()=>{closePanel(true);openSettings();}},ico(I.tune),'Open settings')));
    return;
  }
  let card=pn.cardId?S.cards.get(pn.cardId):null;if(pn.cardId&&!card){pn.cardId=null;pn.pin=false;}
  const badge=k=>{
    if(k==='pump')return card?'':String(mode==='team'?[...S.cards.values()].filter(c=>c.status!=='done'&&c.owner!=='you').length||'':candidates().length||'');
    if(k==='status'){const n=(card?openBlockers(card):[...S.cards.values()].flatMap(c=>c.status==='done'?[]:openBlockers(c))).length;return n?String(n):'';}
    if(k==='next'){const n=(card?forYou(card):[...S.cards.values()].flatMap(forYou)).length;return n?String(n):'';}
    if(k==='steps'){const n=S.prompts.filter(p=>!p.gone&&p.re&&(!card||p.card===card.id)).length;return n?String(n):'';}
    if(k==='cards')return card&&card.context.length?String(card.context.length):'';
    return'';
  };
  const jobs=h('div',{class:'moves',id:'ai-jobs'});
  Object.keys(TASKS).forEach(k=>{
    const d=TASKS[k],on=k===pn.task,b=badge(k);
    jobs.append(h('button',{class:'mv',type:'button',style:'--c:var(--accent)','aria-pressed':on?'true':'false','data-job':k,onclick:()=>{
      if(on&&!(k==='pump'&&pn.pin&&!pn.cardId))return;
      pn.task=k;pn.cell=null;pn.sIdx=0;if(k==='pump'){pn.pin=!!pn.cardId;pn.stage='';pn.skip=new Set();}
      sfx.tap();paintAi();pbody.scrollTop=0;
    }},h('span',{class:'mi',html:svg(d.ico,16)}),d.name+(b?' ('+b+')':'')));
  });
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Job'}),jobs));
  pbody.append(card?h('div',{class:'scope',id:'ai-scope'},h('span',null,'Card: ',h('b',{text:card.title})),
      h('button',{class:'btn plain sm',type:'button',id:'ai-board',onclick:()=>{pn.cardId=null;pn.pin=false;pn.stage='';pn.sIdx=0;sfx.tap();paintAi();}},ico(I.layers,14),'Whole board'),
      h('button',{class:'btn plain sm',type:'button',id:'ai-open-card',onclick:()=>{const id=card.id;sfx.tap();closePanel(true);openSheet(id);}},'Open the card'))
    :h('div',{class:'scope',id:'ai-scope'},h('span',null,h('b',{text:'Whole board'}),pn.task==='hello'?'':' · open a card to work on it alone')));
  const v={pump:viewPump,cards:viewNotes,status:viewStatus,next:viewNext,steps:viewSuggest,hello:viewTest}[pn.task];
  v(card,mode);
  pbody.scrollTop=keep;
  if(fid){const f=document.getElementById(fid);if(f&&pbody.contains(f))f.focus({preventScroll:true});}
}

/* ---------- Next packet: what the helper finished and what it plans next ---------- */
function progressText(c){
  const P=c.mesh.p?PATHS[c.mesh.p]:null,ps=P&&P.stages.length?P.short+' '+P.stages.filter(x=>c.mesh.o[x]).length+'/'+P.stages.length:'';
  const st=c.steps.length?'steps '+c.steps.filter(s=>s.d).length+'/'+c.steps.length:'';
  return[ps,st].filter(Boolean).join(' · ')||'no plan yet';
}
function viewPump(card,mode){
  const L=CFG.ai.label,bridge=mode==='bridge';
  if(!card){
    const list=[...S.cards.values()].filter(c=>c.status!=='done'&&c.owner!=='you')
      .map(c=>({c,e:lastFor(c.id)})).sort((x,y)=>(y.e?y.e.t:'').localeCompare(x.e?x.e.t:'')||x.c.order-y.c.order);
    const sec=h('div',{class:'sec'},h('h4',{text:'Cards with '+L}));
    if(list.length){const l=h('div',{class:'lw-list',id:'ai-cards'});
      for(const {c,e} of list.slice(0,30))l.append(h('button',{class:'lw'+(openBlockers(c).length?' blocked':''),type:'button',onclick:()=>openCardScope(c.id,'pump')},
        h('span',{class:'lw-who'+(liveOf(c)?' on':'')},h('i'),c.who||'Open'),
        h('span',{class:'lw-main'},h('b',{text:c.title}),h('small',{text:progressText(c)+' · '+moveForPerson(c)})),
        h('span',{class:'lw-when',text:e?ago(e.t):''})));
      sec.append(l);}
    else sec.append(emptyLine('No card is with '+L+' yet. Open a card and press Hand to '+L+'. Helpers work only on cards you hand them.'));
    pbody.append(sec);
    if(mode!=='team'){pbody.append(h('div',{class:'sec'},h('h4',{text:bridge?'Next packet for your chat app':'Next packet for '+L})));paintPump(mode,bridge,L);}
    return;
  }
  const c=card,P=c.mesh.p?PATHS[c.mesh.p]:null,open=stageOpen(c),firstStep=c.steps.findIndex(s=>!s.d),live=liveOf(c);
  const rail=h('ol',{class:'rail',id:'ai-rail'});
  const row=(state,name,sub)=>rail.append(h('li',{class:'rl '+state},h('span',{class:'rl-dot','aria-hidden':'true'}),h('span',{class:'rl-t'},h('b',{text:name}),sub?h('small',{text:sub}):null)));
  if(P&&P.stages.length){
    rail.append(h('li',{class:'rl-h',text:'Think it through: '+P.name}));
    P.stages.forEach((st,i)=>{const o=c.mesh.o[st];
      if(o&&st!==open)row('done',(i+1)+'. '+CELLS[st].name,[(o.by||[]).join(', '),o.at?fmtDate(new Date(o.at))+' '+clock(Date.parse(o.at)):'',o.items.length+(o.items.length===1?' item':' items')].filter(Boolean).join(' · '));
      else if(st===open)row('now',(i+1)+'. '+CELLS[st].name,(c.who?c.who+' answers it next':'Next up')+(o?' · '+(o.v+1)+'. answer':''));
      else row('todo',(i+1)+'. '+CELLS[st].name,'');});
  }
  if(c.steps.length){
    rail.append(h('li',{class:'rl-h',text:'Do the work: the card’s steps'}));
    c.steps.forEach((s,i)=>{
      if(s.d)row('done',s.t,[s.by||'You',s.at?fmtDate(new Date(s.at))+' '+clock(Date.parse(s.at)):''].filter(Boolean).join(' · '));
      else if(i===firstStep&&!open)row('now',s.t,live&&live.k==='working'&&live.text===s.t?live.by+' is on it':'Next up');
      else row('todo',s.t,'');});
  }
  if(!rail.children.length)rail.append(h('li',{class:'rl-h',text:'No pathway and no steps yet.'}));
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Progress · '+progressText(c)}),rail));
  /* the newest finished piece of work */
  let lastT='',lastBox=null;
  for(const st in c.mesh.o){const o=c.mesh.o[st];if(o.at>lastT){lastT=o.at;lastBox=h('div',null,h('div',{class:'ai-m',text:CELLS[st].name+' · '+((o.by||[]).join(', ')||L)+' · '+since(o.at)}),outView(o));}}
  for(const s of c.steps)if(s.d&&s.at&&s.at>lastT){lastT=s.at;lastBox=h('div',null,h('div',{class:'ai-m',text:'Step done · '+(s.by||'You')+' · '+since(s.at)}),h('p',{class:'out-s',text:s.t}));}
  const up=lastNote(c,['update','finish']);
  if(up&&up.t>=lastT){lastT=up.t;lastBox=h('div',null,h('div',{class:'ai-m'},shapeChip(up.shape),' '+up.by+' · '+since(up.t)),noteBody(up,c));}
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Last finished'}),lastBox?h('div',{class:'ai-ring',id:'ai-last'},h('div',{class:'ai-in'},lastBox)):emptyLine('Nothing finished yet.')));
  /* what comes next */
  const nxt=h('div',{class:'brief-box',id:'ai-planned'},h('p',{class:'out-s',text:moveForPerson(c)}));
  const said=lastNote(c,['update']);if(said&&labelVal(said,'Next'))nxt.append(h('p',{class:'hint',text:said.by+' wrote: Next: '+labelVal(said,'Next')}));
  if(open&&c.owner!=='you')nxt.append(h('p',{class:'hint',text:'The step waits in board.json for '+(c.who||'the first helper that takes the card')+'. '+CELLS[open].ask}));
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Planned next'}),nxt));
  if(c.owner==='you'&&c.status!=='done')pbody.append(h('div',{class:'acts'},h('button',{class:'btn primary',type:'button',id:'ai-hand',onclick:()=>{const was=c.owner;setOwner(c.id,'ai');sfx.queue();pushUndo('hand over',()=>setOwner(c.id,was,{quiet:true,move:false,path:false}));paintAi();}},ico(I.hand),'Hand to '+L)));
  if(mode!=='team'&&open){pn.pin=true;pbody.append(h('div',{class:'sec'},h('h4',{text:bridge?'Use a chat app for this step':'Ask '+L+' for this step'})));paintPump(mode,bridge,L);}
  else if(mode!=='team')pbody.append(h('div',{id:'ai-result'}),h('div',{class:'acts',id:'ai-acts'}));
}

/* ---------- Notes to cards: the person's rough notes and links for the helper ---------- */
function splitNotes(t){
  const lines=t.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.length>1&&lines.every(l=>/^(?:[-*•]|\d{1,2}[.)])\s+/.test(l)))return lines.map(l=>l.replace(/^(?:[-*•]|\d{1,2}[.)])\s+/,'').trim()).filter(Boolean);
  return[lines.join('\n')].filter(Boolean);
}
function addContext(id,text){
  const c=S.cards.get(id);if(!c)return 0;
  const parts=splitNotes(text).map(x=>x.slice(0,1000));if(!parts.length)return 0;
  if(c.context.length+parts.length>50){toast('50 notes is the limit for one card');return 0;}
  const at=new Date().toISOString();let n=c.context.reduce((m,x)=>Math.max(m,+x.id.slice(1)||0),0);
  const added=parts.map(t=>({id:'N'+(++n),t:at,text:t}));
  save(id,{context:[...c.context,...added]});
  const ids=added.map(x=>x.id);
  pushUndo(added.length===1?'note added':added.length+' notes added',()=>{const cc=S.cards.get(id);if(cc)save(id,{context:cc.context.filter(x=>!ids.includes(x.id))});});
  return added.length;
}
function removeContext(id,nid){
  const c=S.cards.get(id);if(!c)return;const i=c.context.findIndex(x=>x.id===nid);if(i<0)return;const gone=c.context[i];
  save(id,{context:c.context.filter(x=>x.id!==nid)});sfx.unstep();
  const back=()=>{const cc=S.cards.get(id);if(cc&&!cc.context.some(x=>x.id===gone.id)){const l=cc.context.slice();l.splice(Math.min(i,l.length),0,gone);save(id,{context:l});}};
  pushUndo('note removed',back);
  toast('Note removed',{label:'Undo',id:'toast-undo',fn:()=>{const u=UNDO[UNDO.length-1];if(u&&u.fn===back){UNDO.pop();back();paintAiSoon();}}});
}
function viewNotes(card){
  const L=CFG.ai.label;
  if(!card){
    const q=h('input',{class:'f-in',id:'ai-pick',type:'search',placeholder:'Find a card','aria-label':'Find a card',autocomplete:'off'});q.value=pn.pick||'';
    const l=h('div',{class:'lw-list',id:'ai-pick-list'});
    const fill=()=>{l.textContent='';const t=q.value.trim().toLowerCase();
      const cs=[...S.cards.values()].filter(c=>c.status!=='done'&&(!t||c.title.toLowerCase().includes(t))).sort((a,b)=>RANKST[a.status]-RANKST[b.status]||a.order-b.order).slice(0,25);
      for(const c of cs)l.append(h('button',{class:'lw',type:'button',onclick:()=>openCardScope(c.id,'cards')},h('span',{class:'lw-main'},h('b',{text:c.title}),h('small',{text:ST[c.status].name+(c.context.length?' · '+c.context.length+(c.context.length===1?' note':' notes'):'')}))));
      if(!cs.length)l.append(emptyLine('No open card matches.'));};
    q.addEventListener('input',()=>{pn.pick=q.value;fill();});fill();
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Pick a card'}),h('p',{class:'hint',text:'Notes belong to one card. Pick the card they are for.'}),q,l));
    return;
  }
  const c=card,inp=h('textarea',{class:'f-note cap',id:'ai-note-in',rows:'2',maxlength:'4000',placeholder:'A link, a fact, a rough bullet. Enter adds it. Shift+Enter starts a new line.','aria-label':'Add a note for '+L});
  inp.value=pn.noteDraft||'';
  const add=()=>{const v=inp.value.trim();if(!v)return;const n=addContext(c.id,v);if(!n)return;inp.value='';pn.noteDraft='';sfx.tap();
    /* A card a helper handed back: the note is likely the answer, so one click gives the card back with it. */
    const x=S.cards.get(c.id);
    if(backOpen(x)){const last=x.context[x.context.length-1];toast('Note added. '+x.back.by+' is waiting for the card.',{label:'Hand back to '+x.back.by,id:'toast-hb',fn:()=>{returnCard(x.id,'',{note:last});paintAi();}});}
    else toast(n===1?'Note added. Helpers read it with the card.':n+' notes added. Helpers read them with the card.');
    paintAi();const i=$('#ai-note-in');if(i)i.focus();};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();add();}});
  inp.addEventListener('input',()=>{pn.noteDraft=inp.value;grow(inp);});
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Notes for '+L}),
    h('p',{class:'hint',text:'Rough notes and links for the helper: reference material, a comment, a bullet list. Pasted bullets become one note each. Only you can change these.'}),
    inp,h('div',{class:'acts'},h('button',{class:'btn primary',type:'button',id:'ai-note-add',onclick:add},ico(I.plus),'Add note'),undoBtn())));
  const list=h('ul',{class:'ctx-list',id:'ai-notes'});
  for(const n of c.context)list.append(h('li',{class:'ctx'},h('span',{class:'ctx-t'},linkify(n.text),n.t?h('small',{text:since(n.t)}):null),
    h('button',{class:'rm',type:'button','aria-label':'Remove note: '+clipW(n.text,40),html:svg(I.x,15),onclick:()=>{removeContext(c.id,n.id);paintAi();}})));
  pbody.append(h('div',{class:'sec'},h('h4',{text:c.context.length?c.context.length+(c.context.length===1?' note on this card':' notes on this card'):'No notes yet'}),c.context.length?list:emptyLine('Notes you add show here, oldest first. Helpers see them in board.json as "context".')));
  if(c.links.length){const ul=h('div',{class:'lnk-row'});for(const x of c.links)ul.append(h('a',{class:'chip src',href:x.u,target:'_blank',rel:'noopener noreferrer',title:x.u},ico(I.link,11),x.src||'Link'));
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Links on the card'}),ul,emptyLine('Add or remove links in the card itself.')));}
}

/* ---------- Status update: what the helper is on now, blockers, who did what, and the owner ---------- */
function blockerList(bl,withCard){
  const ul=h('ul',{class:'blk-list'});
  for(const b of bl)ul.append(h('li',{class:'blk'+(b.done?' done':'')},h('span',{class:'blk-id',text:b.id}),
    h('span',{class:'blk-t'},withCard?h('b',{text:withCard(b).title}):null,h('span',{text:b.text||b.need}),
      b.need&&b.text?h('span',{class:'blk-need',text:'Needs from you: '+b.need}):null,
      h('small',{text:b.by+' · '+since(b.t)+(b.done?' · cleared '+since(b.done)+(b.how?': '+b.how:''):'')}))));
  return ul;
}
function viewStatus(card){
  const L=CFG.ai.label;
  if(!card){
    /* helpers */
    const hs=liveHelpers(),rates=passRates(),sec=h('div',{class:'sec'},h('h4',{text:'Helpers today'}));
    if(hs.length){const ul=h('ul',{class:'out-l',id:'ai-helpers'});
      for(const n of hs){const e=[...S.act].reverse().find(x=>x.by===n),held=[...S.cards.values()].filter(c=>c.status!=='done'&&c.owner!=='you'&&c.who&&c.who.toLowerCase()===n.toLowerCase());
        const st=e&&e.k==='blocked'?'Blocked':e&&e.k==='idle'?'Free':held.length?'On '+held.map(c=>c.title).slice(0,2).join(', ')+(held.length>2?' and '+(held.length-2)+' more':''):'No card';
        const rt=rates.get(n),pr=rt&&rt.n?' · '+Math.round(100*rt.ok/rt.n)+(CFG.units==='us'?'%':' %')+' notes to code':'';
        ul.append(h('li',null,h('span',null,h('b',{text:n}),' · '+st+pr),h('small',{text:e?'Now: '+actLine(e)+(e.title?' · '+e.title:'')+' · '+ago(e.t):''})));}
      sec.append(ul);}
    else sec.append(emptyLine('No helper has reported today. Run Test the assistant to check the folder and ping the team.'));
    pbody.append(sec);
    /* blockers across the board */
    const all=[...S.cards.values()].filter(c=>c.status!=='done').flatMap(c=>openBlockers(c).map(b=>({...b,_c:c})));
    const bs=h('div',{class:'sec'},lockHead('Blockers on the board','Only helpers write these'));
    if(all.length){const ul=blockerList(all.sort((a,b)=>a.t.localeCompare(b.t)),b=>b._c);ul.id='ai-blockers';[...ul.children].forEach((li,i)=>{li.classList.add('click');li.addEventListener('click',()=>openCardScope(all[i]._c.id,'status'));});bs.append(ul);}
    else bs.append(emptyLine('No blockers. When a helper is stuck, its blocker shows here.'));
    pbody.append(bs);
    /* ownership */
    const cs=[...S.cards.values()].filter(c=>c.status!=='done'),n=k=>cs.filter(c=>c.owner===k).length;
    const os=h('div',{class:'sec'},h('h4',{text:'Owners of open cards'}),
      h('div',{class:'own-sum',id:'ai-owners'},h('span',null,h('b',{text:String(n('you'))}),' yours'),h('span',null,h('b',{text:String(n('ai'))}),' with '+L),h('span',null,h('b',{text:String(n('both'))}),' shared')));
    const named=cs.filter(c=>c.owner==='you'&&c.who&&isHelperName(c.who));
    if(named.length){
      const l=h('div',{class:'lw-list',id:'ai-named'});
      for(const c of named)l.append(h('div',{class:'lw'},h('span',{class:'lw-main'},h('b',{text:c.title}),h('small',{text:'Names '+c.who+' in Next step with, but the card is yours'})),
        h('button',{class:'btn plain sm',type:'button',onclick:()=>{setOwner(c.id,'ai',{move:false});sfx.queue();pushUndo('hand over',()=>setOwner(c.id,'you',{quiet:true,move:false,path:false}));paintAi();}},ico(I.hand,14),'Hand to '+c.who)));
      os.append(h('p',{class:'hint',text:'Helpers work only on cards you hand them. These name a helper but are still yours, so that helper cannot work on them.'}),l);
    }
    pbody.append(os);
    if(CFG.ownNote!==1&&named.length){CFG.ownNote=1;saveCfg();notes.own=null;paintNotice();}
    return;
  }
  const c=card,lv=liveOf(c),last=lastHelperAct(c);
  const own=h('div',{class:'sec'},h('h4',{text:'Owner'}),ownerSeg(c,()=>paintAi()),
    h('p',{class:'hint',id:'ai-holder',text:backOpen(c)?c.back.by+' handed it back to you. Answer in the card, or set the owner to hand it back.':c.owner==='you'?'Yours. Helpers can read it and answer your prompts, nothing else.'
      :(c.who?c.who+' holds it.':'No helper has taken it yet.')+(c.owner==='both'?' You move it to Done.':' The helper finishes it.')}));
  pbody.append(own);
  /* what the helper is on now: its own words, read-only */
  const now=h('div',{class:'ai-in',id:'ai-now'});
  if(last&&last.by){now.append(h('div',{class:'ai-m',text:last.by+' · '+ago(last.t)}),h('p',{class:'ai-t',text:actLine(last).replace(/^is on: /,'Working on: ').replace(/^\w/,x=>x.toUpperCase())}));}
  const up=lastNote(c,['update','finish','brief']);
  if(up)now.append(h('div',{class:'ai-m'},shapeChip(up.shape),' '+up.by+' · '+since(up.t)),noteBody(up,c));
  if(!now.children.length)now.append(h('p',{class:'hint',text:c.owner==='you'?'No helper works on this card while it is yours.':'No report yet. The helper’s own words show here as it works.'}));
  pbody.append(h('div',{class:'sec'},lockHead(CFG.ai.label+' is working on','Only helpers write here'),h('div',{class:'ai-ring'+(lv?' live':'')},now)));
  /* blockers */
  const ob=openBlockers(c),cl=c.blockers.filter(b=>b.done);
  const bs=h('div',{class:'sec'},lockHead('Blockers','Only helpers write these'));
  if(ob.length){const ul=blockerList(ob);ul.id='ai-blockers';bs.append(ul);}else bs.append(emptyLine('No open blockers.'));
  if(cl.length){const d=h('details',{class:'outwrap'},h('summary',{text:cl.length+' cleared'}),blockerList(cl));bs.append(d);}
  pbody.append(bs);
  /* who worked on what */
  const rows=contributions(c),ws=h('div',{class:'sec'},h('h4',{text:'Who worked on what'}));
  if(rows.length){const ul=h('ul',{class:'out-l',id:'ai-team'});
    for(const r of rows)ul.append(h('li',null,h('span',null,h('b',{text:r.name}),' · '+r.role),h('small',{text:didLine(r)+(r.last?' · last '+ago(r.last):'')})));
    ws.append(ul);}
  else ws.append(emptyLine('Nobody has worked on this card yet. Agents a helper calls show here once it sends "team".'));
  pbody.append(ws);
}

/* ---------- What next: the helper's next move, and what waits for the person ---------- */
function forYouRow(x,withCard){
  const L=CFG.ai.label,acts=h('div',{class:'acts'});
  if(x.k==='back')acts.append(h('button',{class:'btn primary sm',type:'button',onclick:()=>{closePanel(true);openSheet(x.c.id);}},ico(x.why==='need'?I.user:I.check,14),x.why==='need'?'Answer':'Check it'));
  else if(x.k==='setup')acts.append(h('button',{class:'btn primary sm',type:'button',id:'ai-setup',onclick:()=>{closePanel(true);openSettings();}},ico(I.folder,14),'Open Settings'));
  else if(x.k==='review'){
    acts.append(h('button',{class:'btn primary sm',type:'button',onclick:()=>{decideHeld(x.c.id,true);paintAi();}},ico(I.check,14),'Move to Done'),
      h('button',{class:'btn plain sm',type:'button',onclick:()=>{decideHeld(x.c.id,false);paintAi();}},'Not yet'));
  }else acts.append(h('button',{class:'btn plain sm',type:'button',onclick:()=>{openCardScope(x.c.id,'cards');}},ico(I.plus,14),x.k==='blocker'?'Answer with a note':'Reply with a note'));
  const label=x.k==='back'?(x.why==='need'?'Needs you':'Done'):x.k==='blocker'?'Blocker':x.k==='question'?'Decide':x.k==='setup'?'Set up':'Review';
  return h('li',{class:'fy '+x.k},h('span',{class:'fy-k',text:label}),h('span',{class:'fy-t'},withCard&&x.k!=='setup'?h('b',{text:x.c.title}):null,h('span',{text:x.text}),x.sub?h('small',{text:x.sub}):null,acts));
}
/* A finish held on a shared card: Move to Done takes it, Not yet leaves the card where it is. */
function decideHeld(id,take){
  const i=S.held.findIndex(x=>x.k==='conf'&&x.id===id&&x.fin);if(i<0)return;
  const x=S.held[i];S.held.splice(i,1);saveHeld();
  if(take){const c=S.cards.get(id);if(c){moveStatus(c,'done');sfx.add();toast('Moved to Done');}}
  else{sfx.back();toast('Left where it is. The helper sees the card is not done.');}
}
function viewNext(card){
  const L=CFG.ai.label;
  if(!card){
    const cs=[...S.cards.values()].filter(c=>c.status!=='done'&&c.owner!=='you');
    const sec=h('div',{class:'sec'},h('h4',{text:L+' plans next'}));
    if(cs.length){const l=h('div',{class:'lw-list',id:'ai-plans'});
      for(const c of cs.slice(0,30))l.append(h('button',{class:'lw',type:'button',onclick:()=>openCardScope(c.id,'next')},h('span',{class:'lw-main'},h('b',{text:c.title}),h('small',{text:moveForPerson(c)}))));
      sec.append(l);}
    else sec.append(emptyLine('No card is with '+L+'. Hand one over from the card.'));
    pbody.append(sec);
    const fy=[...S.cards.values()].flatMap(forYou).sort((a,b)=>({back:0,blocker:1,review:2,question:3}[a.k]-{back:0,blocker:1,review:2,question:3}[b.k])||(a.t||'').localeCompare(b.t||''));
    if(needsFolder()&&cs.length)fy.unshift({k:'setup',c:cs[0],text:'Link a folder so helpers can see your cards',sub:cs.length+(cs.length===1?' card is':' cards are')+' with '+L+', and no folder is linked yet.'});
    const ys=h('div',{class:'sec'},h('h4',{text:'For you'}));
    if(fy.length){const ul=h('ul',{class:'fy-list',id:'ai-foryou'});for(const x of fy.slice(0,30))ul.append(forYouRow(x,true));ys.append(ul);}
    else ys.append(emptyLine('Nothing waits for you. Blockers, questions and finished work to review show here.'));
    pbody.append(ys);
    return;
  }
  const c=card,plan=h('div',{class:'brief-box',id:'ai-plan'},h('p',{class:'out-s',text:moveForPerson(c)}));
  const said=lastNote(c,['update']);if(said&&labelVal(said,'Next'))plan.append(h('p',{class:'hint',text:'Its last word, '+since(said.t)+': '+labelVal(said,'Next')}));
  pbody.append(h('div',{class:'sec'},lockHead(L+' plans next','From the helper and the board'),plan));
  const fy=forYou(c);
  if(c.owner!=='you'&&c.status!=='done'&&needsFolder())fy.unshift({k:'setup',c,text:'Link a folder so helpers can see this card',sub:'Helpers read board.json in the linked folder. No folder is linked yet.'});
  if(c.owner==='you'&&c.status!=='done'){const nx=nextStepOf(c);fy.push({k:'mine',c,text:nx?'Your next step: '+nx:'Add the first step, or hand the card to '+L+'.',sub:''});}
  const ys=h('div',{class:'sec'},h('h4',{text:'For you'}));
  if(fy.length){const ul=h('ul',{class:'fy-list',id:'ai-foryou'});for(const x of fy)ul.append(x.k==='mine'?h('li',{class:'fy mine'},h('span',{class:'fy-k',text:'Yours'}),h('span',{class:'fy-t'},h('span',{text:x.text}))):forYouRow(x,false));ys.append(ul);}
  else ys.append(emptyLine('Nothing on this card waits for you.'));
  pbody.append(ys);
}

/* ---------- Suggest steps: one surprise suggestion, a prompt box, and Undo ---------- */
const QSTOP=new Set('the and for with that this from are was were not has have had into onto out per via its their then than but can will should would could about over under more most less very each any all one what when how why who need needs make made please card cards step steps next'.split(' '));
function qWords(t){return String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>w.length>2&&!QSTOP.has(w)).map(w=>w.replace(/(ing|ed|es|s)$/,''));}
function suggestions(card,q){
  const L=CFG.ai.label,out=[],add=(score,text,why,act,c)=>out.push({score,text,why,act,c});
  const cards=card?[card]:[...S.cards.values()].filter(c=>c.status!=='done');
  for(const c of cards){
    if(c.status==='done'){add(5,'This card is done. Pick another card.','',null,c);continue;}
    const urg=c.due?Math.max(0,20-Math.max(0,dayDiff(c.due))*3)+(dayDiff(c.due)<0?15:0):0;
    for(const x of forYou(c)){
      if(x.k==='blocker')add(100+urg,'Clear '+x.id+': '+x.text,x.sub,{label:'Answer with a note',fn:()=>openCardScope(c.id,'cards')},c);
      else if(x.k==='review')add(95+urg,'Review the finished work and move it to Done.',x.sub,{label:'Move to Done',fn:()=>{decideHeld(c.id,true);paintAi();}},c);
      else add(90+urg,'Decide: '+x.text,x.sub,{label:'Reply with a note',fn:()=>openCardScope(c.id,'cards')},c);
    }
    for(const p of S.prompts)if(p.card===c.id&&!p.gone&&p.re)for(const st of p.re.steps)if(!c.steps.some(s=>s.t.toLowerCase()===st.toLowerCase()))
      add(85+urg,'Add the step "'+st+'"',p.re.by+' suggested it for '+p.id+'.',{label:'Add as step',fn:()=>addStepFrom(c.id,st)},c);
    const lv=c.who?lastFor(c.id,c.who):null;
    if(c.owner!=='you'&&!c.who&&c.track.h&&Date.now()-Date.parse(c.track.h)>15*60000)
      add(65+urg,'No helper has taken "'+clipW(c.title,50)+'" yet.','It was handed over '+ago(c.track.h)+'. Check that folder sync is on and a helper is running.',{label:'Run the speed test',fn:()=>{pn.task='hello';paintAi();}},c);
    if(c.owner!=='you'&&c.who&&isHelperName(c.who)&&c.status==='doing'&&(!lv||Date.now()-Date.parse(lv.t)>LIVE_MS))
      add(70+urg,'Check on '+c.who+'.',lv?'No report on "'+clipW(c.title,50)+'" for '+ago(lv.t).replace(' ago','')+'.':'It holds "'+clipW(c.title,50)+'" and has not reported.',{label:'Run the speed test',fn:()=>{pn.task='hello';paintAi();}},c);
    if(c.owner==='you'){
      const nx=nextStepOf(c);
      if(nx)add(60+urg,'Do the next step: '+nx,'It is the first open step on your card'+(card?'':' "'+clipW(c.title,50)+'"')+'.',{label:'Mark it done',fn:()=>tickFrom(c.id,nx)},c);
      else add(45+urg,'Break "'+clipW(c.title,50)+'" into steps.','The card has no steps yet. Ask '+L+' below, or hand it over.',{label:'Ask '+L+' for steps',fn:()=>{const i=$('#ai-ask');pn.cardId=c.id;if(i){i.value='Suggest the steps for this card, most important first.';pn.q=i.value;i.focus();}}},c);
      if(c.type==='issue'||c.type==='action'||c.type==='decision')add(35+urg,'Hand "'+clipW(c.title,50)+'" to '+L+'.','A helper works it on the '+PATHS[c.mesh.p||PATH_FOR[c.type]||'plan'].name+' pathway, step by step.',{label:'Hand over',fn:()=>{setOwner(c.id,'ai');sfx.queue();pushUndo('hand over',()=>setOwner(c.id,'you',{quiet:true,move:false,path:false}));paintAi();}},c);
    }
    if(urg>=20&&c.owner==='you'&&!c.steps.length)add(50+urg,'"'+clipW(c.title,50)+'" is '+(dayDiff(c.due)<0?(-dayDiff(c.due))+' days late':'due '+(dayDiff(c.due)===0?'today':'in '+dayDiff(c.due)+' days'))+'.','Start it now or move the date.',{label:'Open the card',fn:()=>{const id=c.id;closePanel(true);openSheet(id);}},c);
    if(c.owner!=='you'&&!c.context.length&&!c.links.length&&!c.note)add(30,'Give '+L+' something to work from.','"'+clipW(c.title,50)+'" has no description, notes or links.',{label:'Add notes',fn:()=>openCardScope(c.id,'cards')},c);
  }
  if(needsFolder()&&cards.some(c=>c.owner!=='you'&&c.status!=='done'))add(110,'Link a folder so helpers can see your cards.','Helpers read board.json in the linked folder. Nothing reaches them until one is linked.',{label:'Open Settings',fn:()=>{closePanel(true);openSettings();}},null);
  if(card&&card.status!=='done'&&card.owner!=='you')add(20,'Next on this card: '+moveForPerson(card),'The board works this out from the card, so the helper never has to guess.',{label:'See progress',fn:()=>{pn.task='pump';pn.pin=true;paintAi();}},card);
  if(card&&card.status!=='done')add(15,'Ask '+L+' what matters most on this card.','Type it in the prompt box below. The answer shows under your prompt.',{label:'Write a prompt',fn:()=>{const i=$('#ai-ask');if(i){i.value='What is the most important thing to do next on this card, and why?';pn.q=i.value;i.focus();}}},card);
  /* The person's words move matching suggestions up. A few words also name a kind of work. */
  const qw=qWords(q);
  if(qw.length)for(const s of out){
    const ws=new Set(qWords(s.text+' '+s.why+' '+(s.c?s.c.title:'')));let hit=0;for(const w of qw)if(ws.has(w))hit++;s.score+=hit*25;
    if(qw.some(w=>/^(today|urgent|due|late|deadline|asap)$/.test(w))&&s.c&&s.c.due)s.score+=20;
    if(qw.some(w=>/^(block|stuck|wait)/.test(w))&&/^Clear B/.test(s.text))s.score+=20;
    if(qw.some(w=>/^(quick|small|easy|fast)/.test(w))&&/^(Do the next step|Add the step)/.test(s.text))s.score+=10;
  }
  return out.sort((a,b)=>b.score-a.score);
}
function addStepFrom(id,t){
  const c=S.cards.get(id);if(!c)return;if(c.steps.length>=40){toast('40 steps is the limit for one card');return;}
  save(id,{steps:[...c.steps.map(s=>({...s})),{t,d:false}]});sfx.add();toast('Step added to "'+clipW(c.title,40)+'"');
  pushUndo('step added',()=>{const cc=S.cards.get(id);if(cc)save(id,{steps:cc.steps.filter(s=>s.t!==t||s.d)});});
  paintAi();
}
function tickFrom(id,t){
  const c=S.cards.get(id);if(!c)return;const steps=c.steps.map(s=>s.t===t?{...s,d:true,at:new Date().toISOString()}:{...s});
  save(id,{steps});sfx.step(0);logAct('step',S.cards.get(id),t,'');toast('Step done');
  pushUndo('step ticked',()=>{const cc=S.cards.get(id);if(cc)save(id,{steps:cc.steps.map(s=>s.t===t?{t:s.t,d:false}:{...s})});});
  paintAi();
}
function sendPrompt(text){
  const t=String(text||'').trim();if(!t)return null;
  const p=addPrompt(t,pn.cardId||'');sfx.queue();
  const L=CFG.ai.label;
  pushUndo('prompt '+p.id+' sent',()=>withdrawPrompt(p.id,true));
  toast('Sent to '+L+' as '+p.id+'. A helper answers it through the folder.',{label:'Undo',id:'toast-undo',fn:()=>{const u=UNDO[UNDO.length-1];if(u&&u.label==='prompt '+p.id+' sent')UNDO.pop();withdrawPrompt(p.id,true);paintAiSoon();}});
  return p;
}
function withdrawPrompt(id,quiet){
  const p=S.prompts.find(x=>x.id===id);if(!p||p.gone)return;p.gone=true;savePrompts();
  if(!quiet){sfx.unstep();pushUndo(id+' withdrawn',()=>{const q=S.prompts.find(x=>x.id===id);if(q){q.gone=false;savePrompts();}});}
}
function viewSuggest(card){
  const L=CFG.ai.label,all=suggestions(card,pn.q);
  const box=h('div',{class:'sug',id:'ai-sug'});
  const paintSug=()=>{
    box.textContent='';const list=suggestions(card,pn.q);if(!list.length){box.append(emptyLine('Nothing to suggest right now.'));return;}
    const i=((pn.sIdx||0)%list.length+list.length)%list.length,s=list[i];
    box.append(h('div',{class:'sug-k',text:i===0?'Most important now':'Next idea, '+(i+1)+' of '+list.length}),h('p',{class:'sug-t',id:'ai-sug-t',text:s.text}),
      s.why?h('p',{class:'hint',text:s.why}):null,
      h('div',{class:'acts'},s.act?h('button',{class:'btn primary sm',type:'button',id:'ai-sug-act',onclick:()=>{sfx.tap();s.act.fn();}},s.act.label):null,
        list.length>1?h('button',{class:'btn plain sm',type:'button',id:'ai-another',onclick:()=>{pn.sIdx=(i+1)%list.length;sfx.tap();paintSug();}},ico(I.again,14),'Another'):null));
  };
  const surprise=h('button',{class:'btn primary surprise',type:'button',id:'ai-surprise',onclick:()=>{pn.sIdx=0;pn.shown=true;sfx.coin(3);paintSug();box.hidden=false;
    if(!RM)box.animate([{opacity:0,transform:'translateY(6px) scale(.98)'},{opacity:1,transform:'none'}],{duration:260,easing:SPRING});}},ico(I.spark),'Surprise me');
  box.hidden=!pn.shown;if(pn.shown)paintSug();
  pbody.append(h('div',{class:'sec'},h('h4',{text:card?'The most important next action on this card':'The most important next action on the board'}),
    h('div',{class:'acts'},surprise,undoBtn()),box,
    h('p',{class:'hint',text:all.length?all.length+(all.length===1?' suggestion':' suggestions')+' from what is on '+(card?'the card':'the board')+' and what '+L+' has said. Your prompt below moves matching ones up.':'Nothing to suggest yet.'})));
  /* the prompt box */
  const ask=h('textarea',{class:'f-note cap',id:'ai-ask',rows:'2',maxlength:'1000',placeholder:card?'Ask '+L+' about this card. Enter sends it.':'Ask '+L+' about the board. Enter sends it.','aria-label':'Prompt for '+L});
  ask.value=pn.q||'';
  /* New words re-rank the list, so the view goes back to the top suggestion. */
  let qt=0;ask.addEventListener('input',()=>{pn.q=ask.value;grow(ask);clearTimeout(qt);qt=setTimeout(()=>{pn.sIdx=0;if(pn.shown)paintSug();},250);});
  const send=()=>{const v=ask.value.trim();if(!v){sfx.err();toast('Type a prompt first');return;}if(!sendPrompt(v))return;ask.value='';pn.q='';paintAi();const a=$('#ai-ask');if(a)a.focus();};
  ask.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}});
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Prompt '+L}),ask,
    h('div',{class:'acts'},h('button',{class:'btn primary',type:'button',id:'ai-send',onclick:send},ico(I.next),'Send'),
      h('button',{class:'btn plain',type:'button',id:'ai-clear',onclick:()=>{if(!ask.value)return;const was=ask.value;ask.value='';pn.q='';pushUndo('prompt text cleared',()=>{pn.q=was;});paintAi();}},ico(I.x,14),'Clear')),
    h('p',{class:'hint',text:'A helper reads your prompt in board.json and answers with suggested steps. Answers are advice: nothing changes on a card until you add a step.'})));
  /* prompts and answers */
  const ps=S.prompts.filter(p=>!p.gone&&(card?p.card===card.id:true)).slice(-12).reverse();
  if(ps.length){const ul=h('ul',{class:'pr-list',id:'ai-prompts'});
    for(const p of ps){const c=p.card?S.cards.get(p.card):null;
      const li=h('li',{class:'pr'+(p.re?' done':'')},h('div',{class:'pr-q'},h('span',{class:'pr-id',text:p.id}),h('span',{class:'pr-t'},!card&&c?h('b',{text:c.title}):null,h('span',{text:p.text}),h('small',{text:since(p.t)+(p.re?'':' · waiting for an answer')})),
        p.re?null:h('button',{class:'rm',type:'button','aria-label':'Withdraw '+p.id,title:'Withdraw',html:svg(I.x,15),onclick:()=>{withdrawPrompt(p.id);toast(p.id+' withdrawn');paintAi();}})));
      if(p.re){const a=h('div',{class:'pr-a'},h('div',{class:'ai-m',text:p.re.by+' · '+since(p.re.t)}),p.re.text?h('p',{class:'ai-t',text:p.re.text}):null);
        if(p.re.steps.length){const sl=h('ul',{class:'steps'});
          for(const st of p.re.steps){const on=c&&c.steps.some(s=>s.t.toLowerCase()===st.toLowerCase());
            sl.append(h('li',{class:'step'+(on?' done':'')},h('span',{text:st}),c&&!on?h('button',{class:'btn plain sm',type:'button',onclick:()=>addStepFrom(c.id,st)},ico(I.plus,14),'Add as step'):h('small',{text:on?'on the card':''})));}
          a.append(sl);}
        li.append(h('div',{class:'ai-ring'},h('div',{class:'ai-in'},a)));}
      ul.append(li);}
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Your prompts'}),ul));}
}

/* ---------- Test the assistant: a speed test of the agent team ---------- */
function gaugeSvg(frac,big,small,live){
  /* A half dial. frac 0..1 places the needle. Drawn with the theme's own colours. */
  const f=Math.max(0,Math.min(1,frac||0)),a=Math.PI*(1-f),cx=120,cy=118,r=96,x=cx+r*Math.cos(a),y=cy-r*Math.sin(a),nx=cx+(r-14)*Math.cos(a),ny=cy-(r-14)*Math.sin(a);
  const arc=(f0,f1)=>{const a0=Math.PI*(1-f0),a1=Math.PI*(1-f1);return'M'+(cx+r*Math.cos(a0)).toFixed(1)+' '+(cy-r*Math.sin(a0)).toFixed(1)+' A'+r+' '+r+' 0 0 1 '+(cx+r*Math.cos(a1)).toFixed(1)+' '+(cy-r*Math.sin(a1)).toFixed(1);};
  return'<svg viewBox="0 0 240 150" width="240" height="150" role="img" aria-hidden="true">'
    +'<path d="'+arc(0,1)+'" fill="none" stroke="var(--line)" stroke-width="14" stroke-linecap="round"/>'
    +(f>0?'<path d="'+arc(0,Math.max(.001,f))+'" fill="none" stroke="var(--accent)" stroke-width="14" stroke-linecap="round"'+(live?' class="g-live"':'')+'/>':'')
    +'<line x1="'+cx+'" y1="'+cy+'" x2="'+nx.toFixed(1)+'" y2="'+ny.toFixed(1)+'" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><circle cx="'+cx+'" cy="'+cy+'" r="6" fill="var(--ink)"/>'
    +'<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="0"/></svg>';
}
/* Seconds on a log scale from 1 s to 10 min: a fast answer sits near the left. */
function rtFrac(ms){if(!(ms>0))return 0;return Math.max(0,Math.min(1,Math.log10(Math.max(1000,ms)/1000)/Math.log10(600)));}
function helperHistory(name){
  const k=name.toLowerCase(),done=[...S.cards.values()].filter(c=>c.track.f&&c.track.by&&c.track.by.toLowerCase()===k).sort((a,b)=>b.track.f.localeCompare(a.track.f)).slice(0,5);
  const d=(c,a,b)=>c.track[a]&&c.track[b]?Date.parse(c.track[b])-Date.parse(c.track[a]):NaN;
  const bl=done.reduce((n,c)=>n+c.blockers.filter(b=>b.by.toLowerCase()===k).length,0);
  return{n:done.length,take:median(done.map(c=>d(c,'h','k'))),brief:median(done.map(c=>d(c,'k','b'))),cycle:median(done.map(c=>d(c,'k','f'))),blockers:bl,
    tests:TR.results.filter(r=>r.by.toLowerCase()===k).slice(-10)};
}
function bars(vals,max){
  const w=10,gap=4,hgt=34,W=vals.length*(w+gap);
  return'<svg viewBox="0 0 '+Math.max(W,1)+' '+hgt+'" width="'+Math.max(W,1)+'" height="'+hgt+'" aria-hidden="true">'
    +vals.map((v,i)=>{const hh=Math.max(2,Math.round(hgt*Math.min(1,v/max)));return'<rect x="'+i*(w+gap)+'" y="'+(hgt-hh)+'" width="'+w+'" height="'+hh+'" rx="2" fill="var(--accent)" opacity="'+(i===vals.length-1?1:.45)+'"/>';}).join('')+'</svg>';
}
async function folderChecks(){
  const out=[],ms=(a,b)=>Math.max(0,Math.round(b-a))+' ms';
  if(!FS_OK){out.push({name:'Folder',val:'This browser cannot use a folder',ok:false});return out;}
  if(!CFG.sync.linked){out.push({name:'Folder',val:'No folder linked',ok:false,hint:'Link a folder in Settings so helpers can read board.json.'});return out;}
  out.push({name:'Folder sync',val:syncLine(),ok:SY.state==='on'||SY.state==='other'});
  if(!SY.leader||!SY.dir){if(SY.state==='other')out.push({name:'Folder checks',val:'Run in the tab that holds the folder',ok:true});return out;}
  try{
    const t0=performance.now();await writeText(SY.dir,'.wk-probe.txt',String(Date.now()));const t1=performance.now();
    const back=await (await (await SY.dir.getFileHandle('.wk-probe.txt')).getFile()).text();const t2=performance.now();
    try{await SY.dir.removeEntry('.wk-probe.txt');}catch(e){}
    out.push({name:'Folder write',val:ms(t0,t1),ok:t1-t0<2000},{name:'Folder read',val:ms(t1,t2),ok:!!back&&t2-t1<2000});
    const inbox=await SY.dir.getDirectoryHandle('inbox',{create:true});let n=0;for await(const [nm,hd] of inbox.entries())if(hd.kind==='file'&&/\.(json|txt)$/i.test(nm)&&!/^readme/i.test(nm))n++;
    out.push({name:'Inbox waiting',val:n+(n===1?' file':' files'),ok:n<10});
  }catch(e){out.push({name:'Folder',val:'Could not write: '+((e&&e.name)||'error'),ok:false});}
  out.push({name:'Last check',val:SY.readAt?ago(new Date(SY.readAt).toISOString()):'not yet',ok:!!SY.readAt&&Date.now()-SY.readAt<60000});
  out.push({name:'AGENTS.md',val:SY.guideText?'Written':'Not written yet',ok:!!SY.guideText});
  return out;
}
async function runSpeedTest(){
  if(!pn||pn.kind!=='ai'||pn.testBusy)return;
  const mine=pn;pn.testBusy=true;pn.checks=[];pn.testAt=Date.now();sfx.forward();paintAi();
  const add=x=>{if(pn!==mine)return;pn.checks.push(x);paintAiSoon();};
  const t0=performance.now();boardFile(true);const t1=performance.now();
  add({name:'Board',val:'board.json built in '+Math.round(t1-t0)+' ms, '+S.cards.size+' cards',ok:t1-t0<800});
  const s0=performance.now();const okS=store.write('wk-probe',{t:Date.now()})&&!!store.read('wk-probe');try{localStorage.removeItem('wk-probe');}catch(e){}const s1=performance.now();
  add({name:'Browser storage',val:okS?'Saving, '+Math.max(0,Math.round(s1-s0))+' ms':'Not saving',ok:okS});
  for(const x of await folderChecks())add(x);
  /* the ping: one test packet for every helper, through board.json */
  if(aiMode()==='team'||CFG.sync.linked){
    const pk=helloPacket(true);TR.run={tok:pk.tok,at:Date.now(),text:pk.text,want:liveHelpers().slice(0,20),got:[]};saveTests();syncDirty();
  }
  if(connectors[aiMode()]&&aiMode()!=='team'&&aiMode()!=='bridge'){
    const con=connectors[aiMode()],pk=helloPacket(),e0=performance.now();
    try{const out=await con.send({messages:[{role:'system',content:pk.sys},{role:'user',content:pk.user}],prompt:pk.text,task:'hello',config:{url:CFG.ai.url,model:CFG.ai.model,label:CFG.ai.label},token:aiToken});
      const sc=scoreHello(String(out||''),S.pk.get(pk.tok)),ms=performance.now()-e0;
      TR.results.push({t:new Date().toISOString(),by:con.name,ms:Math.round(ms),score:sc.score,total:sc.total,via:'endpoint',fails:sc.checks.filter(c=>!c[1]).map(c=>c[0])});saveTests();
      add({name:con.name,val:dur(ms)+' round trip, '+sc.score+' of '+sc.total,ok:sc.score>=5});
    }catch(e){add({name:con.name,val:String((e&&e.message)||'failed').slice(0,120),ok:false});}
  }
  mine.testBusy=false;if(pn===mine)paintAi();
}
let testTick=0;
function viewTest(card,mode){
  const L=CFG.ai.label,run=TR.run&&testLive()?TR.run:null,el=run?Date.now()-run.at:0;
  const got=run?TR.results.filter(r=>Date.parse(r.t)>=run.at&&r.via==='folder'):[];
  const best=got.length?Math.min(...got.map(r=>r.ms)):NaN,avg=got.length?got.reduce((n,r)=>n+r.score,0)/got.length:NaN;
  const lastRun=!run&&TR.results.length?TR.results[TR.results.length-1]:null;
  const frac=run?(got.length?rtFrac(best):rtFrac(el)):lastRun?rtFrac(lastRun.ms):0;
  const big=run?(got.length?dur(best):dur(el)):lastRun?dur(lastRun.ms):'--';
  const g=h('div',{class:'gauge',id:'ai-gauge'},h('div',{class:'g-dial',html:gaugeSvg(frac,big,'',!!run&&!got.length)}),
    h('div',{class:'g-num'},h('b',{id:'ai-rt',text:big}),h('span',{text:run?(got.length?'fastest answer':'waiting for answers'):lastRun?'last round trip, '+lastRun.by:'round trip'})),
    h('div',{class:'g-side'},h('div',null,h('b',{text:run?(run.want.length?got.length+' of '+Math.max(run.want.length,got.length):String(got.length)):'--'}),h('span',{text:'helpers answered'})),
      h('div',null,h('b',{text:isNaN(avg)?(lastRun?lastRun.score+' of '+lastRun.total:'--'):(Number.isInteger(avg)?String(avg):avg.toFixed(1))+' of 7'}),h('span',{text:'instruction checks'}))));
  const go=h('button',{class:'btn primary',type:'button',id:'ai-run-test',disabled:!!pn.testBusy,onclick:runSpeedTest},ico(I.bolt),run?'Run it again':'Run the test');
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Speed test'}),g,h('div',{class:'acts'},go),
    h('p',{class:'hint',text:'Checks the page, browser storage and the folder now, then sends a short test packet to every helper through board.json and times each answer. Answers count for 5 minutes.'})));
  /* live checks */
  if(pn.checks&&pn.checks.length){const ul=h('ul',{class:'chk-list',id:'ai-checks'});
    for(const x of pn.checks)ul.append(h('li',{class:'chk '+(x.ok?'ok':'bad')},h('span',{class:'chk-d','aria-label':x.ok?'Good':'Needs a look'}),h('span',{class:'chk-n',text:x.name}),h('span',{class:'chk-v',text:x.val}),x.hint?h('small',{text:x.hint}):null));
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Live checks'+(pn.testAt?' · '+clock(pn.testAt):'')}),ul));}
  /* the team, as answers arrive */
  if(run){const ul=h('ul',{class:'chk-list',id:'ai-pings'}),names=[...new Set([...run.want,...got.map(r=>r.by)])];
    for(const n of names){const r=got.find(x=>x.by.toLowerCase()===n.toLowerCase());
      ul.append(h('li',{class:'chk '+(r?(r.score>=5?'ok':'bad'):'wait')},h('span',{class:'chk-d'}),h('span',{class:'chk-n',text:n}),
        h('span',{class:'chk-v',text:r?dur(r.ms)+' · '+r.score+' of '+r.total:'waiting '+dur(el)}),r&&r.fails&&r.fails.length?h('small',{text:'Missed: '+r.fails.join(', ')}):null));}
    if(!names.length)ul.append(h('li',{class:'chk wait'},h('span',{class:'chk-d'}),h('span',{class:'chk-n',text:'Any helper'}),h('span',{class:'chk-v',text:'waiting '+dur(el)})));
    pbody.append(h('div',{class:'sec'},h('h4',{text:'The team, live'}),ul));
    clearTimeout(testTick);testTick=setTimeout(()=>{if(pn&&pn.kind==='ai'&&pn.task==='hello'&&!pn.testBusy){const k=pbody.scrollTop;paintAi();pbody.scrollTop=k;}},1000);}
  /* current run and history per helper */
  const names=[...new Set([...liveHelpers(),...TR.results.slice(-30).map(r=>r.by)])].slice(0,12);
  if(names.length){
    const rates=passRates(),tb=h('table',{class:'perf',id:'ai-perf'});
    tb.append(h('thead',null,h('tr',null,h('th',{text:'Helper'}),h('th',{text:'Now'}),h('th',{text:'Take'}),h('th',{text:'Brief'}),h('th',{text:'Cycle'}),h('th',{text:'Notes to code'}),h('th',{text:'Last 10 tests'}))));
    const body=h('tbody');
    for(const n of names){const hh=helperHistory(n),held=[...S.cards.values()].find(c=>c.status!=='done'&&c.owner!=='you'&&c.who&&c.who.toLowerCase()===n.toLowerCase());
      const e=[...S.act].reverse().find(x=>x.by===n),rt=rates.get(n);
      const now=held?(held.track.k&&!held.track.b?'Briefing '+held.title:'On '+held.title)+(e?' · '+ago(e.t):''):e?actLine(e)+' · '+ago(e.t):'--';
      const tv=hh.tests.map(r=>r.ms);
      body.append(h('tr',null,h('th',{text:n}),h('td',{text:clipW(now,60)}),h('td',{text:dur(hh.take)||'--'}),h('td',{text:dur(hh.brief)||'--'}),h('td',{text:dur(hh.cycle)||'--'}),
        h('td',{text:rt&&rt.n?Math.round(100*rt.ok/rt.n)+(CFG.units==='us'?'%':' %'):'--'}),
        h('td',null,tv.length?h('span',{class:'spark',title:hh.tests.map(r=>dur(r.ms)+', '+r.score+'/'+r.total).join(' | '),html:bars(tv,Math.max(...tv))}):'--')));}
    tb.append(body);
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Current run and history'}),h('div',{class:'perf-wrap'},tb),
      h('p',{class:'hint',text:'Take is handed over to taken, Brief is taken to brief, Cycle is taken to finished: medians over each helper’s last 5 finished cards. Notes to code covers the last 7 days.'})));
  }
  /* Which instructions each helper works from. The one place the helper contract shows on screen. */
  loadHelpers();const hs=seenHelpers().sort((a,b)=>a.name.localeCompare(b.name)).slice(0,12);
  if(hs.length){const ul=h('ul',{class:'chk-list',id:'ai-contract'});
    for(const x of hs){const cur=x.rev===CONTRACT_REV,ck=checked(x)?x.check:null,all=ck&&ck.score===ck.of;
      const clean=x.files?Math.round(100*x.n.applied/x.files):0;
      ul.append(h('li',{class:'chk '+(cur&&(!ck||all)?'ok':cur?'wait':'bad')},h('span',{class:'chk-d'}),h('span',{class:'chk-n',text:x.name}),
        h('span',{class:'chk-v',text:(cur?'On version '+CONTRACT_REV:x.rev==null?'Sends no version':'Still on version '+x.rev)+' · '+(ck?'check '+ck.score+' of '+ck.of:'check not answered')+' · '+clean+(CFG.units==='us'?'%':' %')+' of '+x.files+(x.files===1?' file':' files')+' clean'}),
        ck&&ck.miss.length?h('small',{text:'Missed: '+ck.miss.map(n=>CHECK_Q[n-1]?CHECK_Q[n-1].rule:'').filter(Boolean).slice(0,3).join(' ')}):null));}
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Instructions, version '+CONTRACT_REV}),ul,
      h('p',{class:'hint',text:'The board gives every helper its instructions and tells each one what changed after an update. This shows which version each helper sends, its answers to the one-time check, and how many of its files went through with nothing held, refused or rejected.'})));
  }
  /* Control charts: is a helper's latest result ordinary variation, or a change? */
  {const sp=spcSection();if(sp)pbody.append(sp);}
  if(mode==='bridge'){pbody.append(h('div',{class:'sec'},h('h4',{text:'Test a chat app'})));paintHello(mode,true,L);}
}
