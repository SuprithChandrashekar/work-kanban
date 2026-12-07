
/* ---------- net hours back ----------
   How many hours the helpers gave back, worked out so that every part of the figure can be checked.

     net = by-hand hours for the helpers' share of each finished card
           - the time the person spent looking after that work

   By-hand hours for a card come from the best evidence the board has, in this order:
     A  the person's own answer for that card ("by hand this would have taken me 2 h")
     B  the hours the person put on the card
     C  their figure for the card's type, scaled by the card's size and by a calibration ratio
   The calibration ratio is learned from the cards the person rated: what they answered, divided by what the type
   figures said for the same cards. It is the ratio estimate an auditor uses to carry a sample over to a total.
   The helpers' share of a card is the steps helpers closed, out of all steps closed.
   Looking-after time is measured: the seconds the person has a helper's card open and is active on it, plus the
   seconds in Review and the assistant panel. For cards finished before the meter began it is an estimate.
   No helper can write any of it. The answers and the meter live in this browser only, outside board.json. */
const HR={tick:5,idleMs:60000,ovMin:6,k:2,z:1.28,uA:.15,uB:.25,uC:.5,seR0:.35,chips:[[.25,'15 min'],[.5,'30 min'],[1,'1 h'],[2,'2 h'],[4,'4 h'],[8,'A day']]};
const TM={since:'',card:{},panel:{review:0,ai:0},ask:{},skip:{}};
function loadTime(){
  const r=store.read(KEY.time),o=r&&typeof r==='object'?r:{},n=v=>Number.isFinite(+v)&&+v>0?+v:0;
  TM.since=typeof o.since==='string'?o.since.slice(0,40):'';TM.card={};TM.ask={};TM.skip={};
  TM.panel={review:n(o.panel&&o.panel.review),ai:n(o.panel&&o.panel.ai)};
  if(o.card&&typeof o.card==='object')for(const [k,v] of Object.entries(o.card).slice(-4000))if(okId(k)&&n(v))TM.card[k]=Math.round(n(v));
  if(o.ask&&typeof o.ask==='object')for(const [k,v] of Object.entries(o.ask).slice(-4000))if(okId(k)&&n(v)&&n(v)<=400)TM.ask[k]=Math.round(n(v)*100)/100;
  if(o.skip&&typeof o.skip==='object')for(const k of Object.keys(o.skip).slice(-4000))if(okId(k))TM.skip[k]=1;
}
function saveTime(){if(!store.ro)store.write(KEY.time,{v:1,since:TM.since,card:TM.card,panel:TM.panel,ask:TM.ask,skip:TM.skip});}
/* The meter. Every few seconds: is the person here, active, and looking at a helper's work? */
let attLast=0,attDirty=0;
function attTouch(){attLast=Date.now();}
function helperTouched(c){return!!c&&(c.owner!=='you'||!!c.who||!!c.back||!!c.tidy||helperWork(c).any);}
function attTick(){
  if(store.ro||document.visibilityState!=='visible'||Date.now()-attLast>HR.idleMs)return;
  if(ed&&ed.id&&!ed.isNew){if(helperTouched(S.cards.get(ed.id))){TM.card[ed.id]=(TM.card[ed.id]||0)+HR.tick;attDirty++;}}
  else if(pn&&(pn.kind==='review'||pn.kind==='ai')){TM.panel[pn.kind]+=HR.tick;attDirty++;}
  if(attDirty>=6){attDirty=0;saveTime();}
}
function timeBoot(){
  if(!TM.since&&!store.ro){TM.since=new Date().toISOString();saveTime();}
  for(const ev of ['pointerdown','keydown','wheel','touchstart','pointermove'])document.addEventListener(ev,attTouch,{passive:true,capture:true});
  setInterval(attTick,HR.tick*1000);
  window.addEventListener('pagehide',()=>{if(attDirty){attDirty=0;saveTime();}});
}
/* What one finished card holds for the sum, from the card or from its line in the archive ledger. */
function hrFacts(c){
  let ds=0,hs=0;const by={};
  for(const s of c.steps)if(s.d){ds++;if(s.by){hs++;by[s.by]=(by[s.by]||0)+1;}}
  const w=helperWork(c),fin=c.back&&c.back.why==='done'?c.back.by:(c.track&&c.track.by)||c.who||'';
  return{id:c.id,title:c.title,type:c.type,doneAt:c.doneAt||'',value:c.value,sn:c.steps.length,ds,hs,hf:w.files,hn:w.notes,fin,by};
}
function hrLed(r){
  const old=!(r.ds>=0);
  return{id:r.id,title:r.title,type:r.type,doneAt:r.doneAt||'',value:r.value,sn:old?0:r.sn,ds:old?r.hs:r.ds,hs:r.hs,hf:r.hf,hn:r.hn,fin:r.who||'',by:r.who&&r.hs?{[r.who]:r.hs}:{}};
}
/* The helpers' share of the card. With steps: the steps helpers closed, out of the steps closed. With none: all of
   it when a helper finished the card, and nothing otherwise. In doubt the board claims less. */
