/* ---------- Overdrive: arm cards, then hand them all to the helpers in one press ----------
   Glass and Arcade carry a dock button for it. A card you own can be armed from its dialog. It stays yours, and no
   helper is told anything, until you press Overdrive. That one press hands every armed card over, the same way
   "Hand to Assistant" does for one card. The list of armed cards is kept in this browser only, like the look and the
   sound pack: it is not on the card, so it never reaches board.json and a helper reads exactly what it read before. */
const ARMED=new Set();
try{const a=JSON.parse(localStorage.getItem('wk-armed')||'[]');if(Array.isArray(a))a.slice(0,500).forEach(x=>{if(typeof x==='string')ARMED.add(x);});}catch(e){}
function saveArmed(){
  for(const id of [...ARMED]){const c=S.cards.get(id);if(!c||c.owner!=='you'||c.status==='done')ARMED.delete(id);}
  try{if(ARMED.size)localStorage.setItem('wk-armed',JSON.stringify([...ARMED]));else localStorage.removeItem('wk-armed');}catch(e){}
}
function isArmed(c){return!!c&&ARMED.has(c.id)&&c.owner==='you'&&c.status!=='done';}
/* queued: armed, still yours. sent: handed over, no helper holds it yet. working: a helper holds it. */
function flow(c){if(c.status==='done')return'';if(c.owner==='you')return isArmed(c)?'queued':'';return c.who?'working':'sent';}
/* On a card, in the looks that have the dock: where it stands on the way to a helper. */
function flowChips(c,chips){
  const f=flow(c);
  if(f==='queued')chips.append(h('span',{class:'chip queue'},ico(I.bolt,11),'Queued for Overdrive'));
  else if(f==='sent')chips.append(h('span',{class:'chip queue'},ico(I.clock,11),'Sent, awaiting pickup'));
  else if(f==='working')chips.append(h('span',{class:'chip queue',title:'Next step with '+c.who},ico(I.spark,11),'With '+c.who));
}
function qLabel(c){return isArmed(c)?'Queued. Tap to remove':'Queue for Overdrive';}
function toggleQueue(){
  const cur=S.cards.get(ed.id);if(!cur||cur.owner!=='you'||cur.status==='done')return;
  if(ARMED.has(cur.id)){ARMED.delete(cur.id);sfx.unstep();toast('Removed from the Overdrive queue');}
  else{flushText();ARMED.add(cur.id);sfx.queue();haptic(14);toast('Queued. Press Overdrive to hand it over.');}
  saveArmed();render();paintActs();
}
function odCounts(){
  const by={};let q=0,s=0,w=0;
  for(const c of S.cards.values()){
    const f=flow(c);if(!f)continue;
    if(f==='queued'){q++;continue;}
    const k=c.who||'Not taken yet',o=by[k]||(by[k]={s:0,w:0});
    if(f==='sent'){s++;o.s++;}else{w++;o.w++;}
  }
  return{q,s,w,by};
}
function paintOdBtn(){
  const b=$('#od');if(!b||!K)return;const n=odCounts();
  b.textContent='';b.append(h('span',{html:svg(I.bolt,SKIN==='arcade'?20:16),style:'display:grid'}),'Overdrive',h('b',{text:String(n.q||n.s+n.w)}));
  b.classList.toggle('hot',n.q>0);b.classList.toggle('busy',!n.q&&n.s+n.w>0);
  b.setAttribute('aria-label',n.q?'Overdrive: hand '+n.q+' queued cards to the helpers':'Overdrive status');
}
const odsheet=$('#odsheet');let odOpen=false,odFlash=null;
function overdrive(){
  const list=[...S.cards.values()].filter(c=>flow(c)==='queued');
  if(list.length&&S.canWrite!==false){
    const ids=list.map(c=>c.id);
    batching=true;ids.forEach(id=>{ARMED.delete(id);setOwner(id,'ai',{quiet:true});});batching=false;
    saveArmed();odFlash={n:ids.length};render();
    pushUndo('Overdrive',()=>{batching=true;ids.forEach(id=>{const c=S.cards.get(id);if(c&&c.owner!=='you'&&!c.who){setOwner(id,'you',{quiet:true,move:false,path:false});ARMED.add(id);}});batching=false;saveArmed();render();});
    const r=$('#od').getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    sfx.overdrive();haptic([20,30,20,30,60]);fx.ripple(x,y,SKIN==='arcade'?'#ffd400':'#0a84ff');
    setTimeout(()=>fx.ripple(x,y,SKIN==='arcade'?'#ff2d55':'#34c759'),140);
    if(SKIN==='arcade'){fx.sparks(x,y,22);fx.confetti(x,y,26);if(!RM){const sl=h('div',{class:'odslash'},h('i'),h('i'),h('i'),h('b',{text:'Overdrive'}));document.body.append(sl);setTimeout(()=>sl.remove(),1050);setTimeout(openOd,620);return;}}
  }else sfx.tap();
  openOd();
}
/* Cards handed over that no helper has taken yet come back to you, armed again. */
function recallAll(){
  const ids=[...S.cards.values()].filter(c=>flow(c)==='sent').map(c=>c.id);if(!ids.length)return;
  batching=true;ids.forEach(id=>{setOwner(id,'you',{quiet:true,move:false,path:false});ARMED.add(id);});batching=false;odFlash=null;
  saveArmed();render();sfx.back();paintOd();
  const back=()=>{batching=true;ids.forEach(id=>{const c=S.cards.get(id);if(c&&c.owner==='you'){ARMED.delete(id);setOwner(id,'ai',{quiet:true,move:false,path:false});}});batching=false;saveArmed();render();if(odOpen)paintOd();};
  pushUndo('Recall',back);
  toast('Recalled '+ids.length+'. '+(ids.length===1?'It is':'They are')+' yours and queued again.',{label:'Undo',fn:back});
}
function openOd(){if(ed)closeSheet();if(pn)closePanel(true);closeLk();paintOd();odOpen=true;openedAt=performance.now();scrim.classList.add('open');odsheet.classList.add('open');odsheet.setAttribute('aria-hidden','false');sfx.sheet(true);}
function closeOd(){if(!odOpen)return;odOpen=false;odFlash=null;odsheet.classList.remove('open');odsheet.setAttribute('aria-hidden','true');if(!ed&&!pn&&!lkOpen)scrim.classList.remove('open');sfx.sheet(false);}
function paintOd(){
  const n=odCounts(),head=$('#od-head'),box=$('#od-body'),pl=(k,a,b)=>k+' '+(k===1?a:b),L=CFG.ai.label,linked=!!syncLine();
  head.textContent='';
  head.append(h('div',null,h('div',{class:'lbl'},h('span',{html:svg(I.bolt,14),style:'display:grid'}),'Overdrive'),
      h('div',{class:'meta',style:'margin-top:5px',text:n.q?n.q+' queued':n.s?n.s+' waiting for pickup':n.w?n.w+' with helpers':'Idle'})),
    h('button',{class:'x',type:'button','aria-label':'Close',html:svg(I.x,K.iX),onclick:closeOd}));
  box.textContent='';
  let msg;
  if(odFlash)msg='Handed over '+pl(odFlash.n,'card','cards')+'. Helpers see them in the next board.json and take them in order.';
  else if(n.q)msg=pl(n.q,'card is','cards are')+' queued and still yours. Press Overdrive to hand '+(n.q===1?'it':'them')+' over.';
  else if(n.s)msg=pl(n.s,'card is','cards are')+' handed over and waiting for a helper to take '+(n.s===1?'it':'them')+'.';
  else if(n.w)msg=pl(n.w,'card is','cards are')+' with helpers. Their reports land on the cards.';
  else msg='Nothing is queued. Open a card of yours and tap Queue for Overdrive.';
  box.append(h('div',null,h('div',{class:'odstat',text:msg}),
    linked?null:h('div',{class:'odnote',text:'No folder is linked, so no helper can read the board yet. Link one in Settings, or use '+L+' from its panel.'})));
  const list=h('div',{class:'aglist'}),seen=typeof seenHelpers==='function'?seenHelpers():[],names=new Set([...seen.map(x=>x.name),...Object.keys(n.by)]);
  for(const name of names){
    const c=n.by[name]||{s:0,w:0},rec=seen.find(x=>x.name===name),parts=[];
    if(c.s)parts.push(c.s+' waiting');if(c.w)parts.push(c.w+' working');
    const at=rec&&rec.at?new Date(rec.at):null;
    list.append(h('div',{class:'agrow'},
      h('div',{class:'agtop'},h('div',null,h('div',{class:'agname',text:name}),h('div',{class:'agchat',text:rec?('Last file '+(at&&!isNaN(at)?fmtDate(at)+' '+at.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'unknown')+' · '+rec.files+(rec.files===1?' file':' files')):(name==='Not taken yet'?'Any helper that reads the board may take these':'No file from this helper in the last 7 days')})),
        name==='Not taken yet'?null:h('span',{class:'pill'+(rec?' ok':''),text:rec?'Seen':'Not seen'})),
      parts.length?h('div',{class:'agcount',text:parts.join(' · ')}):null));
  }
  if(!names.size){
    const line='Read AGENTS.md in the linked folder and follow it. Take the cards in the order board.json lists them.';
    const ta=h('textarea',{class:'f-in joinline',readonly:true,rows:'2','aria-label':'Setup line for a helper'});ta.value=line;
    const said=y=>toast(y?'Copied. Give it to your helper once.':'Select the line and copy it.');
    list.append(h('div',{class:'agrow'},h('div',{class:'agtop'},h('div',null,h('div',{class:'agname',text:'No helper seen yet'}),h('div',{class:'agchat',text:'A helper shows here after its first file'})),h('span',{class:'pill',text:'Needs setup'})),
      ta,h('div',{class:'agbtns'},h('button',{class:'btn plain',type:'button',onclick:()=>{sfx.tap();copyText(ta.value,'Copied. Give it to your helper once.',()=>{ta.focus();ta.select();said(false);});}},'Copy setup line'),
        h('button',{class:'btn plain',type:'button',onclick:()=>{sfx.tap();closeOd();openSettings();}},'Open settings'))));
  }
  box.append(h('div',{class:'sec'},h('h4',{text:'Helpers'}),list));
  if(n.s)box.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'od-recall',onclick:recallAll},'Recall '+pl(n.s,'waiting card','waiting cards'))));
  box.append(h('div',{class:'srcline',text:'A card you queue stays yours until you press Overdrive. You can take any card back from its own dialog.'}));
}

