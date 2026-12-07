
/* ---------- card sheet ---------- */
const sheet=$('#sheet'),scrim=$('#scrim'),shead=$('#sheet-head'),sbody=$('#sheet-body');
const panel=$('#panel'),phead=$('#panel-head'),pbody=$('#panel-body');
let ed=null,pn=null,openedAt=0,textTimer=0;
function grow(t){t.style.height='auto';t.style.height=t.scrollHeight+'px';}
function openSheet(id,defaults){
  if(pn)closePanel(true);
  const c=id?S.cards.get(id):null;if(id&&!c)return;if(!c&&!S.canWrite)return;
  let draft;
  if(c)draft={...c,steps:c.steps.map(s=>({...s}))};
  else{draft=norm('',{status:'inbox',area:S.filter.kind==='area'?S.filter.area:AREAS[0].key,type:'action',owner:CFG.newOwner==='ai'?'ai':'you',...(defaults||{})});draft.title='';}
  ed={id:c?id:null,isNew:!c,draft,steps0:JSON.stringify(draft.steps.map(s=>s.t)),touched:false};openedAt=performance.now();
  paintSheet();if(c&&filesNew(c)){markSeen(c);render();}
  scrim.classList.add('open');sheet.classList.add('open');sheet.setAttribute('aria-hidden','false');sfx.sheet(true);
  requestAnimationFrame(()=>{sbody.scrollTop=0;sbody.querySelectorAll('textarea').forEach(grow);});
  if(ed.isNew)setTimeout(()=>{const t=$('#f-title');if(t&&ed)t.focus();},380);
}
function closeSheet(silent){
  if(!ed)return;if(!silent)flushText();clearTimeout(textTimer);
  /* The person changed the steps of this card: that is how they lay work out, and the board learns from it. */
  if(!ed.isNew&&ed.touched)styleEdit(ed.id,ed.steps0);
  if(attDirty){attDirty=0;saveTime();}
  ed=null;
  if(document.activeElement&&sheet.contains(document.activeElement))document.activeElement.blur();
  scrim.classList.remove('open');sheet.classList.remove('open');sheet.setAttribute('aria-hidden','true');sfx.sheet(false);
}
function commit(patch){if(!ed)return;Object.assign(ed.draft,patch);if(!ed.isNew)save(ed.id,patch);}
/* A link typed without Enter is taken when the person acts: create, close, hand over. Never from the typing timer
   or a blur, where the new chip would move the buttons under the pointer and cut a link that is half typed. */
function flushText(textOnly){
  if(!ed)return;if(textOnly!==true){const lk=$('#f-url');if(lk&&lk._flush)lk._flush();}
  const t=$('#f-title'),n=$('#f-note');if(!t||!n)return;
  const title=t.value.trim().slice(0,300),note=n.value.trim().slice(0,4000);
  if(ed.isNew){ed.draft.title=title;ed.draft.note=note;return;}
  const patch={};if(title&&title!==ed.draft.title)patch.title=title;if(note!==ed.draft.note)patch.note=note;
  if(Object.keys(patch).length)commit(patch);
}
function paintHead(){
  const d=ed.draft,a=AR[d.area],ac=areaCol(a);sheet.style.setProperty('--a',ac[0]);sheet.style.setProperty('--a2',ac[1]);
  shead.textContent='';
  shead.append(h('div',null,h('div',{class:'lbl'},h('i'),h('span',{class:'lbl-ico',html:svg(I[a.ico]||I.layers,14)}),a.name+(K.own?' / ':' \u00b7 ')+TY[d.type]),
    h('div',{class:'meta',text:ed.isNew?'New card':('Added by '+(d.by==='ai'?CFG.ai.label:'you')+(d.updatedAt&&!isNaN(new Date(d.updatedAt))?' · updated '+fmtDate(new Date(d.updatedAt)):'')
      +(d.ext&&d.ext.at&&!isNaN(new Date(d.ext.at))?' · '+(d.ext.by?'from '+d.ext.by:'imported')+' '+fmtDate(new Date(d.ext.at)):''))})),
    h('button',{class:'x',type:'button','aria-label':'Close',html:svg(I.x,K.iX),onclick:()=>closeSheet()}));
}
function paintMoves(){
  const box=$('#moves');if(!box)return;box.textContent='';const d=ed.draft;
  STATUSES.forEach(s=>{
    const b=h('button',{class:'mv',type:'button',style:'--c:'+s.c,'aria-pressed':d.status===s.key?'true':'false',onclick:()=>{
      if(!ed||d.status===s.key)return;
      if(ed.isNew){d.status=s.key;sfx.tap();paintMoves();return;}
      flushText();const card=S.cards.get(ed.id);if(!card)return;
      const r=b.getBoundingClientRect(),pt={x:r.left+r.width/2,y:r.top+r.height/2};
      d.status=s.key;paintMoves();moveStatus(card,s.key,pt);
      if(s.key==='done'){const mine=ed;setTimeout(()=>{if(ed===mine)closeSheet(true);},650);}
    }},h('span',{class:'mi',html:svg(s.ico,K.iMv)}),s.name);
    box.append(b);
  });
}
function paintSteps(){
  const ul=$('#steps');if(!ul)return;ul.textContent='';const d=ed.draft;
  d.steps.forEach((s,i)=>{
    const tick=h('button',{class:'tick',type:'button',role:'checkbox','aria-checked':s.d?'true':'false','aria-label':s.t,html:svg(I.check,K.iMv),onclick:()=>{
      const steps=d.steps.map(x=>({...x})),wasBy=steps[i].d?steps[i].by:'';steps[i].d=!steps[i].d;if(steps[i].d){steps[i].at=new Date().toISOString();delete steps[i].by;}else{delete steps[i].at;delete steps[i].by;delete steps[i].ck;}commit({steps});
      if(wasBy&&!ed.isNew)crewRework(wasBy);
      if(steps[i].d&&steps[i].w==='you'&&!ed.isNew){const cc=S.cards.get(ed.id);if(cc&&backOpen(cc)&&cc.back.from==='gate'){
        if(gateAt(cc)!==cc.steps.findIndex(x=>!x.d)){sfx.step(0);returnCard(ed.id,'',{gate:true});return;}
        /* The next step is theirs too: the card stays, and its ask moves on to that step. */
        save(ed.id,{back:{...cc.back,ask:'Your step: "'+clipW(cc.steps[gateAt(cc)].t,220)+'"'}});paintBack();}}
      if(steps[i].d&&!ed.isNew){const cc=S.cards.get(ed.id);if(cc)logAct('step',cc,steps[i].t,'');}
      const n=steps.filter(x=>x.d).length;
      if(steps[i].d){sfx.step(n-1);haptic(10);const r=tick.getBoundingClientRect();
        if(K.own)fx.sparks(r.left+14,r.top+14,4,'#1fa878');else if(SKIN==='arcade')fx.sparks(r.left+15,r.top+15,7,'#2ee6a6');else fx.ripple(r.left+14,r.top+14,'#0a84ff',.42);
        if(n===steps.length&&d.status!=='done'){const b=$('#moves').lastChild;if(b){b.classList.remove('nudge');void b.offsetWidth;b.classList.add('nudge');}toast('All steps ticked. Move it to Done to bank the XP.');}}
      else sfx.unstep();
      /* The ticked step joins the done steps. One opened again goes back to its place in the work. */
      if(orderOn(ed.draft)){const now=ed.draft.steps,was=now.map((x,k)=>k===i?{t:x.t,d:!x.d}:x),st=orderSteps(was,now);if(!sameOrder(st,now))commit({steps:st});}
      paintSteps();
    }});
    /* The grip moves a step: drag it with a mouse, a finger or a pen, or press the up and down arrow keys on it. */
    const grip=h('button',{class:'grip',type:'button','aria-label':'Move step '+(i+1)+' of '+d.steps.length+': '+s.t+'. Drag it, or press the up or down arrow key.',title:'Drag to reorder',html:svg(GRIP,14)});
    grip.addEventListener('keydown',e=>{const to=e.key==='ArrowUp'?i-1:e.key==='ArrowDown'?i+1:-1;if(to<0||to>=d.steps.length)return;e.preventDefault();moveStep(i,to);});
    /* A click on the words rewords the step in place. */
    const text=h('span',{class:'st-t',title:'Click to reword'},s.t,s.d&&s.by?h('small',{class:'by',text:' · '+s.by+stepTagText(d,s)}):null);
    /* Who the step is for. On a card a helper works, a press moves it on: the helper holding the card, you, then each helper the board knows. */
    const who=!s.d&&(s.w||d.owner!=='you')?h('button',{class:'st-w'+(s.w==='you'?' me':s.w?' set':''),type:'button','data-w':s.w||'',text:s.w==='you'?'You':s.w||'Helper',
      'aria-label':'Step '+(i+1)+' is for '+(s.w==='you'?'you':s.w||'the helper holding the card')+'. Press to change.',title:'Who does this step',onclick:()=>{
        const steps=d.steps.map(x=>({...x})),nx=whoCycle(d,steps[i].w||'');if(nx)steps[i].w=nx;else delete steps[i].w;commit({steps});sfx.tap();paintSteps();}}):null;
    const li=h('li',{class:'step'+(s.d?' done':'')+(s.dr?' dr':'')},grip,tick,text,who,
      h('button',{class:'rm',type:'button','aria-label':'Remove step: '+s.t,html:svg(I.x,15),onclick:()=>{const steps=d.steps.map(x=>({...x}));steps.splice(i,1);ed.touched=true;commit({steps});sfx.unstep();paintSteps();}}));
    text.addEventListener('click',()=>editStep(i,li,text));
    grip.addEventListener('pointerdown',e=>dragStep(e,i,li,grip));
    ul.append(li);
  });
  paintDraft();paintCrew();paintKit();
}
const GRIP='<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>';
function moveStep(i,to){
  if(!ed||i===to)return;const d=ed.draft,steps=d.steps.map(x=>({...x}));
  if(!steps[i]||to<0||to>=steps.length)return;
  const [s]=steps.splice(i,1);steps.splice(to,0,s);ed.touched=true;
  /* A step moved by hand: this card keeps the person's order from now on. */
  commit({steps,...(CFG.order==='auto'?{crew:normCrew({...(d.crew||{}),so:1})}:{})});learnOrder(steps);sfx.tap();haptic(8);paintSteps();
  const g=$('#steps').children[to];if(g&&g.firstChild)g.firstChild.focus();
}
function editStep(i,li,text){
  if(!ed||li.querySelector('.st-in'))return;const d=ed.draft,was=d.steps[i]?d.steps[i].t:'';
  const inp=h('input',{class:'f-in st-in',type:'text',maxlength:'300','aria-label':'Step '+(i+1)});inp.value=was;
  let over=false;
  const end=keep=>{if(over)return;over=true;const v=inp.value.replace(/\s+/g,' ').trim();
    if(keep&&v&&v!==was&&ed&&ed.draft.steps[i]&&ed.draft.steps[i].t===was){const steps=d.steps.map(x=>({...x}));steps[i].t=v.slice(0,300);ed.touched=true;commit({steps});sfx.tap();}
    if(ed)paintSteps();};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();end(true);}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false);}});
  inp.addEventListener('blur',()=>end(true));
  text.replaceWith(inp);inp.focus();inp.select();
}
function dragStep(e,i,li,grip){
  if(e.button!=null&&e.button!==0)return;
  const ul=li.parentNode,items=[...ul.children];if(items.length<2)return;
  e.preventDefault();
  const rects=items.map(x=>x.getBoundingClientRect()),r0=rects[i],gap=items.length>1?Math.max(0,rects[1].top-rects[0].bottom):5,y0=e.clientY,body=sbody;
  const s0=body.scrollTop;let to=i,moved=false;
  try{grip.setPointerCapture(e.pointerId);}catch(x){}
  li.classList.add('dragging');ul.classList.add('sorting');
  const place=ev=>{
    const dy=ev.clientY-y0+(body.scrollTop-s0);if(Math.abs(dy)>3)moved=true;
    li.style.transform='translateY('+dy+'px)';
    const mid=r0.top+r0.height/2+dy;let n=0;
    items.forEach((x,k)=>{if(k!==i&&mid>rects[k].top+rects[k].height/2)n++;});to=n;
    items.forEach((x,k)=>{if(k===i)return;const sh=k<i&&k>=to?r0.height+gap:k>i&&k<=to?-(r0.height+gap):0;x.style.transform=sh?'translateY('+sh+'px)':'';});
    /* near the top or bottom edge of the dialog, scroll it */
    const br=body.getBoundingClientRect();if(ev.clientY<br.top+36)body.scrollTop-=12;else if(ev.clientY>br.bottom-36)body.scrollTop+=12;
  };
  const stop=drop=>{
    grip.removeEventListener('pointermove',place);grip.removeEventListener('pointerup',up);grip.removeEventListener('pointercancel',cancel);
    try{grip.releasePointerCapture(e.pointerId);}catch(x){}
    if(drop&&moved&&to!==i)moveStep(i,to);else if(ed)paintSteps();
  };
  const up=()=>stop(true),cancel=()=>stop(false);
  grip.addEventListener('pointermove',place);grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',cancel);
}
function paintOwner(){
  const box=$('#own');if(!box)return;box.textContent='';const d=ed.draft;
  [['you','You'],['ai',CFG.ai.label],['both','Both']].forEach(([k,n])=>box.append(h('button',{type:'button','aria-pressed':d.owner===k?'true':'false',text:n,onclick:()=>{
    if(d.owner===k)return;
    if(ed.isNew){commit({owner:k});sfx.tap();paintOwner();return;}
    flushText();const was=d.owner;setOwner(ed.id,k,{move:false});sfx.tap();pushUndo('owner set to '+n,()=>setOwner(ed.id,was,{quiet:true,move:false,path:false}));
    paintOwner();paintActs();paintPath();paintMoves();const w=$('#f-who');if(w)w.value=ed.draft.who;}})));
  const hint=$('#own-hint');if(hint)hint.textContent=d.owner==='you'?'Yours. Helpers can read it and answer your prompts, nothing else.':d.owner==='ai'?CFG.ai.label+' works it and finishes it.':'Helpers work it. You move it to Done.';
}
function paintActs(){
  const box=$('#acts');if(!box)return;box.textContent='';const d=ed.draft,L=CFG.ai.label;
  if(ed.isNew){box.append(h('button',{class:'btn primary',type:'button',onclick:createCard},ico(I.plus,SKIN==='arcade'&&!K.own?20:16),'Create card'));return;}
  const cur=S.cards.get(ed.id);
  if(cur&&d.status!=='done'&&aiMode()!=='off'){
    box.append(h('button',{class:'btn plain',type:'button',id:'f-suggest',onclick:()=>{flushText();const id=ed.id;sfx.tap();closeSheet(true);openAi('steps',id);}},ico(I.spark),'Suggest steps'));
    if(cur.owner==='you'){box.append(h('button',{class:'btn primary',type:'button',id:'hand',onclick:handOver},ico(I.hand),'Hand to '+L));
      /* Glass and Arcade have the Overdrive dock: a card can wait there and go over with the rest in one press */
      if(!K.own)box.append(h('button',{class:'btn '+(isArmed(cur)||SKIN!=='arcade'?'plain':'violet'),type:'button',id:'f-queue',onclick:toggleQueue},ico(I.bolt),qLabel(cur)));}
    else box.append(h('button',{class:'btn plain',type:'button',id:'take-back',onclick:takeBack},'Take back'),
      h('button',{class:'btn primary',type:'button',id:'hand',onclick:()=>{flushText();const id=ed.id;sfx.tap();closeSheet(true);openAi('pump',id);}},ico(I.spark),'Open in '+L));
  }
  const del=h('button',{class:'btn danger',type:'button','aria-label':'Delete card',onclick:()=>{
    if(!del.classList.contains('armed')){del.classList.add('armed');del.lastChild.textContent='Tap again to delete';sfx.tap();setTimeout(()=>{if(del.isConnected){del.classList.remove('armed');del.lastChild.textContent='Delete';}},3200);return;}
    const id=ed.id,r=del.getBoundingClientRect();sfx.del();haptic([20,30,40]);if(SKIN==='arcade')fx.sparks(r.left+r.width/2,r.top+r.height/2,14,'#ff5d73');else fx.ripple(r.left+r.width/2,r.top+r.height/2,K.own?'#c0272d':'#ff3b30');closeSheet(true);removeCard(id);toast('Card deleted');
  }},ico(I.trash),'Delete');
  box.append(del);
}
/* Hand the card over: Owner becomes the assistant, the card starts on the pathway for its type,
   and an Inbox or Later card moves to Up next. Helpers can work on it from the next board.json. */