function hrShare(f){return f.ds>0?Math.min(1,f.hs/f.ds):(f.fin&&(f.hf>0||f.hn>0)?1:0);}
function hrSample(id,n){let x=0;for(let i=0;i<id.length;i++)x=(x*31+id.charCodeAt(i))>>>0;return n<5?true:n<20?x%3===0:x%5===0;}
function hrWeek(iso){const d=new Date(iso);if(isNaN(d))return'';d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return dayKey(d);}
function hoursCalc(){
  const facts=[];
  for(const c of S.cards.values())if(c.status==='done')facts.push(hrFacts(c));
  for(const r of LED.rows.values())if(!S.cards.has(r.id))facts.push(hrLed(r));
  /* The usual number of steps on a card of each type, for the size of a card. */
  const sizes={},med={};
  for(const f of facts)if(f.sn>0)(sizes[f.type]=sizes[f.type]||[]).push(f.sn);
  for(const k in sizes)if(sizes[k].length>=5){const a=sizes[k].sort((x,y)=>x-y);med[k]=a[Math.floor(a.length/2)];}
  const model=f=>(CFG.hours[f.type]||0)*(med[f.type]&&f.sn?Math.min(2,Math.max(.5,f.sn/med[f.type])):1);
  /* Calibration: the cards the person rated, set against what the type figures said for them. */
  let sa=0,sm=0,n=0;const pairs=[];
  for(const f of facts){const a=TM.ask[f.id],m=model(f);if(a&&m>0){sa+=a;sm+=m;n++;pairs.push([a,m]);}}
  const mbar=n?sm/n:0,R=n?(sa+HR.k*mbar)/(sm+HR.k*mbar):1;
  let se=0;if(n>=3){let q=0;for(const [a,m] of pairs)q+=(a-R*m)**2;se=Math.sqrt(q/(n-1));}
  const seR=n>=3&&mbar>0?se/(Math.sqrt(n)*mbar):HR.seR0;
  /* Looking-after time on cards finished before the meter: the person's own median once five are measured. */
  const live=f=>!!TM.since&&!!f.doneAt&&f.doneAt>=TM.since,meas=[];
  for(const f of facts)if(hrShare(f)>0&&live(f))meas.push((TM.card[f.id]||0)/3600);
  meas.sort((a,b)=>a-b);const ovEst=meas.length>=5?meas[Math.floor(meas.length/2)]:HR.ovMin/60;
  const rows=[],byHelper={},weeks={};let gross=0,over=0,v=0,cSum=0,nMeas=0;
  for(const f of facts){
    const share=hrShare(f);if(!(share>0))continue;
    const a=TM.ask[f.id],m=model(f),tier=a?'A':CFG.unit==='h'&&f.value>0?'B':'C',hand=tier==='A'?a:tier==='B'?f.value:R*m;
    const g=hand*share,measured=live(f),ov=measured?(TM.card[f.id]||0)/3600:ovEst;
    v+=tier==='A'?(HR.uA*g)**2:tier==='B'?(HR.uB*g)**2:n>=3?(se*share)**2:(HR.uC*g)**2;if(tier==='C')cSum+=m*share;
    gross+=g;over+=ov;if(measured)nMeas++;
    const hsum=Object.values(f.by).reduce((x,y)=>x+y,0);
    if(hsum)for(const k in f.by)byHelper[k]=(byHelper[k]||0)+g*f.by[k]/hsum;else if(f.fin)byHelper[f.fin]=(byHelper[f.fin]||0)+g;
    const wk=hrWeek(f.doneAt);if(wk)weeks[wk]=(weeks[wk]||0)+g-ov;
    rows.push({id:f.id,title:f.title,type:f.type,doneAt:f.doneAt,tier,hand:hand,model:m,share,gross:g,over:ov,measured,net:g-ov,helper:Object.keys(f.by).join(', ')||f.fin});
  }
  v+=(seR*cSum)**2;
  const panel=(TM.panel.review+TM.panel.ai)/3600,net=gross-over-panel,sd=Math.sqrt(v),r1=x=>Math.round(x*100)/100;
  rows.sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||''));
  const ask=rows.filter(r=>!TM.ask[r.id]&&!TM.skip[r.id]&&hrSample(r.id,n)).slice(0,5);
  return{net:r1(net),gross:r1(gross),over:r1(over+panel),overCards:r1(over),panel:r1(panel),low:r1(net-HR.z*sd),high:r1(net+HR.z*sd),sd:r1(sd),
    cards:rows.length,measured:nMeas,rated:n,ratio:r1(R),grade:n>=20?'audited':n>=5?'calibrated':'rough',ovEst:r1(ovEst*60),since:TM.since,
    rows,ask,byHelper:Object.entries(byHelper).map(([name,h])=>({name,hours:r1(h)})).sort((a,b)=>b.hours-a.hours),
    weeks:Object.entries(weeks).sort((a,b)=>a[0].localeCompare(b[0])).slice(-8).map(([week,h])=>({week,hours:r1(h)})),med};
}
/* A second opinion, read from what the person does: the minutes between two steps they ticked themselves. Where it
   is far from the figure they set for a card type, the panel says so. It never changes the sum. */
