/* ---------- control charts for helpers ----------
   A helper is a process: files go in, card changes come out. These charts treat it the way a quality engineer treats
   any process. They ask one question: is today's result ordinary variation, or did something change?

   Three charts for each helper:
     clean files   p chart   the share of its files, per day, that went through with nothing held, refused or rejected
     notes to code p chart   the share of its notes, per day, that broke no rule of the work code
     cycle time    XmR chart the hours from taking a card to finishing it, one point per finished card

   Limits are three sigma, or their median equivalent on the cycle time chart. A point outside them, or eight points in a row on one side of the centre line, is a
   signal: look for what changed, such as the model, the prompt or the data. Everything is worked out in this
   browser from the cards and from a count of file outcomes kept per day. Nothing here reaches board.json. */
const SPC_MIN=5,SPC_TRIAL=20,SPC_POINTS=30;
let SPCLOG={};
function loadSpc(){
  const raw=store.read(KEY.spc);SPCLOG={};
  if(!raw||typeof raw!=='object'||!raw.f||typeof raw.f!=='object')return;
  for(const [k,v] of Object.entries(raw.f).slice(0,80)){
    if(!v||typeof v!=='object'||!v.d||typeof v.d!=='object')continue;
    const d={};for(const [day,a] of Object.entries(v.d))if(/^\d{4}-\d{2}-\d{2}$/.test(day)&&Array.isArray(a)){const n=Math.max(0,Math.floor(+a[0])||0),x=Math.max(0,Math.min(n,Math.floor(+a[1])||0));if(n)d[day]=[n,x];}
    SPCLOG[k.toLowerCase().slice(0,40)]={name:typeof v.name==='string'?v.name.slice(0,40):k,d};
  }
}
function saveSpc(){store.write(KEY.spc,{v:1,f:SPCLOG});}
/* One file from a helper, and whether it went through clean. Days older than 120 days are dropped. */
function spcFile(name,outcome){
  if(typeof name!=='string'||!name.trim())return;
  loadSpc();
  const k=name.trim().toLowerCase().slice(0,40),r=SPCLOG[k]||(SPCLOG[k]={name:name.trim().slice(0,40),d:{}}),day=dayKey(new Date()),a=r.d[day]||[0,0];
  r.name=name.trim().slice(0,40);r.d[day]=[a[0]+1,a[1]+(outcome==='applied'?1:0)];
  const cut=new Date();cut.setDate(cut.getDate()-120);const c=dayKey(cut);
  for(const d of Object.keys(r.d))if(d<c)delete r.d[d];
  saveSpc();
}

/* ---------- the arithmetic ---------- */
/* Marks the signals on a chart: rule 1, a point beyond a limit. Rule 2, eight in a row on one side of the centre. */
function spcMark(ch){
  let side=0,run=0;
  for(const p of ch.pts){
    p.sig=p.v>p.ucl+1e-9||p.v<p.lcl-1e-9?'limit':'';
    const s=p.v>ch.cl+1e-9?1:p.v<ch.cl-1e-9?-1:0;
    if(s!==0&&s===side)run++;else{side=s;run=s?1:0;}
    if(run>=8&&!p.sig)p.sig='run';
  }
  ch.signals=ch.pts.filter(p=>p.sig).length;
  ch.last=ch.pts.length?ch.pts[ch.pts.length-1]:null;
  return ch;
}
/* p chart. rows: [{label, n, x}] with x of n good. The limits widen on a day with few items. */
function pChart(rows){
  rows=rows.filter(r=>r.n>0);
  const N=rows.reduce((a,r)=>a+r.n,0),X=rows.reduce((a,r)=>a+r.x,0),p=N?X/N:0;
  return spcMark({kind:'p',cl:p,n:N,pts:rows.map(r=>{const s=3*Math.sqrt(p*(1-p)/r.n);return{label:r.label,n:r.n,x:r.x,v:r.x/r.n,ucl:Math.min(1,p+s),lcl:Math.max(0,p-s)};})});
}
/* Individuals chart. rows: [{label, v}]. The centre is the median, and the limits sit 3.145 median moving ranges
   either side of it. Medians are used so that one extreme card does not move the limits it is judged by. When more
   than half the moving ranges are zero, the average moving range times 2.66 is used in their place. */
function spcMedian(a){const v=a.slice().sort((x,y)=>x-y),m=v.length>>1;return!v.length?0:v.length%2?v[m]:(v[m-1]+v[m])/2;}
function xmrChart(rows){
  const n=rows.length,cl=spcMedian(rows.map(r=>r.v)),mrs=[];
  for(let i=1;i<n;i++)mrs.push(Math.abs(rows[i].v-rows[i-1].v));
  const med=spcMedian(mrs),avg=mrs.length?mrs.reduce((a,b)=>a+b,0)/mrs.length:0,w=med>0?3.145*med:2.66*avg;
  return spcMark({kind:'x',cl,mr:med>0?med:avg,n,pts:rows.map(r=>({label:r.label,v:r.v,title:r.title,ucl:cl+w,lcl:Math.max(0,cl-w)}))});
}