function handOver(name){
  flushText();const cur=S.cards.get(ed.id);if(!cur)return;
  const was=cur.owner,who=cur.who,id=ed.id;
  setOwner(id,'ai',typeof name==='string'?{who:name}:{});sfx.queue();haptic(14);
  pushUndo('hand over',()=>{setOwner(id,was,{quiet:true,move:false,path:false});const c=S.cards.get(id);if(c&&c.who!==who)save(id,{who});});
  if(ed&&ed.id===id){paintOwner();paintActs();paintPath();paintMoves();const w=$('#f-who');if(w)w.value=ed.draft.who;}
}
function takeBack(){
  flushText();const cur=S.cards.get(ed.id);if(!cur)return;
  const was=cur.owner,who=cur.who,id=ed.id;
  setOwner(id,'you');sfx.back();
  pushUndo('take back',()=>{setOwner(id,was,{quiet:true,move:false,path:false});if(who)save(id,{who});});
  paintOwner();paintActs();paintPath();paintAgent();const w=$('#f-who');if(w)w.value=ed.draft.who;
}
function paintPath(){
  const box=$('#path');if(!box||!ed||ed.isNew)return;box.textContent='';
  const c=S.cards.get(ed.id);if(!c)return;const L=CFG.ai.label,live=c.status!=='done';
  const arm=(b,msg)=>{if(b.classList.contains('armed'))return true;b.classList.add('armed');sfx.tap();toast(msg);setTimeout(()=>b.classList.remove('armed'),3600);return false;};
  const pick=h('div',{class:'moves'});
  Object.keys(PATHS).forEach(k=>{
    const b=h('button',{class:'mv',type:'button',style:'--c:var(--accent)','aria-pressed':c.mesh.p===k?'true':'false'},PATHS[k].name);
    b.addEventListener('click',()=>{
      const cur=S.cards.get(ed.id);if(!cur||cur.mesh.p===k)return;
      const n=Object.keys(cur.mesh.o).length;
      if(n&&!arm(b,'Switching clears the '+n+' finished '+(n===1?'step':'steps')+' on this card. Tap again to switch.'))return;
      flushText();commit({mesh:{p:k,o:{}}});sfx.forward();paintPath();paintActs();
    });
    pick.append(b);
  });
  box.append(pick);
  if(!c.mesh.p){box.append(h('p',{class:'hint',text:'Pick a pathway and '+L+' works the card one small step at a time. Each result stays on the card. Hand to '+L+' picks the one for the card type.'}));return;}
  if(!PATHS[c.mesh.p].stages.length){box.append(h('p',{class:'hint',text:'No thinking steps. A helper briefs, then works the card\u2019s own steps.'}));return;}
  const open=stageOpen(c),stages=PATHS[c.mesh.p].stages,lastDone=stages.filter(st=>c.mesh.o[st]).pop(),ul=h('ul',{class:'steps'});
  stages.forEach((st,i)=>{
    const o=c.mesh.o[st],cell=CELLS[st];
    const note=o?o.items.length+(o.items.length===1?' item':' items')+(o.v>1?' · '+o.v+' answers':'')+(o.hs==='ok'?'':o.hs==='cut'?' · cut off':' · no handshake')+(o.unk.length?' · '+o.unk.length+' unknown':'')+(st===open?' · wants another answer':''):(st===open?'Next up':'');
    const li=h('li',{class:'step stage'},
      h('span',{class:'tick',role:'img','aria-label':o?'Finished':'Not started','aria-checked':o?'true':'false',html:svg(I.check,16)}),
      h('span',null,(i+1)+'. '+cell.name,note?h('small',{text:note}):null));
    if(live&&aiMode()!=='team')li.append(h('button',{class:'rm',type:'button','aria-label':(o?'Ask again: ':'Send to '+L+': ')+cell.name,title:o?'Ask again and add an answer':'Send this step',html:svg(o?I.again:I.spark,15),onclick:()=>{flushText();const id=ed.id;sfx.tap();closeSheet(true);openAi('pump',id,st);}}));
    if(o){
      const clr=h('button',{class:'rm',type:'button','aria-label':'Clear this step: '+cell.name,title:'Clear this result',html:svg(I.x,15)});
      clr.addEventListener('click',()=>{
        if(!arm(clr,'Tap again to clear this result.'))return;
        const cur=S.cards.get(ed.id);if(!cur)return;const m={p:cur.mesh.p,o:{...cur.mesh.o}};delete m.o[st];
        commit({mesh:m});sfx.unstep();paintPath();paintActs();
      });
      li.append(clr);
    }
    ul.append(li);
    if(o){
      const d=h('details',{class:'outwrap'},h('summary',{text:'Result'}),outView(o));if(st===lastDone)d.open=true;
      if(cell.long&&o.s)d.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',onclick:()=>copyText(o.s,'Draft copied')},ico(I.copy),'Copy the draft')));
      ul.append(h('li',{class:'outrow'},d));
    }
  });
  box.append(ul);
}
function createCard(){
  flushText();const d=ed.draft;
  if(!d.title){sfx.err();const t=$('#f-title');if(t){t.focus();if(!RM)t.animate([{transform:'translateX(-8px)'},{transform:'translateX(8px)'},{transform:'none'}],{duration:240});}toast('Give the card a title first');return;}
  const id=newId(),now=new Date().toISOString(),data=body(d);
  Object.assign(data,{order:minOrder(d.status)-16,createdAt:now,by:'you',doneAt:'',xp:0});
  if(d.status==='done'){data.doneAt=now;data.xp=xpFor(d);}
  closeSheet(true);sfx.add();haptic(16);
  save(id,data,true);
  {const nc=S.cards.get(id);if(nc&&nc.steps.length>=2){styleSample(nc,'own');saveStyle();}}
  requestAnimationFrame(()=>{const el=els.get(id);if(el&&el.isConnected){el.scrollIntoView({block:'nearest',inline:'center',behavior:RM?'auto':'smooth'});setTimeout(()=>{const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(K.own)fx.ripple(x,y,'#2853d9');else if(SKIN==='arcade')fx.sparks(x,y,16);else{fx.ripple(x,y,'#0a84ff');settle(el);}},420);}});
}
function paintSheet(){
  const d=ed.draft;paintHead();sbody.textContent='';
  const title=h('textarea',{class:'f-title',id:'f-title',rows:'1',placeholder:'What needs doing?','aria-label':'Title',maxlength:'300'});title.value=d.title;
  const note=h('textarea',{class:'f-note',id:'f-note',rows:'2',placeholder:'The detail, the numbers, the next step','aria-label':'Notes',maxlength:'4000'});note.value=d.note;
  [title,note].forEach(t=>{t.addEventListener('input',()=>{grow(t);clearTimeout(textTimer);textTimer=setTimeout(()=>flushText(true),900);});t.addEventListener('blur',()=>flushText(true));});
  title.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();note.focus();}});
  const stepIn=h('input',{class:'f-in',id:'f-step',type:'text',placeholder:'Add a step','aria-label':'New step',maxlength:'300'});
  const addStep=()=>{const v=stepIn.value.trim();if(!v)return;const steps=d.steps.map(x=>({...x}));if(steps.length>=40){toast('40 steps is the limit for one card');return;}steps.push({t:v,d:false});ed.touched=true;commit({steps:orderOn(d)?orderSteps(d.steps,steps):steps});stepIn.value='';sfx.tap();paintSteps();};
  stepIn.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addStep();}});
  const area=h('select',{class:'f-in',id:'f-area'},AREAS.map(a=>h('option',{value:a.key,text:a.name})));area.value=d.area;
  area.addEventListener('change',()=>{commit({area:area.value});sfx.tap();paintHead();});
  const type=h('select',{class:'f-in',id:'f-type'},TYPES.map(([k,n])=>h('option',{value:k,text:n})));type.value=d.type;
  type.addEventListener('change',()=>{commit({type:type.value});sfx.tap();paintHead();});
  const due=h('input',{class:'f-in',id:'f-due',type:'date'});due.value=d.due;
  due.addEventListener('change',()=>{commit({due:/^\d{4}-\d{2}-\d{2}$/.test(due.value)?due.value:''});sfx.tap();});
  const val=h('input',{class:'f-in',id:'f-value',type:'number',min:'0',step:'any',inputmode:'decimal',placeholder:'0'});val.value=d.value?String(d.value):'';
  val.addEventListener('change',()=>{commit({value:Math.max(0,Number.isFinite(+val.value)?+val.value:0)});sfx.tap();});
  const link=h('input',{class:'f-in',id:'f-url',type:'url',placeholder:'Paste a link and press Enter',maxlength:'4000',autocomplete:'off',spellcheck:'false','aria-label':'Add a link'});
  const addLinks=raw=>{
    const t=String(raw||'').trim();if(!t)return;
    /* Several links pasted at once are split. Anything else is one entry, so "not a link" is one bad entry, not three. */
    const parts=(t.match(/https?:\/\//gi)||[]).length>1?t.split(/[\s,]+/).map(x=>x.trim()).filter(Boolean):[t];
    const good=parts.filter(x=>okUrl(x)),bad=parts.length-good.length,cur=d.links.map(x=>x.u),fresh=[...new Set(good)].filter(u=>!cur.includes(u));
    const room=Math.max(0,20-cur.length),take=fresh.slice(0,room);
    if(take.length){const links=normLinks([...cur,...take]);commit({links});sfx.tap();paintLinks();
      if(!ed.isNew)pushUndo(take.length===1?'link added':take.length+' links added',()=>{const c=S.cards.get(ed&&ed.id);if(c){save(c.id,{links:c.links.filter(x=>!take.includes(x.u))});if(ed&&ed.id===c.id){ed.draft.links=S.cards.get(c.id).links;paintLinks();}}});}
    if(bad){sfx.err();toast(bad===1?'A link has to start with https://':bad+' of those are not https links, so they were left out');}
    else if(fresh.length>room)toast('20 links is the limit for one card');
    else if(!take.length)toast('That link is already on the card');
    link.value='';
  };
  link.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addLinks(link.value);}});
  link.addEventListener('paste',e=>{const t=(e.clipboardData||window.clipboardData).getData('text')||'';if(/\s/.test(t.trim())){e.preventDefault();addLinks(t);}});
  /* A link typed without Enter is kept when the card is created or closed. Adding it on blur would move the
     button under the pointer between press and release. */
  link._flush=()=>{const v=link.value.trim();if(v&&okUrl(v))addLinks(v);};
  const who=h('input',{class:'f-in',id:'f-who',type:'text',maxlength:'40',placeholder:'A teammate, a supplier or a helper',autocomplete:'off',spellcheck:'false',list:'who-list'});who.value=d.who;
  who.addEventListener('change',()=>{const v=who.value.replace(/^[@\s]+/,'').trim().slice(0,40);who.value=v;commit({who:v});sfx.tap();
    /* Naming a helper does not hand the card over. The person does that, here with one click. */
    if(v&&ed&&!ed.isNew&&d.owner==='you'&&isHelperName(v)&&!$('#toast-hand')){const id=ed.id;toast(v+' is a helper. It can work on this card only after you hand it over.',{label:'Hand to '+v,id:'toast-hand',fn:()=>{if(ed&&ed.id===id)handOver(v);else setOwner(id,'ai',{who:v});}});}});
  const folder=h('input',{class:'f-in',id:'f-folder',type:'text',maxlength:'500',placeholder:'C:\\Users\\you\\Documents\\Reports',autocomplete:'off',spellcheck:'false'});folder.value=d.folder;
  folder.addEventListener('change',()=>{const v=cleanPath(folder.value);folder.value=v;commit({folder:v});sfx.tap();paintFolder();});
  const names=h('datalist',{id:'who-list'},[...new Set([...S.cards.values()].map(c=>c.who).filter(Boolean).concat(liveHelpers()))].sort().slice(0,60).map(n=>h('option',{value:n})));
  sbody.append(
    title,note,
    ed.isNew?null:h('div',{class:'sec tidy',id:'tidy-sec',hidden:true}),
    ed.isNew?null:h('div',{class:'sec hr',id:'hr-sec',hidden:true}),
    ed.isNew?null:h('div',{class:'sec crew',id:'crew-sec',hidden:true}),
    ed.isNew?null:h('div',{class:'sec',id:'back-sec',hidden:true}),
    ed.isNew?null:h('div',{class:'sec',id:'agent-sec'}),
    h('div',{class:'sec'},h('h4',{text:ed.isNew?'Start it in':'Move to'}),h('div',{class:'moves',id:'moves'})),
    h('div',{class:'sec'},h('h4',{text:'Steps'}),h('div',{class:'draft-b',id:'draft-sec',hidden:true}),h('ul',{class:'steps',id:'steps'}),
      h('div',{class:'addstep'},stepIn,h('button',{class:'btn plain',type:'button',style:K.addStyle,'aria-label':'Add step',html:svg(I.plus,K.iAdd),onclick:addStep})),
      h('div',{class:'kit',id:'kit'})),
    h('div',{class:'grid2'},
      h('div',{class:'fld'},h('label',{for:'f-area',text:'Area'}),area),
      h('div',{class:'fld'},h('label',{for:'f-type',text:'Type'}),type),
      h('div',{class:'fld'},h('label',{for:'f-due',text:'Due'}),due),
      h('div',{class:'fld'},h('label',{for:'f-value',text:CFG.unit==='h'?'Hours at stake':'Dollars at stake'}),val)),
    h('div',{class:'fld'},h('label',{for:'f-url',text:'Links to tickets, documents and references'}),link,h('div',{class:'lnk-row',id:'f-links'})),
    ed.isNew?null:h('div',{class:'fld',id:'ctx-sec'}),
    h('div',{class:'fld'},h('label',{for:'f-folder',text:'Folder for this card\u2019s files'}),folder,h('div',{id:'folder-box'})),
    h('div',{class:'fld'},h('label',{for:'f-who',text:'Next step with'}),who,names,h('p',{class:'hint',text:'Who holds the next step, on or off the board. Once you hand the card over, a helper with this name takes it. Leave it empty and any helper can.'})),
    h('div',{class:'fld'},h('span',{class:'lab',text:'Owner'}),h('div',{class:'own',id:'own'}),h('p',{class:'hint',id:'own-hint'})),
    !ed.isNew&&aiMode()!=='off'?h('div',{class:'sec'},h('h4',{text:'Pathway with '+CFG.ai.label}),h('div',{id:'path'})):null,
    h('div',{class:'acts',id:'acts'}));
  kitDrop($('#steps'));
  paintMoves();paintSteps();paintOwner();paintPath();paintActs();paintAgent();paintFolder();paintLinks();paintCtx();paintBack();paintTidy();paintHr();
}
/* A card a helper handed back: what it needs, or that its work is done, and one click to answer and give it back. */
function paintBack(){
  const box=$('#back-sec');if(!box||!ed||ed.isNew)return;const c=S.cards.get(ed.id);box.textContent='';
  if(!backOpen(c)){box.hidden=true;return;}box.hidden=false;
  const b=c.back,need=b.why==='need',by=b.by,fin=S.held.some(x=>x.k==='conf'&&x.id===c.id&&x.fin),t=new Date(b.at);
  const when=isNaN(t)?'':' \u00b7 '+fmtDate(t)+' '+t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
  const ta=h('textarea',{class:'f-in',id:'f-reply',rows:'2',maxlength:'1000','aria-label':need?'Your answer for '+by:'A note for '+by,
    placeholder:need?'Your answer for '+by:'Anything '+by+' should do next (optional)'});
  const give=h('button',{class:'btn '+(need?'primary':'plain'),type:'button',id:'f-give',onclick:()=>returnCard(c.id,ta.value)});
  const label=()=>{give.textContent='';give.append(ico(I.hand),(ta.value.trim()&&need?'Answer and hand back to ':'Hand back to ')+by);};
  ta.addEventListener('input',()=>{grow(ta);label();});label();
  const keep=h('button',{class:'btn plain',type:'button',id:'f-keep',onclick:()=>keepCard(c.id)},'Keep it');
  const acts=h('div',{class:'acts'});
  if(need)acts.append(give,keep);
  else if(c.status==='done')acts.append(h('button',{class:'btn primary',type:'button',id:'f-keep',onclick:()=>keepCard(c.id)},ico(I.check),'Got it'),give);
  else acts.append(h('button',{class:'btn primary',type:'button',id:'f-close',onclick:()=>{const x=S.cards.get(c.id);if(!x)return;flushText();
      if(fin)decideHeld(c.id,true);else moveStatus(x,'done');if(ed&&ed.id===c.id){ed.draft.status='done';paintMoves();paintActs();}paintBack();}},ico(I.check),fin?'Move to Done':'Close card'),give,keep);
  /* A question comes with its options: one tap writes the answer. The helper's pick and its default sit under them. */
  let picks=null,rec='';
  const q=need?[...c.agent].reverse().find(x=>x.shape==='question'&&x.by.toLowerCase()===by.toLowerCase()&&x.t<=b.at):null;
  if(q){const it=parseNote(q.text,'question').items,opts=((it.find(x=>x.label==='Options')||{}).lines||[]).map(l=>l.replace(/^(?:[-*]\s+|\d+\.\s+)/,'').replace(/\s*\[S\d+\]/g,'').trim()).filter(Boolean).slice(0,6);
    if(opts.length){picks=h('div',{class:'back-picks',id:'f-picks',role:'group','aria-label':'Options from '+by},...opts.map(o=>h('button',{class:'chip-f',type:'button','aria-pressed':'false','data-v':o,onclick:()=>{ta.value=o;grow(ta);label();mark();ta.focus();sfx.tap();}},clipW(o,60))));
      /* the option that matches the answer stays marked, so a glance shows what you picked */
      const mark=()=>picks.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===ta.value.trim()?'true':'false'));ta.addEventListener('input',mark);}
    const r=labelVal(q,'Recommendation'),df=labelVal(q,'Default');rec=[r?'Recommended: '+r:'',df?'If you do not answer: '+df:''].filter(Boolean).join(' \u00b7 ');}
  box.append(h('div',{class:'brief-box back-box '+b.why,id:'f-back',role:'group','aria-label':need?by+' needs you':by+' is done'},
    h('div',{class:'ai-m'},h('span',{class:'chip back '+(need?'soon need':'xp done')},ico(need?I.user:I.check,11),need?'Needs you':'Done'),' '+by+when),
    h('p',{class:'back-ask',text:b.ask||(need?by+' needs you before it can carry on. Its notes below say why.':by+' finished its work and handed the card back.')}),
    picks,rec?h('p',{class:'hint back-rec',text:rec}):null,ta,acts));
}
/* Answer and hand back: the answer becomes the person's note for the helper, and the card goes to the same helper. */
function returnCard(id,text,opt){
  const c=S.cards.get(id);if(!backOpen(c))return;flushText();opt=opt||{};
  const v=String(text||'').trim().slice(0,1000),by=c.back.by,was={owner:c.owner,who:c.who,back:c.back,context:c.context,status:c.status,track:c.track};
  let reply=null;batching=true;const lot0=JSON.stringify(CW.h);
  if(c.back.from==='gate')crewGateDone(id);else if(c.back.why==='done')crewLot(by,false);
  if(opt.note&&opt.note.id)reply={text:opt.note.text,n:opt.note.id};
  else if(v){const ctx=normContext([...c.context,{t:new Date().toISOString(),text:v}]);save(id,{context:ctx});reply={text:v,n:ctx[ctx.length-1].id};}
  if(c.status==='done')save(id,{status:'doing',doneAt:'',xp:0,order:minOrder('doing',id)-1});
  const hi=S.held.findIndex(x=>x.k==='conf'&&x.id===id&&x.fin);if(hi>=0){S.held.splice(hi,1);saveHeld();}
  setOwner(id,c.back.was||'ai',{quiet:true,move:false,path:false,reply});
  /* The step after theirs may be the person's too. */
  crewGate(id,true);
  batching=false;persist();render();sfx.queue();haptic(14);
  pushUndo('handed back to '+by,()=>{CW.h=JSON.parse(lot0);saveCrew();const x=S.cards.get(id);if(!x)return;
    S.cards.set(id,norm(id,{...x,...was,updatedAt:new Date().toISOString()}));persist();render();if(ed&&ed.id===id)refreshSheet();});
  toast('Back with '+by+(reply?'. Your answer is in its notes as '+reply.n+'.':'.'),{label:'Undo',id:'toast-undo',fn:()=>undoLast()});
  if(ed&&ed.id===id)refreshSheet();
}
function keepCard(id){
  const c=S.cards.get(id);if(!backOpen(c))return;flushText();const b=c.back,lot0=JSON.stringify(CW.h);
  if(b.why==='done')crewLot(b.by,true);
  save(id,{back:{...b,end:new Date().toISOString(),res:'kept'}});if(clearBlockers(id,b.by,'the person kept the card'))persist();sfx.tap();
  pushUndo('kept',()=>{CW.h=JSON.parse(lot0);saveCrew();const x=S.cards.get(id);if(x&&x.owner==='you'){save(id,{back:b});if(ed&&ed.id===id)refreshSheet();}});
  toast(b.why==='need'?'Kept. The card is yours. '+b.by+' stays off it.':'Noted. The card is yours.',{label:'Undo',id:'toast-undo',fn:()=>undoLast()});
  if(ed&&ed.id===id)refreshSheet();
}
/* Repaint the open card from the board after a change made outside its own fields. */
function refreshSheet(){
  if(!ed)return;const c=S.cards.get(ed.id);if(!c)return;
  for(const k of ['owner','who','status','back','context','track','doneAt','xp'])ed.draft[k]=c[k];
  if(!c.back)delete ed.draft.back;
  const w=$('#f-who');if(w)w.value=c.who;
  paintBack();paintOwner();paintActs();paintPath();paintMoves();paintCtx();paintHead();
}
function paintLinks(){
  const box=$('#f-links');if(!box||!ed)return;box.textContent='';const d=ed.draft;
  d.links.forEach((x,i)=>box.append(h('span',{class:'lnk'},h('a',{href:x.u,target:'_blank',rel:'noopener noreferrer',title:x.u},ico(I.link,12),h('span',{text:x.src+(()=>{try{const u=new URL(x.u),p=(u.pathname+u.search).replace(/\/$/,'');return p?' '+clipW(decodeURIComponent(p),36):'';}catch(e){return'';}})()})),
    h('button',{class:'rm',type:'button','aria-label':'Remove link: '+x.u,html:svg(I.x,13),onclick:()=>{
      const links=d.links.filter((_,j)=>j!==i),gone=x;commit({links});sfx.unstep();paintLinks();
      if(!ed.isNew){const id=ed.id;pushUndo('link removed',()=>{const c=S.cards.get(id);if(c&&!c.links.some(y=>y.u===gone.u)){const l=c.links.map(y=>y.u);l.splice(Math.min(i,l.length),0,gone.u);save(id,{links:normLinks(l)});if(ed&&ed.id===id){ed.draft.links=S.cards.get(id).links;paintLinks();}}});
        toast('Link removed',{label:'Undo',id:'toast-undo',fn:()=>{undoLast();}});}}}))));
}
/* The person's notes for the assistant, in short. The full list lives in the panel under Notes to cards. */
function paintCtx(){
  const box=$('#ctx-sec');if(!box||!ed||ed.isNew)return;const c=S.cards.get(ed.id);if(!c)return;box.textContent='';
  const L=CFG.ai.label,n=c.context.length,last=n?c.context[n-1]:null;
  box.append(h('span',{class:'lab',text:'Notes for '+L}),
    last?h('p',{class:'ctx-peek'},linkify(clipW(last.text,160)),h('small',{text:n>1?' · and '+(n-1)+' more':''})):h('p',{class:'hint',text:'Rough notes and links for the helper. It reads them before it starts.'}),
    h('div',{class:'acts'},h('button',{class:'btn plain sm',type:'button',id:'f-ctx',onclick:()=>{flushText();const id=ed.id;sfx.tap();closeSheet(true);openAi('cards',id);}},ico(I.plus,14),n?'Open notes ('+n+')':'Add notes')));
}
/* Agent notes are shown, not edited: there is no field to type in, only text. */
function paintAgent(){
  const box=$('#agent-sec');if(!box||!ed)return;
  const d=ed.draft,list=d.agent||[];box.textContent='';
  const cur=S.cards.get(d.id)||d,lv=S.cards.has(d.id)?liveOf(S.cards.get(d.id)):null;
  /* Blockers: written by helpers only, shown first because they wait on the person. */
  const ob=(cur.blockers||[]).filter(b=>!b.done);
  if(ob.length){box.append(h('h4',{class:'ai-h'},h('span',{text:ob.length===1?'Blocker':ob.length+' blockers'}),h('span',{class:'ai-who'},ico(I.lock,11),'Only helpers write these')));
    const ul=blockerList(ob);ul.id='f-blockers';box.append(ul);}
  box.append(h('h4',{class:'ai-h'},h('span',{text:'Agent notes'}),h('span',{class:'ai-who'},ico(I.lock,11),d.who?'Only '+d.who+' can write here':'Only the helper in Next step with can write here')));
  if(!list.length){box.append(h('p',{class:'hint',text:d.owner==='you'?'Helpers write here once you hand the card over. You can read their notes, not change them.':'When the helper holding this card reports back, its notes show here. You can read them, not change them.'}));return;}
  const when=x=>{const t=new Date(x.t);return isNaN(t)?'':' · '+fmtDate(t)+' '+t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});};
  const briefs=list.filter(x=>x.shape==='brief'),notes=list.filter(x=>x.shape!=='brief'),bf=briefs[briefs.length-1];
  if(bf)box.append(h('div',{class:'brief-box',id:'f-brief'},h('div',{class:'ai-m'},shapeChip('brief'),' '+bf.by+when(bf)),noteBody(bf,cur),
    h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'f-use-brief',title:'Put this brief in the description. Your wording is kept and can be restored.',onclick:()=>useBrief(bf)},ico(I.check),'Use as description'),
      d.noteWas?h('button',{class:'btn plain',type:'button',id:'f-restore',onclick:restoreNote},'Restore my wording'):null)));
  else if(d.noteWas)box.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'f-restore',onclick:restoreNote},'Restore my wording')));
  if(notes.length){
    const inner=h('div',{class:'ai-in',id:'f-agent',role:'log','aria-label':'Agent notes'});
    for(const x of notes)inner.append(h('div',{class:'ai-e'},h('div',{class:'ai-m'},shapeChip(x.shape),(x.shape?' ':'')+x.by+when(x)),noteBody(x,cur)));
    box.append(h('div',{class:'ai-ring'+(lv?' live':'')},inner));
    requestAnimationFrame(()=>{inner.scrollTop=inner.scrollHeight;});
  }
  const src=cur.sources||[];
  if(src.length){const all=list.map(x=>x.text).join('\n'),ul=h('div',{class:'src-list',id:'f-sources'});
    for(const s of src){const n=list.filter(x=>x.text.includes('['+s.id+']')).length;
      ul.append(h('div',{class:'src-row',id:'src-'+s.id},h('span',{class:'src-chip '+s.cls,text:s.id}),h('span',{class:'src-cls '+s.cls,text:CLS_NAME[s.cls]}),
        h('span',{class:'src-t'},richText(srcLine(s),cur),h('small',{text:' Recorded by '+(s.by||'a helper')+'. Cited in '+n+(n===1?' note.':' notes.')}))));}
    box.append(h('h5',{class:'src-h',text:'Sources on this card'}),ul);}
}
/* The person decides whether a brief replaces the description. The old wording is kept and one click brings it back. */
function useBrief(bf){if(!ed)return;flushText();const was=ed.draft.note;commit({note:bf.text,noteWas:was||' '});const n=$('#f-note');if(n)n.value=bf.text;sfx.tap();toast('The brief is now the description. Your wording is kept.');paintAgent();}
function restoreNote(){if(!ed)return;flushText();const was=(ed.draft.noteWas||'').trim();commit({note:was,noteWas:''});const n=$('#f-note');if(n)n.value=was;sfx.tap();toast('Your wording is back.');paintAgent();
}
function paintFolder(){
  const box=$('#folder-box');if(!box||!ed)return;
  const d=ed.draft;box.textContent='';
  if(!d.folder){box.append(h('p',{class:'hint',text:'Where the files for this card live. A helper can fill this in when it saves something.'}));return;}
  const url=folderUrl(d.folder);
  box.append(h('div',{class:'acts fo-acts'},
    h('button',{class:'btn plain',type:'button',id:'f-copy',onclick:()=>copyFolder(d)},ico(I.copy),'Copy path'),
    url?h('a',{class:'btn plain',id:'f-open',href:url,target:'_blank',rel:'noopener noreferrer'},ico(I.folder),'Show in browser'):null));
  if(d.files.length){
    const ul=h('ul',{class:'fo-files',id:'f-files'});
    for(const f of d.files){const t=f.at?new Date(f.at):null;
      ul.append(h('li',null,ico(I.file,13),h('span',{text:f.name}),t&&!isNaN(t)?h('small',{text:fmtDate(t)+' '+t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}):null));}
    box.append(ul);
  }
  box.append(h('p',{class:'hint',text:url?'Copy path, then press Ctrl+L in File Explorer and paste. Show in browser lists the folder in a new tab.':/^\\\\|^\/\//.test(d.folder)?'This is a network folder. The board only copies the path, so nothing connects to that server until you paste it yourself.':'Copy path, then press Ctrl+L in File Explorer and paste.'}));
}
/* While a card is open, agent notes and files a helper sends show up without closing it. */
function syncSheet(){
  if(!ed||ed.isNew)return;const c=S.cards.get(ed.id);if(!c)return;
  const d=ed.draft,f=$('#f-folder');
  const aNew=JSON.stringify([c.agent,c.blockers])!==JSON.stringify([d.agent,d.blockers]),fNew=c.folder!==d.folder||JSON.stringify(c.files)!==JSON.stringify(d.files);
  if(aNew){d.agent=c.agent;d.blockers=c.blockers;paintAgent();}
  if(JSON.stringify(c.links)!==JSON.stringify(d.links)){d.links=c.links;paintLinks();}
  if(JSON.stringify(c.context)!==JSON.stringify(d.context)){d.context=c.context;paintCtx();}
  /* A tidy landed, or the two versions were swapped: the title and the description changed under the open card. */
  if(JSON.stringify(c.tidy||null)!==JSON.stringify(d.tidy||null)){
    d.tidy=c.tidy;const t=$('#f-title'),n=$('#f-note');
    if(c.title!==d.title){d.title=c.title;if(t&&document.activeElement!==t){t.value=c.title;grow(t);}}
    if(c.note!==d.note){d.note=c.note;if(n&&document.activeElement!==n){n.value=c.note;grow(n);}}
    ed.steps0=JSON.stringify(c.steps.map(s=>s.t));ed.touched=false;paintTidy();paintHead();
  }
  if(JSON.stringify(c.steps)!==JSON.stringify(d.steps)){d.steps=c.steps;paintSteps();}
  if(c.owner!==d.owner||c.status!==d.status||c.who!==d.who){d.owner=c.owner;d.status=c.status;d.who=c.who;paintOwner();paintActs();paintMoves();const w=$('#f-who');if(w&&document.activeElement!==w)w.value=c.who;}
  if(JSON.stringify(c.back||null)!==JSON.stringify(d.back||null)){d.back=c.back;if(!d.back)delete d.back;const r=$('#f-reply');if(!(r&&document.activeElement===r&&backOpen(c)))paintBack();}
  if(fNew&&!(f&&document.activeElement===f)){d.folder=c.folder;d.files=c.files;if(f)f.value=c.folder;paintFolder();markSeen(c);}
}

/* ---------- panel shell: the assistant and settings both open in it ---------- */
function openPanel(kind,label,meta){
  if(ed)closeSheet();
  pn={kind};panel.style.setProperty('--a','var(--accent)');panel.setAttribute('aria-label',label);
  phead.textContent='';
  phead.append(h('div',null,h('div',{class:'lbl'},h('i'),label),h('div',{class:'meta',text:meta||''})),
    h('button',{class:'x',type:'button','aria-label':'Close',html:svg(I.x,K.iX),onclick:()=>closePanel()}));
  pbody.textContent='';openedAt=performance.now();
  scrim.classList.add('open');panel.classList.add('open');panel.setAttribute('aria-hidden','false');sfx.sheet(true);
  requestAnimationFrame(()=>{pbody.scrollTop=0;});
}
function closePanel(silent){
  if(!pn)return;pn=null;
  if(document.activeElement&&panel.contains(document.activeElement))document.activeElement.blur();
  scrim.classList.remove('open');panel.classList.remove('open');panel.setAttribute('aria-hidden','true');if(!silent)sfx.sheet(false);
}

/* ---------- assistant connectors ----------
   Three ways to reach an assistant:
   1. bridge: the board writes the prompt, you paste it into your chat app and paste the reply back. No network.
   2. http:   an OpenAI-style chat completions endpoint. Blocked by the network lock unless its origin is listed there.
   3. plug-in: a private connector.local.js next to this file calls WorkKanban.registerConnector(). Git ignores that file. */
const connectors=Object.create(null);
function allowedOrigins(){
  const m=document.querySelector('meta[http-equiv="Content-Security-Policy"]');if(!m)return null;
  const c=/connect-src([^;]*)/.exec(m.getAttribute('content')||'');
  return c?c[1].trim().split(/\s+/).filter(Boolean):null;
}
function originAllowed(url){
  const list=allowedOrigins();if(!list)return true;let u;try{u=new URL(url);}catch(e){return false;}
  return list.some(s=>{
    if(s==="'none'")return false;if(s==='*')return true;
    if(/^[a-z][a-z0-9+.-]*:$/i.test(s))return u.protocol===s.toLowerCase();
    const m=/^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/:]+)(?::(\*|\d+))?/i.exec(s);if(!m)return false;
    const scheme=m[1]?m[1].toLowerCase()+':':u.protocol,host=m[2].toLowerCase(),port=m[3];
    if(scheme!==u.protocol)return false;
    if(host.startsWith('*.')){if(!u.hostname.endsWith(host.slice(1)))return false;}else if(host!==u.hostname)return false;
    if(port==='*')return true;
    const def=u.protocol==='https:'?'443':'80';return(port||def)===(u.port||def);
  });
}
const LOCK_MSG='This copy is locked away from that address. To use it, add its origin to the connect-src line at the top of index.html.';
let cspHit=-1e9;
document.addEventListener('securitypolicyviolation',e=>{if(/connect-src/.test(e.effectiveDirective||e.violatedDirective||''))cspHit=performance.now();});
async function httpSend(req){
  const url=req.config.url;
  if(!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url))throw new Error('Set the endpoint address in Settings first. It has to be https, or http://localhost.');
  if(!originAllowed(url))throw new Error(LOCK_MSG);
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),90000);
  try{
    const headers={'Content-Type':'application/json'};if(req.token)headers.Authorization='Bearer '+req.token;
    const payload={messages:req.messages,temperature:0.2};if(req.config.model)payload.model=req.config.model;
    /* credentials:'omit' means the browser never attaches cookies or a signed-in session. Only the token you typed is sent. */
    const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(payload),signal:ctl.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!r.ok)throw new Error('The endpoint answered '+r.status+(r.status===401||r.status===403?'. Check the access token.':'.'));
    const j=await r.json(),c=j&&j.choices&&j.choices[0];
    let out=c&&c.message?c.message.content:null;
    if(Array.isArray(out))out=out.map(p=>typeof p==='string'?p:(p&&typeof p.text==='string'?p.text:'')).join('');
    if(typeof out!=='string'&&j&&typeof j.output_text==='string')out=j.output_text;
    if(typeof out!=='string'||!out.trim())throw new Error('The endpoint replied in a shape this connector does not read.');
    return out;
  }catch(e){
    if(e&&e.name==='AbortError')throw new Error('No answer after 90 seconds.');
    if(e instanceof TypeError)throw new Error(performance.now()-cspHit<4000?LOCK_MSG:'The browser could not reach the endpoint. It may refuse browser calls (CORS), need your VPN, or the address may be wrong. The paste bridge still works.');
    throw e;
  }finally{clearTimeout(tm);}
}
connectors.http={id:'http',name:'HTTP endpoint',send:httpSend};
/* Public hook for private connectors. See connector.example.js. */
window.WorkKanban={version:4,protocol:PROTOCOL,
  /* The look, for a test or an add-on: look() reads it, look('glass') sets it. */
  look(v){if(typeof v==='string'&&LOOK.ok(v))LOOK.set(v);return LOOK.get();},
  /* Control charts. spc() lists the helpers with data, spc('Atlas') returns that helper's three charts as numbers.
     spcMath holds the two chart calculations, for anyone who wants to check them or chart something else. */
  spc(name){return typeof name==='string'?spcFor(name):spcNames();},
  spcMath:{p:rows=>pChart(rows),x:rows=>xmrChart(rows)},
  /* Tidy, for an add-on or a test. rules and limits are the standard. lost(was, now) names the numbers, names,
     dates, links and codes a rewrite dropped. check(id, tidy) says whether a tidy for that card would be taken,
     and changes nothing. */
  tidy:{rules:TIDY_RULES.map(([id,rule])=>({id,rule})),limits:{...TIDY},
    lost(was,now){return factsLost(String(was==null?'':was),String(now==null?'':now));},
    check(id,v){const c=S.cards.get(id);if(!c)return null;const p=tidyIn(v,[]);
      if(!p)return{ok:false,fails:[{id:'T1',msg:'"tidy" must hold "title", "goal", "context", "doneWhen" and "steps".'}]};
      const fails=tidyCheck(c,p);return{ok:!fails.length,fails,title:p.title,note:p.goal?tidyNote(p):'',steps:p.steps};}},
  /* What the board has learned about how the person lays out steps: the numbers, the layouts and the changes. */
  stepStyle(){return JSON.parse(JSON.stringify({numbers:styleNums(),say:styleNums()?styleLines(styleNums(),true):[],layouts:STYLE.own,changes:STYLE.fix.map(l=>({...l,say:lessonSay(l,true)})),tidied:{done:STYLE.n,changedByYou:STYLE.fixed}}));},
  /* For an add-on running in this page: send changes through the same checks as the inbox. Conflicts wait for the owner. */
  /* Net hours back: the figure, its band, its grade and every card behind it. A copy, so nothing here changes the board. */
  hours(){return JSON.parse(JSON.stringify(hoursCalc()));},
  /* Step order and ready-made steps. phase(text): the stage of work a step belongs to, 0 to 7, or -1. sort(steps):
     the whole list in order. place(before, after): only the steps that changed find their place. kit: the entries. */
  steps:{phases:PH_NAME.slice(),learn(a){learnOrder(a);return JSON.parse(JSON.stringify(ORD.w));},phase(t){return stepPhase(t);},sort(a){return sortSteps(a);},place(p,a){return orderSteps(p,a);},
    kit:STEP_KIT.map(([g,e])=>({group:g,entries:e.map(([name,s])=>({name,steps:s.map(x=>({t:x[0],you:!!x[1]}))}))}))},
  /* The crew. votes(): how many votes a card gets now and why. record(): each helper's steps, misses and review state.
     merge(drafts): the vote on step drafts, as the board takes it. wrong(n,e): the chance most of n helpers are wrong
     at once. tick(ms): what the half-minute timer does, at a time of your choosing. */
  crew:{limits:{...CREW},votes(){return crewVotes();},record(){return JSON.parse(JSON.stringify(CW.h));},
    merge(dfs){return draftMerge(JSON.parse(JSON.stringify(dfs)));},wrong(n,e){return pMaj(n,e);},tick(now){return crewTick(now);}},
  applyUpdate(o){
    let fixed=[];
    if(typeof o==='string'){const r=looseParse(o);if(!r)throw new Error('applyUpdate could not read that text as JSON');o=r.o;fixed=r.fixed;}
    const sh=shapeUpdate(o,fixed.slice());
    if(!isUpdate(sh))throw new Error('applyUpdate needs one of these lists: cards, activity, replies, stepAnswers, answers, testAnswers');
    const plan=planUpdate(o,{src:'page',fixed}),res=applyPlan(plan,{auto:true});
    /* The same answer a folder helper reads in results/, for an add-on to pass on to its helper. */
    res.report=resultOf('applyUpdate',plan,res);
    return res;
  },
  instructions(){return helperGuide();},
  /* The helper contract as data: the same object the board writes to contract.json. */
  contract(){return JSON.parse(JSON.stringify(contractFile()));},
  /* What the board knows about each helper: the instructions it works from, its check, how its files fared. */
  helpers(){loadHelpers();return JSON.parse(JSON.stringify(Object.values(HP.m)));},
  board(){return JSON.parse(JSON.stringify(boardFile(true)));},
  activity(){return S.act.map(e=>({...e}));},
  sync:{now(){return syncNow();},get state(){return SY.state;}},
  registerConnector(def){
  if(!def||typeof def.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,23}$/.test(def.id)||typeof def.send!=='function')throw new Error('registerConnector needs {id, name, send}');
  if(def.id==='off'||def.id==='bridge'||def.id==='http')throw new Error('That connector id is reserved');
  connectors[def.id]={id:def.id,name:String(def.name||def.id).slice(0,40),send:def.send};
}};