function hrPace(med){
  const gaps=[];
  for(const c of S.cards.values()){
    const t=c.steps.filter(s=>s.d&&!s.by&&s.at).map(s=>Date.parse(s.at)).filter(Number.isFinite).sort((a,b)=>a-b);
    for(let i=1;i<t.length;i++){const g=(t[i]-t[i-1])/60000;if(g>=1&&g<=180)gaps.push(g);}
  }
  if(gaps.length<8)return null;gaps.sort((a,b)=>a-b);
  const min=Math.round(gaps[Math.floor(gaps.length/2)]),odd=[];
  for(const [k,name] of TYPES){const fig=CFG.hours[k],imp=med&&med[k]?med[k]*min/60:0;
    if(fig>0&&imp>0&&(imp/fig>2||imp/fig<.5))odd.push({type:name,set:fig,seen:Math.round(imp*10)/10});}
  return{min,n:gaps.length,odd};
}
function hrRate(id,h){
  if(store.ro)return;
  if(h&&TM.ask[id]===h)delete TM.ask[id];else if(h){TM.ask[id]=h;delete TM.skip[id];}else{TM.skip[id]=1;delete TM.ask[id];}
  saveTime();sfx.tap();hud();if(pn&&pn.kind==='saved')paintSaved();if(ed&&ed.id===id)paintHr();
}
function hrChips(id,idp){
  return h('div',{class:'back-picks hr-chips',role:'group','aria-label':'By hand this card would have taken you'},
    ...HR.chips.map(([v,name])=>h('button',{class:'chip-f',type:'button','aria-pressed':TM.ask[id]===v?'true':'false','data-h':String(v),id:idp?idp+String(v).replace('.','_'):null,onclick:()=>hrRate(id,v)},name)));
}
/* In the open card: a finished card a helper worked on can be rated with one tap. */
function paintHr(){
  const box=$('#hr-sec');if(!box||!ed)return;box.textContent='';
  const c=S.cards.get(ed.id);
  if(!c||c.status!=='done'||!(hrShare(hrFacts(c))>0)){box.hidden=true;return;}
  box.hidden=false;
  box.append(h('span',{class:'lab',text:'By hand, this card would have taken you'}),hrChips(c.id,'hr-'),
    h('p',{class:'hint',text:TM.ask[c.id]?'Your answer is what Hours back counts for this card. Tap it again to take it back.':'One tap. Your answers make Hours back yours and not a guess from the card type.'}));
}
const hrEsc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function hrBars(weeks){
  if(weeks.length<2)return null;
  const W=300,H=64,max=Math.max(...weeks.map(w=>Math.abs(w.hours)),.1),bw=Math.floor((W-8)/weeks.length)-6;
  const bars=weeks.map((w,i)=>{const hh=Math.max(1,Math.round(Math.abs(w.hours)/max*(H-22))),x=4+i*(bw+6);
    return'<rect x="'+x+'" y="'+(H-14-hh)+'" width="'+bw+'" height="'+hh+'" rx="2" class="'+(w.hours<0?'neg':'')+'"><title>Week of '+hrEsc(w.week)+': '+hrEsc(fmtH(w.hours))+'</title></rect>'
      +'<text x="'+(x+bw/2)+'" y="'+(H-2)+'" text-anchor="middle">'+hrEsc(w.week.slice(5))+'</text>';}).join('');
  return h('div',{class:'hr-bars',id:'sv-weeks',role:'img','aria-label':'Net hours back for each of the last '+weeks.length+' weeks: '+weeks.map(w=>fmtH(w.hours)).join(', '),html:'<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMinYMid meet">'+bars+'</svg>'});
}
function hrCsv(r){
  const q=x=>'"'+String(x==null?'':x).replace(/"/g,'""')+'"',src={A:'your answer',B:'hours on the card',C:'type figure x size x calibration'};
  const L=[['Card','Done','Type','By-hand hours','Source of by-hand hours','Helpers\' share','Gross hours','Looking-after minutes','Looking-after source','Net hours','Helpers'].map(q).join(',')];
  for(const x of r.rows)L.push([x.title,(x.doneAt||'').slice(0,10),x.type,x.hand.toFixed(2),src[x.tier],x.share.toFixed(2),x.gross.toFixed(2),(x.over*60).toFixed(1),x.measured?'measured':'estimate',x.net.toFixed(2),x.helper].map(q).join(','));
  L.push('',[q('Time in Review and the assistant panel, hours'),r.panel.toFixed(2)].join(','),[q('Net hours back'),r.net.toFixed(2)].join(','),[q('Likely between'),r.low.toFixed(2),r.high.toFixed(2)].join(','),
    [q('Cards you rated'),r.rated].join(','),[q('Calibration ratio'),r.ratio.toFixed(2)].join(','));
  return L.join('\r\n');
}
/* The Time section of the panel behind the Hours back tile. */
function hoursSection(){
  const r=hoursCalc(),sec=h('div',{class:'sec',id:'sv-time'},h('h4',{text:'Net hours back'}));
  const grade={rough:'Rough: from your figure for each card type',calibrated:'Calibrated to '+r.rated+' cards you rated',audited:'Audited against '+r.rated+' cards you rated'}[r.grade];
  sec.append(h('div',{class:'sv-big'},h('b',{id:'sv-back',text:fmtH(r.net)}),
      h('span',{id:'sv-band',text:r.cards?'net, likely between '+fmtH(r.low)+' and '+fmtH(r.high):'Nothing to count yet. A finished card a helper worked on starts the count.'})),
    h('p',{class:'hint',id:'sv-grade',text:grade+'.'}));
  if(r.cards){
    sec.append(h('ul',{class:'sv-list',id:'sv-sum'},
      h('li',null,h('b',{text:fmtH(r.gross)}),' by hand, for the helpers\' share of '+r.cards+(r.cards===1?' finished card':' finished cards')),
      h('li',null,'less ',h('b',{text:fmtH(r.over)}),' you spent looking after that work: '+r.measured+' of '+r.cards+(r.cards===1?' card':' cards')+' measured'+(r.measured<r.cards?', the rest counted at '+r.ovEst+' min a card':'')+(r.panel?', plus '+fmtH(r.panel)+' in Review and the assistant panel':'')),
      h('li',null,h('b',{text:'= '+fmtH(r.net)}),' net')));
    const bars=hrBars(r.weeks);if(bars)sec.append(bars);
    if(r.ask.length){
      const q=h('div',{class:'hr-ask',id:'sv-ask'},h('span',{class:'lab',text:'Rate '+(r.ask.length===1?'this card':'these cards')+': by hand, how long would it have taken you?'}));
      for(const x of r.ask)q.append(h('div',{class:'hr-row','data-id':x.id},h('span',{class:'hr-t',text:clip(x.title,60)}),hrChips(x.id),
        h('button',{class:'btn plain hr-skip',type:'button',onclick:()=>hrRate(x.id,0)},'Skip')));
      sec.append(q);
    }
    if(r.rated)sec.append(h('p',{class:'hint',id:'sv-ratio',text:'The '+r.rated+(r.rated===1?' card':' cards')+' you rated took '+r.ratio+' times your type figures. Cards you have not rated are counted with that ratio.'}));
    const pace=hrPace(r.med);
    if(pace){sec.append(h('p',{class:'hint',id:'sv-pace',text:'Your own pace: about '+pace.min+' min between two steps you tick yourself, from '+pace.n+' steps.'}));
      for(const o of pace.odd)sec.append(h('p',{class:'hint hr-odd',text:'Your figure for '+o.type+' is '+fmtH(o.set)+'. Your own steps suggest about '+fmtH(o.seen)+'. Rate a few cards to settle it.'}));}
    if(r.byHelper.length)sec.append(h('ul',{class:'sv-list',id:'sv-helpers'},r.byHelper.slice(0,8).map(x=>h('li',null,h('b',{text:fmtH(x.hours)}),' by hand from '+x.name))));
    sec.append(h('div',{class:'acts'},h('button',{class:'btn plain',type:'button',id:'sv-csv',onclick:()=>{saveFile(hrCsv(hoursCalc()),'hours-back-'+dayKey(new Date())+'.csv');sfx.tap();}},'Download the worksheet')));
  }
  sec.append(h('p',{class:'hint',text:'How it is worked out: for each finished card, the hours it would take you by hand, times the share of its steps that helpers closed, less the time you had that card open after a helper touched it. Your own answer for a card beats the hours on the card, which beat the figure for its type. The time you spend is measured from '+(r.since?fmtDate(new Date(r.since)):'today')+' on. Helpers cannot write any of it.'}));
  return sec;
}
