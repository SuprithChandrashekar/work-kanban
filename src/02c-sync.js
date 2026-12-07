
/* ---------- updates from outside the board ----------
   Every outside change takes one path: a manual import, a file in the linked folder's inbox, or an add-on calling
   WorkKanban.applyUpdate(). planUpdate() works out what would change without touching the board. applyPlan() applies it.
   A change to a card you edited after the outside copy was made is a conflict. It is never applied without you. */
const PATCH_FIELDS=['title','note','status','area','type','owner','who','due','value','steps','url','src','links','context','mesh','doneAt','xp','queue','folder','files','tidy'];
const FIELD_NAMES={folder:'folder',files:'files',title:'title',note:'description',status:'lane',area:'area',type:'type',owner:'owner',who:'next step with',due:'due date',value:'value',steps:'steps',url:'links',links:'links',context:'notes for the assistant',mesh:'pathway results',tidy:'tidy record'};
/* Fields only the person changes. A helper's value for one of these is left out and named in its result. */
const PERSON_ONLY={owner:'Only the person sets the owner.',title:'A title changes only through "tidy", once, when "do" says so.',context:'Notes for the assistant are the person\'s. Read them, never write them.'};
function fieldNames(keys){const out=[...new Set(keys.map(k=>FIELD_NAMES[k]).filter(Boolean))];return out.length?out.join(', '):'details';}
const ACT_STATES={'working':'working','step-done':'step','blocked':'blocked','idle':'idle'};
function okTime(v){const t=typeof v==='string'?Date.parse(v):NaN;return!isNaN(t)&&t<Date.now()+300000?new Date(t).toISOString():new Date().toISOString();}
function isUpdate(o){return!!o&&typeof o==='object'&&['cards','replies','activity','answers','stepAnswers','testAnswers','checkAnswers'].some(k=>Array.isArray(o[k]));}
function humanize(k){const t=String(k).replace(/[-_]+/g,' ').trim();return(t.charAt(0).toUpperCase()+t.slice(1)).slice(0,40)||'New area';}
function planUpdate(o,opt){
  opt=opt||{};
  const fixed=Array.isArray(opt.fixed)?opt.fixed.slice():[],warns=[];
  o=shapeUpdate(o,fixed)||{};
  /* A copy of board.json sent back: its cards carry the version they were copied at, and its log is the board's own. */
  const copy=o.kind==='board'||typeof o.writtenAt==='string'||!!(o.forHelpers&&typeof o.forHelpers==='object');
  let from=typeof o.from==='string'?o.from.trim().replace(/[\u0000-\u001f]/g,'').replace(/^[@\s]+/,'').slice(0,40):'';
  if(from&&isPlaceholder(from)){warns.push({card:'',text:'"from" says "'+from+'". Write your own name there.'});from='';}
  const plan={src:opt.src||'import',label:String(opt.label||'').slice(0,120),from,replace:!!opt.replace,unit:'',
    areas:[],add:[],upd:[],conf:[],skip:0,same:0,lost:0,bad:0,drop:0,gone:0,stale:0,replies:[],acts:[],anotes:[],rewrites:[],srcs:[],
    refused:[],answers:[],teams:[],unblocks:[],links:[],tests:[],checks:[],backs:[],tidies:[],crews:[],warn:warns,fixed,copy,contract:null};
  /* Which instructions the helper worked from: the number its template carried. A copy of board.json carries its own. */
  {const cv=o.contract!=null?(typeof o.contract==='object'?o.contract.rev:o.contract):copy&&o.forHelpers&&o.forHelpers.contract?o.forHelpers.contract.rev:null;
    if(cv!=null&&Number.isFinite(+cv)&&+cv>=0&&+cv<1e6)plan.contract=Math.floor(+cv);}
  if(plan.src!=='import'&&!from&&['cards','activity','answers','stepAnswers','testAnswers','checkAnswers'].some(k=>Array.isArray(o[k])&&o[k].length)&&!copy)warns.push({card:'',text:'The file has no "from". Write your name in "from" in every file.'});
  const b=o.board&&typeof o.board==='object'?o.board:{};
  const cards=Array.isArray(o.cards)?o.cards.slice(0,2000):[];
  if(plan.replace){
    plan.areas=cleanAreas(b.areas);plan.unit=b.unit==='h'||b.unit==='$'?b.unit:'';plan.drop=S.cards.size;
    const ok=k=>plan.areas.some(a=>a.key===k)||plan.areas.some(a=>a.was.includes(k));
    for(const d of cards){
      if(!d||typeof d!=='object'){plan.bad++;continue;}
      if(typeof d.area==='string'&&d.area&&!ok(d.area))plan.lost++;
      plan.add.push({id:okId(d.id)||newId(),data:d});
    }
    return plan;
  }
  /* Areas this board does not know are added, named from the file when it says. Past twelve they cannot be, and the card goes to the first area. */
  const named=Object.create(null);
  if(Array.isArray(b.areas))for(const a of b.areas)if(a&&typeof a==='object'&&typeof a.key==='string'&&typeof a.name==='string')named[a.key]=a;
  const fresh=a=>plan.areas.find(x=>x.key===a);
  const addArea=k=>{
    if(!/^[a-z0-9][a-z0-9-]{0,23}$/.test(k))return'';
    if(fresh(k))return k;
    if(CFG.areas.length+plan.areas.length>=12)return'';
    const src=named[k]||{},nm=typeof src.name==='string'&&src.name.trim()?src.name.trim().slice(0,40):humanize(k);
    plan.areas.push({key:k,name:nm,c:typeof src.c==='string'&&/^#[0-9a-f]{6}$/i.test(src.c)?src.c:PALETTE[(CFG.areas.length+plan.areas.length)%PALETTE.length],ico:typeof src.ico==='string'&&has(I,src.ico)?src.ico:'layers',was:[]});
    return k;
  };
  for(const k in named)if(!areaOf(k))addArea(k);
  const mapArea=k=>{
    if(typeof k!=='string'||!k)return undefined;
    const r=areaOf(k)||(fresh(k)?k:'')||addArea(k);
    if(!r){plan.lost++;return AREAS[0].key;}
    return r;
  };
  const by=from||(plan.src==='import'?'':'helper');
  /* Helpers write to a card's agent notes, never to its description. Only the helper holding the card
     (the name in "Next step with") can add a note straight away. Anything else waits for the person. */
  const helper=plan.src!=='import',now=new Date().toISOString();
  const nameOf=v=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').replace(/^[@\s]+/,'').trim().slice(0,40):'';
  const sameName=(a,b)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase();
  const warn=(card,text)=>{if(warns.length<60&&!warns.some(w=>w.card===card&&w.text===text))warns.push({card,text});};
  for(const raw of cards){
    const d=cleanCardIn(raw,{helper,warn,fixed});
    if(!d){plan.bad++;continue;}
    let id=d.id||'',cur=id?S.cards.get(id):null;
    /* An update that names a base was made from a card on this board. If that card is gone, the person deleted it. */
    /* A finished card that moved to the archive is not on the board any more. A helper is told so, once, by name. */
    if(!cur&&id&&helper&&LED.rows.has(id)){warn(LED.rows.get(id).title,'This card is finished and in the archive, so nothing was changed. Send nothing more for it.');plan.gone++;continue;}
    if(!cur&&id&&typeof d.base==='string'){plan.gone++;continue;}
    /* A helper that names a card by its title, or sends again a card it already sent, means that card. */
    if(!cur&&helper&&d.title){const m=byTitle(d.title);if(m){cur=m;if(id)warn(d.title,'No card has the id "'+id+'". The card with this title was used. Copy "id" from board.json.');id=m.id;}}
    if(!cur&&helper&&!d.title){warn(id,id?'No card has the id "'+id+'", so nothing was changed. Copy "id" from board.json. A new card needs a "title".':'This entry has no id and no title, so it was left out.');plan.bad++;continue;}
    if(!cur){
      const data={...d};if('area' in d)data.area=mapArea(d.area);
      if(typeof d.addNote==='string'&&d.addNote.trim()){
        if(helper){const nb0=nameOf(d.noteBy)||by,r=takeNote(null,d.addNote.trim().slice(0,2000),nb0,d.sources,{units:CFG.units,shape:d.noteShape,now});
          noteMsgs(r,d.title||'',warn,fixed);
          if(!r.empty){data.agent=[...(Array.isArray(d.agent)?d.agent:[]),{t:now,by:nb0,text:r.text,shape:r.shape,flags:r.flags.map(f=>f.id)}];data.sources=r.srcs;}else delete data.sources;}
        else data.note=((typeof d.note==='string'&&d.note?d.note+'\n\n':'')+d.addNote.trim()).slice(0,4000);
      }
      if(Array.isArray(d.addSteps))data.steps=[...(Array.isArray(d.steps)?d.steps:[]),...d.addSteps.filter(t=>typeof t==='string').map(t=>({t,d:false}))];
      if(Array.isArray(data.steps))data.steps=data.steps.map(s=>({t:s.t,d:!!s.d}));
      if(Array.isArray(d.addLinks))data.links=[...(Array.isArray(d.links)?d.links:typeof d.url==='string'&&d.url?[d.url]:[]),...d.addLinks];
      if(Array.isArray(d.team))data.team=d.team.map(x=>({...x,by:nameOf(d.noteBy)||by,t:now}));
      if(helper){delete data.context;delete data.blockers;delete data.track;delete data.tidy;
        if(!has(d,'owner')&&typeof d.who==='string'&&d.who)data.owner='ai';}
      delete data.forHelpers;delete data.noteShape;delete data.addLinks;delete data.unblock;if(helper&&!data.agent)delete data.sources;
      plan.add.push({id:id||newId(),data});
      continue;
    }
    /* Owner decides. A card the person owns is theirs: a helper may read it, and its changes are refused,
       or with the "hold" setting they wait for the person. Nothing a helper sends sets the owner. */
    const gateMode=helper&&cur.owner==='you'?(CFG.guard==='hold'?'hold':'refuse'):'',gateBy=nameOf(d.noteBy)||by||'A helper';
    const gate=gateMode==='hold'?gateBy+' sent a change to a card you own. You decide.':'';let tried=false;
    /* The crew: a draft of the steps, a claim, a check, a line of talk. A draft is the one thing a helper may send
       for a card the person owns. */
    const crewV=helper?crewTake(d):null;
    if(crewV){crewPlan(plan,cur,crewV,{by:nameOf(d.noteBy)||by||'Helper',warn});
      if(!Object.keys(d).some(k=>!['id','base','updatedAt','noteBy','from','contract','title','status','area','type'].includes(k)||(['title','status','area','type'].includes(k)&&String(d[k])!==String(cur[k]))))continue;}
    /* Tidy: the one way a helper rewords a title and a description. It is taken out here and held to the standard below. */
    /* A helper that sends a new title together with a new description means a tidy, even when it did not say so.
       It is read as one, with the steps it sent or the steps the card has, and held to the same standard. */
    if(helper&&d.tidy==null&&CFG.tidy!=='off'&&cur.owner!=='you'&&!(cur.tidy&&cur.tidy.st!=='try')&&typeof d.title==='string'&&d.title.trim()&&d.title.trim()!==cur.title
      &&typeof d.note==='string'&&d.note.trim()&&d.note.trim()!==cur.note.trim()&&!d.note.trim().startsWith(cur.note.trim()||'\u0000')){
      d.tidy={title:d.title,description:d.note,steps:Array.isArray(d.steps)?d.steps.map(s=>s.t):[...cur.steps.map(s=>s.t),...(Array.isArray(d.addSteps)?d.addSteps:[])]};
      delete d.title;delete d.note;delete d.steps;delete d.addSteps;
      fixed.push('read your new title and description as a tidy. Use the tidy template for that');
    }
    let tidyV=null;if(helper&&d.tidy!=null){tidyV=d.tidy;tried=true;}if(helper)delete d.tidy;
    if(helper){
      for(const k in PERSON_ONLY)if(has(d,k)){if(k==='context'||String(d[k])!==String(cur[k]))warn(cur.title,PERSON_ONLY[k]+' "'+k+'" was left out.');delete d[k];}
      delete d.blockers;delete d.track;
      /* A helper adds links. Only the person removes one. */
      const more=[...(Array.isArray(d.links)?d.links:[]),...(typeof d.url==='string'&&d.url?[d.url]:[]),...(Array.isArray(d.addLinks)?d.addLinks:[])];
      delete d.links;delete d.url;delete d.src;delete d.addLinks;
      if(more.length){const nl=normLinks([...cur.links.map(x=>x.u),...more]);if(nl.length>cur.links.length)d.links=nl;}
      if(d.unblock!=null){const ids=(Array.isArray(d.unblock)?d.unblock:[d.unblock]).map(x=>String(x).trim().toUpperCase()).filter(x=>/^B\d{1,4}$|^ALL$/.test(x)).map(x=>x==='ALL'?'all':x);
        if(ids.length){tried=true;if(!gateMode)plan.unblocks.push({id,ids,by:nameOf(d.noteBy)||by||'Helper'});}}
    }else if(Array.isArray(d.addLinks)){d.links=[...(Array.isArray(d.links)?d.links:cur.links.map(x=>x.u)),...d.addLinks];}
    delete d.addLinks;delete d.unblock;
    if(Array.isArray(d.team)){tried=true;if(!gateMode)plan.teams.push({id,recs:d.team.map(x=>({...x,by:x.by||nameOf(d.noteBy)||by,t:x.t||now}))});delete d.team;}
    /* Steps sent without their done mark keep the mark the board has for the same text. */
    if(Array.isArray(d.steps))d.steps=d.steps.map(s=>s.d===undefined?{t:s.t,d:!!(cur.steps.find(x=>x.t.toLowerCase()===s.t.toLowerCase())||{}).d}:s);
    /* A step given to someone else is theirs to close. */
    if(helper&&Array.isArray(d.tickSteps))d.tickSteps=d.tickSteps.filter(t=>{
      const s=typeof t==='number'?cur.steps[t]:cur.steps.find(x=>typeof t==='string'&&x.t.trim().toLowerCase()===t.trim().toLowerCase());if(!s||s.d)return true;
      /* A step nobody claimed is the holder's. Another helper claims it first. */
      if(!s.w){if(!cur.who||cur.owner==='you'||sameName(cur.who,nameOf(d.noteBy)||by))return true;
        warn(cur.title,'"'+clipW(s.t,60)+'" is not your step. '+cur.who+' holds this card. Claim the step with "claimSteps" first. It was left open.');return false;}
      if(s.w==='you'){warn(cur.title,'"'+clipW(s.t,60)+'" is the person\'s step. It was left open.');return false;}
      if(!sameName(s.w,nameOf(d.noteBy)||by)){warn(cur.title,'"'+clipW(s.t,60)+'" is '+s.w+'\'s step. It was left open.');return false;}
      return true;});
    if(Array.isArray(d.tickSteps))for(const t of d.tickSteps){
      if(typeof t==='number'&&!cur.steps[t])warn(cur.title,'There is no step number '+t+'. Steps are counted from 0. Better: write the step text, as the stepDone template does.');
      if(typeof t==='string'&&!cur.steps.some(s=>s.t.trim().toLowerCase()===t.toLowerCase()))warn(cur.title,'No step is called "'+t.slice(0,60)+'". Copy the step text from board.json.');
    }
    const holder=has(d,'who')&&typeof d.who==='string'?nameOf(d.who):cur.who,nb=nameOf(d.noteBy)||by||'Helper';
    const notes=[],known=new Set(cur.agent.map(agentKey));let dd=d,rewrite=null;
    for(const x of normAgent(d.agent))if(!known.has(agentKey(x)))notes.push({...x,ok:!helper||sameName(x.by,holder)||crewMember(cur,x.by)});
    if(helper){
      dd={...d};delete dd.addNote;delete dd.agent;delete dd.noteBy;delete dd.note;delete dd.sources;delete dd.noteShape;
      let pend=[];
      const add=t=>{t=t.trim().slice(0,2000);if(!t)return;
        const r=takeNote(cur,t,nb,d.sources,{units:CFG.units,shape:d.noteShape,pending:pend,now});noteMsgs(r,cur.title,warn,fixed);
        if(r.empty||notes.some(x=>x.text===r.text))return;pend=pend.concat(r.srcs);
        notes.push({t:now,by:nb,text:r.text,ok:sameName(nb,holder)||crewMember(cur,nb),shape:r.shape,flags:r.flags.map(f=>f.id),srcs:r.srcs});};
      if(Array.isArray(d.sources)&&d.addNote==null&&d.note==null)warn(cur.title,'Sources go in the same file as the note that cites them, so these were left out.');
      if(typeof d.addNote==='string')add(d.addNote);
      if(typeof d.note==='string'){
        const n=d.note.slice(0,4000).trimEnd(),o=cur.note.trimEnd();
        /* Added text is a report. A note that keeps the start of the description but changes it is a rewrite, and waits.
           Anything else is a report that landed in the wrong field. */
        if(n!==o){if(n.startsWith(o))add(n.slice(o.length).trim().replace(/^[^\n]{0,60}:\n/,''));
          else if(o&&n.includes(o.slice(0,Math.min(40,o.length))))rewrite={id,title:cur.title,note:n,inAt:typeof d.updatedAt==='string'?d.updatedAt.slice(0,40):''};
          else{add(n);warn(cur.title,'Reports go in "addNote", not "note". Your text was kept as an agent note.');}}
      }
    }
    /* Hand back. A helper gives the card back to the person when it needs something from them, or when its work on
       the card is done. It says so with "handBack". A helper that forgets is read from what it sent: a question or a
       blocked note means it needs the person, a finish note or a move to Done means it is done. Only the holder, or
       any helper on a card nobody holds, can hand a card back. The owner becomes "you"; the record says who, why and what. */
    let hbNow=null;
    /* A hand back read only from a move to Done waits with that move when the move is held or left out. */
    const keepBack=()=>{if(hbNow&&hbNow.from==='done')plan.backs=plan.backs.filter(x=>x!==hbNow);};
    {const sent=d.handBack&&typeof d.handBack==='object'?d.handBack:null;delete d.handBack;if(dd!==d)delete dd.handBack;
      if(helper&&cur.owner==='you'){if(sent)warn(cur.title,'This card is already with the person, so "handBack" was left out. Send nothing for it.');}
      else if(helper){
        const ok=notes.filter(x=>x.ok),q=ok.find(x=>x.shape==='question'),bl=ok.find(x=>x.shape==='blocked'),fin=ok.find(x=>x.shape==='finish');
        const finishing=dd.status==='done'&&cur.status!=='done';
        let why=sent?sent.why:'',ask=sent&&sent.ask?sent.ask:'',src=sent?'handBack':'';
        if(!why){if(q||bl){why='need';src=q?'question':'blocked';}else if(fin||finishing){why='done';src=fin?'finish':'done';}}
        if(!why&&sent){why='need';src='handBack';}
        if(why&&!ask){const n=why==='need'?(q||bl):fin;
          if(n)ask=n.shape==='question'?labelVal(n,'Question'):n.shape==='blocked'?(labelVal(n,'Request')||labelVal(n,'Situation')):labelVal(n,'Outcome');}
        if(why){
          if(cur.who&&!sameName(nb,cur.who)&&!sameName(by,cur.who))warn(cur.title,'Only '+cur.who+' can hand this card back to the person. Nothing was handed back.');
          else{hbNow={id,title:cur.title,why,ask:String(ask||'').slice(0,400),by:nameOf(d.noteBy)||cur.who||by||'Helper',was:cur.owner,from:src};plan.backs.push(hbNow);
            if(src&&src!=='handBack')fixed.push('your '+(src==='done'?'move to Done':src+' note')+' handed the card back to the person. The template adds "handBack" for you');}
        }
      }
    }
    /* A card the person owns: anything the entry would change is refused. An entry that changes nothing, such as
       an unchanged card in a copy of board.json, is just the same card. */
    if(gateMode==='refuse'){
      const in0=typeof d.updatedAt==='string'?d.updatedAt.slice(0,40):'';
      if(copy&&typeof d.base!=='string'&&in0&&in0<(cur.updatedAt||'')){plan.stale++;continue;}
      const would=patchOf(dd,cur,mapArea,gateBy,true);
      if(notes.length||rewrite||tried||Object.keys(would).length)plan.refused.push({id,title:cur.title,by:gateBy});else plan.same++;
      continue;
    }
    for(const x of notes)plan.anotes.push({id,title:cur.title,by:x.by,text:x.text,t:x.t,ok:gate?false:x.ok,shape:x.shape,flags:x.flags,srcs:x.srcs,...(gate?{why:gate}:{})});
    if(tidyV!=null)tidyPlan(plan,cur,tidyV,{by:nb,from:by,warn,fixed,base:typeof d.base==='string'?d.base:null,inAt:typeof d.updatedAt==='string'?d.updatedAt.slice(0,40):'',gate});
    if(!helper&&Array.isArray(d.sources)&&d.sources.length){const add=d.sources.filter(s=>!(cur.sources||[]).some(y=>y.id===s.id));if(add.length)plan.srcs.push({id,recs:add});}
    if(!helper){dd={...dd};delete dd.sources;delete dd.noteWas;}
    if(rewrite)plan.rewrites.push(rewrite);
    delete dd.forHelpers;
    const patch=patchOf(dd,cur,mapArea,helper?(nameOf(d.noteBy)||by||'Helper'):by,helper);
    if(!Object.keys(patch).length){if(!notes.length&&!rewrite&&tidyV==null&&!crewV)plan.same++;continue;}
    const base=typeof d.base==='string'?d.base:null,inAt=typeof d.updatedAt==='string'?d.updatedAt.slice(0,40):'',mine=cur.updatedAt||'';
    /* A stale card in a copy of board.json shows the person's newer edits as differences. It is left out, not held. */
    if(copy&&base===null&&inAt&&inAt<mine&&!(cur.ext&&cur.ext.at===mine&&sameName(cur.ext.by,by))){plan.stale++;keepBack();continue;}
    if(gate){plan.conf.push({id,title:cur.title,patch,inAt,fields:fieldNames(Object.keys(patch)),why:gate});continue;}
    /* Shared cards: the helper does the work and the person closes the card. */
    if(helper&&cur.owner==='both'&&patch.status==='done'){
      const fin={status:'done'};for(const k of ['doneAt','xp','queue'])if(k in patch){fin[k]=patch[k];delete patch[k];}delete patch.status;
      plan.conf.push({id,title:cur.title,patch:fin,inAt,fields:'lane',fin:true,why:(nb||by||'A helper')+' finished this card. You share it, so you move it to Done.'});
      if(!Object.keys(patch).length)continue;
    }
    /* A helper's second file, made from the same board.json as its first, is not a conflict with itself. */
    const own=helper&&!!cur.ext&&cur.ext.at===mine&&sameName(cur.ext.by,by);
    /* Only the holder hands a card on. Anyone else taking it waits for the person. */
    if(helper&&'who' in patch&&cur.who&&!sameName(patch.who,cur.who)&&!sameName(nb,cur.who)&&!sameName(by,cur.who)){
      plan.conf.push({id,title:cur.title,patch,inAt,fields:fieldNames(Object.keys(patch)),why:(nb||by||'A helper')+' would take this card from '+cur.who+'. Only '+cur.who+' or you can hand it on.'});keepBack();continue;}
    let changed=false;
    if(base!==null)changed=mine>base&&!own;
    else if(helper&&inAt&&(inAt===mine||!(cur.ext&&cur.ext.in&&inAt<=cur.ext.in))){
      /* No base, but the card's own updatedAt came back: that is the version the helper copied. */
      if(inAt===mine)changed=false;else if(inAt<mine)changed=!own;else changed=cur.ext?mine>(cur.ext.at||''):false;
      if(!copy)warn(cur.title,'Send "base" with every change to a card. Copy it from the template.');
    }
    else if(cur.ext){
      if(inAt&&cur.ext.in&&inAt<=cur.ext.in){plan.same++;keepBack();continue;}
      changed=mine>(cur.ext.at||'');
    }else if(inAt&&mine>=inAt){plan.skip++;keepBack();continue;}
    if(changed)keepBack();
    (changed?plan.conf:plan.upd).push({id,title:cur.title,patch,inAt,fields:fieldNames(Object.keys(patch))});
  }
  /* Activity is what a helper says it is doing. It feeds the live view and never changes a card. */
  if(Array.isArray(o.activity)&&!copy)for(const a of o.activity.slice(0,100)){
    const k=a&&typeof a==='object'?actState(a.state||a.status||a.type):'';
    if(!k){plan.bad++;warn('','An activity entry has no "state" the board knows. Use working, step-done, blocked or idle.');continue;}
    const cid=cleanId([a.card,a.id,a.cardId,a.card_id].find(v=>typeof v==='string'||typeof v==='number')),c=cid?S.cards.get(cid):null;
    if(cid&&!c){plan.gone++;continue;}
    const ab0=typeof a.by==='string'&&a.by.trim()&&!isPlaceholder(a.by)?a.by.replace(/^[@\s]+/,'').trim().slice(0,40):'';
    if(c&&c.owner==='you'&&plan.src!=='import'){plan.refused.push({id:c.id,title:c.title,by:ab0||from||'A helper',what:'activity'});continue;}
    const txt=[a.step,a.text,a.note,a.message].find(v=>typeof v==='string'&&v.trim()&&!isPlaceholder(v));
    const ab=typeof a.by==='string'&&a.by.trim()&&!isPlaceholder(a.by)?a.by.replace(/^[@\s]+/,'').trim().slice(0,40):'';
    plan.acts.push({k,id:c?c.id:'',by:ab||from||'helper',text:txt?txt.trim().slice(0,200):'',at:okTime(a.at)});
  }
  /* Step answers sent as JSON become the same framed reply the paste bridge reads. JSON that parsed whole is complete. */
  const frameOf=(tok,obj,rb)=>'ACK '+tok+'\nREADBACK: '+(rb||'')+'\n```json\n'+JSON.stringify(obj)+'\n```\nEND '+tok;
  const tokIn=v=>{const m=/WK[-\s]?([A-Za-z2-9]{6})\b/.exec(String(v==null?'':v));return m?'WK-'+m[1].toUpperCase():'';};
  const replies=Array.isArray(o.replies)?o.replies.slice(0,50):[];
  if(Array.isArray(o.stepAnswers))for(const a of o.stepAnswers.slice(0,20)){
    const tok=a&&typeof a==='object'?tokIn(a.token||a.tok||a.packet):'';
    if(!tok){plan.bad++;warn('','A step answer has no "token". Copy the stepAnswer template, which has it filled in.');continue;}
    const items=(Array.isArray(a.items)?a.items:[]).map(x=>typeof x==='string'?{text:x,why:''}:x&&typeof x==='object'?{text:String(x.text||x.item||x.t||''),why:String(x.why||x.reason||x.w||'')}:null)
      .filter(x=>x&&x.text.trim()&&!tplWords(x.text)&&!isPlaceholder(x.text)).map(x=>({text:x.text,why:tplWords(x.why)?'':x.why}));
    const unk=(Array.isArray(a.unknown)?a.unknown:typeof a.unknown==='string'?[a.unknown]:[]).map(x=>String(x)).filter(x=>x.trim()&&!tplWords(x));
    const sum=typeof a.summary==='string'&&!tplWords(a.summary)?a.summary:'';
    replies.push(frameOf(tok,{summary:sum,items,unknown:unk},typeof a.readback==='string'&&!tplWords(a.readback)?a.readback:''));
  }
  if(Array.isArray(o.checkAnswers)&&o.checkAnswers.length&&plan.src!=='import'){
    const sheet=o.checkAnswers.every(x=>typeof x==='string')?o.checkAnswers:o.checkAnswers[0];
    if(!sheet||typeof sheet!=='object')plan.bad++;
    else{const k=scoreCheck(sheet);
      if(k.rev!==CONTRACT_REV)warns.push({card:'',text:'That check was for version '+k.rev+' of the instructions. This board is at version '+CONTRACT_REV+'. Answer the check in board.json.'});
      else if(!from)warns.push({card:'',text:'Your check answers have no name. Write your name in "from" and send them again.'});
      else plan.checks.push({by:from,...k});}
  }
  if(Array.isArray(o.testAnswers))for(const a of o.testAnswers.slice(0,5)){
    const tok=a&&typeof a==='object'?tokIn(a.token):'';if(!tok){plan.bad++;continue;}
    const rest={...a};delete rest.token;replies.push(frameOf(tok,rest,''));
  }
  for(const raw of replies){
    if(typeof raw!=='string'){plan.bad++;continue;}
    const txt=raw.slice(0,20000),tok=findToken(txt),ent=tok?S.pk.get(tok):null;
    if(ent&&ent.k==='hello'){plan.tests.push({tok,by:from||'helper',text:txt});continue;}
    const c=ent&&ent.k==='cell'?S.cards.get(ent.c):null;
    if(!c||!c.mesh.p||!PATHS[c.mesh.p].stages.includes(ent.st)){plan.bad++;continue;}
    if(c.owner==='you'&&plan.src!=='import'){plan.refused.push({id:c.id,title:c.title,by:from||'A helper',what:'step answer'});continue;}
    const r=readCell(txt);fitCell(ent.st,r);
    if(!r.s&&!r.items.length){plan.bad++;continue;}
    plan.replies.push({id:c.id,st:ent.st,title:c.title,text:txt,ok:r.hs==='ok',from:from||''});
  }
  /* Answers to the person's prompts. Advice only: they go under the prompt, never onto the card. */
  if(Array.isArray(o.answers))for(const a of o.answers.slice(0,20)){
    if(!a||typeof a!=='object'){plan.bad++;continue;}
    const pid=String(a.prompt||a.promptId||a.prompt_id||a.id||'').trim().toUpperCase().replace(/^#/,'');
    const p=S.prompts.find(x=>x.id===pid);
    if(!p){plan.bad++;warn('','No prompt is called "'+pid.slice(0,20)+'". Copy "prompt" from forHelpers.prompts.');continue;}
    if(p.gone){warn('',pid+' was withdrawn by the person, so the answer was not kept.');continue;}
    const text=textOf(a.reply!=null?a.reply:a.answer!=null?a.answer:a.text,1000).trim();
    const st=(stepsOf(a.steps||a.suggest||a.suggestions||a.nextSteps)||[]).map(x=>x.t).filter(x=>!tplWords(x)&&!isPlaceholder(x)).slice(0,8);
    const words=text&&!tplWords(text)&&!isPlaceholder(text)?text:'';
    if(!words&&!st.length){warn('','The answer to '+pid+' still says the template words. Write the answer.');continue;}
    const who=(typeof a.by==='string'&&a.by.trim()&&!isPlaceholder(a.by)?a.by.trim():from||'helper').slice(0,40);
    if(p.re&&p.re.by&&p.re.by.toLowerCase()!==who.toLowerCase()){warn('',pid+' was already answered by '+p.re.by+'. This answer was not kept.');continue;}
    plan.answers.push({pid,by:who,text:words,steps:st,card:p.card});
  }
  return plan;
}
/* Words in capitals copied from a template, such as "THE SINGLE MOST LIKELY CAUSE". */
function tplWords(v){return typeof v==='string'&&/^[A-Z0-9]+(?:[ ,.'\/:;()-]+[A-Z0-9]+){2,}[.]?$/.test(v.trim())&&/[A-Z]{3,}/.test(v);}
/* Only the fields an update names, and only those that would change the card. */
function patchOf(d,cur,mapArea,by,helper){
  const p={},now=new Date().toISOString();
  for(const f of PATCH_FIELDS)if(has(d,f))p[f]=d[f];
  if('area' in p)p.area=mapArea(p.area);
  if(typeof d.addNote==='string'&&d.addNote.trim())
    p.note=(((typeof p.note==='string'?p.note:cur.note)||'')+((typeof p.note==='string'?p.note:cur.note)?'\n\n':'')+(by||'Update')+', '+fmtDate(new Date())+':\n'+d.addNote.trim()).slice(0,4000);
  if(Array.isArray(d.addSteps)){
    const steps=(Array.isArray(p.steps)?p.steps:cur.steps).map(s=>({...s}));
    for(const t of d.addSteps){if(typeof t!=='string'||!t.trim()||steps.length>=40)continue;if(!steps.some(s=>s.t===t.trim()))steps.push({t:t.trim().slice(0,300),d:false});}
    p.steps=steps;
  }
  if(Array.isArray(d.tickSteps)){
    const steps=(Array.isArray(p.steps)?p.steps:cur.steps).map(s=>({...s}));
    for(const t of d.tickSteps){
      const i=typeof t==='number'?t:steps.findIndex(s=>typeof t==='string'&&s.t.trim().toLowerCase()===t.trim().toLowerCase());
      if(Number.isInteger(i)&&steps[i]&&!steps[i].d){steps[i].d=true;if(helper&&by)steps[i].by=by;steps[i].at=now;}
    }
    p.steps=steps;
  }
  /* Who ticked a step, and when. Steps the card already had ticked keep their marks. */
  /* Who a step is for, its draft mark and its votes are the board's own. A helper's file never sets them. */
  const stepX=(s,old)=>{const src=helper?(old||{}):{...(old||{}),...s},o={};for(const k of ['w','dr','x'])if(src[k])o[k]=src[k];if(s.d&&src.ck)o.ck=src.ck;return o;};
  if(Array.isArray(p.steps))p.steps=p.steps.map(s=>{
    const old=cur.steps.find(x=>x.t===s.t),x=stepX(s,old),b={t:s.t,d:!!s.d,...(s.by?{by:s.by}:{}),...(s.at?{at:s.at}:{})};
    if(!b.d)return{t:s.t,d:false,...x};
    if(old&&old.d)return{...b,...x,by:b.by||old.by,at:b.at||old.at};
    return{...b,...x,...(b.by||(helper&&by)?{by:b.by||by}:{}),at:b.at||now};
  });
  if(p.status==='done'&&cur.status!=='done'){if(!has(d,'xp'))p.xp=xpFor(cur);if(!has(d,'doneAt'))p.doneAt=new Date().toISOString();p.queue=false;}
  if(typeof p.status==='string'&&p.status!=='done'&&cur.status==='done'){p.doneAt='';p.xp=0;}
  const nx=norm(cur.id,{...cur,...p}),out={};
  for(const k of Object.keys(p))if(JSON.stringify(nx[k])!==JSON.stringify(cur[k]))out[k]=nx[k];
  return out;
}
/* What an update did, in words for the live view: who took a card, started it, finished a step or the card. */
function deriveActs(b,a,by){
  const who=a.who||by;
  if(a.who&&a.who!==b.who)logAct('claim',a,'',a.who);
  if(a.status!==b.status)logAct(a.status==='doing'?'start':a.status==='done'?'done':'move',a,a.status==='doing'||a.status==='done'?'':ST[a.status].name,who);
  const was=new Set(b.steps.filter(s=>s.d).map(s=>s.t));
  for(const s of a.steps)if(s.d&&!was.has(s.t))logAct('step',a,s.t,who);
  if(a.note.length>b.note.length&&a.note.startsWith(b.note)){const add=a.note.slice(b.note.length).trim().replace(/^[^\n]{0,60}:\n/,'').trim();if(add)logAct('note',a,add,who);}
}
function takePatch(u,by){
  const cur=S.cards.get(u.id);if(!cur)return false;
  const at=new Date().toISOString(),p={...u.patch};
  if(p.status&&p.status!==cur.status)p.order=minOrder(p.status,u.id)-1;
  S.cards.set(u.id,norm(u.id,{...cur,...p,updatedAt:at,ext:{at,in:u.inAt||at,by}}));
  const a=S.cards.get(u.id);
  if(u.live){
    deriveActs(cur,a,by);
    /* Work on the card again means the helper got past its blocker. */
    const ticked=a.steps.some(s=>s.d&&s.by&&!(cur.steps.find(x=>x.t===s.t)||{}).d);
    if(ticked||a.status==='done')for(const n of new Set([by,...a.steps.filter(s=>s.d&&s.by).map(s=>s.by)]))clearBlockers(u.id,n,a.status==='done'?'card finished':'work resumed');
  }
  trackMoves(cur,S.cards.get(u.id));
  return true;
}
/* When a card was handed over, taken, briefed and finished. The speed test reads these. */
function trackMoves(b,a){
  const tk={...a.track},now=new Date().toISOString();
  const ret=a.owner!=='you'&&b.owner==='you'&&!!a.back&&!!a.back.end&&!!b.back&&!b.back.end&&a.back.res!=='kept';
  if(ret){delete tk.r;}
  else{
    if(a.owner!=='you'&&b.owner==='you'){for(const k of ['k','b','f','r'])delete tk[k];tk.h=now;delete tk.by;}
    if(a.who&&a.who!==b.who&&a.owner!=='you'){tk.k=now;tk.by=a.who;}
    else if(a.status==='doing'&&b.status!=='doing'&&!tk.k&&a.owner!=='you')tk.k=now;
  }
  if(a.status==='done'&&b.status!=='done'&&(tk.h||tk.k))tk.f=now;
  if(a.status==='done'&&b.status!=='done')styleDone(a);
  if(JSON.stringify(tk)!==JSON.stringify(a.track))S.cards.set(a.id,{...S.cards.get(a.id),track:tk});
  /* A finished card, or one the person took back, has no open blockers left. */
  if(a.status==='done'&&b.status!=='done')clearBlockers(a.id,'','card finished',['all']);
  else if(a.owner==='you'&&b.owner!=='you')clearBlockers(a.id,'','card taken back',['all']);
}
function clearBlockers(id,who,how,ids){
  const c=S.cards.get(id);if(!c||!c.blockers.some(b=>!b.done))return false;
  const now=new Date().toISOString(),w=String(who||'').toLowerCase();let ch=false;
  const bl=c.blockers.map(b=>{if(b.done)return b;
    const hit=ids&&ids.length?(ids.includes('all')||ids.includes(b.id)):(!!w&&b.by.toLowerCase()===w);
    if(!hit)return b;ch=true;return{...b,done:now,how:String(how||'cleared').slice(0,200)};});
  if(ch)S.cards.set(id,{...c,blockers:bl});
  return ch;
}
/* Keeping your version remembers which outside copy you said no to, so the same file does not ask again. */
function keepMine(u){
  const cur=S.cards.get(u.id);if(!cur||!u.inAt)return;
  S.cards.set(u.id,norm(u.id,{...cur,ext:{at:cur.ext?cur.ext.at:'',in:u.inAt,by:cur.ext?cur.ext.by:''}}));
}
function applyPlan(plan,opt){
  opt=opt||{};
  const by=plan.src==='import'?'':(plan.from||'helper'),choice=opt.choices||new Map(),res={added:0,updated:0,held:0,filed:0,kept:0,notes:0,refused:(plan.refused||[]).length,answered:0,tested:0,checked:0,tidied:0};
  const crew0=crewSnap(plan);
  const live=plan.src!=='import';
  const areasBefore=CFG.areas.length;
  if(plan.replace){
    for(const id of S.cards.keys())S.gone.add(id);
    S.cards=new Map();CFG.areas=plan.areas;if(plan.unit)CFG.unit=plan.unit;
  }else for(const a of plan.areas){if(CFG.areas.length>=12)break;if(!CFG.areas.some(x=>x.key===a.key))CFG.areas.push(a);}
  setAreas();
  const at=new Date().toISOString();
  plan.add.forEach((x,i)=>{
    const id=S.cards.has(x.id)?newId():x.id;S.gone.delete(id);
    if(plan.replace){S.cards.set(id,norm(id,x.data));res.added++;return;}
    const st=ST[x.data.status]?x.data.status:'inbox';
    S.cards.set(id,norm(id,{...x.data,order:minOrder(st)-16*(plan.add.length-i),createdAt:typeof x.data.createdAt==='string'&&x.data.createdAt?x.data.createdAt:at,
      updatedAt:at,ext:{at,in:typeof x.data.updatedAt==='string'?x.data.updatedAt.slice(0,40):at,by},sample:false}));
    if(live){const c=S.cards.get(id);logAct('new',c,'',c.who||by);}
    res.added++;
  });
  for(const u of plan.upd)if(takePatch({...u,live},by))res.updated++;
  const hold=[];
  for(const u of plan.conf){
    const ch=choice.get('c:'+u.id);
    if(opt.auto&&!ch){hold.push({k:'conf',id:u.id,title:u.title,patch:u.patch,inAt:u.inAt,fields:u.fields,why:u.why||'',from:by,at,...(u.fin?{fin:true}:{})});continue;}
    if(ch==='theirs'){if(takePatch({...u,live},by))res.updated++;}else{keepMine(u);res.kept++;}
  }
  for(const r of plan.replies){
    const ch=choice.get('r:'+r.id+':'+r.st);
    if(!r.ok&&opt.auto&&!ch){hold.push({k:'reply',id:r.id,st:r.st,title:r.title,text:r.text,from:by,at});continue;}
    if(!r.ok&&ch!=='file')continue;
    const c=S.cards.get(r.id);if(!c||!c.mesh.p)continue;
    const rr=readCell(r.text);fitCell(r.st,rr);fileCell(c,r.st,rr,r.from||(live?by:'')||c.who);res.filed++;
    if(live){logAct('stage',S.cards.get(r.id),CELLS[r.st].name,r.from||c.who||by);clearBlockers(r.id,r.from||by,'work resumed');}
  }
  (plan.anotes||[]).forEach((n,i)=>{
    if(!n.ok){
      const ch=choice.get('n:'+i);
      if(opt.auto&&!ch){hold.push({k:'anote',id:n.id,title:n.title,by:n.by,text:n.text,t:n.t,shape:n.shape,flags:n.flags,srcs:n.srcs,from:by,at,...(n.why?{why:n.why}:{})});return;}
      if(ch!=='add')return;
    }
    if(addAgent(n.id,{t:n.t,by:n.by,text:n.text,shape:n.shape,flags:n.flags},n.srcs)){res.notes++;if(live||plan.src==='held')logAct('note',S.cards.get(n.id),n.text,n.by,n.t);}
  });
  for(const x of plan.srcs||[]){const c=S.cards.get(x.id);if(c)S.cards.set(x.id,{...c,sources:unionSources(c.sources,x.recs)});}
  for(const x of plan.teams||[]){const c=S.cards.get(x.id);if(!c)continue;const u=normTeam([...c.team,...x.recs]);if(JSON.stringify(u)!==JSON.stringify(c.team))S.cards.set(x.id,{...c,team:u});}
  for(const x of plan.unblocks||[])clearBlockers(x.id,x.by,'cleared by '+x.by,x.ids);
  res.back=0;for(const x of plan.backs||[])if(applyBack(x,live))res.back++;
  if((plan.answers||[]).length){
    const at2=new Date().toISOString();
    for(const a of plan.answers){const p=S.prompts.find(y=>y.id===a.pid);if(!p||p.gone)continue;p.re={by:a.by,t:at2,text:a.text,steps:a.steps};res.answered++;
      if(live)logAct('note',p.card?S.cards.get(p.card):null,'answered '+a.pid,a.by);}
    savePrompts();
  }
  for(const t of plan.tests||[])if(takeTest(t.tok,t.by,t.text))res.tested++;
  for(const k of plan.checks||[])if(takeCheck(k))res.checked++;
  (plan.rewrites||[]).forEach((w,i)=>{
    const ch=choice.get('w:'+i);
    if(opt.auto&&!ch){hold.push({k:'rewrite',id:w.id,title:w.title,note:w.note,inAt:w.inAt,from:by,at});return;}
    if(ch==='theirs'){if(takePatch({id:w.id,patch:{note:w.note},inAt:w.inAt,live},by))res.updated++;}else res.kept++;
  });
  /* Tidies last: a take in the same file has set the holder by now. One that must wait goes to Review. */
  for(const t of plan.tidies||[]){
    if(t.bad){if(live)tidyMiss(t.id,t.by);continue;}
    const ch=choice.get('t:'+t.id);
    if(t.hold&&opt.auto&&!ch){hold.push({k:'tidy',id:t.id,title:t.title,to:t.to,inAt:t.inAt,by:t.by,why:t.why||'',from:by,at});continue;}
    if(t.hold&&ch!=='theirs'){tidyDecline(t);res.kept++;continue;}
    if(applyTidy(t,live||plan.src==='held'))res.tidied++;
  }
  for(const x of plan.crews||[])if(crewApply(x,live))res.crew=(res.crew||0)+1;
  crewAfter(crew0,live||plan.src==='held');
  for(const x of plan.acts||[]){logAct(x.k,x.id?S.cards.get(x.id):null,x.text,x.by,x.at);if(x.id&&(x.k==='working'||x.k==='step'))clearBlockers(x.id,x.by,'work resumed');}
  /* The same file fed twice must not ask twice. */
  const same=(x,y)=>x.k===y.k&&x.id===y.id&&(x.k==='conf'?JSON.stringify(x.patch)===JSON.stringify(y.patch):x.k==='anote'?x.text===y.text&&x.by===y.by:x.k==='rewrite'?x.note===y.note:x.k==='tidy'?JSON.stringify(x.to)===JSON.stringify(y.to):x.text===y.text);
  const fresh=hold.filter(x=>!S.held.some(y=>same(x,y)));
  if(fresh.length){S.held=[...S.held,...fresh].slice(-100);saveHeld();}
  res.held=hold.length;
  persist();
  if(plan.replace||CFG.areas.length!==areasBefore)cfgChanged(true);else render();
  return res;
}
/* The card goes back to the person. Its blockers stay open: they are what the person is asked about. */
function applyBack(x,live){
  const cur=S.cards.get(x.id);if(!cur||cur.owner==='you')return false;
  const at=new Date().toISOString(),ext=cur.ext?{...cur.ext,at,by:cur.ext.by||x.by}:{at,in:at,by:x.by};
  /* A finished card with steps no second helper checked says so. A helper on reduced review may skip the person. */
  const un=x.why==='done'?uncheckedOf(cur).length:0,ask=un?((x.ask?x.ask+' ':'')+un+(un===1?' step was':' steps were')+' not checked by a second helper.').slice(0,400):x.ask;
  const skip=x.why==='done'&&crewSkipReview(cur,x.by);
  S.cards.set(x.id,norm(x.id,{...cur,owner:'you',who:'',updatedAt:at,ext,back:{why:x.why,ask,by:x.by,at,was:x.was,from:x.from,...(skip?{end:at,res:'closed',au:1}:{})},track:{...cur.track,r:at}}));
  if(live)logAct('back',S.cards.get(x.id),x.why==='need'?(x.ask||'needs you'):skip?'done, taken without your review':'done',x.by,at);
  return true;
}
/* Agent notes only ever grow. A note already on the card is not added twice. */
/* What the work code found in one note goes into the helper's result: fixes as repairs, broken rules as notes. */
function noteMsgs(r,title,warn,fixed){
  for(const f of r.fixes)if(!fixed.includes(f))fixed.push(f);
  if(r.empty){warn(title,'The note still says the template words in capitals. Write what you found instead.');return;}
  for(const f of r.flags)warn(title,f.msg);for(const g of r.gaps)warn(title,g);
  for(const u of r.unused)warn(title,u.id+' is not cited in the note, so it was left out. Put ['+u.id+'] after the claim it supports.');
  if(r.dropped)warn(title,r.dropped+(r.dropped===1?' line still had':' lines still had')+' template words in capitals, so '+(r.dropped===1?'it was':'they were')+' left out.');
}
function addAgent(id,e,srcs){
  const cur=S.cards.get(id);if(!cur)return false;
  const n=normAgent([e]);if(!n.length||cur.agent.some(x=>agentKey(x)===agentKey(n[0])))return false;
  /* a note brings the source records its markers point to */
  const src=Array.isArray(srcs)&&srcs.length?unionSources(cur.sources,normSources(srcs)):cur.sources;
  const x=n[0],next={...cur,agent:normAgent([...cur.agent,x]),sources:src};
  /* A blocked note raises a blocker. A later report from the same helper means it got past it. */
  if(x.shape==='blocked'){
    const p=parseNote(x.text,'blocked'),val=l=>{const it=p.items.find(y=>y.label===l);return it?it.lines.map(z=>z.replace(/^[-*]\s+/,'')).join(' ').replace(/\s*\[S\d+\]/g,'').trim():'';};
    const num=cur.blockers.reduce((m,b)=>Math.max(m,+b.id.slice(1)||0),0)+1;
    next.blockers=normBlockers([...cur.blockers,{id:'B'+num,t:x.t||new Date().toISOString(),by:x.by,text:val('Situation')||p.lead.join(' ').slice(0,400),need:val('Request')}]);
  }
  if(x.shape==='brief'&&!next.track.b&&cur.owner!=='you')next.track={...next.track,b:x.t||new Date().toISOString()};
  S.cards.set(id,next);
  if(x.shape==='update'||x.shape==='finish')clearBlockers(id,x.by,'work resumed');
  return true;
}
function saveHeld(){store.write(KEY.held,S.held);paintHeld();}
function loadHeld(){
  const raw=store.read(KEY.held);
  S.held=Array.isArray(raw)?raw.filter(x=>x&&typeof x==='object'&&['conf','reply','anote','rewrite','tidy'].includes(x.k)&&okId(x.id)&&(x.k!=='tidy'||(x.to&&typeof x.to==='object'&&Array.isArray(x.to.steps)))).slice(-100):[];
  paintHeld();
}
function paintHeld(){
  const live=S.held.filter(x=>S.cards.has(x.id));
  notes.held=live.length?{text:live.length+(live.length===1?' change from outside needs your decision.':' changes from outside need your decision.'),act:{label:'Review',fn:reviewHeld}}:null;
  paintNotice();
}
/* Held items reuse the review panel. Their conflict is checked again against the card as it is now. */
function reviewHeld(){
  const plan={src:'held',label:'',from:'',replace:false,areas:[],add:[],upd:[],conf:[],backs:[],skip:0,same:0,lost:0,bad:0,drop:0,gone:0,stale:0,replies:[],anotes:[],rewrites:[],srcs:[],tidies:[],warn:[],fixed:[]};
  for(const x of S.held){
    const c=S.cards.get(x.id);if(!c)continue;
    if(x.k==='anote')plan.anotes.push({id:x.id,title:c.title,by:String(x.by||'Helper'),text:String(x.text||''),t:String(x.t||''),ok:false,shape:x.shape,flags:Array.isArray(x.flags)?x.flags:undefined,srcs:Array.isArray(x.srcs)?x.srcs:[],...(typeof x.why==='string'?{why:x.why}:{})});
    else if(x.k==='rewrite')plan.rewrites.push({id:x.id,title:c.title,note:String(x.note||''),inAt:String(x.inAt||'')});
    else if(x.k==='tidy')plan.tidies.push({id:x.id,title:c.title,by:String(x.by||x.from||'Helper').slice(0,40),inAt:String(x.inAt||''),hold:true,why:typeof x.why==='string'?x.why:'',
      to:{title:String(x.to.title||'').slice(0,300),note:String(x.to.note||'').slice(0,4000),steps:x.to.steps.filter(t=>typeof t==='string'&&t.trim()).map(t=>t.slice(0,300)).slice(0,40)}});
    else if(x.k==='conf')plan.conf.push({id:x.id,title:c.title,patch:x.patch,inAt:x.inAt,fields:typeof x.fields==='string'?x.fields:fieldNames(Object.keys(x.patch||{})),why:typeof x.why==='string'?x.why:'',from:x.from,...(x.fin?{fin:true}:{})});
    else plan.replies.push({id:x.id,st:x.st,title:c.title,text:x.text,ok:false,from:x.from});
  }
  plan.from=(S.held[0]&&S.held[0].from)||'';
  openReview(plan,{onApply:()=>{S.held=[];saveHeld();}});
}

/* ---------- the board file a helper reads ---------- */
function boardFile(forHelpers){
  const now=new Date().toISOString();
  /* For helpers the instructions come first: a model that reads only the top of the file still sees them. */
  const f=forHelpers?{forHelpers:helperBrief()}:{};
  Object.assign(f,{app:'work-kanban',version:1,kind:forHelpers?'board':'export',exportedAt:now,
    board:{name:CFG.name,unit:CFG.unit,areas:CFG.areas.map(a=>({key:a.key,name:a.name,c:a.c,ico:a.ico,was:a.was||[]}))},
    cards:forHelpers?cardsForHelpers():[...S.cards.values()]});
  if(forHelpers){
    f.writtenAt=now;f.protocol='WKM/1';f.assistant=CFG.ai.label;
    f.activity=S.act.slice(-50);
    /* The next step of each card on a pathway, as a ready packet, highest priority first. */
    f.queue=candidates().filter(x=>x.c.owner!=='you').slice(0,10).map(x=>{
      const st=stageOpen(x.c),pk=cellPacket(x.c,st,'',true);
      return{id:x.c.id,title:x.c.title,who:x.c.who,pathway:x.c.mesh.p,step:st,stepName:CELLS[st].name,token:'WK-'+pk.tok,why:x.why,packet:pk.text};
    });
  }
  return f;
}

/* ---------- folder sync ----------
   The board keeps board.json in a folder you pick and reads update files a helper leaves in its inbox folder.
   Nothing listens on a port, nothing needs a key or a link, and nothing leaves the machine.
   The browser remembers the folder. After a restart it either carries on by itself or asks for one click.
   With several tabs open, one tab does the folder work and the others follow through the browser's storage. */
const FS_OK=typeof window.showDirectoryPicker==='function'&&typeof indexedDB!=='undefined';
const SY={dir:null,state:'off',why:'',readAt:0,wroteAt:0,want:false,leader:false,release:null,queued:null,busy:false,timer:0,wtimer:0,fails:0,pending:[],rejected:0,lastText:'',guideText:'',inboxNote:false,results:0,rootSeen:new Map()};
const idb={
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('work-kanban',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});},
  async run(mode,fn){const db=await this.open();return new Promise((res,rej)=>{const tx=db.transaction('kv',mode),q=fn(tx.objectStore('kv'));tx.oncomplete=()=>{db.close();res(q&&q.result);};tx.onerror=tx.onabort=()=>{db.close();rej(tx.error);};});},
  get(k){return this.run('readonly',s=>s.get(k));},
  set(k,v){return this.run('readwrite',s=>s.put(v,k));},
  del(k){return this.run('readwrite',s=>s.delete(k));}
};
function clock(t){return t?new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'';}
function syncLine(){
  if(!CFG.sync.linked)return'';
  const s=SY.state;
  if(s==='on')return'Folder sync on'+(SY.readAt?' · checked '+clock(SY.readAt):'');
  if(s==='other')return'Folder sync runs in another tab';
  if(s==='paused')return'Folder sync paused';
  if(s==='starting')return'Folder sync starting';
  return'Folder sync stopped';
}
function setSync(state,why){
  SY.state=state;SY.why=why||'';
  const L=CFG.sync.linked,act={label:'Reconnect',fn:()=>syncStart(true)};
  notes.sync=!L?null
    :state==='locked'?{text:'Folder sync is waiting for you to allow the "'+L+'" folder again.',act}
    :state==='lost'?{text:'The board no longer has the "'+L+'" folder. Link it again in Settings.',act:{label:'Link folder',fn:linkFolder}}
    :state==='error'?{text:'Folder sync stopped: '+SY.why,act}
    :SY.pending.length?{text:SY.pending.length+(SY.pending.length===1?' update file is':' update files are')+' waiting in the inbox.',act:{label:'Review',fn:reviewPending}}
    :null;
  paintNotice();paintSync();paintSyncBtn();
  if(pn&&pn.kind==='set')paintSyncSettings();
}
function paintSyncBtn(){
  const b=$('#sync-btn');if(!b)return;
  b.hidden=!CFG.sync.linked;if(b.hidden)return;
  const on=SY.state==='on'||SY.state==='other'||SY.state==='starting',bad=SY.state==='locked'||SY.state==='error'||SY.state==='lost';
  b.innerHTML=svg(on?I.sync:I.syncOff,18);
  b.setAttribute('aria-pressed',on?'true':'false');b.classList.toggle('warn',bad);
  const t=on?'Folder sync is on. Click to pause.':bad?'Folder sync stopped. Click to reconnect.':'Folder sync is paused. Click to sync now.';
  b.setAttribute('aria-label',t);b.title=t;
}
async function syncBoot(){
  paintSyncBtn();
  if(store.ro)return;
  if(!CFG.sync.linked||!FS_OK){if(CFG.sync.linked&&!FS_OK)setSync('error','this browser does not let a page use a folder.');return;}
  let dir=null;try{dir=await idb.get('dir');}catch(e){}
  if(!dir){setSync('lost');return;}
  SY.dir=dir;
  if(CFG.sync.paused){setSync('paused');return;}
  await syncStart(false);
}
async function syncStart(gesture){
  if(!SY.dir){if(gesture)return linkFolder();setSync('lost');return false;}
  if(CFG.sync.paused){CFG.sync.paused=false;saveCfg();}
  let p='prompt';
  try{p=await SY.dir.queryPermission({mode:'readwrite'});}catch(e){}
  if(p!=='granted'&&gesture){try{p=await SY.dir.requestPermission({mode:'readwrite'});}catch(e){}}
  if(p!=='granted'){setSync('locked');return false;}
  if(SY.leader){syncNow();return true;}
  if(SY.queued)return true;
  setSync('starting');lead();return true;
}
function lead(){
  if(!navigator.locks){becomeLeader();return;}
  const ctl=new AbortController();SY.queued=ctl;
  navigator.locks.request('wk-folder-sync',{ifAvailable:true},lock=>{
    if(lock){SY.queued=null;return becomeLeader();}
    setSync('other');
    return navigator.locks.request('wk-folder-sync',{signal:ctl.signal},()=>{SY.queued=null;return becomeLeader();}).catch(()=>{});
  }).catch(()=>{SY.queued=null;});
}
function becomeLeader(){
  return new Promise(res=>{
    SY.release=res;SY.leader=true;SY.fails=0;setSync('on');
    /* Every 15 seconds, or every 3 while a speed test waits for answers. */
    clearInterval(SY.timer);SY.timer=setInterval(()=>{if(testLive()||Date.now()-SY.readAt>=14000)syncNow();},3000);
    SY.want=true;syncNow();
  });
}
function stopSync(state){
  clearInterval(SY.timer);clearTimeout(SY.wtimer);
  if(SY.queued){SY.queued.abort();SY.queued=null;}
  if(SY.release){SY.release();SY.release=null;}
  SY.leader=false;setSync(state||'paused');
}
function syncDirty(){
  SY.want=true;if(!SY.leader)return;
  clearTimeout(SY.wtimer);SY.wtimer=setTimeout(()=>syncNow(),1500);
}
async function syncNow(){
  if(!SY.leader||!SY.dir)return;
  if(SY.busy){SY.again=true;return;}
  SY.busy=true;SY.again=false;
  try{
    await readInbox();
    if(SY.want||Date.now()-SY.wroteAt>300000)await writeBoard();
    await folderBackup();
    SY.readAt=Date.now();SY.fails=0;
    if(SY.state!=='on')setSync('on');else{paintSync();if(pn&&pn.kind==='set')paintSyncSettings();}
  }catch(e){syncFailed(e);}
  finally{SY.busy=false;if(SY.again&&SY.leader)setTimeout(()=>syncNow(),50);}
}
function syncFailed(e){
  const n=e&&e.name;
  if(n==='NotAllowedError'||n==='SecurityError'){stopSync('locked');return;}
  if(n==='NotFoundError'){stopSync('error');setSync('error','the "'+CFG.sync.linked+'" folder is gone or was moved.');return;}
  /* A helper holding a file open can block one write. Try again on the next round before calling it stopped. */
  if(++SY.fails>=3){stopSync('error');setSync('error','the folder could not be written three times in a row'+(n?' ('+n+')':'')+'.');}
}
async function writeBoard(){
  flush();SY.want=false;
  const fh=await SY.dir.getFileHandle('board.json',{create:true});
  /* A helper that edits board.json in place, instead of writing to the inbox, still gets its change taken. */
  if(SY.lastText){try{const cur=await (await fh.getFile()).text();if(cur&&cur!==SY.lastText)await takeBoardEdit(cur);}catch(e){}}
  const text=JSON.stringify(boardFile(true),null,1);
  const w=await fh.createWritable();
  try{await w.write(text);await w.close();}
  catch(e){SY.want=true;try{await w.abort();}catch(x){}throw e;}
  SY.wroteAt=Date.now();SY.lastText=text;
  await writeGuide();
}
async function writeText(dir,name,text){const w=await (await dir.getFileHandle(name,{create:true})).createWritable();await w.write(text);await w.close();}
/* AGENTS.md is where many agents look first. It is rewritten only when its text changes. */
async function writeGuide(){
  try{
    const g=helperGuide();
    if(g!==SY.guideText){await writeText(SY.dir,'AGENTS.md',g);SY.guideText=g;}
    /* The same instructions as data. It changes only with a new build of the board. */
    if(SY.contractHash!==contractHash()){await writeText(SY.dir,'contract.json',JSON.stringify(contractFile(),null,1));SY.contractHash=contractHash();}
    if(!SY.inboxNote){const inbox=await SY.dir.getDirectoryHandle('inbox',{create:true});
      await writeText(inbox,'README.txt','Put your update files here, one new .json file for each change.\nRead ../AGENTS.md first. The board answers each file in ../results/.\n');SY.inboxNote=true;}
  }catch(e){}
}
async function takeBoardEdit(text){
  const r=looseParse(text);if(!r||!r.o||!Array.isArray(r.o.cards))return;
  const plan=planUpdate(r.o,{src:'folder',label:'board.json, edited in place',fixed:r.fixed});
  plan.warn.unshift({card:'',text:'board.json was edited directly. Never edit board.json. Write each change as a new file in inbox.'});
  const res=applyPlan(plan,{auto:true});
  const name=stampName('board','edit');
  try{const inbox=await SY.dir.getDirectoryHandle('inbox',{create:true}),d=await inbox.getDirectoryHandle('done',{create:true});await writeText(d,name,text);}catch(e){}
  await writeResult(name,resultOf('board.json',plan,res));
  if(res.added||res.updated||res.held){sfx.add();toast('Changes made in board.json itself were taken in'+(res.held?', '+res.held+' to review':''));}
}
/* Every file a helper sends gets a written answer, so the helper can see what happened and fix its next file. */
async function writeResult(name,r){
  try{
    const d=await SY.dir.getDirectoryHandle('results',{create:true});
    await writeText(d,name.replace(/\.(json|txt)$/i,'')+'.result.json',JSON.stringify(r,null,1));
    if(++SY.results%20===0){const all=[];for await(const [n,h] of d.entries())if(h.kind==='file')all.push([n,(await h.getFile()).lastModified]);
      if(all.length>200){all.sort((a,b)=>a[1]-b[1]);for(const [n] of all.slice(0,all.length-200))try{await d.removeEntry(n);}catch(e){}}}
  }catch(e){}
}
async function moveFile(inbox,sub,name,text){
  const d=await inbox.getDirectoryHandle(sub,{create:true});
  const stamp=new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  const fh=await d.getFileHandle(stamp+'-'+name,{create:true}),w=await fh.createWritable();
  await w.write(text);await w.close();
  await inbox.removeEntry(name);
}
async function readInbox(){
  const inbox=await SY.dir.getDirectoryHandle('inbox',{create:true}),list=[];
  /* .json and .txt in the inbox. A .tmp file is still being written, and README.txt is the board's own. */
  for await(const [name,hd] of inbox.entries())if(hd.kind==='file'&&/\.(json|txt)$/i.test(name)&&!name.startsWith('.')&&!/^readme/i.test(name))list.push([name,hd,inbox]);
  /* An update file left next to board.json instead of in the inbox is read too, then filed in the inbox. */
  for await(const [name,hd] of SY.dir.entries()){
    if(hd.kind!=='file'||!/\.json$/i.test(name)||name==='board.json'||name==='contract.json'||name.startsWith('.'))continue;
    const f=await hd.getFile();if(SY.rootSeen.get(name)===f.lastModified)continue;
    list.push([name,hd,SY.dir]);
  }
  list.sort((a,b)=>a[0].localeCompare(b[0]));
  const waiting=[];
  for(const [name,hd,home] of list.slice(0,25)){
    const f=await hd.getFile(),root=home!==inbox;
    /* A file changed in the last two seconds may still be half written. It is read on the next round. */
    if(Date.now()-f.lastModified<2000){SY.again=true;continue;}
    const text=f.size<=5e6?await f.text():'';
    /* A file that holds an ACK frame, and is not JSON as a whole, is a step answer or a test answer, sent the way a
       chat app would. It is read as a frame before anything tries to find JSON inside it. */
    let r=null,o=null;
    if(/^[ \t]*ACK\b[^\n]{0,12}?WK[-\s]?[A-Za-z2-9]{6}/m.test(text)&&(()=>{try{JSON.parse(text);return false;}catch(e){return true;}})()){
      const who=(/^\d{8}-\d{4}-([A-Za-z][A-Za-z0-9_-]{0,39})-/.exec(name)||[])[1]||'';
      r={o:{from:who,replies:[text]},fixed:['read the file as a step answer']};o=r.o;
    }else{r=text?looseParse(text):null;o=r?shapeUpdate(r.o,r.fixed):null;}
    if(!isUpdate(o)){
      if(root){SY.rootSeen.set(name,f.lastModified);continue;}
      await moveFile(inbox,'rejected',name,text||'');SY.rejected++;sfx.err();
      await writeResult(name,resultOf(name,null,null,f.size>5e6?'The file is larger than 5 MB.':!r?'The board could not read this file as JSON.':'The file has none of the lists the board reads: "cards", "activity", "stepAnswers", "replies", "answers", "testAnswers" or "checkAnswers".'));
      toast('"'+clip(name,40)+'" is not an update file. It was moved to inbox/rejected.');continue;
    }
    if(!CFG.sync.auto){if(!root)waiting.push(name);continue;}
    const plan=planUpdate(r.o,{src:'folder',label:name,fixed:r.fixed});
    if(root)plan.warn.unshift({card:'',text:'This file was next to board.json. Put your files in the inbox folder.'});
    const open0=new Set([...S.cards.values()].filter(c=>c.status!=='done').map(c=>c.id));
    const res=applyPlan(plan,{auto:true});
    /* A card a helper finished is named in the toast, with the done chime, so the person hears work land. */
    const fin=[...open0].map(id=>S.cards.get(id)).filter(c=>c&&c.status==='done');
    if(root){try{const d=await inbox.getDirectoryHandle('done',{create:true});await writeText(d,stampName('moved',name.replace(/\.json$/i,'')),text);await SY.dir.removeEntry(name);}catch(e){}}
    else await moveFile(inbox,'done',name,text);
    await writeResult(name,resultOf(name,plan,res));
    const said=[];
    if(res.added)said.push(res.added+' new');if(res.updated)said.push(res.updated+' updated');if(res.filed)said.push(res.filed+(res.filed===1?' step result':' step results'));
    if(res.held)said.push(res.held+' to review');
    if(res.answered)said.push(res.answered+(res.answered===1?' answer':' answers'));
    if(res.tested)said.push('a test answer');
    if(res.refused&&!said.length)said.push('nothing: '+(res.refused===1?'a change to a card you own was':res.refused+' changes to cards you own were')+' refused');
    if(!said.length&&plan.acts.length)render();
    const need=(plan.backs||[]).filter(x=>x.why==='need'&&backOpen(S.cards.get(x.id)));
    if(need.length){const x=need[0];sfx.queue();haptic([12,40,12]);
      toast((x.by||plan.from||'A helper')+' needs you on "'+clip(x.title,50)+'"'+(need.length>1?' and '+(need.length-1)+' more':'')+'. It is back with you.',{label:'Open',fn:()=>{if(S.cards.has(x.id))openSheet(x.id);}});}
    else if(fin.length){sfx.done(0);toast('From '+(plan.from||'the inbox')+': finished "'+clip(fin[0].title,60)+'"'+(fin.length>1?' and '+(fin.length-1)+' more':'')+'. It is back with you.');}
    else if((plan.backs||[]).some(x=>backOpen(S.cards.get(x.id)))){const x=plan.backs[0];sfx.add();toast((x.by||plan.from||'A helper')+' is done with "'+clip(x.title,50)+'". It is back with you to check.',{label:'Open',fn:()=>{if(S.cards.has(x.id))openSheet(x.id);}});}
    else if(res.tidied){const t=(plan.tidies||[]).find(x=>!x.bad&&!x.hold)||plan.tidies[0];sfx.add();
      toast((t.by||plan.from||'A helper')+' tidied "'+clip(t.title,44)+'"'+(res.tidied>1?' and '+(res.tidied-1)+' more':'')+'. Your own words are kept.',{label:'Open',id:'toast-tidy',fn:()=>{if(S.cards.has(t.id))openSheet(t.id);}});}
    else if(said.length){sfx.add();toast('From '+(plan.from||'the inbox')+': '+said.join(', '));}
  }
  const before=SY.pending.join('|');SY.pending=waiting;
  if(before!==waiting.join('|'))setSync(SY.state,SY.why);
}
/* Ask-first mode: an update file waits in the inbox until you apply it. */
async function reviewPending(){
  if(!SY.dir||!SY.pending.length)return;
  const name=SY.pending[0];
  try{
    const inbox=await SY.dir.getDirectoryHandle('inbox'),hd=await inbox.getFileHandle(name),text=await (await hd.getFile()).text();
    const r=looseParse(text);if(!r)throw new Error('unreadable');
    const plan=planUpdate(r.o,{src:'folder',label:name,fixed:r.fixed});
    openReview(plan,{onApply:async()=>{try{await moveFile(inbox,'done',name,text);}catch(e){}SY.pending=SY.pending.filter(n=>n!==name);setSync(SY.state,SY.why);syncDirty();}});
  }catch(e){SY.pending=SY.pending.filter(n=>n!==name);setSync(SY.state,SY.why);toast('That update file could not be opened again.');}
}
async function linkFolder(){
  if(!FS_OK){sfx.err();toast('This browser does not let a page use a folder. Use Export and Import instead.');return;}
  let dir;
  try{dir=await window.showDirectoryPicker({id:'work-kanban',mode:'readwrite'});}
  catch(e){if(e&&e.name!=='AbortError'){sfx.err();toast('The browser did not allow that folder.');}return;}
  stopSync('starting');SY.dir=dir;SY.pending=[];
  let kept=true;try{await idb.set('dir',dir);}catch(e){kept=false;}
  CFG.sync={...CFG.sync,linked:String(dir.name||'folder').slice(0,80),paused:false};saveCfg();
  await syncStart(true);sfx.forward();
  toast('Linked "'+CFG.sync.linked+'".'+(kept?'':' This browser will not remember it after a restart.'));
  if(pn&&pn.kind==='set')paintSettings();
}
async function unlinkFolder(){
  stopSync('off');SY.dir=null;SY.pending=[];
  try{await idb.del('dir');}catch(e){}
  CFG.sync={...CFG.sync,linked:'',paused:false};saveCfg();setSync('off');
  toast('Folder unlinked. The files in it were left as they are.');
  if(pn&&pn.kind==='set')paintSettings();
}
function toggleSync(){
  if(!CFG.sync.linked){openSettings();return;}
  if(SY.state==='on'||SY.state==='other'||SY.state==='starting'){
    CFG.sync.paused=true;saveCfg();stopSync('paused');sfx.back();toast('Folder sync paused. Nothing is read or written until you turn it back on.');
  }else{sfx.forward();syncStart(true).then(ok=>{if(ok)toast('Folder sync on. Checking the folder now.');});}
}
/* Another tab changed the link or paused sync: follow it. */
function syncCfgChanged(prev){
  const was=prev||{},now=CFG.sync;
  if(was.linked!==now.linked){stopSync('off');SY.dir=null;SY.pending=[];syncBoot();return;}
  if(now.paused&&!was.paused){stopSync('paused');return;}
  if(!now.paused&&was.paused&&!SY.leader&&!SY.queued)syncStart(false);
}

/* ---------- prompts: what the person asks the assistant from the panel ----------
   Kept in this browser and copied into board.json for helpers. A prompt can be withdrawn. Answers are advice:
   they show under the prompt and change no card until the person adds a suggested step. */
S.prompts=[];
function normPrompt(x){
  if(!x||typeof x!=='object')return null;
  const s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,m):'';
  const id=/^P\d{1,5}$/.test(x.id)?x.id:'',text=s(x.text,1000).trim();if(!id||!text)return null;
  const o={id,card:okId(x.card),t:s(x.t,40),text,gone:!!x.gone};
  if(x.re&&typeof x.re==='object'){const st=Array.isArray(x.re.steps)?x.re.steps.map(y=>s(y,300).trim()).filter(Boolean).slice(0,8):[];
    o.re={by:s(x.re.by,40)||'helper',t:s(x.re.t,40),text:s(x.re.text,1000).trim(),steps:st};}
  return o;
}
function loadPrompts(){const raw=store.read(KEY.prompts);S.prompts=Array.isArray(raw)?raw.map(normPrompt).filter(Boolean).slice(-100):[];}
function savePrompts(){store.write(KEY.prompts,S.prompts.slice(-100));syncDirty();if(pn&&pn.kind==='ai')paintAiSoon();}
function addPrompt(text,card){
  const n=S.prompts.reduce((m,p)=>Math.max(m,+p.id.slice(1)||0),0)+1;
  const p={id:'P'+n,card:card||'',t:new Date().toISOString(),text:String(text).trim().slice(0,1000),gone:false};
  S.prompts.push(p);savePrompts();return p;
}
function openPrompts(card){return S.prompts.filter(p=>!p.gone&&!p.re&&(card==null||p.card===card));}

/* ---------- the speed test: a test packet in board.json, answered by every helper that reads it ---------- */
const TEST_MS=5*60000;
let TR={run:null,results:[]};
function loadTests(){
  const r=store.read(KEY.tests),run=store.read(KEY.testrun);
  TR.results=Array.isArray(r)?r.filter(x=>x&&typeof x==='object'&&typeof x.t==='string'&&typeof x.by==='string').slice(-60):[];
  TR.run=run&&typeof run==='object'&&/^[A-Z2-9]{6}$/.test(run.tok)&&+run.at>Date.now()-TEST_MS?{tok:run.tok,at:+run.at,want:Array.isArray(run.want)?run.want.slice(0,20):[],got:Array.isArray(run.got)?run.got.slice(0,20):[]}:null;
}
function saveTests(){store.write(KEY.tests,TR.results.slice(-60));store.write(KEY.testrun,TR.run);}
function testLive(){return!!TR.run&&Date.now()-TR.run.at<TEST_MS;}
function takeTest(tok,by,text){
  const ent=S.pk.get(tok.replace(/^WK-/,''));if(!ent||ent.k!=='hello')return false;
  const run=TR.run&&TR.run.tok===tok.replace(/^WK-/,'')?TR.run:null;
  if(run&&run.got.some(n=>n.toLowerCase()===String(by).toLowerCase()))return false;
  const sc=scoreHello(text,ent),ms=Math.max(0,Date.now()-(run?run.at:ent.at));
  TR.results.push({t:new Date().toISOString(),by:String(by||'helper').slice(0,40),ms,score:sc.score,total:sc.total,via:'folder',fails:sc.checks.filter(c=>!c[1]).map(c=>c[0])});
  if(run)run.got.push(String(by||'helper').slice(0,40));
  saveTests();if(pn&&pn.kind==='ai')paintAiSoon();
  return true;
}

/* ---------- activity: who is on what, and what just finished ----------
   Kept in this browser, shared by every tab, and copied into board.json so helpers can see each other. */
const LIVE_MS=30*60000;
let actTimer=0;
function normAct(e){
  if(!e||typeof e!=='object')return null;
  const k=typeof e.k==='string'&&/^(claim|start|working|step|stage|done|blocked|idle|note|move|new|hand|tidy|draft|assign|check)$/.test(e.k)?e.k:'';
  const t=typeof e.t==='string'?Date.parse(e.t):NaN;
  if(!k||isNaN(t))return null;
  const s=(v,m)=>typeof v==='string'?v.slice(0,m):'';
  return{t:new Date(t).toISOString(),by:s(e.by,40),k,id:okId(e.id),title:s(e.title,120),text:s(e.text,200)};
}
function actKey(e){return e.t+'|'+e.k+'|'+e.id+'|'+e.by+'|'+e.text;}
function loadAct(){
  const raw=store.read(KEY.act),cut=Date.now()-7*864e5;
  S.act=Array.isArray(raw)?raw.map(normAct).filter(e=>e&&Date.parse(e.t)>cut).sort((a,b)=>a.t.localeCompare(b.t)).slice(-300):[];
}
function saveAct(){
  /* Another tab may have logged too: keep both. */
  const raw=store.read(KEY.act),seen=new Set(S.act.map(actKey));
  if(Array.isArray(raw))for(const e of raw.map(normAct))if(e&&!seen.has(actKey(e))){S.act.push(e);seen.add(actKey(e));}
  S.act.sort((a,b)=>a.t.localeCompare(b.t));S.act=S.act.slice(-300);
  store.write(KEY.act,S.act);
}
function logAct(k,c,text,by,at){
  S.act.push({t:at||new Date().toISOString(),by:String(by||'').slice(0,40),k,id:c?c.id:'',title:c?c.title.slice(0,120):'',text:String(text||'').slice(0,200)});
  if(S.act.length>300)S.act=S.act.slice(-300);
  clearTimeout(actTimer);actTimer=setTimeout(()=>{actTimer=0;saveAct();},150);
  if(pn&&pn.kind==='live')paintLive();else aiLive();
  syncDirty();
}
function flushAct(){if(actTimer){clearTimeout(actTimer);actTimer=0;saveAct();}}
function lastFor(id,by){for(let i=S.act.length-1;i>=0;i--){const e=S.act[i];if(e.id===id&&(by==null||e.by===by))return e;}return null;}
function liveOf(c){
  if(c.status==='done'||backOpen(c))return null;
  const e=lastFor(c.id);
  return e&&e.k!=='idle'&&e.k!=='move'&&e.k!=='hand'&&e.k!=='back'&&Date.now()-Date.parse(e.t)<LIVE_MS?e:null;
}
function liveSig(c){const e=liveOf(c);return e?e.t+e.k:'';}
function ago(t){
  const s=Math.max(0,(Date.now()-Date.parse(t))/1000);
  return s<45?'just now':s<3600?Math.round(s/60)+'m ago':s<86400?Math.round(s/3600)+'h ago':fmtDate(new Date(t));
}
function liveShort(e){
  return{claim:'took it',start:'started',working:e.text||'working',step:'step done',stage:'step done',note:'reported',blocked:'blocked',new:'added it',tidy:'tidied it',draft:'drafted steps',assign:'took steps',check:'checked a step'}[e.k]||'active';
}
function actLine(e){
  const t=e.text;
  return{claim:'took the card',start:'started',working:t?'is on: '+t:'is working',step:'finished the step: '+t,stage:'finished the pathway step: '+t,
    done:'finished the card',blocked:'is blocked'+(t?': '+t:''),idle:'is free',note:'reported: '+t,move:'moved it to '+t,new:'added the card',tidy:'tidied the card: title, description and steps',draft:'drafted '+(t||'the steps'),assign:'took '+(t||'steps')+' of the card',check:'checked a step: '+(t||''),hand:t?'handed the card to '+t:'took the card back',back:t==='done'?'handed the card back, work done':'handed the card back: '+t}[e.k]||e.k;
}
