(()=>{
"use strict";
/* Work Kanban. One file, no server, no build step.
   Card data only ever reaches the page through textContent or setAttribute, never innerHTML. */
const $=(s,r)=>(r||document).querySelector(s);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
/* The easing, the per-look constants and the effects family change with the look. See LOOK_K. */
let SPRING='cubic-bezier(.22,1.12,.36,1)',K=null,SKIN='pro';
/* h(): "html" is only ever given the static icon strings defined below, never card data or assistant output. */
function h(tag,attrs,...kids){
  const e=document.createElement(tag);
  if(attrs)for(const k in attrs){const v=attrs[k];if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k==='html')e.innerHTML=v;
    else if(k==='style')e.style.cssText=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else e.setAttribute(k,v===true?'':v);}
  for(const kid of kids.flat()){if(kid==null||kid===false)continue;e.append(kid.nodeType?kid:document.createTextNode(String(kid)));}
  return e;
}
const svg=(p,s)=>`<svg viewBox="0 0 24 24" width="${s||18}" height="${s||18}" fill="none" stroke="currentColor" stroke-width="${K?K.stroke:2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ico=(p,s)=>h('span',{html:svg(p,s||(K?K.iBtn:16)),style:'display:grid'});
const I={
  flame:'<path d="M12 3c.5 3.5 4.5 5 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2 1-3 2-4 .2 1.5 1 2.3 1.8 2.6C11 9 10.5 6 12 3z"/>',
  coins:'<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  crown:'<path d="M4 17.5L3 8l5 4 4-6.5 4 6.5 5-4-1 9.5z"/><path d="M5 20.5h14"/>',
  gem:'<path d="M6.5 4h11L21 9.5 12 20.5 3 9.5z"/><path d="M3 9.5h18M9.5 4L8 9.5l4 11M14.5 4L16 9.5l-4 11"/>',
  cart:'<path d="M6 3.5h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M8.5 3.5V9h7V3.5M9 14h2.5v2.5H9zM13.5 16h2v2h-2z"/>',
  pad:'<rect x="2.5" y="7.5" width="19" height="10" rx="5"/><path d="M8 10.5v4M6 12.5h4"/><path d="M15.5 11.2h.01M17.6 13.8h.01"/>',
  bank:'<path d="M3.5 9.5L12 4.5l8.5 5M5 9.5h14M6.5 9.5v8M10.2 9.5v8M13.8 9.5v8M17.5 9.5v8M4 19.5h16"/>',
  card:'<rect x="3" y="6" width="18" height="12.5" rx="2.5"/><path d="M3 10.5h18M7 15h3"/>',
  sprout:'<path d="M12 20v-8"/><path d="M12 12c0-3.5-2.5-6-6.5-6 0 3.5 2.5 6 6.5 6z"/><path d="M12 14c0-3 2.2-5 5.8-5 0 3-2.2 5-5.8 5z"/>',
  undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  alert:'<path d="M12 3.8l9 15.7H3z"/><path d="M12 10v4.2M12 17.2v.01"/>',
  bolt:'<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12z"/>',
  hand:'<path d="M7 11.5V6.8a1.6 1.6 0 0 1 3.2 0v4.2M10.2 10.5V5.2a1.6 1.6 0 0 1 3.2 0v5.3M13.4 10.5V6.4a1.6 1.6 0 0 1 3.2 0v6.1M16.6 11V9.2a1.6 1.6 0 0 1 3.2 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.7-3l-2.4-3.5a1.6 1.6 0 0 1 2.6-1.9L7 15.5"/>',
  inbox:'<path d="M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h4.5a3.5 3.5 0 0 0 7 0H20"/>',
  next:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7M12.5 8.5L16 12l-3.5 3.5"/>',
  play:'<path d="M8 5.5v13l11-6.5z"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cal:'<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  brief:'<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 13h17"/>',
  cap:'<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.8V16c1.5 1.6 3.4 2.3 5.5 2.3s4-.7 5.5-2.3v-4.2"/>',
  receipt:'<path d="M6.5 3.5h11v17l-2.75-1.8L12 20.5l-2.75-1.8L6.5 20.5z"/><path d="M9.5 8.5h5M9.5 12.5h5"/>',
  chart:'<path d="M4 17l5-5 3.5 3.5L20 8"/><path d="M15 8h5v5"/>',
  layers:'<path d="M12 4.5l8.5 4.3L12 13.1 3.5 8.8z"/><path d="M4 13l8 4 8-4M4 16.6l8 4 8-4"/>',
  user:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1-3.5 4-5 7-5s6 1.5 7 5"/>',
  spark:'<path d="M12 3l1.9 5.6 5.6 1.9-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9z"/>',
  users:'<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.8-3 3-4.3 5.5-4.3s4.7 1.3 5.5 4.3"/><path d="M15.5 6.4a3 3 0 0 1 0 5.4M17.5 14.9c1.5.6 2.6 1.9 3 4.1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  link:'<path d="M14 5h5v5M19 5l-8 8M11 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4"/>',
  trash:'<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  shield:'<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
  tune:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  down:'<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  up:'<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  again:'<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4.5V8h-3.5"/>',
  folder:'<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  lock:'<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  file:'<path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M13 3.5V8h5"/>',
  chevU:'<path d="M6 14.5l6-6 6 6"/>',
  chevD:'<path d="M6 9.5l6 6 6-6"/>',
  sync:'<path d="M19.5 9A8 8 0 0 0 5 7.5M4.5 15A8 8 0 0 0 19 16.5"/><path d="M19.5 4v5h-5M4.5 20v-5h5"/>',
  pulse:'<path d="M3 12h4l2.5-6 5 12 2.5-6H21"/>',
  syncOff:'<path d="M19.5 9A8 8 0 0 0 5 7.5M4.5 15A8 8 0 0 0 19 16.5"/><path d="M19.5 4v5h-5M4.5 20v-5h5"/><path d="M4 4l16 16"/>',
  gauge:'<path d="M4.5 16.5a8 8 0 1 1 15 0"/><path d="M12 13.5l3.5-5"/><circle cx="12" cy="14" r="1"/>',
  son:'<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon:'<path d="M20 14.6A8 8 0 0 1 9.4 4a8 8 0 1 0 10.6 10.6z"/>',
  soff:'<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'
};
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const byKey=a=>{const o=Object.create(null);a.forEach(x=>{o[x.key]=x;});return o;};

/* ---------- fixed vocabulary ---------- */
const STATUSES=[
  {key:'inbox',name:'Inbox',c:'#3b8fd9',ico:I.inbox,flow:0},
  {key:'next',name:'Up next',c:'#d99a1c',ico:I.next,flow:1},
  {key:'doing',name:'In progress',c:'#7c68e3',ico:I.play,flow:2},
  {key:'waiting',name:'Waiting on',c:'#e0742b',ico:I.clock,flow:2},
  {key:'later',name:'Later',c:'#7f8a9b',ico:I.cal,flow:0},
  {key:'done',name:'Done',c:'#1fa878',ico:I.check,flow:3}];
const PALETTE=['#7c68e3','#e0522b','#3b8fd9','#1a9bb0','#d99a1c','#cf4a7b','#7aa62a','#7f8a9b','#1fa878','#e0742b','#2853d9','#c0272d'];
const DEFAULT_AREAS=[
  {key:'projects',name:'Projects',c:'#7c68e3',ico:'brief'},
  {key:'quality',name:'Quality',c:'#e0522b',ico:'shield'},
  {key:'process',name:'Process',c:'#3b8fd9',ico:'layers'},
  {key:'data',name:'Data and reports',c:'#1a9bb0',ico:'chart'},
  {key:'requests',name:'Requests',c:'#d99a1c',ico:'inbox'},
  {key:'meetings',name:'Meetings',c:'#cf4a7b',ico:'users'},
  {key:'learning',name:'Learning',c:'#7aa62a',ico:'cap'},
  {key:'admin',name:'Admin',c:'#7f8a9b',ico:'receipt'}];
const OWNERS=[
  {key:'you',name:'You',c:'#7f8a9b',ico:I.user},
  {key:'ai',name:'Assistant',c:'#2853d9',ico:I.spark},
  {key:'both',name:'You and Assistant',c:'#1fa878',ico:I.users}];
const TYPES=[['action','Action'],['decision','Decision'],['issue','Issue'],['follow','Follow-up'],['admin','Admin'],['idea','Idea']];
const RANKS_WORK=['Apprentice','Technician','Engineer I','Engineer II','Senior Engineer','Staff Engineer','Senior Staff','Principal','Senior Principal','Distinguished','Fellow','Chief Engineer'];let RANKS=RANKS_WORK;
const ST=byKey(STATUSES),OW=byKey(OWNERS),TY=Object.create(null);TYPES.forEach(t=>{TY[t[0]]=t[1];});
/* By-hand hours for a card that carries no hours of its own, by card type. These are starting figures.
   The person sets their own in the "What the board saved you" panel, and they stay in this browser. */
const TYPE_HOURS={action:1.5,decision:1,issue:3,follow:0.5,admin:0.5,idea:1};
function cleanHours(o){
  const out={};
  for(const t of TYPES){const v=o&&typeof o==='object'&&o[t[0]]!=null&&o[t[0]]!==''?+o[t[0]]:NaN;out[t[0]]=Number.isFinite(v)&&v>=0&&v<=200?Math.round(v*4)/4:TYPE_HOURS[t[0]];}
  return out;
}

/* ---------- storage: this browser only ---------- */
const KEY={cards:'wk-cards-v1',cfg:'wk-config-v1',sound:'wk-sound',seeded:'wk-seeded',token:'wk-ai-token',packets:'wk-packets-v1',held:'wk-held-v1',act:'wk-activity-v1',seen:'wk-seen-v1',theme:'wk-theme',prompts:'wk-prompts-v1',tests:'wk-tests-v1',testrun:'wk-testrun-v1',helpers:'wk-helpers-v1',look:'wk-look',pack:'wk-sfx',lv:'wk-sfx-lv',stamp:'wk-stamp-v1',ledger:'wk-ledger-v1',spc:'wk-spc-v1',style:'wk-style-v1',time:'wk-time-v1',crew:'wk-crew-v1',order:'wk-order-v1'};
/* Theme: 'system' follows the computer, 'light' or 'dark' pins it. The choice lives in this browser only.
   A one-line script in the head applies it before the first paint, so a reload never flashes the wrong colours. */
const THEME={
  mq:matchMedia('(prefers-color-scheme: dark)'),
  get(){try{const t=localStorage.getItem(KEY.theme);return t==='light'||t==='dark'?t:'system';}catch(e){return 'system';}},
  dark(){const t=this.get();return t==='dark'||(t==='system'&&this.mq.matches);},
  apply(){const t=this.get(),r=document.documentElement;if(t==='system')r.removeAttribute('data-theme');else r.setAttribute('data-theme',t);r.setAttribute('data-mode',this.dark()?'dark':'light');if(typeof paintTheme==='function')paintTheme();},
  set(t){try{if(t==='light'||t==='dark')localStorage.setItem(KEY.theme,t);else localStorage.removeItem(KEY.theme);}catch(e){}this.apply();}
};
/* Look: the board's shapes and materials. Classic is the sheet in the head. The others are short token and shape
   lists in the looks sheet. The choice lives in this browser only, like the theme, and never reaches a helper. */
const LOOKS=[
  ['classic','Classic','Graphite panels and one blue accent.'],
  ['glass','Glass','Frosted panels over a soft colour wallpaper.'],
  ['pane','Pane','Flat layers and fine strokes, like a desktop app.'],
  ['arcade','Arcade','A night sky, loud tiles and a big XP bar.']];
const LOOK={
  ok(v){return LOOKS.some(l=>l[0]===v);},
  get(){try{const v=localStorage.getItem(KEY.look);return this.ok(v)?v:'classic';}catch(e){return'classic';}},
  apply(){const v=this.get(),r=document.documentElement;if(v==='classic')r.removeAttribute('data-look');else r.setAttribute('data-look',v);applyLookVars();if(typeof relook==='function')relook();},
  set(v){try{if(this.ok(v)&&v!=='classic')localStorage.setItem(KEY.look,v);else localStorage.removeItem(KEY.look);}catch(e){}this.apply();}
};
/* What changes with the look besides the stylesheet. Classic and Pane keep the board's own figures and its own
   effects. Glass and Arcade take the figures of the board this one grew from: the easing, how heavy an icon line is,
   how far a dragged card tilts, how cards arrive and fly, how hard counts pop, the confetti colours and the ranks. */
const CLASSIC_K={skin:'pro',own:true,spring:'cubic-bezier(.22,1.12,.36,1)',stroke:2,tilt:4,tiltK:.45,popFrom:{transform:'translateY(10px) scale(.97)',opacity:0},popDur:300,popStep:18,popMax:360,
  countPop:1.2,statPop:1.12,chipPop:.95,iMv:16,iCol:16,iAdd:16,iBar:18,iX:18,iBtn:16,addStyle:'flex:none;height:42px;padding:0 12px',fly:[14,2,1.03,380],settle:[1.025,.975,.995,1.01,.5,260],land:false,comboMs:25000,pad:2,
  col:['#2853d9','#1fa878','#d99a1c','#7c68e3'],coin:0,conf:[4,3,4,3],doneC:'#1fa878',confN:14,coinN:[8,3,15],lvlConf:26};
const LOOK_K={
  classic:CLASSIC_K,pane:{...CLASSIC_K,spring:'cubic-bezier(.1,.9,.2,1)'},
  glass:{skin:'pro',own:false,spring:'cubic-bezier(.3,1.32,.4,1)',stroke:2.1,tilt:6,tiltK:.6,popFrom:{transform:'translateY(16px) scale(.92)',opacity:0},popDur:460,popStep:26,popMax:460,
    countPop:1.3,statPop:1.14,chipPop:1.08,iMv:18,iCol:17,iAdd:20,iBar:20,iX:18,iBtn:16,addStyle:'flex:none;width:52px;height:48px;padding:0',fly:[14,2,1.03,380],settle:[1.04,.97,.99,1.015,.5,420],land:true,comboMs:90000,pad:1,
    col:['#0a84ff','#34c759','#ff9f0a','#bf5af2'],coin:3.5,conf:[4,3,4,3],doneC:'#34c759',confN:14,coinN:[8,3,15],lvlConf:26},
  arcade:{skin:'arcade',own:false,spring:'cubic-bezier(.2,1.35,.35,1)',stroke:2.4,tilt:13,tiltK:1.1,popFrom:{transform:'translateY(26px) scale(.72) rotate(-3deg)',opacity:0},popDur:460,popStep:32,popMax:640,
    countPop:1.5,statPop:1.4,chipPop:.86,iMv:17,iCol:18,iAdd:20,iBar:22,iX:20,iBtn:18,addStyle:'flex:none;height:46px;padding:0 14px',fly:[26,6,1.07,480],settle:[1.06,.9,.97,1.05,.45,340],land:false,comboMs:90000,pad:1,
    col:['#ffd400','#ff2d55','#22d3ee','#ffffff','#7c4dff','#2ee6a6'],coin:0,conf:[6,6,4,5],doneC:'#2ee6a6',confN:34,coinN:[16,6,9],lvlConf:70,
    ranks:['Spark Rookie','Bolt Runner','Gauge Ranger','Line Scout','Torque Captain','Fixture Chief','Weld Baron','Yield Marshal','Root Cause Ace','Sigma Slayer','Plant Legend','Chief of Everything']}
};
/* Lane, owner and area colours for the two looks that bring their own. An area keeps the colour the person chose:
   the look shows its own shade of it, by its place in the palette, and never stores it. */
const LOOK_PAL={
  glass:{st:{inbox:'#30b0c7',next:'#ff9500',doing:'#007aff',waiting:'#af52de',later:'#8e8e93',done:'#34c759'},ow:{you:'#8e8e93',ai:'#007aff',both:'#34c759'},
    ar:['#5856d6','#ff3b30','#32ade6','#00c7be','#ff9500','#ff2d55','#a2845e','#8e8e93','#34c759','#ff6723','#007aff','#d70015']},
  arcade:{st:{inbox:'#4cc9f0',next:'#ffc83d',doing:'#a497ff',waiting:'#ff9f43',later:'#aab2e6',done:'#2ee6a6'},ow:{you:'#ffc83d',ai:'#a497ff',both:'#2ee6a6'},
    ar:[['#a497ff','#5f51d6'],['#ff7a8c','#c9364e'],['#5fd0f3','#2493bd'],['#4be8b1','#12a877'],['#ffd257','#d99a00'],['#f58bd8','#c2409c'],['#b4ea52','#6fa510'],['#aab2e6','#6670b5'],['#7be88a','#2fa64a'],['#ffab5c','#d6741a'],['#7f9bff','#3f5fd6'],['#ff6b6b','#c92a2a']]}
};
const ST0=STATUSES.map(s=>s.c),OW0=OWNERS.map(o=>o.c);
function areaCol(a){
  const P=LOOK_PAL[LOOK.get()],c=(a&&a.c)||'#7f8a9b';if(!P)return[c,c];
  const i=PALETTE.indexOf(String(c).toLowerCase()),v=i>=0?P.ar[i]:null;return v?(typeof v==='string'?[v,v]:v):[c,c];
}
function applyLookVars(){
  const v=LOOK.get(),P=LOOK_PAL[v];K=LOOK_K[v]||CLASSIC_K;SKIN=K.skin;SPRING=K.spring;RANKS=K.ranks||RANKS_WORK;
  STATUSES.forEach((s,i)=>{s.c=P?P.st[s.key]:ST0[i];});OWNERS.forEach((o,i)=>{o.c=P?P.ow[o.key]:OW0[i];});
}
applyLookVars();
const mem=Object.create(null);
/* DATA_V is the version of what the board stores. Every save stamps the stored cards with it. A board that finds a
   higher number than its own shows the data and does not save, so older code never writes over newer data. It goes
   up only when an older board saving would lose something the guard in 02i-vault.js cannot put back. The tidy record
   of 2.2 did not need it: 2.0 and 2.1 drop it, and this version puts it back from its own copy. So 2.1 stays usable
   after 2.2, which keeps the way back a file swap. */
const DATA_V=2;
const store={
  ok:true,ro:false,
  read(k){try{const v=localStorage.getItem(k);if(v!=null)return JSON.parse(v);}catch(e){}return k in mem?mem[k]:null;},
  raw(k){try{return localStorage.getItem(k);}catch(e){return null;}},
  write(k,v){return this.text(k,JSON.stringify(v),v);},
  /* text is what goes into storage, v the same thing as a value, kept in memory for a browser that will not store */
  text(k,text,v){mem[k]=v;if(this.ro)return false;try{localStorage.setItem(k,text);this.ok=true;}catch(e){this.ok=false;}return this.ok;}
};
{const st=store.read(KEY.stamp);if(st&&typeof st==='object'&&+st.v>DATA_V)store.ro=true;}

/* ---------- board settings ---------- */
function slug(s){return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,20)||'area';}
function cleanAreas(list){
  const out=[],seen=new Set();
  if(Array.isArray(list))for(const a of list){
    if(!a||typeof a!=='object')continue;
    const name=typeof a.name==='string'?a.name.trim().slice(0,40):'';if(!name)continue;
    const base=typeof a.key==='string'&&/^[a-z0-9][a-z0-9-]{0,23}$/.test(a.key)?a.key:slug(name);
    let key=base,n=2;while(seen.has(key))key=base.slice(0,20)+'-'+n++;
    seen.add(key);
    const was=Array.isArray(a.was)?[...new Set(a.was.filter(k=>typeof k==='string'&&/^[a-z0-9][a-z0-9-]{0,23}$/.test(k)&&k!==key))].slice(0,8):[];
    out.push({key,name,c:typeof a.c==='string'&&/^#[0-9a-f]{6}$/i.test(a.c)?a.c:PALETTE[out.length%PALETTE.length],ico:typeof a.ico==='string'&&has(I,a.ico)?a.ico:'layers',was});
    if(out.length>=12)break;
  }
  return out.length?out:DEFAULT_AREAS.map(a=>({...a}));
}
function loadCfg(){
  const r=store.read(KEY.cfg),o=r&&typeof r==='object'?r:{},ai=o.ai&&typeof o.ai==='object'?o.ai:{};
  const s=(v,m,d)=>typeof v==='string'&&v.trim()?v.trim().slice(0,m):d;
  const pf=ai.profile&&typeof ai.profile==='object'?ai.profile:null,sy=o.sync&&typeof o.sync==='object'?o.sync:{};
  return{
    name:s(o.name,40,'My work'),initials:s(o.initials,3,'ME').toUpperCase(),unit:o.unit==='h'?'h':'$',units:o.units==='us'?'us':'si',
    areas:cleanAreas(o.areas),lastExport:s(o.lastExport,40,''),hours:cleanHours(o.hours),
    sync:{linked:s(sy.linked,80,''),paused:!!sy.paused,auto:sy.auto!==false},
    /* v is the settings version. 2.0 moved the default connection from the paste bridge to the agent team. */
    v:o.v===2?2:1,guard:o.guard==='hold'?'hold':'refuse',
    /* days a Done card stays on the board before it moves to the archive. 0 keeps every card on the board. */
    keepDays:[0,14,30,60,90].includes(o.keepDays)?o.keepDays:30,
    /* tidy: may a helper put a card it was handed into the standard shape. on: it lands by itself. ask: it waits
       for the person. off: never. styleShare: helpers are told how the person lays out steps. */
    tidy:o.tidy==='ask'||o.tidy==='off'?o.tidy:'on',styleShare:o.styleShare!==false,
    /* draft: helpers draft the steps of a card created with none. votes: how many helpers must agree on a step a
       helper closed, or auto from their record. inspect: the person reviews every finished card, or fewer once a
       helper has earned it. */
    order:o.order==='mine'?'mine':'auto',newOwner:o.newOwner==='ai'?'ai':'you',draft:o.draft==='off'?'off':'on',votes:[1,2,3,5].includes(+o.votes)?+o.votes:'auto',inspect:o.inspect==='earned'?'earned':'all',
    ai:{mode:s(ai.mode,24,'team'),label:s(ai.label,24,'Assistant'),url:s(ai.url,500,''),model:s(ai.model,80,''),notes:ai.notes!==false,votes:ai.votes===3?3:1,
      profile:pf?{fmt:pf.fmt==='lines'?'lines':'json',guard:!!pf.guard,small:!!pf.small,score:Math.max(0,Math.min(7,Math.floor(+pf.score)||0)),total:7,at:s(pf.at,40,'')}:null}
  };
}
let CFG=loadCfg(),AREAS,AR,ALIAS,cfgRev=0;
/* Settings from before 2.0: the paste bridge was the default, so a stored bridge becomes the agent team once.
   The bridge is still in Settings as "Chat app, copy and paste". */
const UPGRADED=CFG.v<2;
if(UPGRADED){if(CFG.ai.mode==='bridge')CFG.ai.mode='team';CFG.v=2;saveCfg();}
/* An area keeps the codes it had before a rename, so older files and helpers still land in the right place. */
function setAreas(){
  AREAS=CFG.areas;AR=byKey(AREAS);ALIAS=Object.create(null);
  for(const a of AREAS)for(const k of a.was||[])if(!AR[k]&&!ALIAS[k])ALIAS[k]=a.key;
}
setAreas();
function areaOf(k){return typeof k==='string'?(AR[k]?k:(ALIAS[k]||'')):'';}
function saveCfg(){store.write(KEY.cfg,CFG);}
function nameOwners(){OWNERS[1].name=CFG.ai.label;OWNERS[2].name='You and '+CFG.ai.label;}
/* The access token lives in sessionStorage: this tab only, gone when the tab closes, never exported. */
let aiToken='';try{aiToken=sessionStorage.getItem(KEY.token)||'';}catch(e){}
function setToken(v){aiToken=v;try{if(v)sessionStorage.setItem(KEY.token,v);else sessionStorage.removeItem(KEY.token);}catch(e){}}

const S={cards:new Map(),group:'status',filter:{kind:'all'},query:'',canWrite:true,loaded:false,hudHold:0,seen:new Set(),gone:new Set(),held:[],act:[],seenF:{},doneShow:30};
const board=$('#board');let medal=null;

/* ---------- data helpers ---------- */
function okUrl(u){return typeof u==='string'&&u.length<=500&&/^https:\/\/[^\s<>"'`]+$/i.test(u)?u:'';}
function okId(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(v)?v:'';}
let idSeq=0;
function newId(){return'c'+Date.now().toString(36)+(idSeq++).toString(36)+Math.random().toString(36).slice(2,6);}
function norm(id,d){
  d=d&&typeof d==='object'?d:{};
  const str=(v,m)=>typeof v==='string'?v.slice(0,m||4000):'';const num=v=>typeof v==='number'||typeof v==='string'?(Number.isFinite(+v)?+v:0):0;
  const pick=(m,v,def)=>typeof v==='string'&&m[v]?v:def;
  const L=normLinks(d.links,d.url,d.src);
  return{id,title:str(d.title,300).trim()||'Untitled',note:str(d.note),
    status:pick(ST,d.status,'inbox'),area:areaOf(d.area)||AREAS[0].key,type:pick(TY,d.type,'action'),owner:pick(OW,d.owner,'you'),
    due:typeof d.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.due)&&!isNaN(parseDay(d.due))?d.due:'',value:Math.min(1e12,Math.max(0,num(d.value))),
    steps:Array.isArray(d.steps)?d.steps.slice(0,40).map(normStep).filter(s=>s.t):[],
    links:L,src:L.length?L[0].src:'',url:L.length?L[0].u:'',
    order:num(d.order),queue:!!d.queue,xp:Math.min(1e6,Math.max(0,num(d.xp))),doneAt:str(d.doneAt,40),
    createdAt:str(d.createdAt,40),updatedAt:str(d.updatedAt,40),by:d.by==='ai'?'ai':'you',mesh:normMesh(d.mesh),
    who:str(d.who,60).replace(/^[@\s]+/,'').trim().slice(0,40),sample:!!d.sample,ext:normExt(d.ext),
    agent:normAgent(d.agent),folder:cleanPath(d.folder),files:normFiles(d.files),sources:normSources(d.sources),noteWas:str(d.noteWas),
    context:normContext(d.context),blockers:normBlockers(d.blockers),team:normTeam(d.team),track:normTrack(d.track),tidy:normTidy(d.tidy),crew:normCrew(d.crew),...backOf(d.back)};
}
/* Tidy: a helper put the card into the standard shape. The record holds the other version of the card, so one
   click swaps them. st done: the card shows the tidy version and the record holds the person's own words.
   st kept: the person put their words back and the record holds the tidy version. st try: a tidy was sent and
   did not meet the standard. st skip: it failed twice and the board stopped asking. "sent" is the step layout
   the helper proposed, kept to learn from what the person changes. Every card has the key, null when unused:
   a card without it was written by a board from before 2.2. */