/* ---------- what a packet says about a card ---------- */
function cardText(c){
  const L=['Title: '+c.title,'Area: '+AR[c.area].name,'Type: '+TY[c.type],'Status: '+ST[c.status].name];
  if(c.due)L.push('Due: '+c.due);if(c.value)L.push('Value: '+fmtVal(c.value));if(c.who)L.push('Next step with: '+c.who);
  if(CFG.ai.notes&&c.note)L.push('Notes: '+c.note);
  if(c.steps.length)L.push('Steps so far:\n'+c.steps.map(s=>(s.d?'[x] ':'[ ] ')+s.t).join('\n'));
  return L.join('\n');
}
/* Reply readers. They accept the JSON that was asked for, and fall back to a plain bulleted list, because models drift. */
function parseJson(reply){
  let txt=reply;const m=/```(?:json)?\s*([\s\S]*?)```/i.exec(reply);if(m)txt=m[1];
  const a=txt.search(/[{\[]/);if(a<0)return null;const b=txt.lastIndexOf(txt[a]==='{'?'}':']');if(b<=a)return null;
  const raw=txt.slice(a,b+1);
  for(const t of [raw,raw.replace(/[“”]/g,'"').replace(/,\s*([}\]])/g,'$1')]){try{const o=JSON.parse(t);if(o&&typeof o==='object')return o;}catch(e){}}
  return null;
}
function parseList(reply){
  return reply.split(/\r?\n/).map(l=>{const m=/^\s*(?:[-*•]|\d{1,2}[.)])\s+(.*)$/.exec(l);return m?m[1].replace(/^\[[ xX]?\]\s*/,'').replace(/\*\*/g,'').trim():'';}).filter(Boolean);
}
/* ---------- assistant panel ---------- */
function clip(t,n){return t.length>n?t.slice(0,n-1)+'…':t;}
/* Which packet goes out next. Pinned to one card when opened from that card, otherwise the highest pressure on the board. */
function pumpTarget(){
  if(pn.pin){
    const c=S.cards.get(pn.cardId);if(!c||c.status==='done'||!c.mesh.p)return null;
    const st=pn.stage||stageOpen(c);return st?{c,st,why:[],more:0}:null;
  }
  const list=candidates().filter(x=>!pn.skip.has(x.c.id));if(!list.length)return null;
  return{c:list[0].c,st:stageOpen(list[0].c),why:list[0].why,more:list.length-1};
}
function privacyLine(mode){
  const s=pn.task==='hello'?'The test packet holds nothing from your board.':'The packet holds this one card'+(CFG.ai.notes?', notes included,':', without its notes,')+' and the results of its earlier steps.';
  if(mode==='bridge')return s+' It goes only where you paste it.';
  let host='';try{host=new URL(CFG.ai.url).host;}catch(e){}
  return s+(host?' It is sent to '+host+'.':' It is sent through the '+connectors[mode].name+' connector.');
}
function showPrompt(text,force){
  const el=$('#ai-prompt');if(!el)return;
  if(!force&&!el.hidden){el.hidden=true;return;}
  el.hidden=false;el.value=text;if(force){el.focus();el.select();}
}
function replyBox(bridge){
  const reply=h('textarea',{class:'f-note cap',id:'ai-reply',rows:'3',placeholder:bridge?'Paste the reply here':'The reply will show up here','aria-label':'Reply',maxlength:'20000'});
  let rt=0;
  reply.addEventListener('paste',()=>setTimeout(()=>handleReply(false),0));
  reply.addEventListener('input',()=>{clearTimeout(rt);rt=setTimeout(()=>handleReply(true),500);});
  reply.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();clearTimeout(rt);handleReply(true);const b=$('#ai-apply');if(b)b.click();}});
  return reply;
}
/* One step's result: summary, items with their votes, and what is still unknown. */
function outView(o){
  const box=h('div',{class:'out'});
  if(o.s)box.append(h('p',{class:'out-s',text:o.s}));
  if(o.items.length){
    const ul=h('ul',{class:'out-l'});
    o.items.forEach(it=>ul.append(h('li',null,h('span',{text:it.t}),o.v>1?h('i',{class:'vote'+(it.n*2>o.v?' maj':''),title:it.n+' of '+o.v+' answers gave this',text:it.n+'/'+o.v}):null,it.w?h('small',{text:it.w}):null)));
    box.append(ul);
  }
  if(o.unk.length)box.append(h('p',{class:'out-u',text:'Still unknown: '+o.unk.join('; ')}));
  return box;
}
function paintPump(mode,bridge,L){
  const tg=pumpTarget(),tail=()=>pbody.append(h('div',{id:'ai-result'}),h('div',{class:'acts',id:'ai-acts'}));
  if(!tg){
    pbody.append(h('p',{class:'hint',text:pn.pin?'This card has no step waiting.':'No card is waiting on '+L+'. Open a card and tap "Hand to '+L+'" to start one.'}),
      h('div',{class:'sec'},h('h4',{text:'Paste any reply'}),replyBox(true),h('p',{class:'hint',text:'A reply to an earlier packet can still be filed here. Its token says where it belongs.'})));
    tail();return;
  }
  const c=tg.c,st=tg.st,cell=CELLS[st],path=PATHS[c.mesh.p],i=path.stages.indexOf(st),o=c.mesh.o[st];
  pbody.append(h('div',{class:'srcline'},'Card: ',h('b',{text:c.title})),
    h('div',{class:'pk'},h('b',{text:cell.name}),h('small',{text:path.name+' · step '+(i+1)+' of '+path.stages.length+(o?' · answer '+(o.v+1):'')+(tg.why.length?' · picked because '+tg.why.join(', '):'')})));
  const input=h('textarea',{class:'f-note cap',id:'ai-in',rows:'2',placeholder:'Optional: a fact or a result the assistant should have for this step','aria-label':'A fact for this step',maxlength:'4000'});input.value=pn.input||'';
  const prompt=h('textarea',{class:'f-note cap code',id:'ai-prompt',rows:'9',readonly:true,'aria-label':'The packet',hidden:true});
  const mk=()=>{const cur=S.cards.get(c.id)||c;return cellPacket(cur,st,(pn.input||'').trim().slice(0,4000));};
  input.addEventListener('input',()=>{pn.input=input.value;if(!prompt.hidden)prompt.value=mk().text;});
  pbody.append(h('div',{class:'sec'},h('h4',{text:'A fact for this step'}),input,h('p',{class:'hint',text:privacyLine(mode)})));
  const see=h('button',{class:'btn plain',type:'button',onclick:()=>{sfx.tap();showPrompt(mk().text);}},'Show packet');
  const skip=!pn.pin&&tg.more>0?h('button',{class:'btn plain',type:'button',id:'ai-skip',onclick:()=>{pn.skip.add(c.id);pn.input='';sfx.tap();paintAi();}},'Skip'):null;
  const reply=replyBox(bridge);
  if(bridge){
    const copy=h('button',{class:'btn primary',type:'button',id:'ai-copy',onclick:()=>{
      const p=mk();sfx.tap();
      copyText(p.text,'Packet copied. Paste it into '+L+'.',()=>{showPrompt(p.text,true);toast('The browser blocked the copy. Select the packet below and copy it.');});
      if(matchMedia('(pointer:fine)').matches)reply.focus({preventScroll:true});
    }},ico(I.copy),'Copy packet');
    pbody.append(h('div',{class:'sec'},h('h4',{text:'1. Copy the packet into '+L}),h('div',{class:'acts'},copy,see,skip),prompt),
      h('div',{class:'sec'},h('h4',{text:'2. Paste the reply back'}),reply,
        h('p',{class:'hint',text:'Any reply can go here, in any order. Its token files it to the right card and step.'})));
  }else{
    const n=cell.judge?Math.max(1,CFG.ai.votes-(o?o.v:0)):1;
    const run=h('button',{class:'btn primary',type:'button',id:'ai-run',onclick:runAi},ico(I.spark),'Ask '+L+(n>1?' '+n+' times':''));
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Run'}),h('div',{class:'acts'},run,see,skip),prompt,reply));
  }
  tail();
}
function paintHello(mode,bridge,L){
  const pf=CFG.ai.profile,mk=()=>{if(!pn.hello)pn.hello=helloPacket();return pn.hello;};
  pbody.append(h('p',{class:'hint',text:'One packet, seven small checks. It measures how well '+L+' follows a reply frame, and the board adjusts its packets to match. '+privacyLine(mode)}));
  const prompt=h('textarea',{class:'f-note cap code',id:'ai-prompt',rows:'9',readonly:true,'aria-label':'The test packet',hidden:true});
  const see=h('button',{class:'btn plain',type:'button',onclick:()=>{sfx.tap();showPrompt(mk().text);}},'Show packet');
  const reply=replyBox(bridge);
  if(bridge){
    const copy=h('button',{class:'btn primary',type:'button',id:'ai-copy',onclick:()=>{
      const p=mk();sfx.tap();
      copyText(p.text,'Test packet copied. Paste it into '+L+'.',()=>{showPrompt(p.text,true);toast('The browser blocked the copy. Select the packet below and copy it.');});
      if(matchMedia('(pointer:fine)').matches)reply.focus({preventScroll:true});
    }},ico(I.copy),'Copy test packet');
    pbody.append(h('div',{class:'sec'},h('h4',{text:'1. Copy the test into '+L}),h('div',{class:'acts'},copy,see),prompt),
      h('div',{class:'sec'},h('h4',{text:'2. Paste the reply back'}),reply));
  }else{
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Run'}),h('div',{class:'acts'},h('button',{class:'btn primary',type:'button',id:'ai-run',onclick:runAi},ico(I.gauge),'Run the test'),see),prompt,reply));
  }
  pbody.append(h('div',{id:'ai-result'}),h('div',{class:'acts',id:'ai-acts'}));
  if(pf&&pf.at&&!isNaN(new Date(pf.at)))pbody.append(h('p',{class:'hint',id:'ai-last',text:'Last result: '+pf.score+' of '+pf.total+' on '+fmtDate(new Date(pf.at))+'.'}));
}
/* Every pasted reply comes through here. The token decides where it goes, whatever job the panel is showing. */
function handleReply(quiet){
  if(!pn||pn.kind!=='ai')return;const el=$('#ai-reply');if(!el)return;
  const txt=el.value.trim();pn.cell=null;
  if(!txt){paintResult();return;}
  const tok=findToken(txt),ent=tok?S.pk.get(tok):null;
  if(ent&&ent.k==='hello'){
    if(pn.task!=='hello'){pn.task='hello';paintAi();const box=$('#ai-reply');if(box)box.value=txt;}
    showHello(scoreHello(txt,ent));return;
  }
  if(ent&&ent.k==='cell'){
    const c=S.cards.get(ent.c);
    if(!c||!c.mesh.p||!PATHS[c.mesh.p].stages.includes(ent.st)){if(!quiet){sfx.err();toast('That reply answers a card or step that is no longer on the board.');}return;}
    offerCell(c,ent.st,readCell(txt),quiet);return;
  }
  if(pn.task==='pump'){
    if(tok&&/^ACK\b/im.test(txt)){if(!quiet){sfx.err();toast('This board did not issue the token in that reply.');}return;}
    const tg=pumpTarget();if(!tg){if(!quiet){sfx.err();toast('No step is waiting, and that reply has no token to say where it belongs.');}return;}
    offerCell(tg.c,tg.st,readCell(txt),quiet);return;
  }
  if(pn.task==='hello'&&!quiet){sfx.err();toast('No test token in that reply. Copy the whole reply, from ACK to END.');}
}
function offerCell(c,st,r,quiet){
  const notes=fitCell(st,r);
  if(!r.s&&!r.items.length){pn.cell=null;paintResult();if(!quiet){sfx.err();toast('Nothing usable in that reply. Send the packet again and ask for the frame only.');}return;}
  pn.cell={id:c.id,st,r,notes};
  if(r.hs==='ok')fileCellNow();else paintResult();
}
function fileCellNow(){
  const k=pn&&pn.cell;if(!k)return;const c=S.cards.get(k.id);pn.cell=null;if(!c)return;
  const res=fileCell(c,k.st,k.r,CFG.ai.label),after=S.cards.get(c.id);
  logAct('stage',after,CELLS[k.st].name,CFG.ai.label);
  sfx.add();haptic(16);
  toast('Filed to "'+clip(c.title,36)+'": '+CELLS[k.st].name+(res.v>1?', answer '+res.v:'')+(k.notes.length?' ('+k.notes.join(', ')+')':''));
  if(pn.task!=='pump'){const el=$('#ai-reply');if(el)el.value='';paintResult();return;}
  if(pn.pin&&pn.cardId===c.id){
    pn.stage='';pn.input='';
    if(!stageOpen(after)){const id=c.id;closePanel(true);openSheet(id);toast(PATHS[after.mesh.p].name+' is finished for this card.');return;}
  }else if(!pn.pin){
    pn.input='';
    if(!pumpTarget()){closePanel(true);toast('Nothing else is waiting on '+CFG.ai.label+'.');return;}
  }
  paintAi();pbody.scrollTop=0;
}
function showHello(res){
  CFG.ai.profile=res.profile;saveCfg();const meta=$('#panel .meta');if(meta)meta.textContent=aiMeta();
  const box=$('#ai-result'),acts=$('#ai-acts'),last=$('#ai-last');if(last)last.remove();if(!box||!acts)return;box.textContent='';acts.textContent='';
  const ul=h('ul',{class:'steps'});
  res.checks.forEach(([name,pass])=>ul.append(h('li',{class:'step'},h('span',{class:'tick'+(pass?'':' bad'),role:'img','aria-label':pass?'Passed':'Failed','aria-checked':pass?'true':'false',html:svg(pass?I.check:I.x,16)}),h('span',{text:name}))));
  const say=[res.profile.fmt==='lines'?'The JSON did not come back clean, so packets now ask for plain lines.':'Packets will ask for JSON.'];
  if(res.profile.small)say.push('It went past a limit, so steps are kept smaller.');
  if(res.profile.guard)say.push('It guessed where the facts were silent. Check anything it states as fact.');
  box.append(h('div',{class:'sec'},h('h4',{text:'Result: '+res.score+' of '+res.total}),ul,h('p',{class:'hint',text:say.join(' ')})));
  if((res.score<=4||res.profile.guard)&&CFG.ai.votes!==3)acts.append(h('button',{class:'btn primary',type:'button',id:'ai-votes',onclick:()=>{
    CFG.ai.votes=3;saveCfg();sfx.tap();acts.textContent='';render();toast('Judgment steps will be asked three times and kept by majority.');
  }},ico(I.users),'Ask judgment steps three times'));
  if(res.score>=6)sfx.forward();else sfx.back();
}
function paintResult(){
  const box=$('#ai-result'),acts=$('#ai-acts');if(!box||!acts||!pn)return;box.textContent='';acts.textContent='';
  if(pn.cell){
    const k=pn.cell,c=S.cards.get(k.id);if(!c)return;
    box.append(h('div',{class:'lock open',text:(k.r.hs==='cut'?'This reply looks cut off. Its END line is missing.':'This reply has no handshake, so the board cannot confirm which step it answers.')+' It would go to "'+clip(c.title,60)+'", '+CELLS[k.st].name+'.'}),
      outView({s:k.r.s,items:k.r.items.map(i=>({...i,n:1})),unk:k.r.unk,v:1}));
    acts.append(h('button',{class:'btn primary',type:'button',id:'ai-apply',onclick:fileCellNow},ico(I.plus),'File it anyway'));
    return;
  }
}
async function runAi(){
  if(!pn||pn.kind!=='ai'||pn.busy)return;const con=connectors[aiMode()];if(!con)return;
  let p,n=1;
  if(pn.task==='pump'){
    const tg=pumpTarget();if(!tg)return;const o=tg.c.mesh.o[tg.st];
    if(CELLS[tg.st].judge)n=Math.max(1,CFG.ai.votes-(o?o.v:0));
    p=cellPacket(tg.c,tg.st,(pn.input||'').trim().slice(0,4000));
  }else if(pn.task==='hello'){pn.hello=pn.hello||helloPacket();p=pn.hello;}
  else return;
  const mine=pn,btn=$('#ai-run'),label=btn?btn.lastChild:null,orig=label?label.textContent:'';
  pn.busy=true;if(btn){btn.disabled=true;label.textContent='Waiting for '+CFG.ai.label;}sfx.tap();
  const ask=()=>con.send({messages:[{role:'system',content:p.sys},{role:'user',content:p.user}],prompt:p.text,task:mine.task,config:{url:CFG.ai.url,model:CFG.ai.model,label:CFG.ai.label},token:aiToken});
  try{
    /* Votes on one step are separate calls sent together. They share nothing, so their mistakes are less likely to match. */
    const res=await Promise.allSettled(Array.from({length:n},()=>Promise.resolve().then(ask)));
    if(pn!==mine)return;
    const outs=res.filter(r=>r.status==='fulfilled'&&typeof r.value==='string'&&r.value.trim()).map(r=>r.value);
    if(!outs.length){const bad=res.find(r=>r.status==='rejected');throw bad?bad.reason:new Error('The connector came back empty.');}
    sfx.forward();
    for(const out of outs){if(pn!==mine)break;const el=$('#ai-reply');if(!el)break;el.value=out.slice(0,20000);handleReply(false);}
  }catch(e){
    if(pn===mine){sfx.err();toast(String((e&&e.message)||'The request failed.').slice(0,240));}
  }finally{
    mine.busy=false;if(btn&&btn.isConnected){btn.disabled=false;label.textContent=orig;}
  }
}