/* ---------- skins locker: pick a sound pack, hear every sound, set its level ----------
   Taken from the board this one grew from. A skin is a sound pack, a colour set and a finisher. */
function setK(el,k){const c=SK[k].c;el.style.setProperty('--k1',c[0]);el.style.setProperty('--k2',c[1]);el.style.setProperty('--k3',c[2]);}
const lksheet=$('#lksheet');let lkOpen=false,lkSel='prism',lkRaf=0,lkStep=0,lkCoin=0;
const lkBuf=new Uint8Array(64),lkLvl=new Float32Array(28);
const PADS=[['tap','Tap'],['pickup','Lift'],['drop','Drop'],['forward','Advance'],['step','Step'],['coin','Coin'],['queue','Queue'],['del','Delete'],['done','Done'],['streak','Streak x5'],['levelUp','Level up'],['overdrive','Overdrive']];
const LV_HINT=['Level 1 plays the sound pack only.','Level 2 adds the skin’s colours and particles.','Level 3 adds the finisher and the streak banner when you close a card.'];
function openLk(){if(ed)closeSheet();if(pn)closePanel(true);closeOd();lkSel=sfx.id||'prism';paintLk();lkOpen=true;openedAt=performance.now();scrim.classList.add('open');lksheet.classList.add('open');lksheet.setAttribute('aria-hidden','false');sfx.sheet(true);cancelAnimationFrame(lkRaf);lkRaf=requestAnimationFrame(lkViz);}
function closeLk(){if(!lkOpen)return;lkOpen=false;cancelAnimationFrame(lkRaf);lksheet.classList.remove('open');lksheet.setAttribute('aria-hidden','true');if(!ed&&!pn&&!odOpen)scrim.classList.remove('open');sfx.sheet(false);}
function lkStage(){
  const m=SK[lkSel];
  return h('div',{class:'lk-stage',id:'lk-stage'},
    h('div',{class:'lk-emb',id:'lk-emb',html:svg(I[m.ico],46)}),
    h('div',{class:'lk-id'},h('span',{class:'lk-tier',text:m.tier}),h('h3',{class:'lk-name',text:m.name}),h('p',{class:'lk-line',text:m.line})),
    h('canvas',{class:'lk-viz',id:'lk-viz','aria-hidden':'true'}));
}
function paintLk(){
  const head=$('#lk-head'),box=$('#lk-body');head.textContent='';box.textContent='';
  head.append(h('div',null,h('div',{class:'lbl'},h('span',{html:svg(I.spark,14),style:'display:grid'}),'Skins'),h('div',{class:'meta',style:'margin-top:5px',text:'Sound, effects and finishers'})),
    h('button',{class:'x',type:'button','aria-label':'Close',html:svg(I.x,K.iX),onclick:closeLk}));
  const rail=h('div',{class:'lk-rail',id:'lk-rail',role:'listbox','aria-label':'Skins'});
  SK_ORDER.forEach(k=>{const m=SK[k],b=h('button',{class:'lk-card',type:'button',role:'option','data-k':k,'aria-selected':'false',onclick:()=>pickSkin(k)},
    h('span',{class:'lk-ce',html:svg(I[m.ico],26)}),h('b',{text:m.name}),h('i',{text:m.tier}),h('span',{class:'lk-on',html:svg(I.check,12)}));setK(b,k);rail.append(b);});
  const lv=h('div',{class:'lk-lv',id:'lk-lv',role:'radiogroup','aria-label':'Skin level'});
  ['Sounds','Effects','Finisher'].forEach((t,i)=>lv.append(h('button',{type:'button',role:'radio','aria-checked':'false',onclick:()=>{sfx.setLevel(i+1);syncLk();sfx.try('step',i*2,lkSel);haptic(8);}},h('b',{text:String(i+1)}),t)));
  const pads=h('div',{class:'lk-pads'});
  PADS.forEach(([ev,label])=>pads.append(h('button',{class:'lk-pad',type:'button',onclick:e=>hitPad(ev,e.currentTarget)},label)));
  const rng=h('input',{type:'range',id:'lk-range',min:'0',max:'100',step:'1',value:String(Math.round(sfx.vol*100)),'aria-label':'Volume'});
  rng.style.setProperty('--p',rng.value+'%');
  rng.addEventListener('input',()=>{sfx.setVol(rng.value/100);rng.style.setProperty('--p',rng.value+'%');});
  rng.addEventListener('change',()=>sfx.try('forward',0,lkSel));
  const mute=h('button',{class:'lk-mute',id:'lk-mute',type:'button',onclick:()=>{sfx.set(!sfx.on);paintSound();syncLk();toast(sfx.on?'Sound on':'Sound off');}});
  [lkStage(),rail,
    h('div',{class:'sec'},h('h4',{text:'Level'}),lv,h('p',{class:'lk-hint',id:'lk-hint'})),
    h('div',{class:'sec'},h('h4',{text:'Try every sound'}),pads),
    h('div',{class:'sec'},h('h4',{text:'Volume'}),h('div',{class:'lk-vol'},mute,rng)),
    h('div',{class:'acts',id:'lk-acts'})].forEach(x=>box.append(x));
  syncLk();
}
function syncLk(){
  const m=SK[lkSel],eq=sfx.id===lkSel;setK(lksheet,lkSel);
  document.querySelectorAll('#lk-rail .lk-card').forEach(b=>{b.setAttribute('aria-selected',b.dataset.k===lkSel?'true':'false');b.classList.toggle('eq',b.dataset.k===sfx.id);});
  document.querySelectorAll('#lk-lv button').forEach((b,i)=>b.setAttribute('aria-checked',sfx.level===i+1?'true':'false'));
  $('#lk-hint').textContent=LV_HINT[sfx.level-1];
  const mu=$('#lk-mute');mu.innerHTML=svg(sfx.on?I.son:I.soff,20);mu.setAttribute('aria-label',sfx.on?'Mute sound':'Turn sound on');mu.setAttribute('aria-pressed',sfx.on?'false':'true');
  const acts=$('#lk-acts');acts.textContent='';
  acts.append(h('button',{class:'btn '+(eq?'plain':'primary gold'),type:'button',id:'lk-equip',disabled:eq,onclick:equipSkin},h('span',{html:svg(eq?I.check:I.bolt,16),style:'display:grid'}),eq?'Equipped':'Equip '+m.name),
    h('button',{class:'btn plain',type:'button',id:'lk-fin',onclick:previewFinisher},h('span',{html:svg(I.play,16),style:'display:grid'}),'Finisher'));
}
function pickSkin(k){
  if(k===lkSel||!SK[k])return;lkSel=k;$('#lk-stage').replaceWith(lkStage());syncLk();sfx.try('equip',0,k);haptic(10);
  const c=document.querySelector('#lk-rail .lk-card[data-k="'+k+'"]');if(c&&c.scrollIntoView)c.scrollIntoView({behavior:RM?'auto':'smooth',inline:'center',block:'nearest'});
}
function embPt(){const r=$('#lk-emb').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};}
function equipSkin(){
  sfx.use(lkSel);sfx.try('equip',0,lkSel);haptic([14,30,24]);const p=embPt();fx.finisher(p.x,p.y,false,lkSel);fx.confetti(p.x,p.y,18,lkSel);
  const e=$('#lk-emb');if(e&&!RM)e.animate([{transform:'scale(1)'},{transform:'scale(1.25) rotate(8deg)',offset:.35},{transform:'scale(1)'}],{duration:520,easing:SPRING});
  syncLk();paintSound();const sel=$('#set-pack');if(sel)sel.value=sfx.chosen;toast(SK[lkSel].name+' equipped');
}
function previewFinisher(){const p=embPt();sfx.try('done',0,lkSel);fx.finisher(p.x,p.y,false,lkSel);fx.confetti(p.x,p.y,16,lkSel);showStreak(1,lkSel);haptic([16,40,16]);}
function hitPad(ev,b){
  haptic(8);b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit');setTimeout(()=>b.classList.remove('hit'),70);
  if(!RM)b.animate([{transform:'scale(.94)'},{transform:'scale(1.05)',offset:.4},{transform:'none'}],{duration:320,easing:SPRING});
  const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  if(ev==='step')sfx.try('step',lkStep++%8,lkSel);
  else if(ev==='coin')sfx.try('coin',lkCoin++%10,lkSel);
  else if(ev==='streak'){sfx.try('done',4,lkSel);showStreak(5,lkSel);fx.finisher(x,y,true,lkSel);}
  else if(ev==='done'){sfx.try('done',0,lkSel);fx.confetti(x,y,14,lkSel);}
  else sfx.try(ev,0,lkSel);
  if(ev==='levelUp'||ev==='overdrive')fx.confetti(x,y,20,lkSel);
}
/* live bars from the real audio output, or a slow idle wave when nothing is playing */
function lkViz(){
  if(!lkOpen)return;lkRaf=requestAnimationFrame(lkViz);const cv=$('#lk-viz');if(!cv)return;
  const d=Math.min(2,window.devicePixelRatio||1),w=cv.clientWidth,hh=cv.clientHeight;if(!w||!hh)return;
  if(cv.width!==Math.round(w*d)){cv.width=Math.round(w*d);cv.height=Math.round(hh*d);}
  const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,hh);
  const N=28,pad=SKIN==='arcade'?8:0,gap=4,bw=(w-pad*2-gap*(N-1))/N,live=sfx.bars(lkBuf),t=performance.now()/1000,m=SK[lkSel];
  const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,m.c[0]);g.addColorStop(1,m.c[1]);c.fillStyle=g;
  for(let i=0;i<N;i++){
    let v=live?lkBuf[Math.floor(i*44/N)]/255:0;if(!RM)v=Math.max(v,.07+.05*Math.sin(t*2.2+i*.55));else v=Math.max(v,.08);
    lkLvl[i]+=(v-lkLvl[i])*(v>lkLvl[i]?.6:.13);const bh=Math.max(3,lkLvl[i]*(hh-pad)),x=pad+i*(bw+gap),y=(hh-bh)/2;
    if(SKIN==='pro'&&c.roundRect){c.beginPath();c.roundRect(x,y,bw,bh,bw/2);c.fill();}else c.fillRect(x,y,bw,bh);
  }
}