function sameName(a,b){return !!a&&!!b&&String(a).toLowerCase()===String(b).toLowerCase();}
/* Crew: what several helpers decided together about a card. Every card has the key, null when unused: a card
   without it was written by a board from before 2.3. 02m-crew.js says what each part means. */
function normCrew(v){
  if(!v||typeof v!=='object')return null;
  const s=(x,m)=>typeof x==='string'?x.replace(/[\u0000-\u001f]+/g,' ').slice(0,m).trim():'';
  const steps=a=>(Array.isArray(a)?a:[]).slice(0,15).map(x=>{const t=s(typeof x==='string'?x:x&&x.t,140);return t?(x&&x.p?{t,p:1}:{t}):null;}).filter(Boolean);
  const o={n:[1,2,3,5].includes(+v.n)?+v.n:0};
  const dfs=(Array.isArray(v.dfs)?v.dfs:[]).slice(0,5).map(d=>d&&typeof d==='object'?{by:s(d.by,40),at:s(d.at,40),s:steps(d.s)}:null).filter(d=>d&&d.by&&d.s.length);if(dfs.length)o.dfs=dfs;
  const by=(Array.isArray(v.by)?v.by:[]).map(x=>s(x,40)).filter(Boolean).slice(0,5);if(by.length)o.by=by;
  if(s(v.at,40))o.at=s(v.at,40);
  if(v.k>0)o.k=Math.min(5,Math.floor(+v.k)||1);
  const cut=(Array.isArray(v.cut)?v.cut:[]).map(x=>s(x,140)).filter(Boolean).slice(0,8);if(cut.length)o.cut=cut;
  const talk=(Array.isArray(v.talk)?v.talk:[]).slice(-12).map(x=>x&&typeof x==='object'?{by:s(x.by,40),t:s(x.t,40),text:s(x.text,200)}:null).filter(x=>x&&x.by&&x.text);if(talk.length)o.talk=talk;
  if(v.tg)o.tg=1;
  /* so: the person moved a step by hand, so the board leaves the order of this card's steps alone. */
  if(v.so)o.so=1;
  return o.n||o.dfs||o.by||o.at||o.talk||o.tg||o.so?o:null;
}
const TIDY_ST={done:1,kept:1,try:1,skip:1};
/* The standard a tidy is held to. tries: how many times a helper may miss it before the board stops asking. */
const TIDY={titleChars:80,goalWords:40,noteChars:1500,stepsMax:15,stepChars:140,listMax:12,tries:2};
const TIDY_RULES=[
  ['T1','The title is there: a verb first, then what the work is about.'],
  ['T2','The title has '+TIDY.titleChars+' characters at most.'],
  ['T3','The title is a sentence, not capitals. No period at the end.'],
  ['D1','The goal says what the card must achieve, in one sentence of '+TIDY.goalWords+' words at most.'],
  ['D2','"doneWhen" holds at least one check that shows the work is done.'],
  ['D3','"context" and "doneWhen" hold '+TIDY.listMax+' lines each at most, one fact or one check on each.'],
  ['D4','The whole description is '+TIDY.noteChars+' characters at most.'],
  ['S1','There are 1 to '+TIDY.stepsMax+' steps.'],
  ['S2','Each step is one action, a verb first, '+TIDY.stepChars+' characters at most.'],
  ['K1','Every number, name, date, link and code the person wrote is still there, exactly as written.']
];
function normTidy(v){
  if(!v||typeof v!=='object'||!TIDY_ST[v.st])return null;
  const s=(x,m)=>typeof x==='string'?x.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,m):'';
  const o={st:v.st,by:s(v.by,40).trim(),at:s(v.at,40)};
  if(v.st==='done'||v.st==='kept'){
    o.title=s(v.title,300).trim();o.note=s(v.note,4000);
    o.steps=Array.isArray(v.steps)?v.steps.slice(0,40).map(normStep).filter(x=>x.t):[];
    o.sent=Array.isArray(v.sent)?v.sent.slice(0,40).map(x=>s(x,300).trim()).filter(Boolean):[];
    if(s(v.end,40))o.end=s(v.end,40);
  }
  const n=Math.floor(+v.tries);if(n>0)o.tries=Math.min(9,n);
  return o;
}
/* Hand back: a helper gave the card back to the person, because it needs something from them or its work is done.
   The record stays after the person acts on it, so the helper can read what they answered. */
const BACK_RES={answered:1,returned:1,kept:1,closed:1};
function normBack(b){
  if(!b||typeof b!=='object'||(b.why!=='need'&&b.why!=='done'))return null;
  const s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,m).trim():'';
  const o={why:b.why,ask:s(b.ask,400),by:s(b.by,40)||'Helper',at:s(b.at,40),was:b.was==='both'?'both':'ai',from:s(b.from,20)};
  if(s(b.end,40)){o.end=s(b.end,40);o.res=BACK_RES[b.res]?b.res:'returned';if(b.au)o.au=1;const r=s(b.reply,1000);if(r)o.reply=r;if(/^N\d{1,4}$/.test(b.n))o.n=b.n;}
  return o;
}
function backOf(v){const b=normBack(v);return b?{back:b}:{};}
/* Open: the card is with the person and they have not acted on it yet. */
function backOpen(c){return!!c&&!!c.back&&!c.back.end&&c.owner==='you';}
function backLabel(c){return c.back.why==='need'?'Needs you \u00b7 '+c.back.by:'Done \u00b7 back from '+c.back.by;}
/* A step remembers who ticked it and when, so the board can say who did what. */
function normStep(s){
  const t=typeof s==='string'?s:s&&typeof s.t==='string'?s.t:'';const o={t:t.slice(0,300).trim(),d:!!(s&&s.d)};
  if(o.d&&s&&typeof s.by==='string'&&s.by.trim())o.by=s.by.replace(/[\u0000-\u001f]/g,'').trim().slice(0,40);
  if(o.d&&s&&typeof s.at==='string'&&s.at)o.at=s.at.slice(0,40);
  /* Since 2.3: who the step is for, its draft mark, how often a vote sent it back, and other helpers' checks. */
  if(s&&typeof s.w==='string'&&s.w.trim())o.w=s.w.replace(/[\u0000-\u001f]/g,'').trim().slice(0,40);
  if(s&&s.dr)o.dr=1;
  if(s&&s.x>0)o.x=Math.min(9,Math.floor(+s.x)||1);
  if(o.d&&s&&Array.isArray(s.ck)){const ck=s.ck.slice(0,5).map(c=>c&&typeof c==='object'&&typeof c.by==='string'&&c.by.trim()?{by:c.by.trim().slice(0,40),ok:!!c.ok,...(typeof c.why==='string'&&c.why.trim()?{why:c.why.trim().slice(0,200)}:{})}:null).filter(Boolean);if(ck.length)o.ck=ck;}
  return o;
}
/* Links: up to 20, https only. Cards from before 2.0 have one "url", which becomes the first link.
   "url" and "src" stay on every card, copied from the first link, for helpers and files that know only those. */
function hostOf(u){try{return new URL(u).hostname.replace(/^www\./,'').slice(0,120);}catch(e){return'';}}
function normLinks(a,url,src){
  const out=[];
  const add=(u,s)=>{u=okUrl(typeof u==='string'?u.trim():'');if(!u||out.length>=20||out.some(x=>x.u===u))return;
    out.push({u,src:typeof s==='string'&&s.trim()?s.trim().slice(0,120):hostOf(u)});};
  if(Array.isArray(a)){for(const x of a){if(typeof x==='string')add(x);else if(x&&typeof x==='object')add(x.u||x.url||x.href||x.link,x.src||x.site);}}
  else if(url)add(url,src);
  return out;
}
const clean=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,m):'';
/* Notes for the assistant: the person's own rough notes and links on a card. Helpers read them and never write them. */
function normContext(a){
  if(!Array.isArray(a))return[];
  const out=[];let n=0;
  for(const x of a.slice(-50)){
    const o=typeof x==='string'?{id:'',t:'',text:x}:x&&typeof x==='object'?{id:clean(x.id,8),t:clean(x.t,40),text:clean(x.text,1000)}:null;
    if(!o)continue;o.text=o.text.trim();if(!o.text)continue;
    const m=/^N(\d{1,4})$/.exec(o.id);if(m)n=Math.max(n,+m[1]);else o.id='';
    out.push(o);
  }
  for(const o of out)if(!o.id||out.filter(y=>y.id===o.id).length>1)o.id='N'+(++n);
  return out;
}
/* Blockers: raised by a helper's "blocked" note, cleared when that helper reports work on the card again.
   People read them and never edit them. */