/* ---------- settings ---------- */
function lookPicker(id){
  return h('div',{class:'looks',id,role:'group','aria-label':'Look'},...LOOKS.map(([k,n,d])=>h('button',{class:'look-opt',type:'button','data-look':k,'aria-pressed':LOOK.get()===k?'true':'false',onclick:()=>{if(LOOK.get()===k)return;LOOK.set(k);sfx.tap();toast(n+' look on');}},
    h('span',{class:'lk-sw '+k,'aria-hidden':'true'},h('i'),h('i'),h('i')),h('b',{text:n}),h('small',{text:d}))));
}
function openLooks(){
  openPanel('looks','Looks','Four looks, one board. Kept in this browser only');
  pbody.append(h('div',{class:'sec'},lookPicker('pick-looks'),h('p',{class:'hint',text:'Cards, helpers and files are the same in each look. Glass and Arcade add the Overdrive dock and the skins locker behind the sound button.'})));
}
function openSettings(){openPanel('set','Settings','Kept in this browser only');paintSettings();}
function fld(label,control,hint){return h('div',{class:'fld'},h('span',{class:'lab',text:label}),control,hint?h('p',{class:'hint',text:hint}):null);}
function twoTap(btn,armedText,fn){
  const txt=btn.lastChild,orig=txt.textContent;
  btn.addEventListener('click',()=>{
    if(!btn.classList.contains('armed')){btn.classList.add('armed');txt.textContent=armedText;sfx.tap();setTimeout(()=>{if(btn.isConnected){btn.classList.remove('armed');txt.textContent=orig;}},3200);return;}
    btn.classList.remove('armed');txt.textContent=orig;fn();
  });
  return btn;
}
function paintAreas(){
  const box=$('#set-areas');if(!box)return;box.textContent='';
  CFG.areas.forEach((a,i)=>{
    const col=h('input',{class:'swatch',type:'color','aria-label':'Colour for '+a.name});col.value=a.c;
    col.addEventListener('change',()=>{if(/^#[0-9a-f]{6}$/i.test(col.value)){a.c=col.value;cfgChanged(true);}});
    const nm=h('input',{class:'f-in',type:'text',maxlength:'40','aria-label':'Area name'});nm.value=a.name;
    nm.addEventListener('change',()=>{const v=nm.value.trim().slice(0,40);if(!v){nm.value=a.name;return;}renameArea(a,v);});
    const mv=(d,ic,lbl)=>h('button',{class:'ia',type:'button','aria-label':'Move '+a.name+' '+lbl,html:svg(ic,16),disabled:i+d<0||i+d>=CFG.areas.length,onclick:()=>moveArea(i,d)});
    const rm=h('button',{class:'x',type:'button','aria-label':'Remove area '+a.name,html:svg(I.x,16),disabled:CFG.areas.length<=1,onclick:()=>{
      const used=[...S.cards.values()].filter(c=>c.area===a.key).length;
      if(used&&!rm.classList.contains('armed')){
        const to=CFG.areas[i===0?1:0].name;rm.classList.add('armed');sfx.tap();
        toast(used+(used===1?' card uses':' cards use')+' this area. Tap again to remove it and move '+(used===1?'it':'them')+' to '+to+'.');
        setTimeout(()=>rm.classList.remove('armed'),3600);return;
      }
      CFG.areas.splice(i,1);sfx.unstep();cfgChanged(true);paintAreas();
    }});
    box.append(h('div',{class:'area-row'},col,nm,mv(-1,I.chevU,'up'),mv(1,I.chevD,'down'),rm));
  });
}
function moveArea(i,d){
  const j=i+d;if(j<0||j>=CFG.areas.length)return;
  const a=CFG.areas;[a[i],a[j]]=[a[j],a[i]];sfx.tap();cfgChanged(true);paintAreas();
  const btn=$('#set-areas').children[j];if(btn){const b=btn.querySelectorAll('.ia')[d<0?0:1];if(b&&!b.disabled)b.focus();else btn.querySelector('.f-in').focus();}
}
/* The area code follows the name, so files and helpers see the new name. The old code is kept as an alias. */
function renameArea(a,name){
  a.name=name;
  const old=a.key,root=slug(name);let k=root,n=2;
  while(CFG.areas.some(x=>x!==a&&(x.key===k||(x.was||[]).includes(k))))k=root.slice(0,18)+'-'+n++;
  if(k!==old){
    a.was=[old,...(a.was||[]).filter(x=>x!==k&&x!==old)].slice(0,8);a.key=k;
    for(const [id,c] of S.cards)if(c.area===old)S.cards.set(id,{...c,area:k});
    if(S.filter.kind==='area'&&S.filter.area===old)S.filter.area=k;
  }
  cfgChanged(true);
}
function addArea(){
  if(CFG.areas.length>=12){toast('12 areas is the limit');return;}
  let key='area',n=2;while(CFG.areas.some(a=>a.key===key))key='area-'+n++;
  CFG.areas.push({key,name:'New area',c:PALETTE[CFG.areas.length%PALETTE.length],ico:'layers'});
  sfx.tap();cfgChanged(true);paintAreas();
  const last=$('#set-areas').lastChild;if(last){const inp=last.querySelector('.f-in');inp.focus();inp.select();}
}
function paintSettings(){
  const keep=pbody.scrollTop;pbody.textContent='';
  const name=h('input',{class:'f-in',type:'text',maxlength:'40','aria-label':'Board name'});name.value=CFG.name;
  name.addEventListener('change',()=>{CFG.name=name.value.trim().slice(0,40)||'My work';name.value=CFG.name;cfgChanged(false);});
  const ini=h('input',{class:'f-in',type:'text',maxlength:'3','aria-label':'Your initials'});ini.value=CFG.initials;
  ini.addEventListener('change',()=>{CFG.initials=(ini.value.trim().slice(0,3)||'ME').toUpperCase();ini.value=CFG.initials;cfgChanged(false);});
  const unit=h('select',{class:'f-in','aria-label':'Card value unit'},h('option',{value:'$',text:'Dollars'}),h('option',{value:'h',text:'Hours'}));unit.value=CFG.unit;
  unit.addEventListener('change',()=>{CFG.unit=unit.value==='h'?'h':'$';sfx.tap();cfgChanged(false);});
  const th=h('select',{class:'f-in',id:'set-theme','aria-label':'Theme'},h('option',{value:'system',text:'Follow the computer'}),h('option',{value:'light',text:'Light'}),h('option',{value:'dark',text:'Dark'}));th.value=THEME.get();
  th.addEventListener('change',()=>{THEME.set(th.value);sfx.tap();});
  const us=h('select',{class:'f-in',id:'set-units','aria-label':'How helpers write percent'},h('option',{value:'si',text:'61 % (SI, NIST)'}),h('option',{value:'us',text:'61% (common US)'}));us.value=CFG.units;
  us.addEventListener('change',()=>{CFG.units=us.value==='us'?'us':'si';sfx.tap();cfgChanged(false);});
  const looks=lookPicker('set-looks');
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Look'}),looks,h('p',{class:'hint',text:'Four looks, one board. Cards, helpers and files are the same in each. Kept in this browser only.'})));
  const pk=h('select',{class:'f-in',id:'set-pack','aria-label':'Sound pack'},h('option',{value:'',text:'Follow the look'}),h('option',{value:'classic',text:'Classic'}),...SK_ORDER.map(k=>h('option',{value:k,text:SK[k].name+': '+SK[k].line.toLowerCase()})));pk.value=sfx.chosen;
  pk.addEventListener('change',()=>{sfx.use(pk.value);if(sfx.on){sfx.forward();setTimeout(()=>sfx.coin(2),260);}else toast('Sound is off. The speaker button in the top bar turns it on.');});
  pbody.append(fld('Sound pack',pk,'Five packs and the Classic set. Left on "Follow the look", Glass plays Prism, Arcade plays Goldrush, and Classic and Pane keep the Classic sounds.'));
  pbody.append(h('div',{class:'grid2'},fld('Board name',name),fld('Your initials',ini)),h('div',{class:'grid2'},fld('Card value is counted in',unit),fld('Theme',th,'The moon and sun button in the top bar switches it too. Arcade has one night theme.')),fld('Percent in helper notes',us,'The board writes a space before every unit. This sets the space before %.'));
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Areas'}),h('div',{class:'area-list',id:'set-areas'}),
    h('div',{class:'acts',style:'margin-top:8px'},h('button',{class:'btn plain',type:'button',onclick:addArea},ico(I.plus),'Add area'))));
  paintAreas();

  /* assistant */
  const cur=CFG.ai.mode,net=cur!=='off'&&cur!=='bridge'&&cur!=='team';
  const mode=h('select',{class:'f-in',id:'set-mode','aria-label':'How the board reaches the assistant'},
    h('option',{value:'team',text:'Agent team, through the linked folder (no network)'}),
    h('option',{value:'bridge',text:'Chat app, copy and paste (no network)'}),
    h('option',{value:'http',text:'HTTP endpoint (OpenAI-style)'}),
    Object.keys(connectors).filter(k=>k!=='http').map(k=>h('option',{value:k,text:'Plug-in: '+connectors[k].name})),
    net&&!connectors[cur]?h('option',{value:cur,text:'Plug-in "'+cur+'" (file not loaded)'}):null,
    h('option',{value:'off',text:'Off'}));
  mode.value=cur;
  mode.addEventListener('change',()=>{CFG.ai.mode=mode.value;sfx.tap();cfgChanged(false);paintSettings();});
  const label=h('input',{class:'f-in',type:'text',maxlength:'24','aria-label':'Assistant name'});label.value=CFG.ai.label;
  label.addEventListener('change',()=>{CFG.ai.label=label.value.trim().slice(0,24)||'Assistant';label.value=CFG.ai.label;cfgChanged(true);});
  const list=allowedOrigins();
  const lock=h('div',{class:'lock'+(list?'':' open'),text:list
    ?'Network lock: this copy can reach '+(list.length&&list[0]!=="'none'"?list.join(' and ')+' only.':'nothing.')+' The agent team and the chat app modes send nothing at all.'
    :'This copy has no network lock. A connector could reach any address.'});
  const sec=h('div',{class:'sec'},h('h4',{text:'Assistant'}),h('div',{class:'grid2'},fld('Connection',mode),fld('Name on the board',label)),
    h('p',{class:'hint',text:cur==='team'?'Helpers read board.json in the linked folder and write update files to its inbox. The assistant panel shows what they did and what comes next.'
      :cur==='bridge'?'You copy each packet into a chat app and paste its reply back. Next packet and Test the assistant show the copy and paste boxes.':''}));
  const gd=h('div',{class:'own two',id:'set-guard'});
  [['refuse','Refuse them'],['hold','Hold for my review']].forEach(([v,n])=>gd.append(h('button',{type:'button','aria-pressed':CFG.guard===v?'true':'false',text:n,onclick:()=>{if(CFG.guard===v)return;CFG.guard=v;sfx.tap();saveCfg();paintSettings();}})));
  sec.append(fld('Helper changes to cards you own',gd,'Helpers work only on cards you hand them, with Owner set to '+CFG.ai.label+' or Both. A change a helper sends for a card you own is refused, or waits for you in Review.'));
  pbody.append(sec);
  if(net){
    const url=h('input',{class:'f-in',type:'url',maxlength:'500',placeholder:'https://host/v1/chat/completions',autocomplete:'off',spellcheck:'false','aria-label':'Endpoint address'});url.value=CFG.ai.url;
    url.addEventListener('change',()=>{
      const v=url.value.trim().slice(0,500);CFG.ai.url=v;saveCfg();
      if(v&&!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(v)){sfx.err();toast('Use an https address, or http://localhost for a model on this computer.');}
      else if(v&&!originAllowed(v))toast(LOCK_MSG);
    });
    const model=h('input',{class:'f-in',type:'text',maxlength:'80',autocomplete:'off',spellcheck:'false','aria-label':'Model name'});model.value=CFG.ai.model;
    model.addEventListener('change',()=>{CFG.ai.model=model.value.trim().slice(0,80);saveCfg();});
    const tok=h('input',{class:'f-in',type:'password',maxlength:'400',autocomplete:'off',spellcheck:'false','aria-label':'Access token'});tok.value=aiToken;
    tok.addEventListener('change',()=>setToken(tok.value.trim()));
    pbody.append(fld('Endpoint address',url),h('div',{class:'grid2'},fld('Model name',model),fld('Access token',tok)),
      h('p',{class:'hint',text:'The token stays in this tab and is gone when the tab closes. It is never written to the board, to an export or to any file. Cookies and signed-in sessions are never sent.'}));
  }
  const inc=h('div',{class:'own two'});
  [[false,'Titles and dates only'],[true,'Titles, dates and notes']].forEach(([v,n])=>inc.append(h('button',{type:'button','aria-pressed':CFG.ai.notes===v?'true':'false',text:n,onclick:()=>{if(CFG.ai.notes===v)return;CFG.ai.notes=v;sfx.tap();saveCfg();paintSettings();}})));
  const vt=h('div',{class:'own two'});
  [[1,'Ask once'],[3,'Ask three times']].forEach(([v,n])=>vt.append(h('button',{type:'button','aria-pressed':CFG.ai.votes===v?'true':'false',text:n,onclick:()=>{if(CFG.ai.votes===v)return;CFG.ai.votes=v;sfx.tap();cfgChanged(false);paintSettings();}})));
  const pf=CFG.ai.profile;
  pbody.append(fld('What a prompt may include',inc),
    fld('Judgment steps',vt,'Causes, fixes, risks, comparisons and challenges are judgment steps. Asked three times, only what most answers agree on moves forward.'),lock,
    h('div',{class:'sec'},h('h4',{text:'Protocol'}),
      h('div',{class:'acts'},
        h('button',{class:'btn plain',type:'button',id:'set-test',onclick:()=>{sfx.tap();closePanel(true);openAi('hello');}},ico(I.gauge),pf?'Test again ('+pf.score+' of '+pf.total+')':'Test the assistant'),
        h('button',{class:'btn plain',type:'button',id:'set-protocol',onclick:()=>{sfx.tap();copyText(PROTOCOL,'Protocol copied');}},ico(I.copy),'Copy the protocol')),
      h('p',{class:'hint',text:'The protocol is a short page of standing instructions. Give it to your assistant once if it accepts them. Every packet also carries its own instructions, so this is optional.'})));

  /* folder sync */
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Folder sync'}),h('div',{id:'set-sync'})));
  /* The same instructions helpers find in board.json and AGENTS.md, to paste into an agent that cannot read the folder. */
  {const g=helperGuide(),pre=h('textarea',{class:'f-note cap code',id:'set-guide',rows:'8',readonly:true,'aria-label':'Instructions for helpers'});pre.value=g;
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Instructions for helpers'}),
      h('p',{class:'hint',text:'Helpers find these at the top of board.json, in AGENTS.md in the linked folder, and on every card they may work on as ready-made files. Each file a helper sends gets an answer in the results folder. For an agent that cannot read the folder, paste these into its instructions.'}),
      pre,h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'set-guide-copy',onclick:()=>{sfx.tap();copyText(helperGuide(),'Instructions copied');}},ico(I.copy),'Copy the instructions'))));}
  paintSyncSettings();

  pbody.append(tidySettings());paintStyle();
  pbody.append(stepSettings());
  pbody.append(crewSettings());paintCrewStats();
  pbody.append(vaultSettings());

  /* board file */
  const imp=twoTap(h('button',{class:'btn plain',type:'button'},ico(I.up),'Import and replace'),'Tap again to replace the board',()=>pickImport(true));
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Board file'}),
    h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',onclick:exportBoard},ico(I.down),'Export'),
      h('button',{class:'btn plain',type:'button',onclick:()=>pickImport(false)},ico(I.up),'Import and merge'),imp),
    h('p',{class:'hint',text:'An export is a plain JSON file of your cards and areas, the archive included. It never holds the endpoint address or the token. Every import shows what will change before anything does.'})));
  const clr=twoTap(h('button',{class:'btn danger',type:'button'},ico(I.trash),'Clear the board'),'Tap again to delete every card',()=>{snap('before clear');for(const id of [...S.cards.keys()])forget(id);persist();sfx.del();render();toast('Board cleared');paintSettings();});
  const ns=[...S.cards.values()].filter(isSample).length;
  pbody.append(h('div',{class:'sec'},h('h4',{text:'Start over'}),
    h('div',{class:'acts'},ns
      ?h('button',{class:'btn plain',type:'button',id:'set-unsample',onclick:removeSamples},ico(I.trash),'Remove sample cards ('+ns+')')
      :h('button',{class:'btn plain',type:'button',onclick:()=>{seed();sfx.add();render();toast('Sample cards added');paintSettings();}},ico(I.plus),'Add sample cards'),clr)));
  pbody.scrollTop=keep;
}
function removeSamples(){
  let n=0;for(const c of [...S.cards.values()])if(isSample(c)){forget(c.id);n++;}
  persist();sfx.del();render();toast(n+(n===1?' sample card removed':' sample cards removed'));paintSettings();
}
function paintSyncSettings(){
  const box=$('#set-sync');if(!box)return;box.textContent='';
  if(!FS_OK){box.append(h('p',{class:'hint',text:'This browser does not let a page use a folder, or it has been turned off. Export and Import still work.'}));return;}
  const L=CFG.sync.linked;
  if(!L){
    box.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'set-link',onclick:linkFolder},ico(I.folder),'Link a folder')),
      h('p',{class:'hint',text:'The board keeps board.json in the folder, always the newest copy, and picks up update files that a helper leaves in the inbox folder inside it. Pick a folder on this computer that your workplace allows for work files.'}));
    return;
  }
  const st=SY.state,on=st==='on'||st==='other'||st==='starting',bad=st==='locked'||st==='error'||st==='lost';
  const txt=st==='on'?'On. Checked '+(clock(SY.readAt)||'just now')+(SY.wroteAt?', board.json written '+clock(SY.wroteAt):'')+'.'
    :st==='other'?'On in another tab of this board.':st==='starting'?'Starting.':st==='paused'?'Paused. Nothing is read or written.'
    :st==='locked'?'Waiting for you to allow the folder again.':st==='lost'?'The browser no longer has this folder.':st==='error'?'Stopped: '+SY.why:'Off.';
  const unl=twoTap(h('button',{class:'btn plain',type:'button',id:'set-unlink'},ico(I.x),'Unlink'),'Tap again to unlink',unlinkFolder);
  box.append(h('div',{class:'lock'+(bad?' open':''),id:'set-sync-state',text:'"'+L+'" · '+txt}),
    h('div',{class:'acts'},
      h('button',{class:'btn plain',type:'button',id:'set-sync-toggle',onclick:toggleSync},ico(on?I.syncOff:I.sync),on?'Pause':(bad?'Reconnect':'Sync now')),
      st==='on'?h('button',{class:'btn plain',type:'button',id:'set-sync-now',onclick:()=>{sfx.tap();syncNow();}},ico(I.again),'Check now'):null,
      h('button',{class:'btn plain',type:'button',onclick:linkFolder},ico(I.folder),'Change folder'),unl));
  const auto=h('div',{class:'own two'});
  [[true,'Apply when nothing conflicts'],[false,'Ask me first']].forEach(([v,n])=>auto.append(h('button',{type:'button','aria-pressed':CFG.sync.auto===v?'true':'false',text:n,onclick:()=>{if(CFG.sync.auto===v)return;CFG.sync.auto=v;saveCfg();sfx.tap();paintSyncSettings();syncNow();}})));
  box.append(fld('Update files in the inbox',auto,'A change to a card you edited after the helper read it is a conflict. Conflicts always wait for you.'));
}
/* An export holds every card: the ones on the board and the ones in the archive. */
async function exportBoard(){
  const data=await fullExport();
  saveFile(JSON.stringify(data,null,2),slug(CFG.name)+'-kanban-'+dayKey(new Date())+'.json');
  CFG.lastExport=data.exportedAt;saveCfg();paintSync();sfx.forward();toast('Board exported');
}
let importReplace=false,importAsked=-1e9;
function pickImport(replace){importReplace=replace;importAsked=performance.now();const f=$('#file-in');f.value='';f.click();}
/* A file that arrives without a person choosing Import was fed in by a script, such as an add-on.
   It is merged the way the inbox is: changes apply, changes to cards you edited since wait for you. */
