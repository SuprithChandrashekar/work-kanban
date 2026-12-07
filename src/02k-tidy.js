
/* ---------- tidy: a helper puts a card it was handed into the standard shape ----------
   The person writes fast. Before a helper works a card it rewrites the title and the description in one fixed shape
   and lays out the steps. That is one write, "tidy". It is the only way a helper changes a title or a description.
   The board holds it to the standard below and checks that no number, name, date, link or code was lost. A tidy
   that passes lands by itself. The person's own words stay on the card, and one click puts them back.

   The shape of a tidied description:
     Goal: one sentence.
     Context:
     - a fact from the person's words
     Done when:
     - a check that shows the work is done */
const TIDY_KEYS={title:['title','name','newtitle','heading'],goal:['goal','objective','aim','purpose','outcome'],
  context:['context','facts','background','details','info','given'],
  done:['donewhen','done','checks','acceptance','acceptancecriteria','definitionofdone','dod','success','successcriteria'],
  steps:['steps','checklist','plan','tasks','todo','todos'],desc:['description','note','desc','body','text','summary']};
/* One line of a list, without its bullet or its number. A fact that starts with a number keeps it. */
function tidyLine(x){
  const t=(typeof x==='string'?x:typeof x==='number'?String(x):stepText(x)).replace(/[\u0000-\u001f]+/g,' ');
  return t.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+|\[[ xX]\]\s*)/,'').replace(/\s+/g,' ').trim();
}
function tidyList(v,each){
  const arr=Array.isArray(v)?v:typeof v==='string'?v.split(/\n+/):v==null?[]:[v],out=[];
  for(const x of arr){const t=tidyLine(x);
    if(!t||tplWords(t)||isPlaceholder(t)||/^(?:none|n\/a|nothing)\.?$/i.test(t))continue;
    if(!out.some(y=>y.toLowerCase()===t.toLowerCase()))out.push(t.slice(0,each));
    if(out.length>=40)break;}
  return out;
}
/* A description written as labeled lines, read back into its parts. */
function tidyParts(text){
  const out={goal:[],context:[],done:[]},map={goal:'goal',context:'context','done when':'done',facts:'context',background:'context',checks:'done'};let cur='';
  for(const raw of String(text||'').split('\n')){
    const line=raw.trim();if(!line)continue;
    const m=/^(goal|context|facts|background|done when|checks)\s*:\s*(.*)$/i.exec(line);
    if(m){cur=map[m[1].toLowerCase()];if(m[2].trim())out[cur].push(m[2].trim());continue;}
    if(cur)out[cur].push(line);
  }
  return out;
}
/* What a helper sent under "tidy", in the board's own words. Weak models rename fields and nest them. */
function tidyIn(v,fixed){
  if(typeof v==='string'){const r=looseParse(v);v=r?r.o:null;}
  if(!v||typeof v!=='object'||Array.isArray(v))return null;
  const got={};
  for(const k of Object.keys(v)){const n=nk(k);for(const f in TIDY_KEYS)if(!(f in got)&&TIDY_KEYS[f].includes(n)){got[f]=v[k];if(k!==(f==='done'?'doneWhen':f==='desc'?'description':f)&&fixed&&f!=='desc')fixed.push('read "'+k+'" in tidy as "'+(f==='done'?'doneWhen':f)+'"');}}
  const one=x=>tidyLine(typeof x==='string'?x:textOf(x,600)),fix=t=>{if(fixed&&!fixed.includes(t))fixed.push(t);};
  let title=one(got.title==null?'':got.title),goal=one(got.goal==null?'':got.goal).replace(/^goal\s*:\s*/i,'');
  let context=tidyList(got.context,300),done=tidyList(got.done,300);
  if(got.desc!=null){const p=tidyParts(textOf(got.desc,4000));
    if(!goal&&p.goal.length)goal=tidyLine(p.goal.join(' '));
    if(!context.length)context=tidyList(p.context,300);
    if(!done.length)done=tidyList(p.done,300);}
  if(isPlaceholder(title))title='';
  if(tplWords(goal)||isPlaceholder(goal))goal='';
  if(/[.:;,]$/.test(title)&&!/\.\.\.$/.test(title)){title=title.replace(/[.:;,]+$/,'').trim();fix('took the mark off the end of the title');}
  if(/^[a-z]/.test(title)){title=title[0].toUpperCase()+title.slice(1);fix('started the title with a capital letter');}
  if(goal&&!/[.!?]$/.test(goal))goal+='.';
  if(/^[a-z]/.test(goal))goal=goal[0].toUpperCase()+goal.slice(1);
  return{title:title.slice(0,300),goal:goal.slice(0,600),context:context.slice(0,40),done:done.slice(0,40),steps:tidyList(got.steps,300)};
}
function tidyNote(p){
  const L=['Goal: '+p.goal];
  if(p.context.length){L.push('Context:');for(const x of p.context)L.push('- '+x);}
  L.push('Done when:');for(const x of p.done)L.push('- '+x);
  return L.join('\n');
}
/* The person already wrote the card in the standard shape. */
function tidyShaped(c){return/^Goal:\s*\S/m.test(c.note)&&/^Done when:/m.test(c.note)&&c.steps.length>0;}