/* ---------- the data ---------- */
function spcNames(){
  const m=new Map(),add=n=>{if(typeof n==='string'&&n.trim())m.set(n.trim().toLowerCase(),n.trim());};
  loadSpc();for(const r of Object.values(SPCLOG))add(r.name);
  for(const c of S.cards.values()){for(const x of c.agent)if('flags' in x)add(x.by);if(c.track.f&&c.track.k)add(c.track.by);}
  for(const r of LED.rows.values())if(r.cyc>=0)add(r.who);
  return[...m.values()].sort((a,b)=>a.localeCompare(b));
}
function spcFor(name){
  const k=String(name||'').trim().toLowerCase(),short=d=>fmtDate(parseDay(d));
  loadSpc();
  const fd=SPCLOG[k]?SPCLOG[k].d:{};
  const files=pChart(Object.keys(fd).sort().slice(-SPC_POINTS).map(d=>({label:short(d),n:fd[d][0],x:fd[d][1]})));
  const nd={};
  for(const c of S.cards.values())for(const x of c.agent){
    if(!('flags' in x)||x.by.toLowerCase()!==k)continue;const t=new Date(x.t);if(isNaN(t))continue;
    const d=dayKey(t),a=nd[d]||(nd[d]=[0,0]);a[0]++;if(!x.flags.length)a[1]++;
  }
  const notes=pChart(Object.keys(nd).sort().slice(-SPC_POINTS).map(d=>({label:short(d),n:nd[d][0],x:nd[d][1]})));
  const cy=[];
  for(const c of S.cards.values())if(c.track.k&&c.track.f&&c.track.by&&c.track.by.toLowerCase()===k)cy.push({t:c.track.f,v:Math.max(0,(Date.parse(c.track.f)-Date.parse(c.track.k))/3600e3),title:c.title});
  for(const r of LED.rows.values())if(!S.cards.has(r.id)&&r.cyc>=0&&r.who.toLowerCase()===k)cy.push({t:r.doneAt,v:r.cyc,title:r.title});
  cy.sort((a,b)=>a.t.localeCompare(b.t));
  const cycle=xmrChart(cy.slice(-SPC_POINTS).map(x=>({label:fmtDate(new Date(x.t)),v:Math.round(x.v*100)/100,title:x.title})));
  return{name,files,notes,cycle};
}
/* What a chart says, in one or two plain sentences. */
function spcSay(ch,unit){
  const n=ch.pts.length,pc=CFG.units==='us'?'%':' %',f=v=>unit==='h'?fmtHours(v):Math.round(v*100)+pc;
  if(n<SPC_MIN)return{state:'few',text:'Not enough data yet: '+n+' of '+SPC_MIN+' points.'};
  const l=ch.last,lim='Centre '+f(ch.cl)+'. Limits at the latest point: '+f(l.lcl)+' to '+f(l.ucl)+'.'+(n<SPC_TRIAL?' Trial limits, from fewer than '+SPC_TRIAL+' points.':'');
  if(!ch.signals)return{state:'ok',text:'In control over '+n+' points. '+lim};
  const now=l.sig?(l.sig==='limit'?'The latest point, '+f(l.v)+', is outside the limits. ':'The latest point ends a run of eight on one side of the centre. ')+'Look for what changed: the model, the prompt or the data. ':'';
  return{state:l.sig?'signal':'past',text:ch.signals+(ch.signals===1?' signal':' signals')+' in '+n+' points. '+now+lim};
}
function fmtHours(v){return v>=48?(Math.round(v/2.4)/10)+' d':v>=1?(Math.round(v*10)/10)+' h':Math.round(v*60)+' min';}