function onFileInput(e){
  const manual=performance.now()-importAsked<300000;importAsked=-1e9;
  const f=e.target.files&&e.target.files[0];
  importFile(f,manual&&importReplace,!manual);
}
function importFile(file,replace,auto){
  if(!file)return;
  if(file.size>5e6){sfx.err();toast('That file is too large to be a board export');return;}
  const fr=new FileReader();
  fr.onerror=()=>{sfx.err();toast('The browser could not read that file');};
  fr.onload=()=>{
    let o=null,fixed=[];try{o=JSON.parse(String(fr.result));}catch(e){if(auto){const r=looseParse(String(fr.result));if(r){o=r.o;fixed=r.fixed;}}}
    if(auto&&o)o=shapeUpdate(o,fixed)||o;
    if(!isUpdate(o)){sfx.err();toast('That file is not a board export');return;}
    if(replace&&!Array.isArray(o.cards)){sfx.err();toast('That file has no cards to load');return;}
    if(auto){
      const plan=planUpdate(o,{src:'page',label:file.name,fixed}),res=applyPlan(plan,{auto:true});
      if(res.held)toast(res.held+(res.held===1?' change needs your decision':' changes need your decision'));
      return;
    }
    openReview(planUpdate(o,{src:'import',label:file.name,replace}));
  };
  fr.readAsText(file);
}