/* ---------- no fact lost ----------
   Facts a rewrite must carry over, read the same way from the old text and the new one: links, mail addresses,
   codes such as FN-2231, numbers, words in capitals such as NCR, and names. A number keeps its value whatever its
   commas, its leading zeros or the unit written against it. */
const FACT_STOP=new Set(('i ok fyi asap eod eow tbd tba pls etc am pm na the and for with from this that then also but not all any new now '+
  'monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun '+
  'january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec '+
  'today tomorrow yesterday please thanks need needs todo done goal context steps note notes').split(' '));
function factsOf(text,restOut){
  const out=new Map(),put=(k,shown)=>{if(k&&!out.has(k)&&out.size<60)out.set(k,shown);};
  let t=' '+String(text||'').replace(/[‘’]/g,"'")+' ';
  t=t.replace(/https?:\/\/[^\s<>"')\]]+/gi,m=>{const u=m.replace(/[.,;:!?]+$/,'');put('u:'+u.toLowerCase().replace(/\/+$/,''),u);return' ';});
  t=t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,m=>{put('e:'+m.toLowerCase(),m);return' ';});
  /* 3rd, 5mm, 30min and 10k are numbers with something written against them */
  t=t.replace(/(^|[^A-Za-z0-9.-])(\d[\d,]*(?:\.\d+)?)(?:st|nd|rd|th|[a-zA-Z%]{1,5})(?![A-Za-z0-9-])/g,(m,pre,num)=>{put('n:'+num.replace(/,/g,'').replace(/^0+(?=\d)/,''),m.slice(pre.length));return pre+' ';});
  t=t.replace(/(?<![A-Za-z0-9])(?=[A-Za-z0-9\/_-]*[A-Za-z])(?=[A-Za-z0-9\/_-]*\d)[A-Za-z0-9]+(?:[-\/_][A-Za-z0-9]+)*(?![A-Za-z0-9])/g,m=>{put('c:'+m.toLowerCase(),m);return' ';});
  t=t.replace(/\d[\d,]*(?:\.\d+)?/g,m=>{put('n:'+m.replace(/,(?=\d)/g,'').replace(/,$/,'').replace(/^0+(?=\d)/,''),m.replace(/,$/,''));return' ';});
  /* what is left holds only words, for the name check */
  if(restOut)restOut.text=t;
  return out;
}
/* Words in capitals and names: checked as whole words, whatever their case in the new text. A name is a word with
   a capital letter that does not start a sentence. Someone who writes fast starts most sentences in lower case, and
   then a capital at the start of a sentence marks a name too. */
function wordFacts(text){
  const out=new Map(),lines=String(text||'').split('\n'),WORD=/[A-Za-z][A-Za-z'&-]*/g;
  const startAt=(line,i)=>{const before=line.slice(0,i);return/^\s*[-*\u2022\d.)\s]*$/.test(before)||/[.!?:;]\s*$/.test(before);};
  let starts=0,capStarts=0;
  for(const line of lines){let m;WORD.lastIndex=0;while((m=WORD.exec(line)))if(startAt(line,m.index)){starts++;if(/^[A-Z]/.test(m[0]))capStarts++;}}
  const loose=starts>=2&&capStarts<starts/2;
  for(const line of lines){
    const words=line.match(WORD)||[];if(!words.length)continue;
    const shout=words.filter(w=>w.length>1&&w===w.toUpperCase()).length;
    /* A line written In Title Case says nothing about which of its words are names. */
    let inside=0,insideCap=0,m;WORD.lastIndex=0;
    while((m=WORD.exec(line)))if(!startAt(line,m.index)&&m[0].length>2&&m[0]!==m[0].toUpperCase()){inside++;if(/^[A-Z]/.test(m[0]))insideCap++;}
    const titled=inside>=3&&insideCap>inside/2;
    WORD.lastIndex=0;
    while((m=WORD.exec(line))){
      const w=m[0].replace(/'s$/i,'').replace(/-+$/,''),lo=w.toLowerCase(),start=startAt(line,m.index);
      if(FACT_STOP.has(lo)||out.size>=30)continue;
      if(/^[A-Z][A-Z&]{1,7}$/.test(w)){if(shout<=words.length/2)out.set(lo,w);continue;}
      if((!start||loose)&&!titled&&/^[A-Z][a-z]{2,}/.test(w))out.set(lo,w);
    }
  }
  return out;
}
function factsLost(was,now){
  const rest={text:''},a=factsOf(was,rest),b=factsOf(now),lost=[];
  for(const [k,shown] of a)if(!b.has(k))lost.push(shown);
  const lo=' '+String(now).toLowerCase().replace(/[^a-z0-9&'-]+/g,' ')+' ';
  for(const [k,shown] of wordFacts(rest.text))if(!lo.includes(' '+k+' ')&&!lo.includes(' '+k+"'s ")&&!lo.includes(' '+k+'s '))lost.push(shown);
  return lost;
}

/* Words that turn a sentence around or fence it in. Returned: those the person wrote that the new text has none of,
   when the new text also has fewer such words in all. "do not ship" rewritten as "hold the shipment" is flagged too:
   the board cannot tell that apart from a dropped "not", so a person looks. */
const NEG_RE=/\b(?:not|no|never|none|nor|neither|without|except|unless|only|cannot|can't|don't|doesn't|didn't|won't|wouldn't|isn't|aren't|wasn't|mustn't|shouldn't)\b/gi;
function negLost(was,now){
  const norm=t=>String(t||'').replace(/[\u2018\u2019]/g,"'").toLowerCase(),a=norm(was).match(NEG_RE)||[],b=norm(now).match(NEG_RE)||[];
  if(!a.length||b.length>=a.length)return[];
  const kind=w=>/n't$|^not$|^cannot$/.test(w)?'not':w,have=new Set(b.map(kind)),out=[];
  for(const w of a){const k=kind(w);if(!have.has(k)&&!out.includes(k))out.push(k);}
  return out.slice(0,3);
}
/* ---------- the standard ----------
   T rules for the title, D for the description, S for the steps, K for what must be kept. */
function tidyCheck(cur,p){
  const f=[],add=(id,msg)=>f.push({id,msg}),wc=t=>t.split(/\s+/).filter(Boolean).length;
  if(!p.title)add('T1','Tidy needs a "title": a verb first, then what the work is about.');
  else{
    if(p.title.length>TIDY.titleChars)add('T2','The title has '+p.title.length+' characters. Write '+TIDY.titleChars+' at most.');
    const let_=p.title.replace(/[^A-Za-z]/g,'');
    if(let_.length>=8&&let_.replace(/[^A-Z]/g,'').length/let_.length>.7)add('T3','The title is in capitals. Write your own title as a sentence, with a capital letter only at the start and on names.');
  }
  if(!p.goal)add('D1','Tidy needs a "goal": what the card must achieve, in one sentence.');
  else if(wc(p.goal)>TIDY.goalWords)add('D1','The goal has '+wc(p.goal)+' words. Write one sentence of '+TIDY.goalWords+' words at most.');
  if(!p.done.length)add('D2','Tidy needs "doneWhen": at least one check that shows the work is done.');
  if(p.context.length>TIDY.listMax)add('D3','Context has '+p.context.length+' lines. Write '+TIDY.listMax+' at most, one fact on each.');
  if(p.done.length>TIDY.listMax)add('D3','"doneWhen" has '+p.done.length+' checks. Write '+TIDY.listMax+' at most.');
  const note=p.goal?tidyNote(p):'';
  if(note.length>TIDY.noteChars)add('D4','The description is '+note.length+' characters long. Write '+TIDY.noteChars+' at most.');
  if(!p.steps.length)add('S1','Tidy needs "steps": the work as short steps, a verb first in each.');
  else{
    if(p.steps.length>TIDY.stepsMax)add('S1','You sent '+p.steps.length+' steps. Lay the work out in '+TIDY.stepsMax+' at most.');
    const long=p.steps.filter(t=>t.length>TIDY.stepChars);
    if(long.length)add('S2',(long.length===1?'One step is':long.length+' steps are')+' longer than '+TIDY.stepChars+' characters. Write one action in each step. The first is "'+clipW(long[0],50)+'".');
  }
  if(!f.length||f.every(x=>x.id==='T2'||x.id==='D1')){
    const was=[cur.title,cur.note,...cur.steps.map(s=>s.t)].join('\n'),now=[p.title,note,...p.steps].join('\n'),lost=factsLost(was,now);
    if(lost.length)add('K1','Your tidy lost '+(lost.length===1?'this':'these')+' from the person\'s words: '+lost.slice(0,8).map(x=>'"'+clipW(x,60)+'"').join(', ')+(lost.length>8?' and '+(lost.length-8)+' more':'')+'. Put '+(lost.length===1?'it':'each one')+' back exactly as written.');
  }
  return f;
}
/* The steps as the card will hold them. A step the card already has ticked stays, in its place when the tidy names
   it and at the front when it does not. */
function tidySteps(cur,texts){
  /* Steps the crew voted on, or with a step given to someone, are not one helper's to lay out again. A tidy then
     rewrites the title and the description and leaves the steps as they are. */
  if(cur.steps.length&&(cur.steps.some(s=>s.w)||(cur.crew&&cur.crew.at)))return cur.steps.map(s=>({...s}));
  const by=new Map(cur.steps.map(s=>[s.t.trim().toLowerCase(),s])),out=texts.map(t=>{const o=by.get(t.toLowerCase());return o&&o.d?{...o}:{t,d:false};});
  const have=new Set(out.map(s=>s.t.toLowerCase())),kept=cur.steps.filter(s=>s.d&&!have.has(s.t.trim().toLowerCase())).map(s=>({...s}));
  return[...kept,...out].slice(0,40);
}
/* May a helper be asked to tidy this card? Only before its work begins, and only once. */
function tidyWanted(c){
  if(CFG.tidy==='off'||c.status==='done'||c.owner==='you')return false;
  if(c.tidy&&c.tidy.st!=='try')return false;
  if(c.agent.some(x=>x.shape==='brief')||c.steps.some(s=>s.d))return false;
  if(S.held.some(x=>x.k==='tidy'&&x.id===c.id))return false;
  return!tidyShaped(c);
}
const TIDY_SAY='Before any work, put this card into the standard shape with the "tidy" template: a title with a verb first, the goal in one sentence, the facts under "context", the checks under "doneWhen", and the steps. Keep every number, name, date, link and code the person wrote.';
function tidySay(){return TIDY_SAY+(styleBrief()?' Lay out the steps the way "forHelpers.stepStyle" shows.':'');}
function tidyTemplate(c){
  return{from:ME,cards:[{id:c.id,base:c.updatedAt,tidy:{title:'A VERB FIRST, THEN WHAT, 80 CHARACTERS AT MOST',goal:'WHAT THE CARD MUST ACHIEVE, IN ONE SENTENCE',
    context:['A FACT FROM THE PERSON\'S WORDS, WITH ITS NUMBERS AND NAMES'],doneWhen:['A CHECK THAT SHOWS THE WORK IS DONE'],steps:['THE FIRST STEP, A VERB FIRST','THE NEXT STEP']}}]};
}
/* One "tidy" on one card entry of a helper's file. Works out what would happen and changes nothing. */
function tidyPlan(plan,cur,v,o){
  const say=t=>o.warn(cur.title,t),same=(a,b)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase();
  if(CFG.tidy==='off'){say('The person turned tidy off on this board. Leave the title and the description as they are.');return;}
  if(cur.status==='done'){say('The card is done, so it was not tidied.');return;}
  const st=cur.tidy?cur.tidy.st:'';
  if(st==='done'){say('This card is already tidied. Send "tidy" once only.');return;}
  if(st==='kept'){say('The person put their own words back on this card. Do not tidy it again.');return;}
  if(st==='skip'){say('The board no longer asks for a tidy on this card. Carry on with "forHelpers.do".');return;}
  if(cur.who&&!same(o.by,cur.who)&&!same(o.from,cur.who)){say('Only '+cur.who+' can tidy this card.');return;}
  if(S.held.some(x=>x.k==='tidy'&&x.id===cur.id)){say('Your tidy for this card is waiting for the person. Do not send it again.');return;}
  const p=tidyIn(v,o.fixed);
  /* Steps the crew voted on stay as they are (see tidySteps), so the tidy is judged with them and not with its own. */
  if(p&&cur.steps.length&&(cur.steps.some(x=>x.w)||(cur.crew&&cur.crew.at))){p.steps=cur.steps.map(x=>x.t);say('This card\'s steps were set by the crew or hold a step for the person, so they stay as they are. Your title and description were read.');}
  if(!p){say('T1: "tidy" must hold "title", "goal", "context", "doneWhen" and "steps". Copy the tidy template.');plan.tidies.push({id:cur.id,title:cur.title,by:o.by,bad:true});return;}
  const fails=tidyCheck(cur,p);
  if(fails.length){for(const x of fails)say(x.id+': '+x.msg);plan.tidies.push({id:cur.id,title:cur.title,by:o.by,bad:true});return;}
  for(const t of styleHints(p.steps))say(t);
  const stale=typeof o.base==='string'&&(cur.updatedAt||'')>o.base&&!(cur.ext&&cur.ext.at===cur.updatedAt&&same(cur.ext.by,o.from||o.by));
  /* The fact check cannot read meaning. A "not", a "never" or an "only" the person wrote and the tidy lacks is the
     one change of meaning it can see, so the person looks at that tidy before it lands. */
  const neg=negLost([cur.title,cur.note,...cur.steps.map(s=>s.t)].join('\n'),[p.title,tidyNote(p),...p.steps].join('\n'));
  const why=o.gate||(stale?'You changed this card after '+o.by+' read it. You choose.'
    :neg.length?'Your words say '+neg.map(x=>'"'+x+'"').join(' and ')+'. The tidy does not. Check that it still means the same. You choose.'
    :CFG.tidy==='ask'?o.by+' put this card into the standard shape. You choose.':'');
  plan.tidies.push({id:cur.id,title:cur.title,by:o.by,to:{title:p.title,note:tidyNote(p),steps:p.steps},inAt:o.inAt||'',...(why?{hold:true,why}:{})});
}
/* The tidy lands. The card takes the new words, and the record takes the person's. */
function applyTidy(t,live){
  const cur=S.cards.get(t.id);if(!cur||!t.to||cur.status==='done')return false;
  if(cur.tidy&&(cur.tidy.st==='done'||cur.tidy.st==='kept'))return false;
  const at=new Date().toISOString(),steps=tidySteps(cur,t.to.steps);
  const rec={st:'done',by:t.by,at,title:cur.title,note:cur.note,steps:cur.steps.map(s=>({...s})),sent:t.to.steps.slice()};
  S.cards.set(t.id,norm(t.id,{...cur,title:t.to.title,note:t.to.note,steps,tidy:rec,updatedAt:at,ext:{at,in:t.inAt||at,by:t.by}}));
  if(live)logAct('tidy',S.cards.get(t.id),'',t.by,at);
  return true;
}
/* A tidy that missed the standard. After TIDY.tries of them the board stops asking, so a weak model cannot loop. */
function tidyMiss(id,by){
  const cur=S.cards.get(id);if(!cur||(cur.tidy&&cur.tidy.st!=='try'))return;
  const n=(cur.tidy&&cur.tidy.tries||0)+1;
  S.cards.set(id,{...cur,tidy:normTidy({st:n>=TIDY.tries?'skip':'try',by,at:new Date().toISOString(),tries:n})});
}
/* The person said no to a tidy in Review. The tidy version stays in the record, so they can still take it later. */
function tidyDecline(t){
  const cur=S.cards.get(t.id);if(!cur||!t.to||(cur.tidy&&(cur.tidy.st==='done'||cur.tidy.st==='kept')))return;
  const at=new Date().toISOString();
  S.cards.set(t.id,{...cur,tidy:normTidy({st:'kept',by:t.by,at,end:at,title:t.to.title,note:t.to.note,steps:t.to.steps.map(x=>({t:x,d:false})),sent:t.to.steps})});
}
/* One click swaps the two versions: the person's words back, or the tidy version again. Steps are swapped only
   while none is ticked, so no finished work is lost. */
function tidySwap(id){
  const cur=S.cards.get(id),r=cur&&cur.tidy;if(!r||(r.st!=='done'&&r.st!=='kept'))return;
  if(ed&&ed.id===id)flushText();
  const c=S.cards.get(id),keepSteps=c.steps.some(s=>s.d),back=r.st==='done';
  const rec={...r,st:back?'kept':'done',title:c.title,note:c.note,steps:keepSteps?r.steps:c.steps.map(s=>({...s})),...(back?{end:new Date().toISOString()}:{})};
  const patch={title:r.title||c.title,note:r.note,tidy:rec};if(!keepSteps)patch.steps=r.steps.map(s=>({...s}));
  save(id,patch);
  sfx.tap();
  toast(back?'Your own words are back'+(keepSteps?'. The steps stay, because work on them has started.':'.'):'The tidy version is on the card again.');
}
/* In the card editor: who tidied the card, the other version, and the button that swaps them. */
function paintTidy(){
  const box=$('#tidy-sec');if(!box||!ed)return;box.textContent='';
  const t=ed.draft.tidy;
  if(!t||t.st==='try'){box.hidden=true;return;}
  box.hidden=false;const who=t.by||'A helper';
  if(t.st==='skip'){box.append(h('p',{class:'hint',id:'tidy-skip',text:who+' could not put this card into the standard shape in '+TIDY.tries+' tries. Your words are as you wrote them.'}));return;}
  const done=t.st==='done',d=t.at&&!isNaN(new Date(t.at))?' on '+fmtDate(new Date(t.at)):'';
  box.append(
    h('div',{class:'tidy-h'},h('span',{class:'tidy-i',html:svg(I.spark,14)}),h('span',{id:'tidy-say',text:done?who+' tidied this card'+d+'. Your own words are kept.':'Your own words are on this card. '+who+'’s tidy version is kept.'})),
    h('details',{class:'tidy-d',id:'tidy-other'},h('summary',{text:done?'See my words':'See the tidy version'}),
      h('div',{class:'tidy-o'},h('b',{text:t.title||'Untitled'}),t.note?h('p',{text:t.note}):h('p',{class:'hint',text:'No description.'}),
        t.steps.length?h('ol',null,t.steps.map(s=>h('li',{text:s.t}))):null)),
    h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'tidy-swap',onclick:()=>tidySwap(ed.id)},done?'Put my words back':'Use the tidy version')));
}

/* ---------- how the person lays out steps ----------
   A model has no memory from one card to the next. The board is the memory. It keeps the step layouts the person
   wrote, and every change the person made to a layout a helper wrote: a step reworded, removed, added or moved.
   Helpers get both with every card they tidy, so each layout starts from what the person did last time.
   own: layouts, newest last. src own: the person wrote it. fixed: a helper wrote it and the person changed it.
   kept: a helper wrote it and the person finished the card without changing it.
   fix: the changes, as lessons. n and fixed: tidied cards that reached Done, and how many the person had changed. */
const STYLE={own:[],fix:[],n:0,fixed:0,ids:{},seeded:false};
function loadStyle(){
  const r=store.read(KEY.style),o=r&&typeof r==='object'?r:{},s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u001f]+/g,' ').slice(0,m).trim():'',n=v=>Number.isFinite(+v)?Math.max(0,Math.floor(+v)):0;
  STYLE.own=(Array.isArray(o.own)?o.own:[]).map(x=>x&&typeof x==='object'?{id:okId(x.id),title:s(x.title,120),type:s(x.type,12),area:s(x.area,24),
    steps:(Array.isArray(x.steps)?x.steps:[]).map(t=>s(t,TIDY.stepChars)).filter(Boolean).slice(0,TIDY.stepsMax),at:s(x.at,40),src:x.src==='fixed'||x.src==='kept'?x.src:'own'}:null).filter(x=>x&&x.id&&x.steps.length>=2).slice(-40);
  STYLE.fix=(Array.isArray(o.fix)?o.fix:[]).map(x=>x&&typeof x==='object'&&/^(cut|add|word|move)$/.test(x.k)?{k:x.k,a:s(x.a,TIDY.stepChars),b:s(x.b,TIDY.stepChars),pos:x.pos==='first'||x.pos==='last'?x.pos:'',title:s(x.title,120),at:s(x.at,40)}:null).filter(x=>x&&(x.a||x.b)).slice(-40);
  STYLE.n=n(o.n);STYLE.fixed=Math.min(STYLE.n,n(o.fixed));STYLE.seeded=!!o.seeded;STYLE.ids={};
  if(o.ids&&typeof o.ids==='object')for(const [k,v] of Object.entries(o.ids).slice(-300))if(okId(k)&&(v===1||v===2))STYLE.ids[k]=v;
}
function saveStyle(){store.write(KEY.style,{v:1,own:STYLE.own,fix:STYLE.fix,n:STYLE.n,fixed:STYLE.fixed,ids:STYLE.ids,seeded:STYLE.seeded});syncDirty();if(pn&&pn.kind==='set')paintStyle();}
function styleSample(c,src){
  const steps=c.steps.map(s=>s.t.slice(0,TIDY.stepChars)).slice(0,TIDY.stepsMax);
  STYLE.own=STYLE.own.filter(x=>x.id!==c.id);
  if(steps.length>=2)STYLE.own.push({id:c.id,title:c.title.slice(0,120),type:c.type,area:c.area,steps,at:new Date().toISOString(),src});
  STYLE.own=STYLE.own.slice(-40);
}
/* The first time: learn from the cards the person already wrote. */
function styleSeed(){
  if(STYLE.seeded||store.ro)return;
  const own=[...S.cards.values()].filter(c=>c.by==='you'&&!c.tidy&&!c.sample&&!isSample(c)&&c.steps.length>=2&&!c.steps.some(s=>s.by)).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||'')).slice(-30);
  for(const c of own)if(!STYLE.own.some(x=>x.id===c.id))STYLE.own.push({id:c.id,title:c.title.slice(0,120),type:c.type,area:c.area,steps:c.steps.map(s=>s.t.slice(0,TIDY.stepChars)).slice(0,TIDY.stepsMax),at:c.createdAt||new Date().toISOString(),src:'own'});
  STYLE.own=STYLE.own.slice(-40);STYLE.seeded=true;store.write(KEY.style,{v:1,own:STYLE.own,fix:STYLE.fix,n:STYLE.n,fixed:STYLE.fixed,ids:STYLE.ids,seeded:true});
}
/* What changed between two layouts: the one a helper wrote and the one the person left. */
function styleDiff(a,b){
  const key=t=>t.trim().toLowerCase(),wset=t=>new Set(key(t).split(/[^a-z0-9]+/).filter(w=>w.length>2));
  const sim=(x,y)=>{const A=wset(x),B=wset(y);if(!A.size||!B.size)return 0;let n=0;for(const w of A)if(B.has(w))n++;return n/Math.max(A.size,B.size);};
  const out=[],ai=a.map(()=>-1),bi=b.map(()=>-1);
  a.forEach((x,i)=>{const j=b.findIndex((y,k)=>bi[k]<0&&key(y)===key(x));if(j>=0){ai[i]=j;bi[j]=i;}});
  a.forEach((x,i)=>{if(ai[i]>=0)return;let best=-1,bs=.34;b.forEach((y,k)=>{if(bi[k]>=0)return;const s=sim(x,y);if(s>bs){bs=s;best=k;}});
    if(best>=0){ai[i]=best;bi[best]=i;out.push({k:'word',a:x,b:b[best]});}});
  a.forEach((x,i)=>{if(ai[i]<0)out.push({k:'cut',a:x,b:''});});
  b.forEach((y,k)=>{if(bi[k]<0)out.push({k:'add',a:'',b:y,pos:k===0?'first':k===b.length-1?'last':'',...(k>0&&k<b.length-1?{a:b[k-1]}:{})});});
  /* Moved: the steps both layouts have, outside the longest run that kept its order. */
  const seq=a.map((x,i)=>ai[i]).filter(j=>j>=0),n=seq.length,len=new Array(n).fill(1),prev=new Array(n).fill(-1);let end=-1,mx=0;
  for(let i=0;i<n;i++){for(let j=0;j<i;j++)if(seq[j]<seq[i]&&len[j]+1>len[i]){len[i]=len[j]+1;prev[i]=j;}if(len[i]>mx){mx=len[i];end=i;}}
  const stay=new Set();for(let i=end;i>=0;i=prev[i])stay.add(seq[i]);
  for(const j of seq)if(!stay.has(j))out.push({k:'move',a:b[j],b:j<b.length-1?b[j+1]:'',pos:j===0?'first':j===b.length-1?'last':''});
  return out.slice(0,8);
}
function lessonSay(l,you){
  const p=you?'You':'The person',q=t=>'"'+clipW(t,90)+'"';
  if(l.k==='cut')return p+' removed the step '+q(l.a)+'.';
  if(l.k==='word')return p+' changed '+q(l.a)+' to '+q(l.b)+'.';
  if(l.k==='add')return p+' added the step '+q(l.b)+(l.pos==='first'?' at the start.':l.pos==='last'?' at the end.':l.a?' after '+q(l.a)+'.':'.');
  return p+' moved '+q(l.a)+(l.pos==='first'?' to the start.':l.pos==='last'||!l.b?' to the end.':' before '+q(l.b)+'.');
}
/* The person closed the editor after changing the steps of a card. was: the step texts when it opened. */
function styleEdit(id,was){
  const c=S.cards.get(id);if(!c||store.ro)return;
  const now=c.steps.map(s=>s.t);let before=[];try{before=JSON.parse(was)||[];}catch(e){}
  if(JSON.stringify(now)===JSON.stringify(before))return;
  if(c.tidy&&c.tidy.st==='done'&&c.tidy.sent.length){
    const at=new Date().toISOString();
    for(const l of styleDiff(before,now))STYLE.fix.push({...l,pos:l.pos||'',title:c.title.slice(0,120),at});
    STYLE.fix=STYLE.fix.slice(-40);if(STYLE.ids[id]!==2)STYLE.ids[id]=1;
    styleSample(c,'fixed');
  }else if(!c.steps.some(s=>s.by))styleSample(c,'own');
  saveStyle();
}
/* A tidied card reached Done: was the helper's layout kept as it was written? */
function styleDone(c){
  if(!c.tidy||c.tidy.st!=='done'||!c.tidy.sent.length||STYLE.ids[c.id]===2||store.ro)return;
  STYLE.n++;if(STYLE.ids[c.id]===1)STYLE.fixed++;else if(!STYLE.own.some(x=>x.id===c.id))styleSample(c,'kept');
  STYLE.ids[c.id]=2;
  const ks=Object.keys(STYLE.ids);if(ks.length>300)for(const k of ks.slice(0,ks.length-300))delete STYLE.ids[k];
  saveStyle();
}
function styleNums(){
  const L=STYLE.own.filter(x=>x.src!=='kept');if(L.length<3)return null;
  const counts=L.map(x=>x.steps.length).sort((a,b)=>a-b),q=p=>counts[Math.round(p*(counts.length-1))];
  const all=L.flatMap(x=>x.steps),w=all.map(t=>t.split(/\s+/).filter(Boolean).length).sort((a,b)=>a-b);
  const first=t=>((/^[A-Za-z][A-Za-z'-]*/.exec(t.trim())||[''])[0]).toLowerCase();
  const tally=arr=>{const m=new Map();for(const x of arr)if(x)m.set(x,(m.get(x)||0)+1);return[...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));};
  const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
  return{cards:L.length,lo:q(.15),hi:q(.85),words:w[Math.floor(w.length/2)],
    starts:tally(all.map(first)).filter(x=>x[1]>=2).slice(0,6).map(x=>cap(x[0])),
    opens:tally(L.map(x=>first(x.steps[0]))).filter(x=>x[1]>=2&&x[1]>=L.length*.25).slice(0,1).map(x=>cap(x[0])),
    closes:tally(L.map(x=>first(x.steps[x.steps.length-1]))).filter(x=>x[1]>=2&&x[1]>=L.length*.25).slice(0,1).map(x=>cap(x[0])),
    period:all.filter(t=>/\.$/.test(t)).length>all.length/2};
}
function styleLines(n,you){
  const p=you?'You write':'The person writes',th=you?'Your':'Their',L=[];
  L.push(p+' '+(n.lo===n.hi?'about '+n.lo:n.lo+' to '+n.hi)+' steps on a card, about '+n.words+(n.words===1?' word':' words')+' each.');
  if(n.starts.length)L.push(th+' steps often start with: '+n.starts.join(', ')+'.');
  if(n.opens.length||n.closes.length)L.push([n.opens.length?th+' first step often starts with "'+n.opens[0]+'".':'',n.closes.length?th+' last step often starts with "'+n.closes[0]+'".':''].filter(Boolean).join(' '));
  L.push(n.period?(you?'You end':'They end')+' a step with a period.':(you?'You write':'They write')+' a step with no period at the end.');
  return L;
}
/* Advice in a helper's result when its layout is far from the person's. The tidy still lands. */
function styleHints(steps){
  const n=CFG.styleShare?styleNums():null,out=[];if(!n||n.cards<5)return out;
  if(steps.length>n.hi+2||steps.length<n.lo-1)out.push('S4: The person lays out '+(n.lo===n.hi?'about '+n.lo:n.lo+' to '+n.hi)+' steps on a card. You sent '+steps.length+'. Match "forHelpers.stepStyle" next time.');
  const w=steps.map(t=>t.split(/\s+/).filter(Boolean).length).sort((a,b)=>a-b),m=w[Math.floor(w.length/2)];
  if(m>n.words*2+2)out.push('S5: The person\'s steps are about '+n.words+' words. Yours are about '+m+'. Write shorter steps next time.');
  return out;
}
/* The top of board.json: how the person lays out steps. */
function styleBrief(){
  if(CFG.tidy==='off'||!CFG.styleShare)return null;
  const n=styleNums(),own=STYLE.own.filter(x=>x.src!=='kept');
  if(!n&&!STYLE.fix.length)return null;
  return{why:'How the person lays out steps, learned from their own cards and from what they changed in layouts helpers wrote. Lay out steps the same way when you tidy a card.',
    learnedFrom:{cards:own.length,changes:STYLE.fix.length},
    ...(n?{say:styleLines(n,false),steps:{from:n.lo,to:n.hi,wordsEach:n.words},startsWith:n.starts}:{}),
    ...(STYLE.fix.length?{lessons:STYLE.fix.slice(-8).reverse().map(l=>lessonSay(l,false))}:{}),
    examples:own.slice(-3).reverse().map(x=>({title:x.title,steps:x.steps}))};
}
/* The layouts closest to one card: same type, same area, shared words in the title. */
function styleFor(c){
  if(!CFG.styleShare)return[];
  const words=t=>new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>3)),W=words(c.title+' '+c.note);
  return STYLE.own.filter(x=>x.id!==c.id).map((x,i)=>{let s=(x.type===c.type?2:0)+(x.area===c.area?1:0)+(x.src==='fixed'?1:0)+(x.src==='kept'?-1:0);for(const w of words(x.title))if(W.has(w))s+=2;return{x,s,i};})
    .sort((a,b)=>b.s-a.s||b.i-a.i).slice(0,3).map(o=>({title:o.x.title,steps:o.x.steps}));
}
/* Settings: what the board has learned, in the person's words, and the switches. */
function paintStyle(){
  const box=$('#set-style');if(!box)return;box.textContent='';
  const n=styleNums(),own=STYLE.own.filter(x=>x.src!=='kept').length;
  box.append(h('p',{class:'hint',id:'style-from',text:own||STYLE.fix.length?'Learned from '+own+(own===1?' card':' cards')+' of yours and '+STYLE.fix.length+(STYLE.fix.length===1?' change':' changes')+' you made to a helper’s steps.':'Nothing learned yet. The board learns from the steps you write, and from what you change in the steps a helper lays out.'}));
  if(n)box.append(h('ul',{class:'style-l',id:'style-say'},styleLines(n,true).map(t=>h('li',{text:t}))));
  else if(own)box.append(h('p',{class:'hint',text:'A summary shows once three of your cards have two steps or more.'}));
  if(STYLE.n)box.append(h('p',{class:'hint',id:'style-fpy',text:'Layouts you kept as the helper wrote them: '+(STYLE.n-STYLE.fixed)+' of '+STYLE.n+'.'}));
  if(STYLE.fix.length)box.append(h('details',{class:'tidy-d',id:'style-fix'},h('summary',{text:'What you changed, newest first'}),h('ul',{class:'style-l'},STYLE.fix.slice(-10).reverse().map(l=>h('li',{text:lessonSay(l,true)})))));
}
function tidySettings(){
  const seg=h('div',{class:'own',id:'set-tidy'});
  [['on','Tidy it'],['ask','Ask me first'],['off','Leave my words']].forEach(([v,n])=>seg.append(h('button',{type:'button','aria-pressed':CFG.tidy===v?'true':'false',text:n,onclick:()=>{if(CFG.tidy===v)return;CFG.tidy=v;sfx.tap();saveCfg();syncDirty();paintSettings();}})));
  const share=h('div',{class:'own two',id:'style-share'});
  [[true,'Tell them'],[false,'Keep it here']].forEach(([v,n])=>share.append(h('button',{type:'button','aria-pressed':CFG.styleShare===v?'true':'false',text:n,onclick:()=>{if(CFG.styleShare===v)return;CFG.styleShare=v;sfx.tap();saveCfg();syncDirty();paintSettings();}})));
  const forget=h('button',{class:'btn plain',type:'button',id:'style-forget',onclick:()=>{if(forget.dataset.armed!=='1'){forget.dataset.armed='1';sfx.tap();toast('This forgets every layout and change the board learned from. Tap again to forget.');setTimeout(()=>{delete forget.dataset.armed;},3600);return;}
    STYLE.own=[];STYLE.fix=[];STYLE.n=0;STYLE.fixed=0;STYLE.ids={};STYLE.seeded=true;sfx.unstep();saveStyle();paintSettings();toast('Forgotten. The board learns again from your next cards.');}},'Forget what was learned');
  const sec=h('div',{class:'sec',id:'set-tidy-sec'},h('h4',{text:'Tidy and steps'}),
    fld('When a helper takes a card',seg,CFG.tidy==='on'?'Before it starts, the helper rewrites the title and the description in one standard shape and lays out the steps. The board checks that no number, name, date, link or code was lost, then takes it. Your own words stay on the card, and one click puts them back.'
      :CFG.tidy==='ask'?'The helper sends its tidy and it waits in Review. Nothing on the card changes until you take it.':'Helpers leave your title and description as you wrote them and start from your own steps.'),
    h('div',{class:'fld'},h('span',{class:'lab',text:'How you lay out steps'}),h('div',{id:'set-style'}),h('div',{class:'acts'},forget)),
    fld('What helpers are told about your steps',share,CFG.styleShare?'With each card they tidy, helpers get the summary above, your closest cards as examples, and what you changed in earlier layouts. It goes into board.json in your linked folder and nowhere else.'
      :'Helpers lay out steps without it. The board still learns, and nothing about your steps is written to board.json.'));
  return sec;
}