/* ---------- the drawing ---------- */
function spcSvg(ch,unit,label){
  const W=560,H=150,L=8,R=64,T=12,B=22,pts=ch.pts,n=pts.length;
  const pc=CFG.units==='us'?'%':' %',f=v=>unit==='h'?fmtHours(v):Math.round(v*100)+pc;
  let lo=Math.min(ch.cl,...pts.map(p=>Math.min(p.v,p.lcl))),hi=Math.max(ch.cl,...pts.map(p=>Math.max(p.v,p.ucl)));
  if(hi-lo<1e-9){hi+=unit==='h'?1:.05;lo=Math.max(0,lo-(unit==='h'?1:.05));}
  const pad=(hi-lo)*.08;lo-=pad;hi+=pad;
  const x=i=>n===1?(L+W-R)/2:L+6+(W-R-L-12)*i/(n-1),y=v=>T+(H-T-B)*(1-(v-lo)/(hi-lo)),half=n>1?(x(1)-x(0))/2:20;
  const step=k=>pts.map((p,i)=>(i?'L':'M')+Math.max(L,x(i)-half).toFixed(1)+' '+y(p[k]).toFixed(1)+'L'+Math.min(W-R,x(i)+half).toFixed(1)+' '+y(p[k]).toFixed(1)).join('');
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const tip=p=>esc(p.label+': '+(ch.kind==='p'?p.x+' of '+p.n+' ('+f(p.v)+')':f(p.v)+(p.title?', '+p.title:''))+(p.sig==='limit'?'. Outside the limits':p.sig==='run'?'. Eighth in a row on one side':''));
  const l=ch.last;
  return'<svg class="spc-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(label)+'">'
    +'<path d="'+step('ucl')+'" fill="none" stroke="var(--crit)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>'
    +'<path d="'+step('lcl')+'" fill="none" stroke="var(--crit)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>'
    +'<path d="M'+L+' '+y(ch.cl).toFixed(1)+'H'+(W-R)+'" stroke="var(--ink-3)" stroke-width="1" vector-effect="non-scaling-stroke"/>'
    +'<path d="'+pts.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.v).toFixed(1)).join('')+'" fill="none" stroke="var(--accent)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>'
    +pts.map((p,i)=>'<circle class="'+(p.sig?'spc-sig':'spc-pt')+'" cx="'+x(i).toFixed(1)+'" cy="'+y(p.v).toFixed(1)+'" r="'+(p.sig?4.5:3)+'" fill="'+(p.sig?'var(--crit)':'var(--accent)')+'"><title>'+tip(p)+'</title></circle>').join('')
    +'<g font-size="10.5" fill="var(--ink-3)" font-family="var(--mono)">'
    +(Math.abs(y(l.ucl)-y(ch.cl))>11?'<text x="'+(W-R+6)+'" y="'+(y(l.ucl)+3.5).toFixed(1)+'">UCL '+esc(f(l.ucl))+'</text>':'')
    +'<text x="'+(W-R+6)+'" y="'+(y(ch.cl)+3.5).toFixed(1)+'">CL '+esc(f(ch.cl))+'</text>'
    +(Math.abs(y(l.lcl)-y(ch.cl))>11?'<text x="'+(W-R+6)+'" y="'+(y(l.lcl)+3.5).toFixed(1)+'">LCL '+esc(f(l.lcl))+'</text>':'')
    +'<text x="'+L+'" y="'+(H-6)+'">'+esc(pts[0].label)+'</text>'+(n>1?'<text x="'+(W-R)+'" y="'+(H-6)+'" text-anchor="end">'+esc(l.label)+'</text>':'')
    +'</g></svg>';
}
let spcWho='';
function spcSection(){
  const names=spcNames();if(!names.length)return null;
  if(!names.includes(spcWho))spcWho=names[0];
  const sel=h('select',{class:'f-in',id:'spc-who','aria-label':'Helper'},names.map(n=>h('option',{value:n,text:n})));sel.value=spcWho;
  const body=h('div',{id:'spc-body'});
  const now=[];
  for(const n of names){const d=spcFor(n);for(const [k,t] of [['files','clean files'],['notes','notes to code'],['cycle','cycle time']])if(d[k].pts.length>=SPC_MIN&&d[k].last&&d[k].last.sig)now.push(n+' ('+t+')');}
  const fill=()=>{
    body.textContent='';const d=spcFor(spcWho);
    for(const [k,title,unit,what] of [['files','Files that went through clean, by day','p','Share of '+spcWho+'\'s files with nothing held, refused or rejected'],
      ['notes','Notes that follow the work code, by day','p','Share of '+spcWho+'\'s notes that broke no rule'],['cycle','Hours from taking a card to finishing it','h','One point for each card '+spcWho+' finished']]){
      const ch=d[k],say=spcSay(ch,unit);
      body.append(h('div',{class:'spc','data-chart':k,'data-state':say.state},h('div',{class:'spc-h'},h('b',{text:title}),h('span',{class:'spc-tag '+say.state,text:say.state==='ok'?'In control':say.state==='signal'?'Signal':say.state==='past'?'Past signal':'Collecting'})),
        ch.pts.length>=SPC_MIN?h('div',{class:'spc-plot',html:spcSvg(ch,unit,title+'. '+say.text)}):null,h('p',{class:'hint',text:(ch.pts.length>=SPC_MIN?'':what+'. ')+say.text})));
    }
  };
  sel.addEventListener('change',()=>{spcWho=sel.value;sfx.tap();fill();});
  fill();
  return h('div',{class:'sec',id:'ai-spc'},h('h4',{text:'Control charts'}),
    now.length?h('p',{class:'spc-now',id:'spc-now',text:'Signal at the latest point: '+now.join(', ')+'.'}):null,
    fld('Helper',sel),body,
    h('p',{class:'hint',text:'Each chart asks whether a helper\'s latest result is ordinary variation or a change. The centre line is the helper\'s own average, or its median on the hours chart, and the dashed lines are three sigma limits. A point outside them, or eight in a row on one side, is a signal. Limits from fewer than '+SPC_TRIAL+' points are trial limits.'}));
}