/* ---------- live work: what is being worked on now, by whom, and what just finished ---------- */
/* ---------- what the board saved the person: time, effort and load, with the working shown ---------- */
function openSaved(){openPanel('saved','What the board saved you','Worked out in this browser from the cards on the board');paintSaved();}
function savedLive(){if(typeof pn==='undefined'||!pn||pn.kind!=='saved')return;const a=document.activeElement;if(a&&pbody.contains(a)&&a.tagName==='INPUT')return;paintSaved();}
function paintSaved(){
  if(!pn||pn.kind!=='saved')return;
  const keep=pbody.scrollTop,t=totals();let wait=0,blk=0,qs=0,rev=0,bk=0;
  for(const c of S.cards.values())for(const x of forYou(c)){wait++;if(x.k==='back')bk++;else if(x.k==='blocker')blk++;else if(x.k==='question')qs++;else rev++;}
  const needs=wait+t.over,n=(v,one,many)=>h('li',null,h('b',{text:String(v)}),' '+(v===1?one:many));
  const tile=(v,label,id)=>h('span',id?{id}:null,h('b',{text:String(v)}),' '+label),pl=(v,one,many)=>v===1?one:many;
  pbody.textContent='';
  const hours=h('div',{class:'sv-hours',id:'sv-hours'},...TYPES.map(([k,name])=>{
    const i=h('input',{class:'f-in',type:'number',min:'0',max:'200',step:'0.25',inputmode:'decimal','aria-label':'By-hand hours for '+name,'data-type':k});i.value=String(CFG.hours[k]);
    i.addEventListener('change',()=>{const o={...CFG.hours};o[k]=i.value;CFG.hours=cleanHours(o);i.value=String(CFG.hours[k]);saveCfg();hud();paintSaved();});
    return h('label',null,name,i);}));
  pbody.append(
    hoursSection(),
    h('div',{class:'sec'},h('h4',{text:'By-hand hours for each card type'}),hours,h('p',{class:'hint',text:'These are your figures. Change them to match how long the work takes you. Kept in this browser only.'})),
    h('div',{class:'sec'},h('h4',{text:'Effort'}),
      h('div',{class:'own-sum'},tile(t.hSteps,pl(t.hSteps,'step closed by a helper','steps closed by helpers'),'sv-steps'),tile(t.hFiles,pl(t.hFiles,'file saved','files saved'),'sv-files'),tile(t.hNotes,pl(t.hNotes,'note written','notes written'),'sv-notes'),tile(t.hCards,pl(t.hCards,'card finished with a helper','cards finished with a helper'),'sv-cards')),
      h('p',{class:'hint',text:'Counted from the cards: a step carries a helper name only when a helper closed it. "Handled for you" on the board is steps plus files.'})),
    h('div',{class:'sec'},h('h4',{text:'Load'}),
      h('div',{class:'own-sum'},tile(needs,'waiting on you now','sv-needs'),tile(t.handled,'handled for you','sv-handled')),
      h('ul',{class:'sv-list'},n(bk,'card a helper handed back to you','cards helpers handed back to you'),n(blk,'blocker waiting on an answer','blockers waiting on an answer'),n(qs,'helper question open','helper questions open'),n(rev,'finished card to review','finished cards to review'),n(t.over,'card late','cards late')),
      h('p',{class:'hint',text:'Stress has no direct measure. This sets what waits on you against what was done without you.'})),
    h('div',{class:'sec'},h('h4',{text:'Value on the cards'}),
      h('div',{class:'own-sum'},tile(fmtVal(t.open),CFG.unit==='h'?'open':'at stake','sv-open'),tile(fmtVal(t.secured),CFG.unit==='h'?'on done cards':'secured','sv-secured')),
      h('p',{class:'hint',text:'The totals the board showed here before, from the value you set on each card.'})));
  pbody.scrollTop=keep;
}
function openLive(){openPanel('live','Live work','Updates as cards change and helpers report in');paintLive();}
function nowOf(c,e){
  if(e&&(e.k==='working'||e.k==='blocked')&&e.text)return(e.k==='blocked'?'Blocked: ':'Now: ')+e.text;
  const st=c.steps.find(s=>!s.d);if(st)return'Next: '+st.t;
  const open=stageOpen(c);if(open)return'Next: '+CELLS[open].name;
  return'';
}
function liveRow(c,e){
  /* Quiet means the helper holding the card has not reported for 30 minutes, whatever else happened on it. */
  const who=c.who||(e&&e.by)||'You',he=c.who?lastFor(c.id,c.who):e,quiet=c.who&&(!he||Date.now()-Date.parse(he.t)>LIVE_MS);
  const done=c.steps.filter(s=>s.d).length,sub=[nowOf(c,e),c.steps.length?done+'/'+c.steps.length+' steps':''].filter(Boolean).join(' · ');
  return h('button',{class:'lw'+(e&&e.k==='blocked'?' blocked':''),type:'button',onclick:()=>{sfx.tap();closePanel(true);openSheet(c.id);}},
    h('span',{class:'lw-who'+(liveOf(c)?' on':'')},h('i'),who),
    h('span',{class:'lw-main'},h('b',{text:c.title}),sub?h('small',{text:sub}):null),
    h('span',{class:'lw-when'+(quiet?' quiet':''),text:quiet?(he?'quiet '+ago(he.t).replace(' ago',''):'no reports'):(e?ago(e.t):'')}));
}
function paintLive(){
  if(!pn||pn.kind!=='live')return;
  pbody.textContent='';
  const doing=[...S.cards.values()].filter(c=>c.status==='doing').map(c=>({c,e:lastFor(c.id)}))
    .sort((x,y)=>(y.e?y.e.t:'').localeCompare(x.e?x.e.t:'')||x.c.order-y.c.order);
  const wn=h('div',{class:'sec'},h('h4',{text:'Working now'}));
  if(doing.length){const l=h('div',{class:'lw-list',id:'live-now'});doing.forEach(x=>l.append(liveRow(x.c,x.e)));wn.append(l);}
  else wn.append(h('p',{class:'hint',text:'Nothing is in progress. Cards in the In progress lane show here with who has them and the step they are on.'}));
  pbody.append(wn);
  /* Helpers seen in the last day, with what each one last did. */
  const cut=Date.now()-864e5,last=new Map();
  for(const e of S.act)if(e.by&&Date.parse(e.t)>cut)last.set(e.by,e);
  if(last.size){
    const ul=h('ul',{class:'out-l',id:'live-helpers'});
    const rates=passRates();
    [...last.values()].sort((a,b)=>b.t.localeCompare(a.t)).forEach(e=>{
      const holds=[...S.cards.values()].filter(c=>{if(c.status!=='doing')return false;if(c.who===e.by)return true;const lv=liveOf(c);return !!lv&&lv.by===e.by;}).length;
      const state=e.k==='idle'?'Free':e.k==='blocked'?'Blocked':holds?'On '+holds+(holds===1?' card':' cards'):'No card in progress';
      const rt=rates.get(e.by),pr=rt&&rt.n?h('span',{class:'pass'+(rt.ok/rt.n>=.8?' good':rt.ok/rt.n<.5?' poor':''),title:rt.ok+' of '+rt.n+' notes in the last 7 days broke no rule of the work code',text:Math.round(100*rt.ok/rt.n)+(CFG.units==='us'?'%':' %')+' notes to code'}):null;
      ul.append(h('li',null,h('span',null,h('b',{text:e.by}),' · '+state,pr?' · ':null,pr),h('small',{text:'Last: '+actLine(e)+(e.title?' · '+e.title:'')+' · '+ago(e.t)})));
    });
    pbody.append(h('div',{class:'sec'},h('h4',{text:'Helpers'}),ul));
  }
  const fin=S.act.filter(e=>e.k==='step'||e.k==='stage'||e.k==='done').slice(-25).reverse();
  const fs=h('div',{class:'sec'},h('h4',{text:'Just finished'}));
  if(fin.length){const ul=h('ul',{class:'out-l',id:'live-done'});fin.forEach(e=>ul.append(evRow(e)));fs.append(ul);}
  else fs.append(h('p',{class:'hint',text:'Finished steps and cards show here.'}));
  pbody.append(fs);
  const all=S.act.slice(-60).reverse();
  if(all.length){const ul=h('ul',{class:'out-l'});all.forEach(e=>ul.append(evRow(e)));pbody.append(h('details',{class:'outwrap'},h('summary',{text:'All activity'}),ul));}
  pbody.append(h('p',{class:'hint',text:'Helpers report through update files or the page hook. The board also logs what changes. Kept in this browser for 7 days.'}));
}
function evRow(e){
  const c=e.id?S.cards.get(e.id):null;
  return h('li',{class:'ev'},h('span',null,h('b',{text:e.by||'You'}),' '+actLine(e)),h('small',{text:[(c?c.title:e.title),ago(e.t)].filter(Boolean).join(' · ')}));
}