function normBlockers(a){
  if(!Array.isArray(a))return[];
  return a.slice(-20).map(x=>x&&typeof x==='object'?{id:/^B\d{1,4}$/.test(x.id)?x.id:'',t:clean(x.t,40),by:clean(x.by,40).trim()||'Helper',
    text:clean(x.text,400).trim(),need:clean(x.need,400).trim(),done:clean(x.done,40),how:clean(x.how,200)}:null).filter(x=>x&&x.id&&(x.text||x.need));
}
/* Team: the agents a helper called for this card and what each one did, as the helper reported it. */
function normTeam(a){
  if(!Array.isArray(a))return[];
  const out=[];
  for(const x of a.slice(-30)){if(!x||typeof x!=='object')continue;
    const o={name:clean(x.name,40).trim(),did:clean(x.did,300).trim(),by:clean(x.by,40).trim(),t:clean(x.t,40)};if(tplWords(o.did))o.did='';
    if(!o.name||isPlaceholderName(o.name))continue;
    const k=out.findIndex(y=>y.name.toLowerCase()===o.name.toLowerCase()&&y.did===o.did);if(k>=0)out[k]=o;else out.push(o);}
  return out;
}
function isPlaceholderName(n){return/^(?:agent|helper|your)[\s_-]*name$/i.test(n.trim())||tplWords(n);}
/* Track: when the card was handed over, taken, briefed and finished, and by whom. The speed test reads it. */
function normTrack(t){
  const o={};if(!t||typeof t!=='object')return o;
  for(const k of ['h','k','b','f','r'])if(typeof t[k]==='string'&&!isNaN(Date.parse(t[k])))o[k]=new Date(Date.parse(t[k])).toISOString();
  if(typeof t.by==='string'&&t.by.trim())o.by=t.by.trim().slice(0,40);
  return o;
}
function openBlockers(c){return c.blockers.filter(b=>!b.done);}
/* Agent notes: what the helper holding a card wrote back. People read them and never edit them. */
function normAgent(a){
  if(!Array.isArray(a))return[];
  const s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b-\u001f]/g,'').slice(0,m):'';
  return a.slice(-200).map(x=>x&&typeof x==='object'?{t:s(x.t,40),by:s(x.by,40).trim()||'Helper',text:s(x.text,2000).trim(),
      ...(typeof x.shape==='string'&&SHAPES[x.shape]?{shape:x.shape}:{}),...(Array.isArray(x.flags)?{flags:x.flags.filter(f=>typeof f==='string'&&/^[WFPC]\d{1,2}$/.test(f)).slice(0,20)}:{})}:null)
    .filter(x=>x&&x.text).sort((x,y)=>x.t<y.t?-1:x.t>y.t?1:0).slice(-50);
}
const agentKey=x=>x.t+'|'+x.by+'|'+x.text;
function unionAgent(a,b){const m=new Map();for(const x of [...a,...b])m.set(agentKey(x),x);return normAgent([...m.values()]);}
/* The folder is a path as text. Windows "Copy as path" wraps it in quotes, so those come off. */
function cleanPath(v){return typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').trim().replace(/^"(.*)"$/,'$1').trim().slice(0,500):'';}
function normFiles(a){
  if(!Array.isArray(a))return[];
  const s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').trim().slice(0,m):'';
  return a.slice(0,50).map(f=>typeof f==='string'?{name:s(f,200),at:''}:f&&typeof f==='object'?{name:s(f.name,200),at:s(f.at,40)}:null).filter(f=>f&&f.name);
}
/* A link the browser can follow, only for a folder on this computer. A network share is left as text:
   opening one makes Windows contact that server, so the board never does it for you. */
function folderUrl(p){
  if(location.protocol!=='file:'||!p)return'';
  const enc=parts=>parts.filter(Boolean).map(x=>encodeURIComponent(x)).join('/');
  if(/^[A-Za-z]:[\\/]/.test(p))return'file:///'+p.slice(0,2)+'/'+enc(p.slice(3).split(/[\\/]+/))+'/';
  if(/^\/(?![\/\\])/.test(p))return'file:///'+enc(p.split('/'))+'/';
  return'';
}
const filesSig=c=>c.folder+'#'+c.files.map(f=>f.name+'@'+f.at).join('|');
function filesNew(c){return!!c.files.length&&S.seenF[c.id]!==filesSig(c);}
function markSeen(c){
  if(!c||S.seenF[c.id]===filesSig(c))return;
  S.seenF[c.id]=filesSig(c);
  const keep={};for(const id in S.seenF)if(S.cards.has(id))keep[id]=S.seenF[id];S.seenF=keep;
  store.write(KEY.seen,keep);
}
/* Copies the path with the board's own copy helper, and says so. */
function copyFolder(c){
  if(!c||!c.folder)return;
  sfx.tap();
  copyText(c.folder,'Folder path copied. In File Explorer, press Ctrl+L and paste it.',()=>{sfx.err();toast('The browser would not copy. The path is: '+c.folder);});
}
/* ext records the last change that came from outside the board: a file, the linked folder or an add-on. */
function normExt(x){
  if(!x||typeof x!=='object')return null;
  const s=(v,m)=>typeof v==='string'?v.slice(0,m):'';
  const at=s(x.at,40),inn=s(x.in,40);
  return at||inn?{at,in:inn,by:s(x.by,40).trim()}:null;
}
function body(c){const o={...c};delete o.id;return o;}
function today(){const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function parseDay(s){const p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);}
function dayDiff(s){return Math.round((parseDay(s)-today())/864e5);}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function fmtDate(d){return d.toLocaleDateString('en-US',d.getFullYear()===new Date().getFullYear()?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'});}
function fmtVal(v){
  if(CFG.unit==='h'){const r=Math.round(v*10)/10;return(r>=1000?(r/1000).toFixed(1).replace(/\.0$/,'')+'K':String(r))+'h';}
  if(v>=1e6)return'$'+(v/1e6).toFixed(1).replace(/\.0$/,'')+'M';
  if(v>=1e4)return'$'+Math.round(v/1e3)+'K';
  if(v>=1e3)return'$'+(v/1e3).toFixed(1).replace(/\.0$/,'')+'K';
  return'$'+(Number.isInteger(v)?v:v.toFixed(2));
}
function dueInfo(c){
  if(!c.due)return null;const n=dayDiff(c.due),d=fmtDate(parseDay(c.due));
  if(c.status==='done')return{cls:'',label:'Due '+d};
  if(n<0)return{cls:'overdue',label:d+' · '+(-n)+'d late'};
  if(n===0)return{cls:'soon',label:'Due today'};
  if(n===1)return{cls:'soon',label:'Due tomorrow'};
  if(n<=7)return{cls:'soon',label:d+' · in '+n+'d'};
  return{cls:'',label:'Due '+d};
}
function xpFor(c){
  let xp=20;if(c.value>0)xp+=Math.min(60,Math.round(c.value/(CFG.unit==='h'?1:100))*5);
  xp+=Math.min(30,c.steps.length*3);if(c.type==='decision')xp+=10;if(c.due&&dayDiff(c.due)>=0)xp+=15;return xp;
}
function levelOf(xp){let L=1;while(xp>=50*L*(L+1))L++;const base=50*L*(L-1),next=50*L*(L+1);return{L,into:xp-base,span:next-base};}
function rankName(L){return RANKS[Math.min(L,RANKS.length)-1];}
/* What helpers did on a card, read from what the card itself keeps: the steps they closed, the files they saved
   and the notes they wrote. A step carries a name only when a helper closed it. */
function helperWork(c){
  let steps=0;for(const s of c.steps)if(s.d&&s.by)steps++;
  return{steps,files:c.files.length,notes:c.agent.length,any:steps>0||c.files.length>0||c.agent.length>0};
}
/* The hours a card would take by hand: the hours on the card when the board counts in hours, else the figure for its type. */
function byHand(c){return CFG.unit==='h'&&c.value>0?c.value:(CFG.hours[c.type]||0);}
function fmtH(v){const r=Math.round(v*10)/10;return(r>=1000?(r/1000).toFixed(1).replace(/\.0$/,'')+'K':String(r))+'h';}
function totals(){
  let xp=0,open=0,secured=0,over=0,week=0,q=0,done=0,live=0,doing=0,back=0,turn=0,hCards=0,hSteps=0,hFiles=0,hNotes=0,arch=0;const days=new Set(),perArea=Object.create(null);
  for(const c of S.cards.values()){
    const w=helperWork(c);hSteps+=w.steps;hFiles+=w.files;hNotes+=w.notes;
    if(c.status==='done'&&w.any)hCards++;
    if(backOpen(c))turn++;
    if(c.status==='done'){xp+=c.xp;secured+=c.value;done++;live++;if(c.doneAt){const d=new Date(c.doneAt);if(!isNaN(d))days.add(dayKey(d));}}
    else{open+=c.value;if(c.status==='doing')doing++;perArea[c.area]=(perArea[c.area]||0)+1;if(c.due){const n=dayDiff(c.due);if(n<0)over++;if(n<=7)week++;}if(withAi(c))q++;}
  }
  /* Cards in the archive still count: their XP, their value and what helpers did on them. */
  for(const r of LED.rows.values()){
    if(S.cards.has(r.id))continue;
    arch++;done++;xp+=r.xp;secured+=r.value;hSteps+=r.hs;hFiles+=r.hf;hNotes+=r.hn;
    if(r.hs||r.hf||r.hn)hCards++;
    if(r.doneAt){const d=new Date(r.doneAt);if(!isNaN(d))days.add(dayKey(d));}
  }
  back=hoursCalc().net;
  let streak=0;const d=today();if(!days.has(dayKey(d)))d.setDate(d.getDate()-1);
  while(days.has(dayKey(d))){streak++;d.setDate(d.getDate()-1);}
  return{xp,open,secured,over,week,q,done,doing,streak,perArea,back,turn,hCards,hSteps,hFiles,hNotes,handled:hSteps+hFiles,all:S.cards.size-live,arch,lvlL:()=>levelOf(xp).L};
}
function passes(c){
  const f=S.filter;
  if(S.query&&!(c.title+' '+c.note+' '+AR[c.area].name+' '+c.links.map(x=>x.src).join(' ')+' '+c.who).toLowerCase().includes(S.query))return false;
  if(f.kind==='area')return c.area===f.area;
  if(f.kind==='overdue')return c.status!=='done'&&!!c.due&&dayDiff(c.due)<0;
  if(f.kind==='week')return c.status!=='done'&&!!c.due&&dayDiff(c.due)<=7;
  if(f.kind==='queue')return withAi(c);
  if(f.kind==='turn')return backOpen(c);
  return true;
}
const RANKST={doing:0,next:1,waiting:2,inbox:3,later:4,done:5};
function sortCards(a){
  if(S.group==='status')a.sort((x,y)=>(x.status==='done'&&y.status==='done')?(y.doneAt||'').localeCompare(x.doneAt||'')||x.id.localeCompare(y.id):x.order-y.order||x.id.localeCompare(y.id));
  else a.sort((x,y)=>RANKST[x.status]-RANKST[y.status]||(x.due||'9').localeCompare(y.due||'9')||x.order-y.order||x.id.localeCompare(y.id));
  return a;
}
function columns(){
  if(S.group==='area')return AREAS.map(a=>({key:a.key,name:a.name,c:areaCol(a)[0],ico:I[a.ico]||I.layers,field:'area'}));
  if(S.group==='owner')return OWNERS.map(a=>({...a,field:'owner'}));
  return STATUSES.map(a=>({...a,field:'status'}));
}
function minOrder(status,skip){let m=null;for(const c of S.cards.values())if(c.status===status&&c.id!==skip&&(m===null||c.order<m))m=c.order;return m===null?0:m;}

/* ---------- sound (off until you turn it on) ---------- */
const sfxClassic=(()=>{
  let ac=null,master=null,wet=null,nbuf=null,on=false,armed=0;
  try{on=localStorage.getItem(KEY.sound)==='on';}catch(e){}
  function unlock(){
    if(!on)return;
    try{
      if(!ac){
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        ac=new AC();
        const comp=ac.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=5;comp.connect(ac.destination);
        master=ac.createGain();master.gain.value=.6;master.connect(comp);
        const dl=ac.createDelay(.5);dl.delayTime.value=.13;const fb=ac.createGain();fb.gain.value=.3;
        const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3400;
        wet=ac.createGain();wet.gain.value=.5;wet.connect(dl);dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(master);
        nbuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const ch=nbuf.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1;
      }
      if(ac.state!=='running'){armed=performance.now();const p=ac.resume();if(p&&p.catch)p.catch(()=>{});}
    }catch(e){ac=null;}
  }
  const ok=()=>on&&ac&&(ac.state==='running'||performance.now()-armed<450);
  function env(g,t,a,d,v){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);}
  function tone(o){
    if(!ok())return;const t=ac.currentTime+(o.t||0),a=o.a||.004;
    const osc=ac.createOscillator(),g=ac.createGain();osc.type=o.type||'sine';osc.frequency.setValueAtTime(o.f,t);
    if(o.f2)osc.frequency.exponentialRampToValueAtTime(o.f2,t+(o.glide||o.d));
    env(g,t,a,o.d,o.v||.2);let node=osc;
    if(o.lp){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(o.lp,t);if(o.lp2)f.frequency.exponentialRampToValueAtTime(o.lp2,t+a+o.d);osc.connect(f);node=f;}
    node.connect(g);g.connect(master);if(o.wet){const w=ac.createGain();w.gain.value=o.wet;g.connect(w);w.connect(wet);}
    osc.start(t);osc.stop(t+a+o.d+.05);
  }
  function noise(o){
    if(!ok())return;const t=ac.currentTime+(o.t||0),a=o.a||.002;
    const src=ac.createBufferSource();src.buffer=nbuf;const f=ac.createBiquadFilter();f.type=o.type||'bandpass';
    f.frequency.setValueAtTime(o.f||1000,t);if(o.f2)f.frequency.exponentialRampToValueAtTime(o.f2,t+a+o.d);f.Q.value=o.q||1;
    const g=ac.createGain();env(g,t,a,o.d,o.v||.2);src.connect(f);f.connect(g);g.connect(master);
    src.start(t,Math.random()*.5);src.stop(t+a+o.d+.08);
  }
  /* instruments: wooden mallet, coin clink, soft brass, body thud */
  function mallet(f,t,v){tone({f,t,d:.24,v,wet:.25});tone({f:f*4,t,d:.05,v:v*.3});noise({t,d:.012,v:v*.35,type:'highpass',f:3000});}
  function clink(f,t,v){tone({f,t,d:.2,v,wet:.5});tone({f:f*2.76,t,d:.12,v:v*.45,wet:.3});tone({f:f*5.4,t,d:.06,v:v*.2});noise({t,d:.008,v:v*.5,type:'highpass',f:6000});}
  function brass(f,t,d,v){tone({f,t,d,v,a:.02,type:'sawtooth',lp:700,lp2:2600});tone({f:f*1.006,t,d,v:v*.7,a:.02,type:'sawtooth',lp:600,lp2:2200});}
  function thud(t,v){tone({f:150,f2:52,t,d:.16,v});noise({t,d:.05,v:v*.5,type:'lowpass',f:320});}
  const PENT=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.5,1568,1760];
  const HOV=[392,440,523.25,587.33,659.25,783.99,880,1046.5,1174.66];
  const api={
    unlock,
    get on(){return on;},
    set(v,quiet){on=v;try{localStorage.setItem(KEY.sound,v?'on':'off');}catch(e){}if(v){unlock();if(!quiet)setTimeout(()=>api.forward(),60);}},
    tap(){unlock();tone({f:720,f2:540,d:.045,v:.12,type:'triangle'});noise({d:.016,v:.05,type:'highpass',f:4200});},
    pickup(){tone({f:320,f2:690,glide:.09,d:.13,v:.2});noise({d:.1,v:.06,f:900,f2:3200});mallet(783.99,.06,.1);},
    hover(i){mallet(HOV[i%HOV.length],0,.15);},
    drop(){thud(0,.42);tone({f:430,f2:300,d:.05,v:.14,type:'triangle'});noise({d:.03,v:.08,f:1800});},
    forward(){mallet(523.25,0,.2);mallet(783.99,.085,.22);},
    back(){mallet(587.33,0,.15);mallet(440,.09,.14);},
    step(n){const f=PENT[Math.min(n,PENT.length-1)];mallet(f,0,.2);clink(f*2,.04,.06);},
    unstep(){tone({f:440,f2:330,d:.08,v:.12});},
    add(){[1046.5,1318.5,1568,2093,2637].forEach((f,i)=>clink(f,i*.045,.09));noise({d:.2,v:.05,f:600,f2:2600});},
    del(){noise({d:.3,v:.26,type:'lowpass',f:1400,f2:180});thud(.05,.36);[300,220,160].forEach((f,i)=>tone({f,t:.02+i*.045,d:.05,v:.12,type:'triangle'}));},
    err(){tone({f:150,d:.13,v:.1,type:'square',lp:620});tone({f:141,d:.13,v:.1,type:'square',lp:620});},
    queue(){tone({f:440,f2:1320,glide:.16,d:.2,v:.12,wet:.5});clink(1760,.15,.08);},
    sheet(up){noise({d:.14,v:.035,f:up?500:1900,f2:up?1900:500});},
    coin(i){clink(1568*Math.pow(2,Math.min(i||0,10)/12),0,.07);},
    done(combo){
      const k=Math.pow(2,Math.min(combo||0,6)*2/12);thud(0,.36);
      const set=[1568,1760,2093,2349,2637,3136];
      for(let i=0;i<7;i++)clink(set[(i*5+combo)%set.length]*k,.02+i*.052+Math.random()*.012,.09);
      brass(523.25*k,.1,.11,.15);brass(659.25*k,.2,.11,.15);brass(783.99*k,.3,.13,.16);
      brass(1046.5*k,.43,.5,.19);brass(783.99*k,.43,.5,.1);brass(659.25*k,.43,.5,.08);
      clink(2093*k,.52,.07);clink(3136*k,.6,.05);
    },
    levelUp(){
      for(let i=0;i<8;i++)thud(i*i*.011,.16+i*.02);
      noise({t:.5,a:.3,d:1.1,v:.1,type:'highpass',f:5200});
      [[349.23,440,523.25],[392,493.88,587.33]].forEach((ch,j)=>ch.forEach(f=>brass(f,j*.26,.24,.13)));
      [523.25,659.25,783.99,1046.5].forEach(f=>brass(f,.52,1.1,.14));
      [1046.5,1174.66,1318.5,1568,1760,2093,2349,2637].forEach((f,i)=>clink(f,.62+i*.06,.07));
    }
  };
  ['pointerup','touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,unlock,{passive:true}));
  return api;
})();
/* ---------- sound packs ----------
   Classic, above, is the board's own set of sounds. The five packs below come from one small synth and were first
   made for the same board in another colour. With no pack chosen the look picks one, and the Classic look keeps
   the Classic sounds, so nothing changes for a board that never touches the setting. Sound is off until turned on. */
const SK={
  prism:{name:'Prism',tier:'Core',line:'Glass bells and soft air',c:['#5fb4ff','#a98bff','#eaf4ff'],ico:'gem',shape:'shard'},
  goldrush:{name:'Goldrush',tier:'Rare',line:'Coins, wood and a brass fanfare',c:['#ffc83d','#ff8a1c','#fff3b0'],ico:'crown',shape:'coin'},
  cartridge:{name:'Cartridge',tier:'Epic',line:'Square waves from a small grey box',c:['#3ddc84','#ff4d6d','#ffe14d'],ico:'cart',shape:'pixel'},
  arclight:{name:'Arclight',tier:'Legendary',line:'Charged plasma and clean laser cuts',c:['#22d3ee','#7c4dff','#d8f6ff'],ico:'bolt',shape:'bolt'},
  warhorn:{name:'Warhorn',tier:'Mythic',line:'War drums, steel and a wall of brass',c:['#ff5a36','#ffb020','#ffe3c2'],ico:'shield',shape:'ember'}
};
const SK_ORDER=['prism','goldrush','cartridge','arclight','warhorn'];
const TRIM={prism:1,goldrush:1,cartridge:1,arclight:1,warhorn:1};
const GAIN={prism:{tap:6.14,hover:2.97,pickup:1.73,drop:3.18,forward:1.23,back:1.72,step:3.67,unstep:3.93,add:2.01,del:1,err:1.57,queue:1.67,sheet:2.56,coin:4.97,equip:2.21,done:2.67,levelUp:1,overdrive:1.08},goldrush:{tap:3.36,hover:2.79,pickup:1.59,drop:2.75,forward:0.85,back:1,step:3.83,unstep:3.15,add:2.18,del:0.89,err:3.86,queue:1.4,sheet:4.72,coin:6.37,equip:1.47,done:1.37,levelUp:1,overdrive:1.09},cartridge:{tap:4.18,hover:1.76,pickup:1.8,drop:1.85,forward:1.78,back:2.33,step:2.08,unstep:2.58,add:1.57,del:0.95,err:1.13,queue:1.89,sheet:1.47,coin:2.81,equip:2.05,done:0.73,levelUp:0.88,overdrive:0.82},arclight:{tap:8.15,hover:2.7,pickup:1.44,drop:2.58,forward:1.08,back:1.3,step:4.05,unstep:3.6,add:2.7,del:1.14,err:1.93,queue:1.42,sheet:2.44,coin:9,equip:2.93,done:2.52,levelUp:1,overdrive:1},warhorn:{tap:5.72,hover:2.92,pickup:2.06,drop:1.62,forward:1,back:2.05,step:3.52,unstep:4.75,add:2.29,del:0.64,err:2.24,queue:1.31,sheet:3.71,coin:7.31,equip:1.24,done:0.62,levelUp:0.64,overdrive:0.58}};
/* The synth: tone, two-operator FM and filtered noise, each with its own envelope, pan, reverb and delay sends, into one limiter. */
function makeSynth(ac,dest){
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.knee.value=10;comp.ratio.value=4;comp.attack.value=.003;comp.release.value=.18;comp.connect(dest);
  const bus=ac.createGain();bus.gain.value=.85;bus.connect(comp);
  const sr=ac.sampleRate,len=Math.floor(sr*1.7),ir=ac.createBuffer(2,len,sr);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<len;i++){const t=i/len,n=Math.random()*2-1;lp+=(n-lp)*(.6-.45*t);d[i]=lp*Math.pow(1-t,2.6)*(i<sr*.004?i/(sr*.004):1);}}
  const cv=ac.createConvolver();cv.buffer=ir;const rv=ac.createGain();rv.gain.value=1.1;const rin=ac.createGain();rin.connect(cv);cv.connect(rv);rv.connect(bus);
  const dl=ac.createDelay(1);dl.delayTime.value=.17;const fb=ac.createGain();fb.gain.value=.3;const dlp=ac.createBiquadFilter();dlp.type='lowpass';dlp.frequency.value=3200;const din=ac.createGain();
  din.connect(dl);dl.connect(dlp);dlp.connect(fb);fb.connect(dl);dlp.connect(bus);
  const nb=ac.createBuffer(1,sr,sr);{const d=nb.getChannelData(0);for(let i=0;i<sr;i++)d[i]=Math.random()*2-1;}
  let trim=1;
  function route(g,o){
    let n=g;if(o.pan&&ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,o.pan));g.connect(p);n=p;}
    n.connect(bus);
    if(o.rev){const s=ac.createGain();s.gain.value=o.rev;n.connect(s);s.connect(rin);}
    if(o.dly){const s=ac.createGain();s.gain.value=o.dly;n.connect(s);s.connect(din);}
  }
  function env(g,t,o){const a=o.a||.003,s=o.s||0,v=Math.max(.0002,(o.v||.2)*trim*(.95+Math.random()*.1));g.gain.value=0;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);if(s)g.gain.setValueAtTime(v,t+a+s);g.gain.exponentialRampToValueAtTime(.0001,t+a+s+o.d);return t+a+s+o.d;}
  function filt(o,t,end){const f=ac.createBiquadFilter();f.type=o.ft||'lowpass';f.frequency.setValueAtTime(Math.min(18000,o.c),t);if(o.c2)f.frequency.exponentialRampToValueAtTime(Math.max(30,Math.min(18000,o.c2)),end);f.Q.value=o.q||.8;return f;}
  function T(o){
    const t=ac.currentTime+(o.t||0),osc=ac.createOscillator(),g=ac.createGain();osc.type=o.w||'sine';
    osc.frequency.setValueAtTime(o.f,t);if(o.f2)osc.frequency.exponentialRampToValueAtTime(o.f2,t+(o.gl||o.d));if(o.det)osc.detune.value=o.det;
    const end=env(g,t,o);let n=osc;if(o.c){const f=filt(o,t,end);osc.connect(f);n=f;}n.connect(g);route(g,o);osc.start(t);osc.stop(end+.03);
  }
  function F(o){
    const t=ac.currentTime+(o.t||0),car=ac.createOscillator(),mod=ac.createOscillator(),mg=ac.createGain(),g=ac.createGain();
    car.frequency.setValueAtTime(o.f,t);if(o.f2)car.frequency.exponentialRampToValueAtTime(o.f2,t+(o.gl||o.d));
    mod.frequency.value=o.f*(o.r||2);const end=env(g,t,o);
    mg.gain.setValueAtTime(o.f*(o.i||2),t);mg.gain.exponentialRampToValueAtTime(Math.max(.01,o.f*(o.i2||.05)),t+(o.id||o.d*.6));
    mod.connect(mg);mg.connect(car.frequency);car.connect(g);route(g,o);car.start(t);mod.start(t);car.stop(end+.03);mod.stop(end+.03);
  }
  function N(o){
    const t=ac.currentTime+(o.t||0),src=ac.createBufferSource(),g=ac.createGain();src.buffer=nb;src.loop=true;
    const end=env(g,t,o),f=filt({ft:o.ft||'bandpass',c:o.c||1000,c2:o.c2,q:o.q||1},t,end);src.connect(f);f.connect(g);route(g,o);src.start(t,Math.random()*.6);src.stop(end+.03);
  }
  return{T,F,N,setTrim(v){trim=v;}};
}
const scale=(root,iv)=>d=>root*Math.pow(2,(iv[((d%iv.length)+iv.length)%iv.length]+12*Math.floor(d/iv.length))/12);
/* Each kit gives three instruments (P pluck, B bell, H hit), a scale, and its own signature moments. */
const KITS={
  prism(S){const{T,F,N}=S,n=scale(587.33,[0,2,4,7,9]);
    const P=(f,t,v)=>{F({f,t,r:3.01,i:1.5,i2:.02,d:.4,v:.15*v,rev:.3});T({f:f/2,t,d:.14,v:.045*v});};
    const B=(f,t,v)=>{F({f,t,r:1.41,i:2.2,i2:.05,d:.95,v:.1*v,rev:.5,pan:Math.random()*.8-.4});F({f:f*2.005,t:t+.008,r:2,i:.8,i2:.02,d:.5,v:.035*v,rev:.5});};
    const H=(t,v)=>{T({f:150,f2:58,t,d:.17,v:.32*v});T({w:'triangle',f:440,f2:220,t,d:.07,v:.13*v});N({t,ft:'highpass',c:6500,d:.02,v:.08*v});F({f:880,t,r:2.7,i:1.2,i2:.05,d:.28,v:.06*v,rev:.4});};
    const air=(t,d,v,up)=>N({t,a:d*.45,d,v:.05*v,c:up?900:4600,c2:up?5600:700,q:.7,rev:.3});
    const pad=(ds,t,d,v)=>ds.forEach(x=>T({w:'triangle',f:n(x)/2,t,a:d*.25,s:d*.3,d:d*.6,v:.04*v,c:2200,rev:.5}));
    return{n,P,B,H,air,
      tick(){T({f:2300,f2:1700,d:.028,v:.055});N({ft:'highpass',c:7500,d:.01,v:.03});},
      buzz(){F({f:207,r:1.5,i:1.4,i2:.3,d:.15,v:.11});F({f:196,t:.12,r:1.5,i:1.4,i2:.3,d:.22,v:.11});},
      win(c){const u=c*2;H(0,1);[0,2,4,7,9,12].slice(0,4+Math.min(c,2)).forEach((d,j)=>B(n(d+u),.03+j*.075,.85));pad([u,u+2,u+4],.04,1.1,1);N({t:.12,a:.3,d:.6,v:.028,ft:'highpass',c:6500,rev:.4});
        if(c>=4){[19,17,14,12,19,24].forEach((d,j)=>B(n(d),.62+j*.085,.75));H(.62,.7);}},
      fanfare(){for(let j=0;j<10;j++)P(n(j),j*.07,.55+j*.03);[5,7,9,12].forEach(d=>B(n(d),.76,.95));pad([0,2,4,7],.7,2,1.2);H(.76,1.1);N({t:.7,a:.4,d:1.2,v:.035,ft:'highpass',c:6000,rev:.5});[14,17,19,21,24].forEach((d,j)=>B(n(d),1.05+j*.1,.5));},
      launch(){air(0,.46,1.3,true);for(let j=0;j<8;j++)P(n(j+1),j*.052,.35+j*.07);H(.47,1.25);T({f:92,f2:44,t:.47,d:.55,v:.26});[5,7,9,12,14].forEach((d,j)=>B(n(d),.48+j*.03,.8));pad([0,2,4],.47,1.3,1);},
      sting(){air(0,.16,.5,true);B(n(4),0,.7);B(n(7),.08,.75);B(n(9),.16,.85);},
      over:{pickup(){air(0,.14,.55,true);P(n(4),0,.5);P(n(7),.055,.6);},drop(){H(0,.9);P(n(0),.01,.5);}}};},
  goldrush(S){const{T,N}=S,n=scale(523.25,[0,2,4,7,9]);
    const P=(f,t,v)=>{T({f,t,d:.24,v:.2*v,rev:.14});T({f:f*4,t,d:.045,v:.06*v});T({w:'triangle',f:f*2,t,d:.07,v:.035*v});N({t,ft:'highpass',c:3000,d:.012,v:.07*v});};
    const B=(f,t,v)=>{T({f,t,d:.22,v:.12*v,rev:.3,pan:Math.random()*.6-.3});T({f:f*2.76,t,d:.13,v:.055*v,rev:.2});T({f:f*5.4,t,d:.06,v:.024*v});N({t,ft:'highpass',c:6000,d:.008,v:.06*v});};
    const H=(t,v)=>{T({f:150,f2:52,t,d:.17,v:.42*v});N({t,ft:'lowpass',c:320,d:.05,v:.2*v});T({w:'triangle',f:430,f2:260,t,d:.07,v:.18*v});N({t,c:1500,q:.8,d:.03,v:.1*v});};
    const brass=(f,t,d,v)=>{T({w:'sawtooth',f,t,a:.02,d,v:.15*v,c:700,c2:2600,rev:.15});T({w:'sawtooth',f:f*1.006,t,a:.02,d,v:.1*v,c:600,c2:2200});};
    const air=(t,d,v,up)=>N({t,a:d*.3,d,v:.05*v,c:up?600:2400,c2:up?2600:500,q:.9});
    return{n,P,B,H,air,
      tick(){T({f:660,f2:990,gl:.03,d:.045,v:.1});N({ft:'highpass',c:4200,d:.014,v:.045});},
      buzz(){T({w:'square',f:150,d:.13,v:.09,c:620});T({w:'square',f:141,d:.13,v:.09,c:620});},
      win(c){const k=Math.pow(2,c*2/12);H(0,.9);for(let i=0;i<7+c;i++)B(n((i*3+c)%8+7),.02+i*.05+Math.random()*.012,.75);
        brass(261.63*k,.1,.11,1);brass(329.63*k,.2,.11,1);brass(392*k,.3,.13,1.05);[523.25,392,329.63].forEach((f,j)=>brass(f*k,.43,.5,j?.6:1.25));B(2093*k,.52,.6);
        if(c>=4){H(.9,1);[392,523.25,659.25].forEach(f=>brass(f*k,.92,.7,1));for(let i=0;i<10;i++)B(n(i%8+9),.95+i*.045,.6);}},
      fanfare(){for(let i=0;i<8;i++)H(i*i*.011,.4+i*.05);N({t:.5,a:.3,d:1.1,v:.08,ft:'highpass',c:5200});[[349.23,440,523.25],[392,493.88,587.33]].forEach((ch,j)=>ch.forEach(f=>brass(f,j*.26,.24,.9)));[523.25,659.25,783.99,1046.5].forEach(f=>brass(f,.52,1.1,.95));for(let i=0;i<8;i++)B(n(i+5),.62+i*.06,.6);},
      launch(){T({w:'sawtooth',f:90,f2:520,gl:.38,a:.02,d:.42,v:.15,c:500,c2:3200});T({w:'sawtooth',f:135,f2:780,gl:.38,a:.02,d:.42,v:.075,c:500,c2:3200});N({a:.05,d:.4,v:.06,c:400,c2:5000});H(.4,1);[5,7,9,12].forEach((d,j)=>B(n(d),.44+j*.05,.7));},
      sting(){[5,7,9,12].forEach((d,j)=>B(n(d),j*.05,.9));brass(523.25,.18,.22,.3);},
      over:{pickup(){T({f:320,f2:690,gl:.09,d:.13,v:.2});N({d:.1,v:.06,c:900,c2:3200});P(n(2),.06,.5);}}};},
  cartridge(S){const{T,N}=S,n=scale(523.25,[0,2,4,5,7,9,11]);
    const sq=(f,t,d,v)=>T({w:'square',f,t,a:.001,s:d,d:.012,v:.06*v,c:5200});
    const P=(f,t,v)=>sq(f,t,.05,v);
    const B=(f,t,v)=>{sq(f,t,.03,v*.9);sq(f*2,t+.032,.06,v*.9);};
    const H=(t,v)=>{T({w:'triangle',f:220,f2:55,t,d:.1,v:.3*v});N({t,ft:'lowpass',c:1800,q:.5,d:.045,v:.12*v});};
    const air=(t,d,v,up)=>N({t,d,v:.05*v,c:up?600:2600,c2:up?2600:600,q:2.5});
    const arp=(ds,t,st,v)=>ds.forEach((d,j)=>sq(n(d),t+j*st,st*.9,v));
    const bass=(d,t,len)=>T({w:'triangle',f:n(d)/4,t,a:.001,s:len,d:.02,v:.15});
    return{n,P,B,H,air,
      tick(){sq(1046.5,0,.014,.6);},
      buzz(){sq(110,0,.07,1.1);sq(104,.09,.11,1.1);},
      win(c){H(0,1);arp([0,2,4,7,9,11,14].map(d=>d+c),0,.055,1);sq(n(14+c),.4,.24,1);sq(n(9+c),.4,.24,.6);bass(c,0,.36);bass(c+4,.4,.24);N({t:.4,ft:'highpass',c:5000,d:.05,v:.06});
        if(c>=4){arp([7,9,11,14,16,18,21],.7,.045,1);sq(n(21),1.02,.3,1);sq(n(16),1.02,.3,.6);H(.7,1);bass(7,1.02,.3);}},
      fanfare(){arp([0,2,4,7],0,.06,1);arp([3,5,7,10],.26,.06,1);arp([4,6,8,11],.52,.06,1);sq(n(14),.8,.5,1);sq(n(11),.8,.5,.6);sq(n(9),.8,.5,.5);[0,3,4].forEach((d,j)=>bass(d,j*.26,.22));bass(7,.8,.5);[0,.26,.52,.8].forEach(t=>N({t,ft:'highpass',c:5000,d:.04,v:.05}));},
      launch(){for(let j=0;j<10;j++)sq(110*Math.pow(2,j/5),j*.042,.04,.7+j*.04);N({a:.3,d:.12,v:.05,ft:'highpass',c:3000});N({t:.44,ft:'lowpass',c:3200,c2:160,d:.4,v:.2});T({w:'triangle',f:220,f2:40,t:.44,d:.35,v:.3});arp([7,11,14],.5,.05,.9);},
      sting(){arp([0,4,7],0,.055,1);B(n(11),.17,1);},
      over:{pickup(){T({w:'square',f:330,f2:660,gl:.08,a:.001,s:.07,d:.02,v:.055,c:5200});},drop(){H(0,1);sq(n(0)/2,0,.04,.8);},hover(i){sq(n((i||0)%7),0,.03,.6);},sheet(up){sq(up?660:440,0,.02,.4);sq(up?880:330,.025,.03,.4);}}};},
  arclight(S){const{T,F,N}=S,n=scale(440,[0,3,5,7,10]);
    const P=(f,t,v)=>{T({w:'sawtooth',f,t,a:.002,d:.2,v:.14*v,c:Math.min(9000,f*7),c2:f*1.2,q:6,dly:.22,rev:.1});T({w:'square',f:f*1.006,t,d:.15,v:.05*v,c:f*5,c2:f,q:3});};
    const B=(f,t,v)=>F({f,t,r:2,i:5,i2:.1,id:.12,a:.001,d:.5,v:.12*v,dly:.3,rev:.25,pan:Math.random()*.8-.4});
    const H=(t,v)=>{T({f:210,f2:38,gl:.2,t,d:.32,v:.4*v});T({w:'square',f:320,f2:90,gl:.1,t,d:.12,v:.07*v,c:1800});N({t,c:2400,c2:300,q:1.2,d:.12,v:.12*v});};
    const zap=(t,v,up)=>T({w:'sawtooth',f:up?240:2600,f2:up?2400:150,gl:.11,t,d:.13,v:.065*v,c:6500,q:2,dly:.2});
    const crk=(t,v,m)=>{for(let j=0;j<(m||5);j++)N({t:t+Math.random()*.14,ft:'highpass',c:5000+Math.random()*3500,d:.012,v:.06*v,pan:Math.random()*1.6-.8});};
    const air=(t,d,v,up)=>N({t,a:d*.4,d,v:.12*v,c:up?500:5000,c2:up?5000:500,q:2.2,dly:.2});
    const stab=(fs,t,d,v)=>fs.forEach((f,j)=>T({w:'sawtooth',f,t,a:.005,s:d*.25,d:d*.75,v:.06*v,c:5200,c2:500,q:2.5,det:j*6-6,rev:.3,dly:.15}));
    return{n,P,B,H,air,
      tick(){T({w:'square',f:1760,f2:1320,d:.02,v:.03,c:6000});N({ft:'highpass',c:8000,d:.006,v:.035});},
      buzz(){T({w:'sawtooth',f:98,d:.12,v:.1,c:520,q:4});T({w:'sawtooth',f:92,t:.1,d:.18,v:.1,c:520,q:4});N({c:300,q:2,d:.1,v:.05});},
      win(c){const k=Math.pow(2,c*2/12);H(0,1);zap(0,.9,false);crk(.02,1,6);stab([220*k,330*k,440*k],.03,.6,1);[0,2,4,5,7,9].slice(0,4+Math.min(c,2)).forEach((d,j)=>B(n(d+5)*k,.06+j*.07,.8));
        if(c>=4){zap(.6,1,true);stab([330*k,440*k,660*k],.72,.8,1.1);[5,7,9,10,12,14].forEach((d,j)=>B(n(d+5),.74+j*.06,.7));T({f:160,f2:30,gl:.5,t:.72,d:.7,v:.3});crk(.72,1,8);}},
      fanfare(){T({w:'sawtooth',f:110,f2:880,gl:.5,a:.05,d:.5,v:.07,c:400,c2:6000,q:4});N({a:.4,d:.14,v:.05,c:800,c2:7000,q:2});crk(.2,.8,8);H(.52,1.2);stab([220,261.63,329.63,440,659.25],.53,1.5,1.1);for(let j=0;j<9;j++)B(n(j+5),.6+j*.075,.6);zap(.52,1,false);},
      launch(){T({w:'sawtooth',f:70,f2:620,gl:.44,a:.03,d:.45,v:.11,c:300,c2:5000,q:5});T({w:'square',f:105,f2:930,gl:.44,a:.03,d:.45,v:.04,c:300,c2:5000,q:5});N({a:.35,d:.12,v:.05,c:600,c2:8000,q:2});crk(.1,.7,7);crk(.28,.9,7);H(.46,1.3);zap(.46,1.1,false);stab([220,330,440],.47,.9,1.1);[7,9,10,12].forEach((d,j)=>B(n(d),.5+j*.05,.7));},
      sting(){zap(0,.8,true);B(n(7),.07,.8);B(n(10),.15,.85);crk(.05,.6,4);},
      over:{pickup(){zap(0,.9,true);crk(.03,.7,4);P(n(2),.09,.5);},drop(){H(0,.9);zap(0,.5,false);P(n(0),.015,.5);}}};},
  warhorn(S){const{T,F,N}=S,n=scale(293.66,[0,2,3,5,7,8,10]),R=146.83;
    const H=(t,v)=>{T({f:118,f2:46,gl:.16,t,d:.42,v:.5*v,rev:.3});T({w:'triangle',f:236,f2:92,gl:.16,t,d:.3,v:.22*v,rev:.2});N({t,ft:'lowpass',c:900,c2:180,d:.14,v:.2*v,rev:.3});N({t,c:2600,q:1,d:.03,v:.13*v});};
    const P=(f,t,v)=>{T({w:'sawtooth',f,t,a:.004,d:.28,v:.17*v,c:f*6,c2:f*1.5,q:1.2,rev:.3});T({w:'triangle',f:f*2,t,d:.12,v:.07*v,rev:.2});};
    const B=(f,t,v)=>{F({f:f*2,t,r:3.63,i:2.6,i2:.2,id:.25,d:.7,v:.11*v,rev:.5,pan:Math.random()*.6-.3});N({t,ft:'highpass',c:7000,d:.01,v:.06*v});};
    const brass=(f,t,d,v)=>[1,1.004,.5].forEach((m,j)=>T({w:'sawtooth',f:f*m,t,a:.045,s:d*.5,d:d*.5,v:(j===2?.045:.04)*v,c:420,c2:2400,q:1,rev:.35}));
    const air=(t,d,v,up)=>N({t,a:d*.45,d,v:.07*v,c:up?250:2000,c2:up?2000:220,q:1.2,rev:.5});
    const cym=(t,d,v)=>N({t,a:d*.6,d:d*.6,v:.05*v,ft:'highpass',c:5500,rev:.5});
    return{n,P,B,H,air,
      tick(){N({c:2200,q:3,d:.02,v:.08});T({w:'triangle',f:420,f2:300,d:.03,v:.06});},
      buzz(){T({w:'sawtooth',f:73.4,a:.02,d:.22,v:.12,c:420});T({w:'sawtooth',f:77.8,a:.02,d:.22,v:.1,c:420});},
      win(c){const k=Math.pow(2,c*2/12);H(0,1);H(.13,.75);brass(R*2*k,.02,.14,1);brass(R*3*k,.02,.14,.7);brass(R*2.378*k,.17,.14,1);brass(R*3.564*k,.17,.14,.7);
        [R*2,R*2.52,R*3,R*4].forEach((f,j)=>brass(f*k,.33,.75,j===3?.8:1));H(.33,1.1);cym(.2,.5,1);B(n(7)*k,.35,.8);B(n(11)*k,.47,.6);
        if(c>=4){for(let i=0;i<7;i++)H(.95+i*.07-i*i*.003,.5+i*.08);[R*2,R*2.52,R*3,R*4,R*5.04].forEach(f=>brass(f*k,1.45,1.1,1));H(1.45,1.3);cym(1.1,.8,1.3);B(n(14),1.47,.9);}},
      fanfare(){for(let i=0;i<9;i++)H(i*i*.009,.2+i*.05);[[R*2,R*2.378,R*3],[R*1.587,R*2,R*2.378],[R*1.782,R*2.245,R*2.67]].forEach((ch,j)=>ch.forEach(f=>brass(f,.1+j*.3,.3,.9)));[R*2,R*2.52,R*3,R*4].forEach(f=>brass(f,1,1.5,1.05));H(1,1.3);cym(.6,1.2,1.3);[7,9,11,14].forEach((d,j)=>B(n(d),1.05+j*.12,.7));},
      launch(){[R,R*1.5].forEach(f=>T({w:'sawtooth',f,f2:f*1.5,gl:.4,a:.06,s:.3,d:.12,v:.1,c:380,c2:2200,rev:.4}));for(let i=0;i<6;i++)H(i*.075,.3+i*.1);air(0,.44,1,true);H(.46,1.4);[R*2,R*3,R*4].forEach(f=>brass(f,.47,.9,1));cym(.3,.7,1.2);B(n(7),.48,.9);},
      sting(){H(0,.9);brass(R*2,.03,.3,1);brass(R*3,.03,.3,.7);B(n(7),.05,.8);},
      over:{pickup(){air(0,.16,1.4,true);F({f:1200,f2:2300,gl:.12,r:1.47,i:3,i2:.4,d:.24,v:.09,rev:.45});P(n(4),.04,.4);},drop(){H(0,1.1);},hover(i){P(n((i||0)%7),0,.5);},step(i){const d=Math.min(i||0,9);P(n(d),0,.9);B(n(d+7),.03,.35);}}};}
};
/* The same gestures for every kit, so a move always means the same thing whatever the skin. */
function gestures(k){
  const{n,P,B,H}=k;
  return Object.assign({
    tap(){k.tick();},
    hover(i){P(n((i||0)%6+2),0,.42);},
    pickup(){k.air(0,.12,.5,true);P(n(2),0,.5);P(n(4),.06,.6);},
    drop(){H(0,1);P(n(0),.012,.55);},
    forward(){P(n(2),0,.8);P(n(4),.085,.9);},
    back(){P(n(3),0,.6);P(n(1),.09,.55);},
    step(i){const d=Math.min(i||0,9);P(n(d+2),0,.8);B(n(d+7),.03,.3);},
    unstep(){P(n(1),0,.45);},
    add(){[0,2,4].forEach((d,j)=>B(n(d+5),j*.05,.5));},
    del(){k.air(0,.28,.9,false);H(.05,.85);[4,2,0].forEach((d,j)=>P(n(d-5),.02+j*.05,.5));},
    err(){k.buzz();},
    queue(){P(n(0),0,.5);P(n(2),.05,.55);P(n(4),.1,.6);B(n(9),.16,.45);},
    sheet(up){k.air(0,.14,.9,up);},
    coin(i){B(n((i||0)%10+5),0,.5);},
    done(c){k.win(Math.max(0,Math.min(c||0,4)));},
    levelUp(){k.fanfare();},
    overdrive(){k.launch();},
    equip(){k.sting();}
  },k.over||{});
}
const SFX_EVENTS=['tap','pickup','hover','drop','forward','back','step','unstep','add','del','err','queue','sheet','coin','done','levelUp','overdrive','equip'];
const PACKS=['classic',...SK_ORDER],LOOK_PACK={classic:'classic',pane:'classic',glass:'prism',arcade:'goldrush'};
const kit=(()=>{
  let ac=null,syn=null,an=null,vol=null,armed=0,v=.8;const cache={};
  try{const p=parseInt(localStorage.getItem('wk-vol'),10);if(p>=0&&p<=100)v=p/100;}catch(e){}
  function unlock(){
    if(!sfxClassic.on)return;
    try{
      if(!ac){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ac=new AC();vol=ac.createGain();vol.gain.value=v;an=ac.createAnalyser();an.fftSize=128;an.smoothingTimeConstant=.7;vol.connect(an);an.connect(ac.destination);syn=makeSynth(ac,vol);}
      if(ac.state!=='running'){armed=performance.now();const p=ac.resume();if(p&&p.catch)p.catch(()=>{});}
    }catch(e){ac=null;}
  }
  const ok=()=>sfxClassic.on&&ac&&syn&&(ac.state==='running'||performance.now()-armed<450);
  function play(ev,arg,id){
    if(!SK[id])return;if(ev==='tap'||ev==='overdrive')unlock();if(!ok())return;
    try{if(!cache[id])cache[id]=gestures(KITS[id](syn));syn.setTrim(TRIM[id]*((GAIN[id]&&GAIN[id][ev])||1));const g=cache[id][ev];if(g)g(arg);}catch(e){}
  }
  return{unlock,play,get vol(){return v;},setVol(x){v=Math.max(0,Math.min(1,x));try{localStorage.setItem('wk-vol',String(Math.round(v*100)));}catch(e){}if(vol)vol.gain.setTargetAtTime(v,ac.currentTime,.02);},bars(buf){if(!an||!ok())return false;an.getByteFrequencyData(buf);return true;}};
})();
const sfx=(()=>{
  let chosen='',lvl=3;try{const v=localStorage.getItem(KEY.pack);if(PACKS.includes(v))chosen=v;const l=parseInt(localStorage.getItem(KEY.lv),10);if(l>=1&&l<=3)lvl=l;}catch(e){}
  /* Classic has no sound of its own for these two */
  const own=(ev,a)=>{if(sfxClassic[ev])sfxClassic[ev](a);else if(ev==='overdrive')sfxClassic.levelUp();else if(ev==='equip')sfxClassic.forward();};
  const cur=()=>chosen||LOOK_PACK[LOOK.get()]||'classic';
  const api={
    get on(){return sfxClassic.on;},get pack(){return cur();},get chosen(){return chosen;},
    /* id is the pack that colours the effects, empty on the Classic sounds. Level 1 is sound only, 2 adds the pack's colours and particles, 3 its finisher and streak banner. */
    get id(){const p=cur();return p==='classic'?'':p;},get level(){return lvl;},get vol(){return kit.vol;},setVol(x){kit.setVol(x);},bars(buf){return kit.bars(buf);},
    setLevel(n){lvl=Math.max(1,Math.min(3,n|0));try{localStorage.setItem(KEY.lv,String(lvl));}catch(e){}},
    try(ev,arg,k){const p=k||cur();if(p==='classic'){sfxClassic.unlock();own(ev,arg);}else{kit.unlock();kit.play(ev,arg,p);}},
    set(v){sfxClassic.set(v,true);if(v){if(cur()!=='classic')kit.unlock();setTimeout(()=>api.forward(),60);}},
    /* '' follows the look */
    use(k){chosen=PACKS.includes(k)?k:'';try{if(chosen)localStorage.setItem(KEY.pack,chosen);else localStorage.removeItem(KEY.pack);}catch(e){}if(cur()!=='classic')kit.unlock();}
  };
  SFX_EVENTS.forEach(ev=>{api[ev]=a=>{const p=cur();if(p==='classic')own(ev,a);else kit.play(ev,a,p);};});
  ['pointerup','touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{if(cur()!=='classic')kit.unlock();},{passive:true}));
  return api;
})();
function haptic(p){try{if(navigator.vibrate)navigator.vibrate(p);}catch(e){}}

/* ---------- particles ---------- */
const fxClassic=(()=>{
  const cv=$('#fx'),ctx=cv.getContext('2d');let W=0,H=0,run=false,last=0;const P=[];
  const COL=['#2853d9','#1fa878','#d99a1c','#7f8a9b'];
  function size(){const d=Math.min(2,window.devicePixelRatio||1);W=window.innerWidth;H=window.innerHeight;cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);}
  size();window.addEventListener('resize',size);
  function add(p){if(RM){if(p.onEnd)p.onEnd();return;}p.life=0;P.push(p);if(!run){run=true;last=performance.now();requestAnimationFrame(tick);}}
  function tick(t){
    const dt=Math.min(.034,(t-last)/1000);last=t;ctx.clearRect(0,0,W,H);
    for(let i=P.length-1;i>=0;i--){const p=P[i];p.life+=dt;if(p.life>=p.max){P.splice(i,1);if(p.onEnd)p.onEnd();continue;}p.up(p,dt);}
    if(P.length)requestAnimationFrame(tick);else{run=false;ctx.clearRect(0,0,W,H);}
  }
  function upConf(p,dt){
    p.vy+=1100*dt;p.vx*=(1-1.6*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;const k=1-p.life/p.max;
    ctx.save();ctx.globalAlpha=Math.min(1,k*2.2);ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.scale(1,Math.cos(p.life*11+p.w));ctx.fillStyle=p.c;ctx.fillRect(-p.w/2,-p.hh/2,p.w,p.hh);ctx.restore();
  }
  function star(x,y,r,c,a){ctx.save();ctx.globalAlpha=a;ctx.fillStyle=c;ctx.translate(x,y);ctx.beginPath();for(let i=0;i<8;i++){const rr=i%2?r*.38:r,an=i*Math.PI/4;ctx.lineTo(Math.cos(an)*rr,Math.sin(an)*rr);}ctx.closePath();ctx.fill();ctx.restore();}
  function upSpark(p,dt){p.vx*=(1-3*dt);p.vy*=(1-3*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;const k=1-p.life/p.max;star(p.x,p.y,p.sz*(.4+k*.6),p.c,k);}
  function drawCoin(x,y,r){
    ctx.save();ctx.beginPath();ctx.arc(x,y,r+2.5,0,6.2832);ctx.fillStyle='rgba(31,168,120,.25)';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fillStyle='#1fa878';ctx.fill();ctx.restore();
  }
  function upCoin(p){
    let x,y;
    if(p.life<p.t1){const k=1-Math.pow(1-p.life/p.t1,3);x=p.sx+(p.bx-p.sx)*k;y=p.sy+(p.by-p.sy)*k;}
    else{const k=(p.life-p.t1)/(p.max-p.t1),e=k*k*k;x=p.bx+(p.to.x-p.bx)*e;y=p.by+(p.to.y-p.by)*e-Math.sin(k*Math.PI)*36;}
    drawCoin(x,y,p.size);
  }
  return{
    confetti(x,y,n){for(let i=0;i<n;i++){const a=-Math.PI/2+(Math.random()-.5)*2.6,s=240+Math.random()*440;add({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,r:Math.random()*6.28,vr:(Math.random()-.5)*14,w:4+Math.random()*3,hh:4+Math.random()*3,c:COL[i%COL.length],max:1.1+Math.random()*.7,up:upConf});}},
    coins(x,y,n,to,onHit){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=60+Math.random()*120;const j=i;add({sx:x,sy:y,bx:x+Math.cos(a)*s,by:y+Math.sin(a)*s-26,to,size:3.5,t1:.3,max:.85+i*.045,up:upCoin,onEnd:()=>onHit&&onHit(j)});}},
    ripple(x,y,c){add({x,y,c,max:.5,up(p){const k=p.life/p.max;ctx.save();ctx.globalAlpha=(1-k)*.85;ctx.strokeStyle=p.c;ctx.lineWidth=5*(1-k)+1;ctx.beginPath();ctx.arc(p.x,p.y,14+k*74,0,6.2832);ctx.stroke();ctx.restore();}});},
    sparks(x,y,n,c){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=40+Math.random()*170;add({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-40,c:c||COL[i%COL.length],sz:4+Math.random()*6,max:.45+Math.random()*.45,up:upSpark});}},
    float(x,y,text,color){
      const e=h('div',{class:'float',text,style:`left:${x}px;top:${y}px;${color?'color:'+color:''}`});document.body.append(e);
      if(RM){setTimeout(()=>e.remove(),900);return;}
      const an=e.animate([{transform:'translate(-50%,-50%) scale(.4)',opacity:0},{transform:'translate(-50%,-90%) scale(1.15)',opacity:1,offset:.25},{transform:'translate(-50%,-260%) scale(1)',opacity:0}],{duration:1300,easing:'cubic-bezier(.2,.8,.3,1)'});
      an.onfinish=an.oncancel=()=>e.remove();
    }
  };
})();
/* The effects of the board this one grew from, for Glass and Arcade: confetti in the shape of the sound pack in use
   (shards, coins, pixels, bolts, embers), a finisher, a trail behind a dragged card and dust where it lands. */