/* ---------- review: every outside change is shown before it is applied ---------- */
function openReview(plan,opt){
  const title=plan.src==='import'?(plan.replace?'Replace the board':'Review the import'):plan.src==='held'?'Changes that need you':'Updates from '+(plan.from||'the inbox');
  openPanel('review',title,plan.label||(plan.from?'From '+plan.from:''));
  pn.plan=plan;pn.choices=new Map();pn.opt=opt||{};
  for(const u of plan.conf)pn.choices.set('c:'+u.id,'mine');
  for(const r of plan.replies)if(!r.ok)pn.choices.set('r:'+r.id+':'+r.st,'skip');
  (plan.anotes||[]).forEach((n,i)=>{if(!n.ok)pn.choices.set('n:'+i,'skip');});
  (plan.rewrites||[]).forEach((w,i)=>pn.choices.set('w:'+i,'mine'));
  (plan.tidies||[]).forEach(t=>{if(t.hold&&!t.bad)pn.choices.set('t:'+t.id,'mine');});
  paintReview();
}
function paintReview(){
  const plan=pn.plan,rows=[],line=(n,t,cls)=>{if(n)rows.push(h('li',{class:'rv'+(cls?' '+cls:'')},h('b',{text:String(n)}),h('span',{text:t})));};
  pbody.textContent='';
  const fine=plan.replies.filter(r=>r.ok).length;
  if(plan.replace){
    line(plan.drop,plan.drop===1?'card on this board now is removed':'cards on this board now are removed','warn');
    line(plan.add.length,plan.add.length===1?'card is loaded from the file':'cards are loaded from the file');
    line(plan.areas.length,'areas from the file replace yours');
  }else{
    line(plan.add.length,plan.add.length===1?'new card goes to the board':'new cards go to the board');
    line(plan.upd.length,plan.upd.length===1?'card is updated':'cards are updated');
    const cPlain=plan.conf.filter(u=>!u.why).length,cTold=plan.conf.length-cPlain;
    line(cPlain,cPlain===1?'card changed on both sides. You choose below':'cards changed on both sides. You choose below','warn');
    line(cTold,cTold===1?'change waits for your decision. You choose below':'changes wait for your decision. You choose below','warn');
    line(fine,fine===1?'step result is filed':'step results are filed');
    line(plan.replies.length-fine,'step '+(plan.replies.length-fine===1?'result has':'results have')+' no handshake. You choose below','warn');
    const an=plan.anotes||[],okN=an.filter(n=>n.ok).length,rw=(plan.rewrites||[]).length;
    line(okN,okN===1?'agent note is added':'agent notes are added');
    line(an.length-okN,(an.length-okN===1?'agent note comes':'agent notes come')+' from a helper that does not hold the card. You choose below','warn');
    line(rw,(rw===1?'helper wants':'helpers want')+' to rewrite a description. You choose below','warn');
    const td=(plan.tidies||[]).filter(t=>t.hold&&!t.bad).length;line(td,(td===1?'card was':'cards were')+' put into the standard shape by a helper. You choose below','warn');
    line(plan.areas.length,(plan.areas.length===1?'new area: ':'new areas: ')+plan.areas.map(a=>a.name).join(', '));
    line((plan.acts||[]).length,(plan.acts||[]).length===1?'activity update for the live view':'activity updates for the live view','dim');
    line(plan.skip,plan.skip===1?'card is skipped because your copy is newer':'cards are skipped because your copy is newer','dim');
    line(plan.same,plan.same===1?'card has no change':'cards have no change','dim');
  }
  line(plan.lost,(plan.lost===1?'card names an area':'cards name an area')+' this board has no room for. '+(plan.lost===1?'It goes':'They go')+' to '+(plan.replace?(plan.areas[0]||AREAS[0]).name:AREAS[0].name),'warn');
  line(plan.gone,plan.gone===1?'update is for a card no longer on this board and is left out':'updates are for cards no longer on this board and are left out','dim');
  line(plan.bad,plan.bad===1?'entry could not be read and is left out':'entries could not be read and are left out','dim');
  const nothing=!plan.replace&&!plan.add.length&&!plan.upd.length&&!plan.conf.length&&!plan.replies.length&&!plan.areas.length&&!(plan.acts||[]).length&&!(plan.anotes||[]).length&&!(plan.rewrites||[]).length&&!(plan.tidies||[]).some(t=>!t.bad);
  pbody.append(h('div',{class:'sec'},h('h4',{text:'What changes'}),nothing?h('p',{class:'hint',text:'Nothing in this file changes the board.'}):null,h('ul',{class:'rv-list',id:'rv-list'},rows)));
  const list=(head,items)=>{if(!items.length)return;const ul=h('ul',{class:'out-l'});items.slice(0,40).forEach(t=>ul.append(h('li',null,h('span',{text:t[0]}),t[1]?h('small',{text:t[1]}):null)));
    if(items.length>40)ul.append(h('li',null,h('small',{text:'and '+(items.length-40)+' more'})));pbody.append(h('details',{class:'outwrap'},h('summary',{text:head}),ul));};
  if(!plan.replace)list('New cards',plan.add.map(x=>[typeof x.data.title==='string'&&x.data.title.trim()?x.data.title.trim().slice(0,300):'Untitled',x.data.who?'@'+String(x.data.who).slice(0,40):'']));
  list('Updates',plan.upd.map(u=>[u.title,'Changes '+u.fields]));
  const cPl=plan.conf.filter(u=>!u.why),cTo=plan.conf.filter(u=>u.why);
  if(cPl.length){
    const box=h('div',{class:'sec'},h('h4',{text:'Changed on both sides'}),h('p',{class:'hint',text:'You edited these cards after this copy of them was made. Yours stays unless you pick theirs.'}));
    cPl.forEach(u=>box.append(choiceRow(u.title,'Their copy changes '+u.fields,'c:'+u.id,[['mine','Keep mine'],['theirs','Take theirs']])));
    pbody.append(box);
  }
  if(cTo.length){
    const box=h('div',{class:'sec'},h('h4',{text:'Waiting for your decision'}));
    cTo.forEach(u=>box.append(choiceRow(u.title,u.why+(u.fin?'':' Their copy changes '+u.fields+'.'),'c:'+u.id,u.fin?[['mine','Not yet'],['theirs','Move to Done']]:[['mine','Keep mine'],['theirs','Take theirs']])));
    pbody.append(box);
  }
  const stray=(plan.anotes||[]).map((n,i)=>[n,i]).filter(([n])=>!n.ok);
  if(stray.length){
    const box=h('div',{class:'sec'},h('h4',{text:'Agent notes from someone else'}),h('p',{class:'hint',text:'Only the helper named in Next step with writes agent notes. These came from another name.'}));
    stray.forEach(([n,i])=>box.append(choiceRow(n.title,n.by+': '+(n.text.length>140?n.text.slice(0,140)+'\u2026':n.text),'n:'+i,[['skip','Leave out'],['add','Add it']])));
    pbody.append(box);
  }
  if((plan.rewrites||[]).length){
    const box=h('div',{class:'sec'},h('h4',{text:'Description rewrites'}),h('p',{class:'hint',text:'A helper sent a new description instead of adding a note. Yours stays unless you pick theirs.'}));
    plan.rewrites.forEach((w,i)=>box.append(choiceRow(w.title,'New description: '+(w.note.length>140?w.note.slice(0,140)+'\u2026':w.note),'w:'+i,[['mine','Keep mine'],['theirs','Take theirs']])));
    pbody.append(box);
  }
  const tds=(plan.tidies||[]).filter(t=>t.hold&&!t.bad);
  if(tds.length){
    const box=h('div',{class:'sec',id:'rv-tidy'},h('h4',{text:'Tidied cards'}),h('p',{class:'hint',text:'A helper rewrote the title and the description in the standard shape and laid out the steps. Your words stay on the card either way, and you can swap later.'}));
    tds.forEach(t=>{const c=S.cards.get(t.id);
      box.append(choiceRow(c?c.title:t.title,(t.why?t.why+' ':'')+'New title: '+t.to.title,'t:'+t.id,[['mine','Keep mine'],['theirs','Take the tidy']]),
        h('details',{class:'tidy-d'},h('summary',{text:'See the tidy version'}),h('div',{class:'tidy-o'},h('b',{text:t.to.title}),h('p',{text:t.to.note}),h('ol',null,t.to.steps.map(s=>h('li',{text:s}))))));});
    pbody.append(box);
  }
  const loose=plan.replies.filter(r=>!r.ok);
  if(loose.length){
    const box=h('div',{class:'sec'},h('h4',{text:'Step results without a handshake'}),h('p',{class:'hint',text:'These are missing their ACK or END line, so they may be cut off.'}));
    loose.forEach(r=>box.append(choiceRow(r.title,CELLS[r.st]?CELLS[r.st].name:r.st,'r:'+r.id+':'+r.st,[['skip','Leave out'],['file','File it']])));
    pbody.append(box);
  }
  const later=plan.src==='folder'||plan.src==='held';
  pbody.append(h('div',{class:'acts'},
    h('button',{class:'btn primary',type:'button',id:'rv-apply',onclick:applyReview},ico(I.check),nothing?(later?'Mark as read':'Close'):plan.replace?'Replace the board':'Apply'),
    h('button',{class:'btn plain',type:'button',id:'rv-cancel',onclick:()=>{sfx.back();closePanel();}},later?'Not now':'Cancel')));
}
function choiceRow(title,sub,key,opts){
  const own=h('div',{class:'own two'});
  const paint=()=>{own.textContent='';opts.forEach(([v,n])=>own.append(h('button',{type:'button','aria-pressed':pn.choices.get(key)===v?'true':'false',text:n,onclick:()=>{pn.choices.set(key,v);sfx.tap();paint();}})));};
  paint();
  return h('div',{class:'cf'},h('div',{class:'cf-t'},h('b',{text:title}),h('small',{text:sub})),own);
}
function applyReview(){
  if(!pn||pn.kind!=='review')return;
  snap('before import');
  const plan=pn.plan,opt=pn.opt,res=applyPlan(plan,{choices:pn.choices});
  closePanel(true);
  const said=[];
  if(plan.replace)said.push(res.added+(res.added===1?' card loaded':' cards loaded'));
  else{if(res.added)said.push(res.added+' added');if(res.updated)said.push(res.updated+' updated');if(res.kept)said.push(res.kept+' kept as yours');if(res.filed)said.push(res.filed+(res.filed===1?' step result filed':' step results filed'));if(res.notes)said.push(res.notes+(res.notes===1?' agent note added':' agent notes added'));if(res.tidied)said.push(res.tidied+(res.tidied===1?' card tidied':' cards tidied'));}
  if(said.length){sfx.add();toast(said.join(', '));}
  if(opt.onApply)opt.onApply(res);
}

/* ---------- wiring ---------- */
function paintTheme(){
  const b=$('#theme-btn');if(b){const d=THEME.dark();b.innerHTML=svg(d?I.sun:I.moon,K.iBar);b.setAttribute('aria-pressed',d?'true':'false');b.setAttribute('aria-label',d?'Switch to light mode':'Switch to dark mode');b.title=b.getAttribute('aria-label');}
  const sel=$('#set-theme');if(sel&&sel.value!==THEME.get())sel.value=THEME.get();
}
/* The look changed, here or in another tab: mark the picker and measure the group switch again. */
function paintLook(){
  const v=LOOK.get();document.querySelectorAll('.looks .look-opt').forEach(b=>b.setAttribute('aria-pressed',b.getAttribute('data-look')===v?'true':'false'));
  requestAnimationFrame(()=>{moveThumb();});
}
/* The figures, the level card and the two New card buttons are built for the look in use. */
function onMedal(){
  const t=totals(),lv=levelOf(t.xp);sfx.coin(Math.floor(Math.random()*8));haptic(10);
  if(SKIN==='arcade'){
    const r=medal.getBoundingClientRect();fx.sparks(r.left+r.width/2,r.top+r.height/2,12,'#ffe58a');
    if(!RM)medal.animate([{rotate:'0deg'},{rotate:'360deg'}],{duration:620,easing:SPRING});
    toast('Level '+lv.L+' \u00b7 '+t.xp+' XP \u00b7 '+(lv.span-lv.into)+' XP to '+rankName(lv.L+1));
  }else{bump(medal);toast('Level '+lv.L+', '+rankName(lv.L)+'. '+(lv.span-lv.into)+' XP to '+rankName(lv.L+1)+'.');}
}
function mountShell(){
  buildStats();medal.addEventListener('click',onMedal);
  const lv=$('#lvl');lv.textContent='';
  if(SKIN==='arcade')lv.append(h('div',{class:'lvl-rays'}),h('div',{class:'lvl-card'},h('div',{class:'lvl-medal',id:'lvl-big',text:'2'}),h('small',{text:'Level up'}),h('h2',{id:'lvl-rank',text:rankName(2)}),h('p',{text:'Tap to keep going'})));
  else lv.append(h('div',{class:'lvl-card'},h('small',{text:'Level up'}),h('div',{class:'lvl-big',id:'lvl-big',text:K.own?'02':'2'}),h('h2',{id:'lvl-rank',text:rankName(2)}),h('p',{text:'Tap anywhere to continue'})));
  const fab=$('#fab');fab.textContent='';fab.append(ico(I.plus,SKIN==='arcade'?22:18),'New card');
  const nt=$('#new-top');nt.textContent='';nt.append(ico(I.plus,16),'New card');
  $('#search-btn').innerHTML=svg(I.search,K.iBar);$('#ai-btn').innerHTML=svg(I.spark,K.iBar);$('#set-btn').innerHTML=svg(I.tune,K.iBar);$('#look-btn').innerHTML=svg(I.gem,K.iBar);$('#look-btn').title='Looks';
  lastL=0;paintXp(xpShown);paintSync();
}
/* The look changed, here or in another tab: take its constants and colours, rebuild the shell and draw every card again. */
function relook(){
  if(ed)closeSheet();closeOd();closeLk();
  for(const el of els.values())el.remove();els.clear();builtGroup=null;firstPaint=true;
  mountShell();buildChips();paintTheme();paintSound();
  if(typeof paintSyncBtn==='function')paintSyncBtn();
  render();paintLook();
  if(pn&&pn.kind==='ai'&&typeof paintAi==='function')paintAi();
}
function paintSound(){const b=$('#sound');b.innerHTML=svg(sfx.on?I.son:I.soff,K.iBar);b.setAttribute('aria-pressed',sfx.on?'true':'false');b.setAttribute('aria-label',K.own?(sfx.on?'Sound on':'Sound off'):(sfx.on?'Sound and skins':'Sound and skins, muted'));b.title=K.own?'':'Sound and skins';}
function wire(){
  const newCard=()=>{sfx.tap();openSheet(null,{status:'inbox'});};
  $('#fab').addEventListener('click',newCard);$('#new-top').addEventListener('click',newCard);
  const sb=$('#search-btn'),bar=$('#searchbar'),q=$('#q');let qt=0;
  sb.addEventListener('click',()=>{
    const open=bar.hidden;bar.hidden=!open;sb.setAttribute('aria-expanded',open?'true':'false');sfx.tap();
    if(open)q.focus();else if(S.query){q.value='';S.query='';render();}
  });
  q.addEventListener('input',()=>{clearTimeout(qt);qt=setTimeout(()=>{S.query=q.value.trim().toLowerCase();render();},140);});
  $('#ai-btn').addEventListener('click',()=>{sfx.tap();openAi();});
  $('#set-btn').addEventListener('click',()=>{sfx.tap();openSettings();});
  $('#sync-btn').addEventListener('click',toggleSync);
  $('#file-in').addEventListener('change',onFileInput);
  scrim.addEventListener('click',()=>{if(performance.now()-openedAt<380)return;if(ed)closeSheet();if(pn)closePanel();closeOd();closeLk();});
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(odOpen||lkOpen){closeOd();closeLk();return;}if(ed)closeSheet();else if(pn)closePanel();});
  $('#od').addEventListener('click',overdrive);
  $('#look-btn').addEventListener('click',()=>{sfx.tap();openLooks();});
  $('#theme-btn').addEventListener('click',()=>{const d=!THEME.dark();THEME.set(d?'dark':'light');sfx.tap();toast(d?'Dark mode on':'Light mode on');});
  THEME.mq.addEventListener('change',()=>THEME.apply());
  THEME.apply();
  /* Classic and Pane: the button turns sound on and off. Glass and Arcade: it opens the skins locker, which holds the switch. */
  $('#sound').addEventListener('click',()=>{if(!K.own){sfx.tap();openLk();return;}sfx.set(!sfx.on);paintSound();toast(sfx.on?'Sound on':'Sound off');});
  paintSound();
  $('#seg').addEventListener('click',e=>{
    const b=e.target.closest('button[data-g]');if(!b||b.dataset.g===S.group)return;
    S.group=b.dataset.g;document.querySelectorAll('#seg button').forEach(x=>x.setAttribute('aria-selected',x===b?'true':'false'));
    moveThumb();sfx.forward();haptic(10);board.scrollLeft=0;render();
  });
  /* Glass lights a card under the pointer */
  board.addEventListener('pointermove',e=>{if(LOOK.get()!=='glass'||e.pointerType!=='mouse'||drag.active)return;const c=e.target.closest?e.target.closest('.card'):null;if(c)lightAt(c,e);},{passive:true});
  window.addEventListener('resize',moveThumb);
  /* a look can bring its own font, and the group switch is measured in it */
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(moveThumb);
  if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',moveThumb);
  if(window.ResizeObserver)new ResizeObserver(()=>moveThumb()).observe($('#seg'));
  /* Another tab, or an add-on, saved: merge its changes in card by card. Nothing this tab holds is written over. */
  window.addEventListener('storage',e=>{
    if(e.key===KEY.theme){THEME.apply();return;}
    if(e.key===KEY.look){LOOK.apply();return;}
    if(e.key===KEY.stamp){stampHeard(e.newValue);return;}
    if(e.key===KEY.ledger){loadLedger();render();if(pn&&pn.kind==='arch')paintArchive();return;}
    if(e.key===KEY.style){loadStyle();if(pn&&pn.kind==='set')paintStyle();return;}
    if(e.key===KEY.time){loadTime();hud();if(pn&&pn.kind==='saved')paintSaved();return;}
    if(e.key===KEY.crew){loadCrew();if(pn&&pn.kind==='set')paintCrewStats();return;}
    if(e.key===KEY.cards){
      guardBefore();guardAfter(e.newValue!=null?e.newValue:store.raw(KEY.cards));
      if(!mergeIn(readStored()))return;
      if(ed&&!ed.isNew&&!S.cards.has(ed.id)){closeSheet(true);toast('That card was deleted in another tab.');}
      render();paintHeld();syncDirty();
    }else if(e.key===KEY.cfg){
      const prev=CFG.sync;CFG=loadCfg();cfgRev++;setAreas();nameOwners();
      for(const [id,c] of S.cards)S.cards.set(id,norm(id,c));
      buildChips();builtGroup=null;paintLabels();paintSync();render();syncCfgChanged(prev);
      if(pn&&pn.kind==='set')paintSettings();
    }else if(e.key===KEY.held)loadHeld();
    else if(e.key===KEY.packets)loadPackets();
    else if(e.key===KEY.prompts){loadPrompts();syncDirty();if(pn&&pn.kind==='ai')paintAiSoon();}
    else if(e.key===KEY.tests||e.key===KEY.testrun){loadTests();syncDirty();if(pn&&pn.kind==='ai')paintAiSoon();}
    else if(e.key===KEY.helpers){loadHelpers();syncDirty();if(pn&&pn.kind==='ai')paintAiSoon();}
    else if(e.key===KEY.act){loadAct();render();if(pn&&pn.kind==='live')paintLive();}
  });
  let day=dayKey(new Date());setInterval(()=>{const d=dayKey(new Date());if(d!==day){day=d;render();}},60000);
  /* Live badges fade after 30 quiet minutes and times move on: refresh both. */
  setInterval(()=>{crewTick();render();if(pn&&pn.kind==='live'){const k=pbody.scrollTop;paintLive();pbody.scrollTop=k;}},30000);
}
function init(){
  /* The stored cards and their stamp, as they are before this page writes anything. */
  const raw0=store.raw(KEY.cards),st0=stampOf();
  nameOwners();mountShell();buildChips();wire();paintLabels();paintXp(0);
  loadLedger();loadTime();loadCrew();loadOrder();loadCards();loadStyle();styleSeed();loadPackets();loadHeld();loadAct();loadPrompts();loadTests();loadHelpers();{const sf=store.read(KEY.seen);S.seenF=sf&&typeof sf==='object'&&!Array.isArray(sf)?sf:{};}
  if(!S.cards.size&&!store.read(KEY.seeded))seed();
  store.write(KEY.seeded,1);flush();
  if(!store.ok){notes.conn='This browser is not saving the board. Export a backup from Settings before you close the tab.';paintNotice();}
  moveThumb();paintSync();render();syncBoot();ownNotice();vaultBoot(raw0,st0);timeBoot();
}
/* After the 2.0 upgrade: cards that name a helper but belong to the person are no longer worked. Say so once. */
function ownNotice(){
  if(CFG.ownNote===1||!UPGRADED)return;
  const n=[...S.cards.values()].filter(c=>c.status!=='done'&&c.owner==='you'&&c.who&&isHelperName(c.who)).length;
  notes.own=n?{text:'Helpers now work only on cards you hand them. '+n+(n===1?' card names a helper but is yours.':' cards name a helper but are yours.'),act:{label:'Review',fn:()=>{CFG.ownNote=1;saveCfg();notes.own=null;paintNotice();openAi('status');}}}:null;
  paintNotice();
}
init();
})();