const fxKit=(()=>{
  const cv=$('#fx'),ctx=cv.getContext('2d');let W=0,H=0,run=false,last=0;const P=[];
  function size(){const d=Math.min(2,window.devicePixelRatio||1);W=window.innerWidth;H=window.innerHeight;cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);}
  size();window.addEventListener('resize',size);
  function add(p){if(RM){if(p.onEnd)p.onEnd();return;}p.life=0;P.push(p);if(!run){run=true;last=performance.now();requestAnimationFrame(tick);}}
  function tick(t){
    const dt=Math.min(.034,(t-last)/1000);last=t;ctx.clearRect(0,0,W,H);
    for(let i=P.length-1;i>=0;i--){const p=P[i];p.life+=dt;if(p.life>=p.max){P.splice(i,1);if(p.onEnd)p.onEnd();continue;}p.up(p,dt);}
    if(P.length)requestAnimationFrame(tick);else{run=false;ctx.clearRect(0,0,W,H);}
  }
  function upConf(p,dt){
    p.vy+=1100*dt;p.vx*=(1-1.6*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;const k=1-p.life/p.max,sh=p.sh;
    ctx.save();ctx.globalAlpha=Math.min(1,k*2.2);
    if(sh==='pixel'){ctx.fillStyle=p.c;ctx.fillRect(Math.round(p.x/6)*6,Math.round(p.y/6)*6,6,6);}
    else if(sh==='coin')drawCoinA(p.x,p.y,5.5,Math.cos(p.life*13+p.w));
    else{ctx.translate(p.x,p.y);ctx.rotate(p.r);
      if(sh==='shard'){const w=p.w;ctx.scale(1,Math.cos(p.life*9+w));ctx.fillStyle=p.c;ctx.beginPath();ctx.moveTo(0,-w);ctx.lineTo(w*.7,w*.6);ctx.lineTo(-w*.5,w*.4);ctx.closePath();ctx.fill();ctx.globalAlpha*=.6;ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(0,-w);ctx.lineTo(w*.2,w*.1);ctx.lineTo(-w*.5,w*.4);ctx.closePath();ctx.fill();}
      else if(sh==='bolt'){const w=p.w;ctx.strokeStyle=p.c;ctx.lineWidth=2.4;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor=p.c;ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(-w,-w*.5);ctx.lineTo(-w*.2,w*.2);ctx.lineTo(w*.2,-w*.2);ctx.lineTo(w,w*.5);ctx.stroke();}
      else if(sh==='ember'){ctx.fillStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=10;ctx.beginPath();ctx.arc(0,0,p.w*.34,0,6.2832);ctx.fill();}
      else{ctx.scale(1,Math.cos(p.life*11+p.w));ctx.fillStyle=p.c;ctx.fillRect(-p.w/2,-p.hh/2,p.w,p.hh);}}
    ctx.restore();
  }
  /* the equipped skin colours the effects from level 2, and adds a finisher at level 3 */
  const vfx=(k,min)=>{const id=k||(sfx.level>=min?sfx.id:'');return id&&SK[id]?SK[id]:null;};
  function upEmber(p,dt){p.vy-=140*dt;p.vx*=(1-1.4*dt);p.x+=p.vx*dt+Math.sin(p.life*9+p.w)*.6;p.y+=p.vy*dt;const k=1-p.life/p.max;ctx.save();ctx.globalAlpha=k;ctx.fillStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(p.x,p.y,p.w*.32*(.5+k*.5),0,6.2832);ctx.fill();ctx.restore();}
  function boltTo(x,y,c,delay){const an=Math.random()*6.2832,len=90+Math.random()*130;add({x,y,c,max:.3+delay,up(p){if(p.life<delay)return;const k=(p.life-delay)/.3;ctx.save();ctx.globalAlpha=1-k;ctx.strokeStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=14;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3.2*(1-k)+1;ctx.beginPath();ctx.moveTo(p.x,p.y);for(let i=1;i<=6;i++){const d=len*i/6,j=i<6?(Math.random()-.5)*26:0;ctx.lineTo(p.x+Math.cos(an)*d-Math.sin(an)*j,p.y+Math.sin(an)*d+Math.cos(an)*j);}ctx.stroke();ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;ctx.shadowBlur=0;ctx.stroke();ctx.restore();}});}
  function flash(c){if(RM)return;const f=h('div',{class:'fxflash',style:'background:'+c});document.body.append(f);setTimeout(()=>f.remove(),480);}
  function shake(){if(RM)return;board.animate([{transform:'none'},{transform:'translate(-5px,3px)'},{transform:'translate(4px,-3px)'},{transform:'translate(-3px,2px)'},{transform:'none'}],{duration:280});}
  function star(x,y,r,c,a){ctx.save();ctx.globalAlpha=a;ctx.fillStyle=c;ctx.translate(x,y);ctx.beginPath();for(let i=0;i<8;i++){const rr=i%2?r*.38:r,an=i*Math.PI/4;ctx.lineTo(Math.cos(an)*rr,Math.sin(an)*rr);}ctx.closePath();ctx.fill();ctx.restore();}
  function upSpark(p,dt){p.vx*=(1-3*dt);p.vy*=(1-3*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;const k=1-p.life/p.max;star(p.x,p.y,p.sz*(.4+k*.6),p.c,k);}
  function drawCoinA(x,y,r,sx){
    ctx.save();ctx.translate(x,y);ctx.scale(Math.max(.2,Math.abs(sx)),1);
    ctx.beginPath();ctx.arc(0,0,r,0,6.2832);ctx.fillStyle='#e08a00';ctx.fill();
    ctx.beginPath();ctx.arc(0,-1.2,r-1.6,0,6.2832);ctx.fillStyle='#ffd04a';ctx.fill();
    ctx.beginPath();ctx.arc(-r*.25,-r*.35,r*.28,0,6.2832);ctx.fillStyle='rgba(255,255,255,.8)';ctx.fill();ctx.restore();
  }
  function drawCoinP(x,y,r){
    ctx.save();ctx.beginPath();ctx.arc(x,y,r+2.5,0,6.2832);ctx.fillStyle='rgba(52,199,89,.25)';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fillStyle='#34c759';ctx.fill();ctx.restore();
  }
  function drawCoin(x,y,r,sx){if(SKIN==='arcade')drawCoinA(x,y,r,sx);else drawCoinP(x,y,r);}
  function upCoin(p){
    let x,y;
    if(p.life<p.t1){const k=1-Math.pow(1-p.life/p.t1,3);x=p.sx+(p.bx-p.sx)*k;y=p.sy+(p.by-p.sy)*k;}
    else{let k=(p.life-p.t1)/(p.max-p.t1);const e=k*k*k;x=p.bx+(p.to.x-p.bx)*e;y=p.by+(p.to.y-p.by)*e-Math.sin(k*Math.PI)*36;}
    drawCoin(x,y,p.size,Math.cos(p.life*13+p.ph));
  }
  const api={
    confetti(x,y,n,k){const V=vfx(k,2),cols=V?V.c:K.col,sh=V?V.shape:'';for(let i=0;i<n;i++){const a=-Math.PI/2+(Math.random()-.5)*2.6,s=240+Math.random()*440;add({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,r:Math.random()*6.28,vr:(Math.random()-.5)*14,w:K.conf[0]+Math.random()*K.conf[1],hh:K.conf[2]+Math.random()*K.conf[3],c:cols[i%cols.length],sh,max:1.1+Math.random()*.7,up:upConf});}},
    coins(x,y,n,to,onHit){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=60+Math.random()*120;const j=i;add({sx:x,sy:y,bx:x+Math.cos(a)*s,by:y+Math.sin(a)*s-26,to,ph:Math.random()*6.28,size:K.coin||8+Math.random()*4,t1:.3,max:.85+i*.045,up:upCoin,onEnd:()=>onHit&&onHit(j)});}},
    ripple(x,y,c,s){if(SKIN==='pro'){const z=s||1;add({x,y,c,max:.75,up(p){const k=p.life/p.max,e=1-Math.pow(1-k,3),r=(26+e*120)*z,g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r),hex=/^#[0-9a-f]{6}$/i.test(p.c)?p.c:'#0a84ff';g.addColorStop(0,hex+'b8');g.addColorStop(.45,hex+'40');g.addColorStop(1,hex+'00');ctx.save();ctx.globalAlpha=Math.pow(1-k,1.6);ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,r,0,6.2832);ctx.fill();ctx.restore();}});return;}
      add({x,y,c,max:.5,up(p){const k=p.life/p.max;ctx.save();ctx.globalAlpha=(1-k)*.85;ctx.strokeStyle=p.c;ctx.lineWidth=5*(1-k)+1;ctx.beginPath();ctx.arc(p.x,p.y,14+k*74,0,6.2832);ctx.stroke();ctx.restore();}});},
    sparks(x,y,n,c){for(let i=0;i<n;i++){const a=Math.random()*6.28,s=40+Math.random()*170;add({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-40,c:c||K.col[i%K.col.length],sz:4+Math.random()*6,max:.45+Math.random()*.45,up:upSpark});}},
    trail(x,y){add({x:x+(Math.random()-.5)*34,y:y+(Math.random()-.5)*34,vx:0,vy:36,c:Math.random()<.5?'#ffe58a':'#ffffff',sz:3+Math.random()*5,max:.42,up:upSpark});},
    dust(x,y,w){for(let i=0;i<10;i++){const dir=i%2?1:-1;add({x:x+dir*w*.45*Math.random(),y:y+Math.random()*6,vx:dir*(40+Math.random()*110),vy:-8-Math.random()*26,sz:5+Math.random()*7,max:.46,up(p,dt){p.vx*=(1-4*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;const k=1-p.life/p.max;ctx.save();ctx.globalAlpha=k*.34;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(p.x,p.y,p.sz*(1.4-k*.4),0,6.2832);ctx.fill();ctx.restore();}});}},
    finisher(x,y,big,k){
      const V=vfx(k,3);if(!V)return;const c=V.c,sh=V.shape,m=big?1.7:1;
      if(sh==='bolt'){for(let i=0;i<Math.round(6*m);i++)boltTo(x,y,c[i%2],i*.035);api.ripple(x,y,c[0],1.3);}
      else if(sh==='ember'){[0,90,180].forEach((d,i)=>setTimeout(()=>api.ripple(x,y,c[i%2],1.2+i*.7),d));shake();}
      else if(sh==='pixel')flash(c[0]);
      else if(sh==='shard'){api.ripple(x,y,c[0],1.4);setTimeout(()=>api.ripple(x,y,c[1],2.1),100);}
      else api.ripple(x,y,c[0],1.5);
      const n=Math.round((sh==='coin'?24:sh==='pixel'?34:20)*m);
      for(let i=0;i<n;i++){const up=sh==='coin'||sh==='ember',a=up?-Math.PI/2+(Math.random()-.5)*(sh==='coin'?1.3:2.6):Math.random()*6.2832,sp=(sh==='coin'?520:sh==='ember'?160:300)+Math.random()*(sh==='ember'?260:420);
        add({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:Math.random()*6.28,vr:(Math.random()-.5)*12,w:(sh==='shard'?8:sh==='ember'?9:6)+Math.random()*6,hh:5,c:c[i%c.length],sh,max:(sh==='ember'?1.1:.9)+Math.random()*.7,up:sh==='ember'?upEmber:upConf});}
    },
    float(x,y,text,color){
      const e=h('div',{class:'float',text,style:`left:${x}px;top:${y}px;${color?'color:'+color:''}`});document.body.append(e);
      if(RM){setTimeout(()=>e.remove(),900);return;}
      const an=e.animate([{transform:'translate(-50%,-50%) scale(.4)',opacity:0},{transform:'translate(-50%,-90%) scale(1.15)',opacity:1,offset:.25},{transform:'translate(-50%,-260%) scale(1)',opacity:0}],{duration:1300,easing:'cubic-bezier(.2,.8,.3,1)'});
      an.onfinish=an.oncancel=()=>e.remove();
    }
  };
  return api;
})();
const fx={};['confetti','coins','ripple','sparks','float','trail','dust','finisher'].forEach(k=>{fx[k]=(...a)=>{const e=K.own?fxClassic:fxKit;if(e[k])return e[k](...a);};});

/* A toast can carry one action, such as Undo or Hand over. It stays longer then, and the button stays reachable. */
function toast(msg,act){
  const t=h('div',{class:'toast'+(act?' has-act':''),role:act?'status':null},h('span',{text:msg}));
  if(act)t.append(h('button',{class:'tb',type:'button',id:act.id||null,onclick:()=>{t.remove();act.fn();}},act.label));
  $('#toasts').append(t);
  setTimeout(()=>{t.style.transition='opacity .3s, transform .3s';t.style.opacity='0';t.style.transform='translateY(8px)';setTimeout(()=>t.remove(),320);},act?7000:3200);
}
const notes={conn:null,guard:null,space:null,sync:null,held:null,own:null,empty:null};
/* Cards helpers handed back sit in a notice until the person opens them. */
function paintTurn(){
  let n=0,need=0;for(const c of S.cards.values())if(backOpen(c)){n++;if(c.back.why==='need')need++;}
  const txt=n?(need?need+(need===1?' card is':' cards are')+' back with you because a helper needs you'+(n>need?', and '+(n-need)+' with finished work.':'.'):n+(n===1?' card is':' cards are')+' back with you with finished work to check.'):'';
  const was=notes.turn?notes.turn.text:'';
  notes.turn=n?{text:txt,act:{label:'Show',fn:()=>{S.filter={kind:'turn'};sfx.tap();chipEls.forEach(x=>x.b.setAttribute('aria-pressed',x.d.kind==='turn'?'true':'false'));render();}}}:null;
  if(was!==txt)paintNotice();
}
function paintNotice(){
  const n=$('#notice'),m=notes.conn||notes.guard||notes.sync||notes.held||notes.turn||notes.own||notes.space||notes.empty;n.hidden=!m;n.textContent='';if(!m)return;
  if(typeof m==='string'){n.textContent=m;return;}
  n.append(h('span',{text:m.text}),m.act?h('button',{class:'nb',type:'button',id:'notice-act',onclick:m.act.fn},m.act.label):null);
}
function copyText(text,okMsg,onFail){
  const legacy=()=>{
    try{const ta=h('textarea',{style:'position:fixed;left:-999px;top:0;opacity:0'});ta.value=text;document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(ok){toast(okMsg);return;}}catch(e){}
    if(onFail)onFail();else toast('The browser blocked the copy');
  };
  try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(()=>toast(okMsg),legacy);return;}}catch(e){}
  legacy();
}

/* ---------- saving ----------
   Several tabs, or an add-on, can write the same board. Every save reads what is stored first and merges card by card:
   the newer change to a card wins, cards added elsewhere are kept, and a card deleted elsewhere is removed here too. */
let batching=false,dirty=false,saveTimer=0;
function applyLocal(id,patch){const cur=S.cards.get(id);S.cards.set(id,norm(id,{...(cur||{}),...patch}));}
function persist(){dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(flush,120);if(store.ro)roSay();}
function readStored(){
  const raw=store.read(KEY.cards),m=new Map();
  if(Array.isArray(raw))for(const d of raw){if(!d||typeof d!=='object')continue;const id=okId(d.id);if(id&&!m.has(id))m.set(id,norm(id,d));}
  return m;
}
/* mine=true when this tab is about to save: on a tie its own copy wins. On a tie from another tab's save, theirs wins,
   because a tie with different content is a change that does not move the clock, such as an area code following a rename. */
function mergeIn(inc,mine){
  let ch=false;
  for(const [id,c] of inc){
    if(S.gone.has(id))continue;
    const cur=S.cards.get(id),a=c.updatedAt||'',b=cur?cur.updatedAt||'':'';
    let next=!cur||a>b||(!mine&&a===b&&JSON.stringify(c)!==JSON.stringify(cur))?c:cur;
    if(cur&&(cur.agent.length||c.agent.length)){const u=unionAgent(cur.agent,c.agent);if(u.length!==next.agent.length)next={...next,agent:u};}
    if(cur&&(cur.sources.length||c.sources.length)){const u=unionSources(cur.sources,c.sources);if(JSON.stringify(u)!==JSON.stringify(next.sources))next={...next,sources:u};}
    if(cur){const x=unionHelperSide(cur,c);if(x)next={...next,...x};}
    if(next!==cur){S.cards.set(id,next);ch=true;}
  }
  for(const id of S.seen)if(!inc.has(id)&&S.cards.has(id)){S.cards.delete(id);ch=true;}
  S.seen=new Set(inc.keys());
  return ch;
}
/* Blockers, team and track come from helpers without moving updatedAt, like agent notes. Two tabs keep both sides. */
function unionHelperSide(a,b){
  const out={};
  if(a.blockers.length||b.blockers.length){const m=new Map();for(const x of [...a.blockers,...b.blockers]){const y=m.get(x.id);m.set(x.id,y&&y.done&&!x.done?y:x);}
    const u=normBlockers([...m.values()].sort((x,y)=>x.t<y.t?-1:x.t>y.t?1:0));if(JSON.stringify(u)!==JSON.stringify(a.blockers))out.blockers=u;}
  if(a.team.length||b.team.length){const u=normTeam([...a.team,...b.team]);if(JSON.stringify(u)!==JSON.stringify(a.team))out.team=u;}
  const tk={...a.track};for(const k of ['h','k','b','f'])if(b.track[k]&&(!tk[k]||b.track[k]>tk[k]))tk[k]=b.track[k];if(!tk.by&&b.track.by)tk.by=b.track.by;
  if(JSON.stringify(tk)!==JSON.stringify(a.track))out.track=tk;
  return Object.keys(out).length?out:null;
}
function flush(){
  clearTimeout(saveTimer);if(!dirty)return;dirty=false;
  if(store.ro)return;
  const ch=mergeIn(readStored(),true);
  const list=[...S.cards.values()],text=JSON.stringify(list);
  const ok=store.text(KEY.cards,text,list);
  if(ok)stampWrite(text);
  S.seen=new Set(S.cards.keys());S.gone.clear();
  notes.conn=ok?null:'This browser is not saving the board. Export a backup from Settings before you close the tab.';
  paintNotice();paintSync();if(ch)render();syncDirty();
}
function save(id,patch,create){
  const before=S.cards.get(id);
  applyLocal(id,{...patch,updatedAt:new Date().toISOString()});
  if(before)trackMoves(before,S.cards.get(id));
  persist();if(!batching)render();
}
function forget(id){S.cards.delete(id);S.gone.add(id);}
function removeCard(id){forget(id);persist();render();}
function loadCards(){
  const raw=store.read(KEY.cards),m=new Map();
  if(Array.isArray(raw))for(const d of raw){if(!d||typeof d!=='object')continue;const id=okId(d.id)||newId();if(!m.has(id))m.set(id,norm(id,d));}
  S.cards=m;S.loaded=true;S.seen=new Set(m.keys());
}
function renorm(){for(const [id,c] of S.cards)S.cards.set(id,norm(id,c));persist();}
const SAMPLE_TITLES=new Set(['Start here: how this board works','Turn meeting notes into cards','Hand a card to the assistant','Weekly status report','Root cause on the repeat defect','Supplier reply on lead time','Set up this board']);
function isSample(c){return c.sample||(SAMPLE_TITLES.has(c.title)&&c.by==='you'&&!c.ext);}
function seed(){
  const iso=new Date().toISOString(),day=n=>{const d=today();d.setDate(d.getDate()+n);return dayKey(d);};
  const A=k=>AR[k]?k:AREAS[0].key,base=minOrder('inbox');
  const list=[
    {title:'Start here: how this board works',note:'Drag a card between lanes, or open it and pick a lane. Finishing a card earns XP. Everything is saved in this browser and nowhere else.',status:'inbox',area:A('admin'),type:'admin',steps:[{t:'Open this card and tick a step'},{t:'Drag a card to Done'},{t:'Open Settings and rename the areas'}]},
    {title:'Hand a card to the assistant',note:'Helpers work only on cards you hand them. Open a card and press Hand to Assistant. The spark button shows what they are on, what comes next and what they need from you.',status:'next',area:A('meetings'),type:'idea'},
    {title:'Weekly status report',note:'Hand it to the assistant and a helper drafts it from the board.',status:'next',area:A('data'),type:'action',due:day(2)},
    {title:'Root cause on the repeat defect',note:'Example card on the Solve pathway. Hand it to the assistant and a helper works it one step at a time.',status:'doing',area:A('quality'),type:'issue',due:day(5),value:1200,mesh:{p:'solve',o:{}},steps:[{t:'Pull the last 30 days of data',d:true},{t:'Pareto by failure mode',d:true},{t:'Run 5 whys with the line lead'},{t:'Agree containment'}]},
    {title:'Supplier reply on lead time',note:'Example of an overdue card that is waiting on someone else. "Next step with" names who holds it.',status:'waiting',area:A('requests'),type:'follow',due:day(-1),who:'Supplier'},
    {title:'Set up this board',status:'done',area:A('admin'),type:'admin',doneAt:iso,xp:20}];
  list.forEach((d,i)=>{const id=newId();S.cards.set(id,norm(id,{...d,order:base-16*(list.length-i),createdAt:iso,updatedAt:iso,by:'you',sample:true}));});
  persist();
}
window.addEventListener('pagehide',()=>{flush();flushAct();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){flush();flushAct();}});

/* ---------- render ---------- */
const els=new Map();let colEls=new Map(),builtGroup=null,pendingRender=false,firstPaint=true;
function buildBoard(){
  board.textContent='';colEls=new Map();
  columns().forEach((col,i)=>{
    const list=h('div',{class:'col-list','data-col':col.key});
    const count=h('span',{class:'col-count',text:'0'});
    const add=h('button',{class:'col-add',type:'button','aria-label':'Add a card to '+col.name,html:svg(I.plus,K.iCol),onclick:()=>{sfx.tap();openSheet(null,{[col.field]:col.key});}});
    /* a soft light that follows a dragged card, shown by the looks that use it */
    const glow=h('i');
    const root=h('section',{class:'col','data-col':col.key,style:'--c:'+col.c,'aria-label':col.name},h('span',{class:'col-glow','aria-hidden':'true'},glow),
      h('header',{class:'col-head'},h('span',{class:'col-ico',html:svg(col.ico,K.iCol)}),h('h2',{class:'col-name',text:col.name}),count,add),list);
    /* Under the Done lane: the older Done cards that are not drawn, and the door to the archive. */
    const foot=h('div',{class:'col-foot',hidden:true});root.append(foot);
    board.append(root);colEls.set(col.key,{key:col.key,root,list,count,col,index:i,glow,foot,footSig:''});
  });
  builtGroup=S.group;
}
function avatars(owner){
  const you=h('span',{class:'ava',text:SKIN==='arcade'?CFG.initials.slice(0,1):CFG.initials,title:'You'}),ai=h('span',{class:'ava ai',html:svg(I.spark,SKIN==='arcade'?13:12),title:CFG.ai.label});
  return h('span',{class:'who'},owner==='you'?you:owner==='ai'?ai:[you,ai]);
}
function cardEl(c){
  let el=els.get(c.id);
  const sig=JSON.stringify([c.title,c.note,c.status,c.area,c.type,c.owner,c.due,c.value,c.steps,K.own?0:flow(c),c.xp,c.doneAt,c.links,openBlockers(c).length,S.group,dayKey(new Date()),cfgRev,c.mesh.p,Object.keys(c.mesh.o).length,c.who,fromOutside(c),liveSig(c),c.agent.length,c.agent.length?agentKey(c.agent[c.agent.length-1]):'',filesSig(c),filesNew(c),c.back||0]);
  if(el&&el._sig===sig)return el;
  if(!el){el=h('article',{class:'card',tabindex:'0',role:'button','data-id':c.id});els.set(c.id,el);bindCard(el);}
  el._sig=sig;const a=AR[c.area],ac=areaCol(a);
  el.style.setProperty('--a',ac[0]);el.style.setProperty('--a2',ac[1]);
  el.classList.toggle('is-done',c.status==='done');el.setAttribute('aria-label',c.title);
  el.textContent='';
  el.append(h('div',{class:'card-top'},h('span',{class:'area'},h('i'),a.name),h('span',{class:'badge'},h('span',{html:svg(I[a.ico]||I.layers,12),style:'display:grid'}),a.name),h('span',{class:'card-type',text:TY[c.type]}),avatars(c.owner)),h('h3',{text:c.title}));
  if(c.note)el.append(h('p',{text:c.note}));
  if(c.steps.length){const d=c.steps.filter(s=>s.d).length;el.append(h('div',{class:'steps-row'},h('div',{class:'prog'},h('i',{style:'width:'+Math.round(d/c.steps.length*100)+'%'})),h('span',{text:d+'/'+c.steps.length})));}
  const chips=h('div',{class:'chips-row'});
  if(S.group!=='status')chips.append(h('span',{class:'chip st',style:'--sc:'+ST[c.status].c,text:ST[c.status].name}));
  if(c.status==='done'){const d=new Date(c.doneAt);chips.append(h('span',{class:'chip xp',text:(isNaN(d)?'Done':'Done '+fmtDate(d))+(c.xp?' · +'+c.xp+' XP':'')}));}
  else{const di=dueInfo(c);if(di)chips.append(h('span',{class:'chip '+di.cls,text:di.label}));}
  const lv=liveOf(c);
  if(lv)chips.append(h('span',{class:'chip live'+(lv.k==='blocked'?' blocked':''),title:actLine(lv)+' · '+ago(lv.t)},h('i'),(lv.by||'You')+' · '+liveShort(lv)));
  /* Glass and Arcade say where a card stands on its way to a helper, the way the board they come from does */
  /* A card a helper handed back says so first: the person has something to do on it. */
  if(backOpen(c))chips.append(h('span',{class:'chip back '+(c.back.why==='need'?'soon need':'xp done'),title:(c.back.ask?c.back.ask+' \u00b7 ':'')+'handed back '+ago(c.back.at)},ico(c.back.why==='need'?I.user:I.check,11),backLabel(c)));
  const fl=K.own?'':flow(c);if(fl)flowChips(c,chips);
  if(c.who&&fl!=='working')chips.append(h('span',{class:'chip who',title:'Next step with '+c.who,text:'@'+c.who}));
  const fo=fromOutside(c);if(fo)chips.append(h('span',{class:'chip ext',title:'The last change to this card came from '+(c.ext.by||'an imported file')},ico(I.down,11),fo));
  if(c.value>0)chips.append(h('span',{class:'chip value',text:fmtVal(c.value)+(c.status==='done'?(CFG.unit==='h'?' saved':' secured'):' at stake')}));
  if(c.mesh.p&&c.status!=='done'&&PATHS[c.mesh.p].stages.length){const st=PATHS[c.mesh.p].stages;chips.append(h('span',{class:'chip queue',title:PATHS[c.mesh.p].name+' with '+CFG.ai.label},ico(I.spark,11),PATHS[c.mesh.p].short+' '+st.filter(x=>c.mesh.o[x]).length+'/'+st.length));}
  const ob=c.status!=='done'?openBlockers(c):[];
  if(ob.length)chips.append(h('span',{class:'chip blk',title:ob.map(b=>b.id+': '+(b.need||b.text)).join(' | ')},ico(I.alert,11),ob.length>1?ob.length+' blockers':'Blocked'));
  if(c.links.length)chips.append(h('a',{class:'chip src',href:c.links[0].u,target:'_blank',rel:'noopener noreferrer',draggable:'false',title:c.links.map(x=>x.u).join('\n')},ico(I.link,11),(c.links[0].src||'Link')+(c.links.length>1?' +'+(c.links.length-1):'')));
  if(c.folder){const n=c.files.length,nw=filesNew(c);
    chips.append(h('button',{class:'chip folder'+(nw?' new':''),type:'button',title:'Copy the folder path: '+c.folder,'aria-label':'Copy the folder path for '+c.title,onclick:e=>{e.stopPropagation();copyFolder(S.cards.get(c.id));}},ico(I.folder,11),(n?n+(n===1?' file':' files'):'Folder')+(nw?' · new':'')));}
  el.append(chips);
  if(c.agent.length){const x=c.agent[c.agent.length-1];
    el.append(h('div',{class:'ai-ring peek'+(lv?' live':''),title:'Agent notes from '+x.by},h('div',{class:'ai-in'},h('span',{class:'ai-c',text:peekText(x)}))));}
  return el;
}
/* A card shows where its last change came from until you edit it yourself. */
function fromOutside(c){return c.ext&&c.ext.at&&c.ext.at===c.updatedAt?(c.ext.by?'from '+c.ext.by:'Imported'):'';}
function fly(el,a,b){
  const g=el.cloneNode(true);g.classList.remove('pressed');g.classList.add('ghost');g.style.width=a.width+'px';
  document.body.append(g);el.style.visibility='hidden';
  const dir=b.left>=a.left?1:-1;
  const an=g.animate([
    {translate:a.left+'px '+a.top+'px',rotate:'0deg',scale:'1'},
    {translate:(a.left+b.left)/2+'px '+(Math.min(a.top,b.top)-K.fly[0])+'px',rotate:dir*K.fly[1]+'deg',scale:String(K.fly[2]),offset:.5},
    {translate:b.left+'px '+b.top+'px',rotate:'0deg',scale:'1'}],{duration:K.fly[3],easing:'cubic-bezier(.3,.1,.3,1)'});
  flights++;let over=false;
  const end=()=>{if(over)return;over=true;flights--;g.remove();el.style.visibility='';settle(el);};an.onfinish=end;an.oncancel=end;
}
let flights=0;
const flying=new Set();
function slide(an){flying.add(an);const off=()=>flying.delete(an);an.onfinish=off;an.oncancel=off;return an;}
function settle(el){
  if(RM||!el.isConnected)return;const s=K.settle;el.animate([{transform:'scale('+s[0]+','+s[1]+')'},{transform:'scale('+s[2]+','+s[3]+')',offset:s[4]},{transform:'none'}],{duration:s[5],easing:SPRING});
  /* Glass: the card glows for a moment where it lands */
  if(K.land){el.classList.remove('landed');void el.offsetWidth;el.classList.add('landed');clearTimeout(el._land);el._land=setTimeout(()=>el.classList.remove('landed'),1150);}
}
function render(){
  if(drag.busy){pendingRender=true;return;}
  if(ed&&!ed.isNew&&S.cards.has(ed.id))markSeen(S.cards.get(ed.id));
  const first=new Map(),prevParent=new Map();
  const sameBoard=builtGroup===S.group;
  if(sameBoard&&!RM)for(const [id,el] of els)if(el.isConnected){first.set(id,el.getBoundingClientRect());prevParent.set(id,el.parentNode);}
  /* A card still sliding from the last change was measured where it is on screen. Its old slide ends here, so slides
     never pile up when many changes arrive at once, and each new slide starts from where the card was seen. */
  if(flying.size){for(const an of [...flying])an.cancel();flying.clear();}
  if(!sameBoard)buildBoard();
  const cols=columns(),field=cols[0].field,keep=new Set(),buckets=new Map(cols.map(c=>[c.key,[]]));
  for(const c of S.cards.values()){if(!passes(c))continue;if(S.group!=='status'&&c.status==='done')continue;const b=buckets.get(c[field]);if(b)b.push(c);}
  for(const col of cols){
    const o=colEls.get(col.key),all=sortCards(buckets.get(col.key));
    /* The Done lane draws its newest cards. The rest are one tap away, so a long history does not slow every change. */
    const isDone=field==='status'&&col.key==='done',arr=isDone&&all.length>S.doneShow?all.slice(0,S.doneShow):all;
    paintFoot(o,isDone,all.length-arr.length);
    arr.forEach((c,i)=>{const el=cardEl(c);keep.add(c.id);if(o.list.children[i]!==el)o.list.insertBefore(el,o.list.children[i]||null);});
    while(o.list.children.length>arr.length)o.list.lastChild.remove();
    const txt=String(all.length);
    if(o.count.textContent!==txt){o.count.textContent=txt;if(!RM&&!firstPaint)o.count.animate([{transform:'scale('+K.countPop+')'},{transform:'none'}],{duration:320,easing:SPRING});}
  }
  for(const [id,el] of els)if(!keep.has(id)){el.remove();if(!S.cards.has(id))els.delete(id);}
  if(!RM){
    let n=0;const vw=window.innerWidth,vh=window.innerHeight;
    /* Measure every card first, then start the slides. Reading a position after starting a slide makes the browser
       lay the whole page out again, once for each card. */
    const last=new Map();for(const id of keep)last.set(id,els.get(id).getBoundingClientRect());
    for(const id of keep){
      const el=els.get(id),b=last.get(id),a=first.get(id);
      if(!a){if(b.left<vw&&b.right>0&&b.top<vh)slide(el.animate([K.popFrom,{transform:'none',opacity:1}],{duration:K.popDur,easing:SPRING,delay:Math.min(n++*K.popStep,K.popMax),fill:'backwards'}));continue;}
      const dx=a.left-b.left,dy=a.top-b.top;if(Math.abs(dx)<1&&Math.abs(dy)<1)continue;
      const onScreen=(a.left<vw&&a.right>0)||(b.left<vw&&b.right>0);if(!onScreen)continue;
      /* A card that changes lane flies there. With many in the air already, the rest slide, so a burst stays light. */
      if(prevParent.get(id)!==el.parentNode&&flights<8)fly(el,a,b);
      else slide(el.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:400,easing:SPRING}));
    }
  }
  const empty=S.cards.size?null:'No cards yet. Tap New card to add one. Hand a card to the assistant from the card itself.';
  if(empty!==notes.empty){notes.empty=empty;paintNotice();}
  firstPaint=false;hud();syncSheet();aiLive();paintOdBtn();paintTurn();
}

/* ---------- HUD ---------- */
const statEls={},statLabels={};let chipEls=[],hudTimer=0,xpShown=0,xpTarget=-1,xpRaf=0,lastL=0;
function buildStats(){
  const box=$('#stats'),bar=$('.bar'),ibs=$('.ibs'),right=$('.bar-right');box.textContent='';for(const k in statEls)delete statEls[k];
  for(const id of ['hud-main','hud-stats']){const e=document.getElementById(id);if(e){if(e.contains(ibs))right.insertBefore(ibs,right.firstChild);e.remove();}}
  bar.classList.toggle('hud',SKIN==='arcade');
  if(SKIN==='arcade'){
    /* Arcade: one HUD. The level medal, the rank over a full-width XP bar, the buttons, then the figures as tags. */
    medal=h('button',{class:'medal',id:'medal',type:'button','aria-label':'Your level'},h('span',{id:'lvl-num',text:'1'}));
    const xp=h('div',{class:'xp'},h('div',{class:'xp-top'},h('span',{class:'rank',id:'rank',text:RANKS[0]}),h('span',{class:'xp-num',id:'xp-num',text:'0 / 100 XP'})),
      h('div',{class:'xp-bar',id:'xp-bar',role:'progressbar','aria-label':'XP toward the next level','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':'0'},h('div',{class:'xp-fill',id:'xp-fill'})),
      h('div',{class:'xp-sub',id:'xp-sub'}));
    const stats=h('div',{class:'stats',id:'hud-stats'});
    bar.append(h('div',{class:'hud-main',id:'hud-main'},medal,xp,ibs),stats);
    [['streak','#ff9f43',I.flame,'day streak'],['all','#4cc9f0',I.layers,'open'],['live','#a497ff',I.play,'working now','live-btn','Open the live work view',()=>openLive()],
     ['back','#2ee6a6',I.clock,'net back','save-btn','Net hours back. Open how it is worked out',()=>openSaved()],
     ['handled','#ffc83d',I.shield,'handled for you','load-btn','Handled for you. Open how it is counted',()=>openSaved()],['done','#ffd400',I.check,'cards done']].forEach(([k,c,ic,label,id,aria,fn])=>{
      const b=h('b',{text:'0'}),dot=h('span',{class:'dot',html:svg(ic,15)});statEls[k]=b;
      stats.append(fn?h('button',{class:'stat',id,type:'button','aria-label':aria,style:'--c:'+c,onclick:()=>{sfx.tap();fn();}},dot,b,label):h('span',{class:'stat',style:'--c:'+c},dot,b,label));
    });
    return;
  }
  medal=h('button',{class:'kpi lv',id:'medal',type:'button','aria-label':'Level and XP'},
    h('span',{class:'k'},h('span',null,'Level ',h('span',{id:'lvl-num',text:K.own?'01':'1'})),h('span',{class:'rk',id:'rank',text:RANKS[0]})),
    h('span',{class:'xp-bar',id:'xp-bar',role:'progressbar','aria-label':'XP toward the next level','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':'0'},h('span',{class:'xp-fill',id:'xp-fill'})),
    h('span',{class:'xp-num',id:'xp-num',text:'0 / 100 XP'}));
  box.append(medal);
  /* Two of the tiles say what the board saved the person: time, as an estimate, and load, as a count. Either opens the working. */
  [['all','Open'],['live','Working now'],['done','Done'],['back','Hours back · net'],['handled','Handled for you'],['streak','Streak']].forEach(([k,label])=>{
    const b=h('b',{text:'0'}),l=h('span',{class:'k',text:label});statEls[k]=b;statLabels[k]=l;
    box.append(k==='live'?h('button',{class:'kpi kb',id:'live-btn',type:'button','aria-label':'Open the live work view',onclick:()=>{sfx.tap();openLive();}},l,b)
      :k==='back'||k==='handled'?h('button',{class:'kpi kb',id:k==='back'?'save-btn':'load-btn',type:'button','aria-label':k==='back'?'Net hours back. Open how it is worked out':'Handled for you. Open how it is counted',onclick:()=>{sfx.tap();openSaved();}},l,b)
      :h('div',{class:'kpi'},l,b));
  });
}
function paintLabels(){
  $('#board-name').textContent=CFG.name;document.title=CFG.name+' · Kanban';
  $('#ai-btn').setAttribute('aria-label',CFG.ai.label);$('#ai-btn').title=CFG.ai.label;
}
function buildChips(){
  const bar=$('#chips');bar.textContent='';
  if(S.filter.kind==='area'&&!AR[S.filter.area])S.filter={kind:'all'};
  const defs=[{kind:'all',label:'All'},{kind:'overdue',label:'Overdue',hot:true},{kind:'week',label:'Next 7 days'},{kind:'queue',label:CFG.ai.label+"'s queue"},{kind:'turn',label:'Back to you',hot:true},...AREAS.map(a=>({kind:'area',area:a.key,label:a.name,c:areaCol(a)[0]}))];
  const isOn=d=>d.kind===S.filter.kind&&(d.kind!=='area'||d.area===S.filter.area);
  chipEls=defs.map(d=>{
    const n=h('i',{text:'0'});
    const b=h('button',{class:'chip-f',type:'button','aria-pressed':isOn(d)?'true':'false',style:d.c?'--c:'+d.c:null,onclick:()=>{
      S.filter=d.kind==='area'?{kind:'area',area:d.area}:{kind:d.kind};sfx.tap();
      chipEls.forEach(x=>x.b.setAttribute('aria-pressed',x.d===d?'true':'false'));
      if(!RM)b.animate([{transform:'scale('+K.chipPop+')'},{transform:'none'}],{duration:340,easing:SPRING});
      render();
    }},d.c?h('span',{class:'sw'}):null,d.label,n);
    bar.append(b);return{d,b,n};
  });
}
function setStat(k,v){const e=statEls[k];if(e&&e.textContent!==v){e.textContent=v;if(!RM&&!firstPaint)e.animate([{transform:'scale('+K.statPop+')'},{transform:'none'}],{duration:340,easing:SPRING});}}
function bump(el){if(RM||!el)return;el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump');}
function paintXp(xp){
  const lv=levelOf(xp);
  if(lv.L!==lastL){$('#lvl-num').textContent=K.own?String(lv.L).padStart(2,'0'):String(lv.L);$('#rank').textContent=rankName(lv.L);
    if(lastL){if(SKIN==='arcade'){if(!RM)medal.animate([{scale:'1'},{scale:'1.3'},{scale:'1'}],{duration:380,easing:SPRING});}else bump(medal);}lastL=lv.L;}
  $('#xp-num').textContent=Math.round(lv.into)+' / '+lv.span+' XP';
  $('#xp-fill').style.width=Math.max(0,Math.min(100,lv.into/lv.span*100))+'%';
  $('#xp-bar').setAttribute('aria-valuenow',Math.round(lv.into/lv.span*100));
}
function xpTween(target){
  if(target===xpTarget)return;xpTarget=target;cancelAnimationFrame(xpRaf);
  if(RM){xpShown=target;paintXp(target);return;}
  const from=xpShown,t0=performance.now(),dur=Math.min(1600,500+Math.abs(target-from)*2.2);
  const stepf=t=>{const k=Math.min(1,(t-t0)/dur),e=1-Math.pow(1-k,3);xpShown=from+(target-from)*e;paintXp(xpShown);if(k<1)xpRaf=requestAnimationFrame(stepf);else{xpShown=target;paintXp(target);}};
  xpRaf=requestAnimationFrame(stepf);
}
function hud(){
  const t=totals();
  setStat('all',String(t.all));setStat('live',String(t.doing));setStat('done',String(t.done));setStat('back',fmtH(t.back));setStat('handled',String(t.handled));setStat('streak',SKIN==='arcade'?String(t.streak):t.streak+'d');
  savedLive();
  chipEls.forEach(x=>{const d=x.d;const v=d.kind==='all'?t.all:d.kind==='overdue'?t.over:d.kind==='week'?t.week:d.kind==='queue'?t.q:d.kind==='turn'?t.turn:(t.perArea[d.area]||0);x.n.textContent=String(v);x.b.classList.toggle('hot',!!d.hot&&v>0);});
  clearTimeout(hudTimer);const wait=S.hudHold-performance.now();
  if(wait>0)hudTimer=setTimeout(()=>xpTween(totals().xp),wait);else xpTween(t.xp);
}
function paintSync(){
  let s=store.ok?'Saved in this browser':'Not saved: storage is blocked';
  const f=syncLine();
  if(f)s=f;else if(CFG.lastExport){const d=new Date(CFG.lastExport);if(!isNaN(d))s+=' · backup '+fmtDate(d);}
  $('#sync-line').textContent=s;const x=$('#xp-sub');if(x)x.textContent=CFG.name+' · '+s;
}
function moveThumb(){
  const b=$('#seg button[aria-selected="true"]'),t=$('#seg-thumb');if(!b)return;
  t.style.width=b.offsetWidth+'px';t.style.transform='translateX('+b.offsetLeft+'px)';
}
/* Call after any settings change. rebuild=true when areas or labels changed and the lanes must be redrawn. */
function cfgChanged(rebuild){
  saveCfg();cfgRev++;setAreas();nameOwners();
  if(rebuild){renorm();buildChips();builtGroup=null;}
  paintLabels();paintSync();render();syncDirty();
}

/* ---------- moving cards ---------- */
let combo=0,lastDone=0;
function moveStatus(c,to,pt,extra){
  /* A move made from the panel has no pointer: the effects start at the card on the board, or mid-screen. */
  if(!pt){const el=els.get(c.id),r=el&&el.isConnected?el.getBoundingClientRect():null;pt=r&&r.width?{x:r.left+r.width/2,y:r.top+r.height/2}:{x:window.innerWidth/2,y:window.innerHeight/2};}
  const from=c.status,patch={...(extra||{})};
  if(from===to){if(Object.keys(patch).length)save(c.id,patch);return;}
  patch.status=to;
  if(!('order' in patch))patch.order=minOrder(to,c.id)-1;
  if(to==='done'){patch.doneAt=new Date().toISOString();patch.xp=xpFor(c);patch.queue=false;if(backOpen(c))patch.back={...c.back,end:patch.doneAt,res:'closed'};}
  if(from==='done'){patch.doneAt='';patch.xp=0;}
  const before=totals();
  if(to==='doing'||to==='done')logAct(to==='done'?'done':'start',c,'','');
  if(to==='done'){S.hudHold=performance.now()+820;save(c.id,patch);celebrate(patch.xp,pt,before);}
  else{save(c.id,patch);if(ST[to].flow>=ST[from].flow&&from!=='done')sfx.forward();else sfx.back();haptic(12);fx.ripple(pt.x,pt.y,ST[to].c);if(SKIN==='arcade')fx.sparks(pt.x,pt.y,6,ST[to].c);}
}
/* A short banner for cards closed in a row. It takes the colours of the sound pack in use. */
const STREAK=['Closed','Double','Triple','Quad','Clean sweep'];let streakT=0;
function showStreak(n,k){
  const el=$('#streak');if(!el)return;const p=SK[k||sfx.pack];if(p)el.style.setProperty('--k3',p.c[2]);else el.style.removeProperty('--k3');
  if(p){el.style.setProperty('--k1',p.c[0]);el.style.setProperty('--k2',p.c[1]);}else{el.style.removeProperty('--k1');el.style.removeProperty('--k2');}
  el.querySelector('.sk-emb').innerHTML=svg((p&&I[p.ico])||I.check,p?24:20);el.querySelector('b').textContent=STREAK[Math.min(n,STREAK.length)-1];
  el.querySelectorAll('.sk-pips i').forEach((d,i)=>{d.style.animationDelay=(.12+i*.06)+'s';});
  el.querySelector('.sk-sub').textContent=n>1?n+' in a row':(p?p.name:'Done');
  el.querySelectorAll('.sk-pips i').forEach((d,i)=>{d.className=i<n?'on':'';});
  el.classList.remove('show');void el.offsetWidth;el.classList.add('show');clearTimeout(streakT);streakT=setTimeout(()=>el.classList.remove('show'),2100);
}
function celebrate(xp,pt,before){
  const now=performance.now();combo=(lastDone&&now-lastDone<K.comboMs)?combo+1:0;lastDone=now;
  haptic([16,40,16,40,50]);sfx.done(combo);
  /* Glass and Arcade: the sound pack in use brings its banner and finisher from the first card. Classic and Pane show the banner from the second. */
  const lv3=!K.own&&sfx.level>=3&&!!sfx.id;
  if(lv3){showStreak(Math.min(5,combo+1));fx.finisher(pt.x,pt.y,combo>=4);}else if(combo>0)showStreak(Math.min(5,combo+1));
  const m=medal.getBoundingClientRect(),to={x:Math.max(40,Math.min(window.innerWidth-40,m.left+m.width/2)),y:m.top+m.height/2};
  fx.ripple(pt.x,pt.y,K.doneC);fx.confetti(pt.x,pt.y,K.confN);
  fx.coins(pt.x,pt.y,Math.min(K.coinN[0],K.coinN[1]+Math.round(xp/K.coinN[2])),to,i=>{sfx.coin(i);if(SKIN==='arcade'){if(!RM)medal.animate([{scale:'1'},{scale:'1.16'},{scale:'1'}],{duration:160});}else bump(medal);});
  fx.float(pt.x,pt.y,'+'+xp+' XP');
  if(combo>0&&!lv3)setTimeout(()=>fx.float(pt.x,pt.y-(SKIN==='arcade'?40:34),'Combo x'+(combo+1),SKIN==='arcade'?'#f58bd8':undefined),140);
  if(!K.own&&combo>=4)lastDone=0;
  const after=levelOf(before.xp+xp).L;
  if(after>before.lvlL())setTimeout(()=>levelUp(after),1500);
}
function levelUp(L){
  const o=$('#lvl');$('#lvl-big').textContent=K.own?String(L).padStart(2,'0'):String(L);$('#lvl-rank').textContent=rankName(L);
  o.classList.add('open');o.setAttribute('aria-hidden','false');sfx.levelUp();haptic([30,60,30,60,120]);
  fx.confetti(window.innerWidth/2,window.innerHeight*(SKIN==='arcade'?.42:.4),K.lvlConf);if(SKIN==='arcade')fx.sparks(window.innerWidth/2,window.innerHeight*.42,26);
  const close=()=>{o.classList.remove('open');o.setAttribute('aria-hidden','true');o.removeEventListener('click',close);clearTimeout(tm);};
  const tm=setTimeout(close,5200);o.addEventListener('click',close);
}

/* ---------- drag ---------- */
const drag={active:false,busy:false,press:null,noClick:false};
function bindCard(el){
  el.addEventListener('pointerdown',e=>pressStart(e,el));
  el.addEventListener('click',e=>{if(e.target.closest('a,button'))return;if(drag.noClick){drag.noClick=false;return;}sfx.tap();openSheet(el.dataset.id);});
  el.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target===el){e.preventDefault();sfx.tap();openSheet(el.dataset.id);}});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('dragstart',e=>e.preventDefault());
}
function pressStart(e,el){
  if(e.button!==undefined&&e.button!==0)return;
  if(e.target.closest('a,button,input,textarea,select'))return;
  if(drag.busy)return;if(drag.press)endPress();
  const p={el,pid:e.pointerId,type:e.pointerType,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,timer:0,cancelled:false};
  drag.press=p;drag.noClick=false;lightAt(el,e);el.classList.add('pressed');
  if(S.canWrite&&p.type==='touch')p.timer=setTimeout(()=>{if(drag.press===p&&!p.cancelled)beginDrag();},230);
  window.addEventListener('pointermove',onPMove,{passive:true});
  window.addEventListener('pointerup',onPUp);window.addEventListener('pointercancel',onPCancel);
}
function endPress(){
  const p=drag.press;if(!p)return;clearTimeout(p.timer);p.el.classList.remove('pressed');drag.press=null;
  window.removeEventListener('pointermove',onPMove);window.removeEventListener('pointerup',onPUp);window.removeEventListener('pointercancel',onPCancel);
}
function onPMove(e){
  const p=drag.press;if(!p||e.pointerId!==p.pid)return;p.x=e.clientX;p.y=e.clientY;
  if(drag.active)return;
  const d=Math.hypot(p.x-p.x0,p.y-p.y0);
  if(p.type==='touch'){if(d>10&&!p.cancelled){p.cancelled=true;clearTimeout(p.timer);p.el.classList.remove('pressed');}}
  else if(d>6&&S.canWrite&&!p.cancelled)beginDrag();
}
function onPUp(e){
  const p=drag.press;if(!p||e.pointerId!==p.pid)return;
  if(drag.active){dropDrag();return;}
  if(p.cancelled){drag.noClick=true;setTimeout(()=>{drag.noClick=false;},80);}
  endPress();
}
function onPCancel(e){const p=drag.press;if(!p||e.pointerId!==p.pid)return;if(drag.active)dropDrag(true);else endPress();}
document.addEventListener('touchmove',e=>{if(drag.active)e.preventDefault();},{passive:false});
function isCard(k){return k.classList.contains('card')&&!k.classList.contains('is-source');}
/* Where the pointer is on a card, for the looks that light the card under it. */
function lightAt(el,e){const r=el.getBoundingClientRect();el.style.setProperty('--px',(e.clientX-r.left).toFixed(0)+'px');el.style.setProperty('--py',(e.clientY-r.top).toFixed(0)+'px');}
function beginDrag(){
  const p=drag.press,el=p.el,r=el.getBoundingClientRect();
  drag.active=true;drag.busy=true;drag.noClick=true;
  drag.offX=p.x0-r.left;drag.offY=p.y0-r.top;drag.w=r.width;drag.h=r.height;drag.tilt=0;drag.lastX=p.x;drag.col=null;drag.frame=0;
  drag.home=el.parentNode;
  const g=el.cloneNode(true);g.classList.remove('pressed');g.classList.add('ghost');g.style.width=r.width+'px';g.style.translate=r.left+'px '+r.top+'px';
  document.body.append(g);drag.ghost=g;requestAnimationFrame(()=>g.classList.add('up'));
  const ph=h('div',{class:'ph',style:'height:'+r.height+'px'});el.parentNode.insertBefore(ph,el);drag.ph=ph;
  el.classList.remove('pressed');el.classList.add('is-source');
  board.classList.add('dragging');document.body.classList.add('is-dragging');
  sfx.pickup();haptic(14);if(SKIN==='arcade')fx.sparks(p.x,p.y,8,'#ffe58a');
  drag.raf=requestAnimationFrame(dragTick);
}
function dragTick(){
  if(!drag.active)return;const p=drag.press;
  const vx=p.x-drag.lastX;drag.lastX=p.x;drag.tilt+=(Math.max(-K.tilt,Math.min(K.tilt,vx*K.tiltK))-drag.tilt)*.18;
  if(SKIN==='arcade'&&(drag.frame++%4)===0&&Math.abs(vx)>1.5)fx.trail(p.x,p.y);
  drag.ghost.style.translate=(p.x-drag.offX)+'px '+(p.y-drag.offY)+'px';drag.ghost.style.rotate=drag.tilt.toFixed(2)+'deg';
  const br=board.getBoundingClientRect(),edge=58;let sx=0;
  if(p.x<br.left+edge)sx=-Math.ceil((br.left+edge-p.x)/4);else if(p.x>br.right-edge)sx=Math.ceil((p.x-(br.right-edge))/4);
  if(sx)board.scrollLeft+=Math.max(-20,Math.min(20,sx));
  if(drag.col){const l=drag.col.list,lr=l.getBoundingClientRect();let sy=0;
    if(p.y<lr.top+46)sy=-Math.ceil((lr.top+46-p.y)/4);else if(p.y>lr.bottom-80)sy=Math.ceil((p.y-(lr.bottom-80))/4);
    if(sy)l.scrollTop+=Math.max(-16,Math.min(16,sy));}
  updateTarget();
  drag.raf=requestAnimationFrame(dragTick);
}
function updateTarget(){
  const p=drag.press;let key=null;
  const t=document.elementFromPoint(Math.max(1,Math.min(window.innerWidth-2,p.x)),Math.max(1,Math.min(window.innerHeight-2,p.y)));
  const ce=t&&t.closest?t.closest('.col'):null;if(ce)key=ce.dataset.col;
  if(!key){let bd=1e9;for(const [k,o] of colEls){const r=o.root.getBoundingClientRect();const d=p.x<r.left?r.left-p.x:p.x>r.right?p.x-r.right:0;if(d<bd){bd=d;key=k;}}}
  const col=colEls.get(key);if(!col)return;
  if(col.glow){const rr=col.root.getBoundingClientRect();col.glow.style.transform='translate3d('+(p.x-rr.left).toFixed(1)+'px,'+(p.y-rr.top).toFixed(1)+'px,0)';}
  if(drag.col!==col){if(drag.col){drag.col.root.classList.remove('is-over');sfx.hover(col.index);haptic(8);}col.root.classList.add('is-over');drag.col=col;}
  const list=col.list,ph=drag.ph,lr=list.getBoundingClientRect();
  const cy=(p.y-drag.offY+drag.h/2)-lr.top+list.scrollTop;
  let before=null;for(const k of list.children){if(!isCard(k))continue;if(cy<k.offsetTop+k.offsetHeight/2){before=k;break;}}
  let cur=null;if(ph.parentNode===list){cur=ph.nextElementSibling;while(cur&&!isCard(cur))cur=cur.nextElementSibling;}
  if(ph.parentNode===list&&cur===before)return;
  const tops=new Map();
  if(!RM)for(const l of new Set([ph.parentNode,list]))for(const k of l.children)if(isCard(k))tops.set(k,k.offsetTop);
  list.insertBefore(ph,before);
  if(!RM)tops.forEach((top,k)=>{const d=top-k.offsetTop;if(d)k.animate([{transform:'translateY('+d+'px)'},{transform:'none'}],{duration:280,easing:SPRING});});
}
function dropDrag(cancel){
  const p=drag.press,el=p.el,g=drag.ghost,ph=drag.ph;cancelAnimationFrame(drag.raf);drag.active=false;
  if(cancel){drag.home.insertBefore(ph,el);}
  const col=cancel?null:drag.col,pr=ph.getBoundingClientRect();
  endPress();
  const finish=()=>{
    const list=ph.parentNode;g.remove();list.insertBefore(el,ph);ph.remove();el.classList.remove('is-source');
    board.classList.remove('dragging');document.body.classList.remove('is-dragging');
    for(const o of colEls.values())o.root.classList.remove('is-over');
    drag.busy=false;setTimeout(()=>{drag.noClick=false;},120);
    const r=el.getBoundingClientRect(),pt={x:r.left+r.width/2,y:r.top+r.height/2};
    settle(el);if(SKIN==='arcade')fx.dust(pt.x,r.bottom,r.width);
    if(col)applyDrop(el.dataset.id,col,list,pt);else sfx.back();
    pendingRender=false;render();
  };
  if(RM){finish();return;}
  g.style.transition='translate .2s cubic-bezier(.2,.9,.3,1), rotate .2s, scale .2s';
  g.classList.remove('up');g.style.translate=pr.left+'px '+pr.top+'px';g.style.rotate='0deg';
  setTimeout(finish,205);
}
function applyDrop(id,col,list,pt){
  const c=S.cards.get(id);if(!c){sfx.drop();return;}
  const field=col.col.field,key=col.key,patch={};
  if(c[field]!==key)patch[field]=key;
  if(S.group==='status'&&key!=='done'){
    const ids=[...list.children].filter(k=>k.classList.contains('card')).map(k=>k.dataset.id),i=ids.indexOf(id);
    const a=S.cards.get(ids[i-1]),b=S.cards.get(ids[i+1]);let order=c.order;
    if(a&&b){if(a.order<b.order)order=(a.order+b.order)/2;else{batching=true;ids.forEach((x,n)=>{if(x!==id){const o=S.cards.get(x);if(o&&o.order!==n*16)save(x,{order:n*16});}});batching=false;order=i*16;}}
    else if(a)order=a.order+16;else if(b)order=b.order-16;else order=0;
    if(order!==c.order)patch.order=order;
  }
  if(!Object.keys(patch).length){sfx.drop();haptic(8);return;}
  haptic(18);
  if(field==='status'&&patch.status){sfx.drop();const to=patch.status;delete patch.status;moveStatus(c,to,pt,patch);}
  else{sfx.drop();if(patch[field]){fx.ripple(pt.x,pt.y,col.col.c);setTimeout(()=>sfx.forward(),90);}save(id,patch);}
}
