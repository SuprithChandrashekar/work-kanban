/* ---------- the work code: how helpers write, format and cite (v1.6) ----------
   Helpers send labeled lines. The board fixes what is mechanical, checks the rest against numbered rules,
   keeps the sources of every claim on the card, and draws every note the same way whichever model wrote it. */
const SHAPES={
  brief:{name:'Brief',labels:['Goal','Done when','Facts','Gaps','Out of scope'],need:['Goal','Done when']},
  update:{name:'Update',labels:['Result','Evidence','Next'],need:['Result']},
  blocked:{name:'Blocked',labels:['Situation','Background','Assessment','Request'],need:['Situation','Request']},
  question:{name:'Question',labels:['Question','Options','Recommendation','Default'],need:['Question','Recommendation']},
  finish:{name:'Finish',labels:['Outcome','Cause','Evidence','Files','Open items'],need:['Outcome','Evidence']}
};
const SHAPE_OF_FIRST={Goal:'brief',Result:'update',Situation:'blocked',Question:'question',Outcome:'finish'};
const LABEL_OF=(()=>{const m={},k=s=>s.toLowerCase().replace(/[^a-z]/g,'');
  for(const s of Object.values(SHAPES))for(const l of s.labels)m[k(l)]=l;
  const al={'Next':['next steps','next step','next action','next actions'],'Done when':['definition of done','acceptance criteria','done criteria','success criteria'],
    'Result':['findings','finding','results'],'Gaps':['open questions','unknowns','missing'],'Out of scope':['not in scope','outofscope','not doing'],
    'Request':['ask','need','needs','request'],'Recommendation':['recommend','recommended','recommendations'],'Default':['default if no answer','fallback','if no answer'],
    'Situation':['problem','issue','blocker'],'Background':['context','tried','what i tried'],'Assessment':['analysis','diagnosis'],
    'Goal':['objective','aim'],'Cause':['root cause','causes'],'Open items':['remaining','left open','open item'],'Options':['option','choices'],'Link':['link','url']};
  for(const [l,ws] of Object.entries(al))for(const w of ws)m[k(w)]=l;
  m.link='Link';return m;})();
const labelKey=s=>LABEL_OF[String(s).toLowerCase().replace(/[^a-z]/g,'')]||'';

const CODE={
  W:['Put the bottom line first. The first line states the result, the decision needed, or the blocker.',
     'Keep each sentence to 25 words or fewer, and each instruction to 20 or fewer.',
     'Write one idea per sentence. Put the main point before conditions and exceptions.',
     'Use active voice. Past tense for work done, present tense for facts, future tense only with a date.',
     'Be specific: numbers with units, dates, exact names. Do not write soon, various, some, or a lot.',
     'Use plain technical words, one term for one thing. Write use, start, check. Do not write leverage, utilize, commence.',
     'No hype, praise, apology or filler.',
     'Write professional engineering English. No contractions, slang, jokes or exclamation marks.',
     'Format only with the F rules.',
     'Keep a note to 120 words or fewer. Put longer material in a file in the card folder and name the file.'],
  F:['One label per line, written as "Label: value", in the order of the shape.',
     'Several items under a label: one per line, starting with "- ". Steps in order: "1.", "2.". One level only.',
     'Write numbers in digits with a space before the unit: 34 mm, 12.5 N·m, 61 %.',
     'Write dates as YYYY-MM-DD and times as 24-hour with a zone: 2026-12-01 09:15 CT.',
     'Put ids, part numbers, file names, paths and commands in backticks, copied exactly.',
     'No headings, bold, italics, tables, emoji, or links inside sentences. A link goes on its own "Link:" line.'],
  P:['Report only what you checked. Mark the rest "Not verified".',
     'Give a source for every number.',
     'A card is done only when every "Done when" check has evidence.',
     'Stay inside the card. New work goes on a new card.',
     'At the first blocker, send a Blocked note and wait. Do not guess.',
     'A decision that belongs to the person goes in a Question note, with options and your recommendation.'],
  C:['Put a source marker such as [S1] after every number, date, commitment or outside claim.',
     'Start with the fact. Never start with a name and a date. Never write "X said", "per X" or "according to X".',
     'Every marker needs a source record with kind, when and where.',
     'A Finish needs Measured or Confirmed evidence. Reported is not enough.',
     'Put the marker right after the claim it supports.']
};
const RULE_TEXT=(()=>{const m={};for(const [p,l] of Object.entries(CODE))l.forEach((t,i)=>m[p+(i+1)]=t);return m;})();
/* The few rules a weak model must not miss. Short lists are followed better than long ones, and earlier lines win. */
const CODE_TOP=['Every note is one shape: brief, update, blocked, question or finish. Copy the labels from the template.',
  'One label per line: "Result: ...". The first line is the bottom line.',
  'Short sentences. Digits with units. Dates as YYYY-MM-DD. Names in backticks if they are files or ids.',
  'Put [S1] after every number or outside claim, and send a matching record in "sources".',
  'Start with the fact, never with "Name said" or "Name 11/05:".',
  'Professional engineering English. No hype, praise, apology, emoji or exclamation marks.'];
const SRC_KINDS=['person','meeting','email','chat','document','data','query','system'];
const SRC_KIND_OF=WORDS({person:['person','people','human','colleague','engineer','lead','manager','supplier','vendor','customer','operator','technician'],
  meeting:['meeting','call','standup','review','huddle','sync','gemba'],email:['email','e-mail','mail','outlook'],
  chat:['chat','teams','slack','message','dm','text','im'],document:['document','doc','spec','specification','drawing','procedure','sop','manual','report','standard','work instruction'],
  data:['data','file','csv','spreadsheet','excel','dataset','export','log file','measurement','test'],query:['query','sql','dashboard','search','lookup'],system:['system','mes','erp','sap','plm','tool','app','database']});
const SRC_CLS=['measured','confirmed','reported','assumed'];
const SRC_CLS_OF=WORDS({measured:['measured','measure','data','tested','test','observed','pulled','computed'],
  confirmed:['confirmed','verified','official','record','documented','two sources','approved'],
  reported:['reported','said','told','claimed','heard','stated','one source','email','message','unverified'],
  assumed:['assumed','assumption','inferred','estimate','estimated','guess','judgment','judgement']});
const CLS_NAME={measured:'Measured',confirmed:'Confirmed',reported:'Reported',assumed:'Assumed'};
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const UNIT_RE=/(?<![\w.])(\d+(?:\.\d+)?)\s?(mm|cm|km|kg|mg|kN|Nm|N·m|kV|mV|mA|kW|MW|kWh|MWh|Wh|kHz|Hz|ms|min|°C|°F|psi|bar|kPa|MPa|mL|%)(?![\w%])/g;
const FILE_RE=/(?<![`\w/\\.-])([\w-]+(?:\.[\w-]+)*\.(?:csv|xlsx|xlsm|xls|docx|doc|pdf|txt|json|md|png|jpe?g|pptx|py|js|html|zip|log|sql|ipynb|step|stp|dwg|dxf))(?![\w`])/gi;
const SAY_VERB='(?:said|says|mentioned|noted|reported|confirmed|stated|wrote|told (?:me|us))';
/* After a bare name only verbs that take a whole clause count: "Rambo said the lead time is 9 weeks". "Supplier confirmed the date" stays as written. */
const SAY_CLAUSE='(?:said|says|stated|told (?:me|us))';
const NOT_A_NAME=/^(?:The|This|That|These|Those|It|He|She|They|We|I|You|Someone|Everyone|Nobody|Line|Step|Station|Team|Next|Result|Evidence|Today|Yesterday|Tomorrow|Note|Update)$/;
const BAN=['delve','tapestry','testament','pivotal','crucial','vibrant','intricate','meticulous','seamless','seamlessly','holistic','synergy','game-changer','game changer','cutting-edge','groundbreaking','best-in-class','world-class','unlock','empower','elevate','showcase','underscore','underscores','foster','embark','navigate the','in the realm of','ever-evolving','landscape of',
  'great question','i hope this helps','hope this helps','happy to help','certainly','absolutely','of course','feel free','let me know','as an ai','i apologize','apologies','sorry','thank you for','kindly','amazing','awesome','fantastic','great news','exciting','excited','super','basically','literally','just wanted','robust'];
const BAN_OK=/robust (?:standard errors?|regression|estimator)/i;
const VAGUE=['soon','asap','shortly','various','several','a lot','lots of','some','a few','many','at some point','in a bit','a while','etc','probably','maybe','perhaps','i think','i guess','i believe','kind of','sort of','in like','like maybe','roughly','more or less'];
const PLAIN={leverage:'use',leveraged:'used',leveraging:'using',utilize:'use',utilized:'used',utilizing:'using',utilise:'use',commence:'start',commenced:'started',facilitate:'help',endeavor:'try',ascertain:'find out','in order to':'to','prior to':'before','subsequent to':'after','at this point in time':'now'};
const SLANG=['gonna','wanna','kinda','sorta','gotta','lol','btw','tbh','imo','yeah','yep','nope','okay so','ok so','stuff','things like that','blah'];

const wrapCode=(s,fn)=>s.split(/(`[^`\n]*`)/).map((p,i)=>i%2?p:fn(p)).join('');
const wordsOf=s=>(String(s).replace(/`[^`]*`/g,' x ').replace(/\[S\d+\]/g,' ').match(/[A-Za-z0-9][\w'%./·-]*/g)||[]);
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const hasWord=(s,w)=>new RegExp('(?<![\\w-])'+reEsc(w).replace(/ /g,'\\s+')+'(?![\\w-])','i').test(s);
function isoOf(y,m,d){y=+y;m=+m;d=+d;if(y<100)y+=2000;const dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d?y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'):'';}
/* A numeric date: "2026-11-05" or "11/25/2026" is clear. "11/05" or "11/05/2026" could be November or May, so it is never guessed. */
function readDate(s){
  s=String(s||'').trim();let m;
  if((m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)))return{iso:isoOf(m[1],m[2],m[3])};
  if((m=/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/.exec(s))){
    const a=+m[1],b=+m[2],y=m[3]||'';
    if(!y){const yr=new Date().getFullYear(),r1=isoOf(yr,a,b),r2=isoOf(yr,b,a);return{iso:'',gap:'The date '+s+' has no year'+(r1&&r2&&r1!==r2?' and could be '+r1+' or '+r2:'')+'.'};}
    if(a>12)return{iso:isoOf(y,b,a)};if(b>12)return{iso:isoOf(y,a,b)};
    if(a===b)return{iso:isoOf(y,a,b)};
    return{iso:'',gap:'The date '+s+' could be '+isoOf(y,a,b)+' or '+isoOf(y,b,a)+'.'};
  }
  const t=dueOf(s);return{iso:t||''};
}

/* ---------- mechanical fixes: they change how a note looks, never what it says ---------- */
function fixNote(text,opt){
  opt=opt||{};const fixes=[],say=f=>{if(!fixes.includes(f))fixes.push(f);};
  let t=String(text||'').replace(/\r\n?/g,'\n');
  const step=(re,rep,label)=>{const n=t.replace(re,rep);if(n!==t){t=n;say(label);}};
  step(/[‘’‚‛′]/g,"'",'straightened curly quotes');step(/[“”„‟″]/g,'"','straightened curly quotes');
  step(/^\s*(?:[*•·▪◦‣+]|[–—])\s+/gm,'- ','turned list marks into "- "');
  step(/^\s*(\d{1,2})[)]\s+/gm,'$1. ','turned "1)" into "1."');
  step(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g,(m,a,b)=>a||b,'removed bold');
  step(/^#{1,6}\s+/gm,'','removed headings');
  step(/(?<![\w*])\*([^*\n]+)\*(?![\w*])/g,'$1','removed italics');
  step(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️‍⃣]/gu,'','removed emoji');
  /* labels: "RESULT -", "result:" and "Findings:" become "Result: " */
  t=t.split('\n').map(line=>{
    const m=/^(\s*-?\s*)([A-Za-z][A-Za-z /-]{1,28}?)\s*(?::|\s[-–—]\s|\s[-–—]$)\s*(.*)$/.exec(line);
    if(!m)return line;const lab=labelKey(m[2]);if(!lab)return line;
    const out=lab+': '+m[3].trim();if(out.trimEnd()!==line.trimEnd())say('wrote labels as "Label: value"');return out.trimEnd();
  }).join('\n');
  t=wrapCode(t,p=>{
    let q=p;
    q=q.replace(/(\d)\s*[–—]\s*(\d)/g,(m,a,b)=>{say('wrote ranges with "to"');return a+' to '+b;});
    q=q.replace(/\s*[—–]\s*/g,()=>{say('replaced dashes with commas');return', ';});
    q=q.replace(/([.?])?!+(?=\s|$|\))/g,(m,p1)=>{say('removed exclamation marks');return p1||'.';});
    q=q.replace(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g,
      (m,mo,d,y)=>{const iso=isoOf(y,MONTHS.indexOf(mo.slice(0,3).toLowerCase())+1,d);if(!iso)return m;say('wrote dates as YYYY-MM-DD');return iso;});
    q=q.replace(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?,?\s+(\d{4})\b/g,
      (m,d,mo,y)=>{const iso=isoOf(y,MONTHS.indexOf(mo.slice(0,3).toLowerCase())+1,d);if(!iso)return m;say('wrote dates as YYYY-MM-DD');return iso;});
    q=q.replace(/\b(\d{4})\/(\d{1,2})\/(\d{1,2})\b/g,(m,y,mo,d)=>{const iso=isoOf(y,mo,d);if(!iso)return m;say('wrote dates as YYYY-MM-DD');return iso;});
    q=q.replace(/(?<![\d/.])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/])/g,(m)=>{const r=readDate(m);if(!r.iso)return m;say('wrote dates as YYYY-MM-DD');return r.iso;});
    q=q.replace(UNIT_RE,(m,n,u)=>{const want=u==='%'&&opt.units==='us'?n+'%':n+' '+u;if(want!==m)say(u==='%'?(opt.units==='us'?'wrote percent as "61%"':'put a space before "%"'):'put a space between numbers and units');return want;});
    q=q.replace(/(?<![`\w])([A-Za-z]:\\[^\s`,;)]+)/g,(m,a)=>{say('put file names and paths in backticks');return '`'+a+'`';});
    q=q.replace(FILE_RE,(m,a)=>{say('put file names and paths in backticks');return '`'+a+'`';});
    return q;
  });
  t=t.replace(/[ \t]{2,}/g,' ').replace(/ +([,.;:?])/g,'$1').replace(/\n{3,}/g,'\n\n').trim();
  return{text:t,fixes};
}
/* "Rambo 11/05: said the lead time is 9 weeks" becomes "The lead time is 9 weeks [S1]." with the name and date kept in S1.
   A date that could mean two days is left empty in the record and named in the answer, never guessed. */
function convertSaid(text,nextId){
  const srcs=[],gaps=[];
  const D='(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?)',N="([A-Z][\\w.'-]*(?:\\s[A-Z][\\w.'-]*)?)";
  const pats=[new RegExp('^'+N+'\\s*\\(?'+D+'\\)?\\s*[:,-]\\s*(?:'+SAY_VERB+'\\s*,?\\s*(?:that\\s+)?)?(.+)$'),
    new RegExp('^'+N+'\\s+'+SAY_CLAUSE+'\\s*,?\\s*(?:(?:on|at)\\s+'+D+'\\s*,?\\s*)?(?:that\\s+)?(.+)$'),
    new RegExp('^(?:According to|Per)\\s+'+N+'\\s*(?:\\(?(?:on\\s+)?'+D+'\\)?)?\\s*,\\s*(.+)$')];
  const out=text.split('\n').map(line=>{
    const m0=/^((?:[A-Z][a-z ]+:\s)?(?:-\s|\d+\.\s)?)(.*)$/.exec(line),pre=m0[1],body=m0[2];
    if(/^Link:/.test(pre))return line;
    for(const re of pats){
      const m=re.exec(body);if(!m)continue;
      const name=m[1],date=m[2]||'',rest=(m[3]||'').trim();
      if(!rest||NOT_A_NAME.test(name.split(' ')[0])||labelKey(name))continue;
      const id=nextId(),r=date?readDate(date):{iso:''};
      if(r.gap)gaps.push(id+': '+r.gap+' Send the date as YYYY-MM-DD.');
      /* only the first sentence is what the person said; anything after it is the helper's own text */
      const cut=rest.search(/(?<=[.?])\s+(?=[A-Z`])/),first=cut>0?rest.slice(0,cut):rest,after=cut>0?rest.slice(cut).trim():'';
      const fact=first.charAt(0).toUpperCase()+first.slice(1);
      srcs.push({id,kind:'person',who:name,when:r.iso||'',where:'',what:fact.replace(/[.\s]+$/,'').split(/\s+/).slice(0,25).join(' '),cls:'reported',auto:true});
      const end=/[.?]$/.test(fact)?fact.slice(-1):'.';
      return pre+fact.replace(/[.?]$/,'')+' ['+id+']'+end+(after?' '+after:'');
    }
    return line;
  });
  return{text:out.join('\n'),srcs,gaps};
}
/* ---------- reading a note ---------- */
function parseNote(text,hint){
  const items=[],lead=[];let cur=null;
  for(const line of String(text||'').split('\n')){
    const m=/^([A-Za-z][A-Za-z ]{1,28}):\s?(.*)$/.exec(line),lab=m?labelKey(m[1]):'';
    if(lab&&m[1].trim()===lab){cur={label:lab,lines:m[2].trim()?[m[2].trim()]:[]};items.push(cur);continue;}
    if(!line.trim())continue;
    if(cur)cur.lines.push(line.trim());else lead.push(line.trim());
  }
  let shape=hint&&SHAPES[hint]?hint:'';
  if(!shape&&items.length){
    const first=items.find(x=>SHAPE_OF_FIRST[x.label]);const labs=new Set(items.map(x=>x.label));
    let best='',score=0;for(const [k,s] of Object.entries(SHAPES)){const n=s.labels.filter(l=>labs.has(l)).length;if(n>score||(n===score&&first&&SHAPE_OF_FIRST[first.label]===k)){best=k;score=n;}}
    shape=score?best:'';
  }
  return{shape,items,lead};
}
/* A note sent as fields, {"shape":"update","result":"...","evidence":"..."}, is written as labeled lines. */
function noteFromObj(o){
  if(!o||typeof o!=='object'||Array.isArray(o))return '';
  const f=o.fields&&typeof o.fields==='object'?o.fields:o,lines=[];
  const hint=typeof o.shape==='string'?WORDS({brief:['brief','readback','read back'],update:['update','progress','report'],blocked:['blocked','blocker','stuck','sbar'],question:['question','decision','ask'],finish:['finish','done','close','closure','complete']})[nk(o.shape)]||'':'';
  const order=hint?SHAPES[hint].labels:[...new Set(Object.values(SHAPES).flatMap(s=>s.labels))];
  for(const lab of [...order,'Link']){
    const k=Object.keys(f).find(x=>labelKey(x)===lab);if(!k)continue;
    const v=f[k];if(Array.isArray(v)){const l=v.map(x=>textOf(x,400).trim()).filter(Boolean);if(l.length)lines.push(lab+':',...l.map(x=>'- '+x));}
    else{const s=textOf(v,1200).trim();if(s)lines.push(lab+': '+s);}
  }
  return lines.length?{text:lines.join('\n'),shape:hint}:'';
}
/* ---------- the checks ---------- */
function lintNote(text,shape,known,opt){
  opt=opt||{};const flags=[],flag=(id,msg)=>{if(!flags.some(f=>f.id===id&&f.msg===msg))flags.push({id,msg:id+': '+msg});};
  const p=parseNote(text,shape),S=SHAPES[p.shape],plain=wrapCode(text,s=>s).replace(/`[^`]*`/g,'`x`');
  if(!S)flag('F1','The note has no labels. Use a shape, for example "Result: ..." then "Evidence: ..." then "Next: ...".');
  else{
    const labs=p.items.map(x=>x.label).filter(l=>l!=='Link');
    for(const n of S.need)if(!p.items.some(x=>x.label===n&&x.lines.length))flag('F1','The '+S.name+' has no "'+n+'".');
    const idx=labs.map(l=>S.labels.indexOf(l));
    if(idx.some(i=>i<0))flag('F1','"'+labs.find((l,j)=>idx[j]<0)+'" is not a label of a '+S.name+'. Its labels are '+S.labels.join(', ')+'.');
    else if(idx.some((v,i)=>i&&v<idx[i-1]))flag('F1','Put the labels in this order: '+S.labels.join(', ')+'.');
    if(p.lead.length)flag('W1','Start with the label "'+S.labels[0]+'". The first line is the bottom line.');
    else if(labs.length&&labs[0]!==S.labels[0])flag('W1','Start with "'+S.labels[0]+'". It is the bottom line.');
  }
  const segs=S?p.items.map(x=>({label:x.label,lines:x.lines})):[{label:'',lines:p.lead}];
  for(const sg of segs)for(const ln of sg.lines){
    const body=ln.replace(/^(?:-\s|\d+\.\s)/,'');
    for(const sen of body.split(/(?<=[.?])\s+(?=[A-Z0-9`"(])/)){const n=wordsOf(sen).length;if(n>25){flag('W2','A sentence'+(sg.label?' in '+sg.label:'')+' has '+n+' words. The limit is 25.');break;}}
  }
  const low=plain.toLowerCase();
  const vg=VAGUE.filter(w=>hasWord(low,w)&&!(w==='some'&&/\bsome\s+of\s+the\s+\d/.test(low)));if(vg.length)flag('W5','Vague words: '+vg.slice(0,4).join(', ')+'. Give the number, the date or the name.');
  const pw=Object.keys(PLAIN).filter(w=>hasWord(low,w));if(pw.length)flag('W6','Plain words: '+pw.slice(0,3).map(w=>'"'+PLAIN[w]+'" for "'+w+'"').join(', ')+'.');
  const bn=BAN.filter(w=>hasWord(low,w)&&!(w==='robust'&&BAN_OK.test(low)));if(bn.length)flag('W7','Leave out: '+bn.slice(0,4).join(', ')+'.');
  const ct=(plain.match(/\b\w+(?:n't|'re|'ve|'ll|'d|'m)\b|\b(?:it|that|there|here|what|who|let)'s\b/gi)||[]);const sl=SLANG.filter(w=>hasWord(low,w));
  if(ct.length||sl.length)flag('W8','Engineering register: '+[...new Set([...ct,...sl])].slice(0,4).join(', ')+'.');
  const nw=wordsOf(text).length;if(nw>120)flag('W10','The note has '+nw+' words. The limit is 120. Put the detail in a file in the card folder and name it.');
  if(/\|[^|\n]+\|[^|\n]+\|/.test(plain))flag('F6','No tables in a note. Use one line per item.');
  for(const ln of plain.split('\n'))if(/https?:\/\//.test(ln)&&!/^Link:/.test(ln)){flag('F6','Put a link on its own "Link:" line.');break;}
  for(const d of (plain.match(/(?<![\d/.])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?![\d/])/g)||[])){const r=readDate(d);if(r.gap){flag('F4',r.gap+' Write it as YYYY-MM-DD.');break;}}
  if(S)for(const x of p.items)if(['Result','Evidence','Facts','Outcome','Cause'].includes(x.label))for(const ln of x.lines){
    const bare=ln.replace(/`[^`]*`/g,'').replace(/\[S\d+\]/g,'');
    if(/\d/.test(bare)&&!/\[S\d+\]/.test(ln)&&!/not verified/i.test(ln)){flag('C1',x.label+' has a number with no source marker. Add [S1] and a record in "sources".');break;}
  }
  const unq=plain.replace(/"[^"]*"/g,'');
  if(/\b(?:said|says|told (?:me|us)|mentioned)\b|\baccording to\b/i.test(unq)||/(?:^|[\s(])[Pp]er [A-Z][a-z]+/.test(unq))flag('C2','Start with the fact, then the marker. Do not write "X said" or "according to X".');
  const marks=[...new Set((text.match(/\[S\d+\]/g)||[]).map(m=>m.slice(1,-1)))],k=known||new Map();
  const miss=marks.filter(m=>!k.has(m));if(miss.length)flag('C3',miss.join(', ')+(miss.length===1?' has':' have')+' no source record. Send it in "sources" with kind, when and where.');
  if(p.shape==='finish'){const ev=p.items.filter(x=>x.label==='Evidence').flatMap(x=>x.lines).join(' '),em=[...new Set((ev.match(/\[S\d+\]/g)||[]).map(m=>m.slice(1,-1)))];
    if(!em.some(m=>k.has(m)&&['measured','confirmed'].includes(k.get(m).cls)))flag('C4','The evidence for this Finish is not Measured or Confirmed. Cite data you pulled or a document of record.');}
  return flags;
}
/* ---------- sources ---------- */
function cleanSources(v,say){
  const arr=Array.isArray(v)?v:v&&typeof v==='object'?[v]:[];const out=[];
  for(const raw of arr.slice(0,30)){
    if(!raw||typeof raw!=='object')continue;
    const g=k=>{const key=Object.keys(raw).find(x=>nk(x)===k);return key==null?'':raw[key];};
    const pick=(...ks)=>{for(const k of ks){const s=g(k);if(s!==''&&s!=null)return s;}return'';};
    let id=String(pick('id','marker','ref','key')||'').trim().replace(/^\[|\]$/g,'');const mm=/^s?(\d{1,3})$/i.exec(id);id=mm?'S'+(+mm[1]):'';
    const txt=(x,m)=>{const s=textOf(x,m).trim();return s&&!isPlaceholder(s)&&!(/^[A-Z0-9]{2,}(?:[ ,.'/-]+[A-Z0-9]{2,})+$/.test(s)&&/[A-Z]{3,}/.test(s))&&!/^(?:KIND|CLASS|WHO|WHERE|WHAT|WHEN|CLS|YYYY-MM-DD)$/.test(s)?s:'';};
    const who=txt(pick('who','person','name','author','from','by'),80),where=txt(pick('where','channel','location','place','path','file','doc','document','link','url'),160);
    let what=txt(pick('what','summary','says','claim','content','note','text'),400),quote=txt(pick('quote','exact','verbatim','wording'),300);
    const kraw=txt(pick('kind','type','source','medium'),40),kind=SRC_KIND_OF[nk(kraw)]||(SRC_KINDS.includes(kraw.toLowerCase())?kraw.toLowerCase():'');
    const wraw=txt(pick('when','date','on','at','time'),40);let when='';
    if(wraw){const r=readDate(wraw.slice(0,10).replace(/T.*/,''));when=r.iso;if(!when&&say)say((id||'A source')+': '+(r.gap||'"'+wraw+'" is not a date I can read.')+' Send the date as YYYY-MM-DD.');}
    const craw=txt(pick('cls','class','grade','confidence','evidence','status','reliability'),40);
    let cls=SRC_CLS_OF[nk(craw)]||'';
    if(!cls)cls=['data','query','system'].includes(kind)?'measured':kind==='document'?'confirmed':'reported';
    if(!who&&!where&&!what){if(say&&(id||kraw))say((id||'A source')+' has no who, where or what, so it was left out.');continue;}
    if(!kind&&say)say((id||'A source')+': kind should be one of '+SRC_KINDS.join(', ')+'.');
    const wc=what.split(/\s+/).filter(Boolean);if(wc.length>25){if(say)say((id||'A source')+': the summary has '+wc.length+' words. The limit is 25.');what=wc.slice(0,25).join(' ');}
    const qc=quote.split(/\s+/).filter(Boolean);if(qc.length>25){if(say)say((id||'A source')+': the quote has '+qc.length+' words. Quote only the exact wording that matters, 25 words at most.');quote=qc.slice(0,25).join(' ');}
    out.push({id,kind:kind||'person',who,when,where,what,quote,cls});
  }
  return out;
}
function normSources(a){
  if(!Array.isArray(a))return[];
  const s=(v,m)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').slice(0,m).trim():'';
  const seen=new Set();
  return a.slice(0,60).map(x=>x&&typeof x==='object'&&/^S\d{1,3}$/.test(x.id)?{id:x.id,kind:SRC_KINDS.includes(x.kind)?x.kind:'person',who:s(x.who,80),when:/^\d{4}-\d{2}-\d{2}$/.test(x.when)?x.when:'',
    where:s(x.where,160),what:s(x.what,400),quote:s(x.quote,300),cls:SRC_CLS.includes(x.cls)?x.cls:'reported',by:s(x.by,40),at:s(x.at,40)}:null)
    .filter(x=>x&&!seen.has(x.id)&&seen.add(x.id));
}
function unionSources(a,b){const m=new Map();for(const x of [...(a||[]),...(b||[])])if(!m.has(x.id)||(x.at||'')>(m.get(x.id).at||''))m.set(x.id,x);return normSources([...m.values()].sort((x,y)=>+x.id.slice(1)-+y.id.slice(1)));}
const srcSame=(a,b)=>a.kind===b.kind&&a.who.toLowerCase()===b.who.toLowerCase()&&a.when===b.when&&a.where.toLowerCase()===b.where.toLowerCase();
/* One helper note on its way in: fixed, its "said" lines turned into sources, its markers matched to records, then checked.
   Returns the note as it will be stored and the sources it brings. */
function takeNote(cur,raw,by,sent,opt){
  opt=opt||{};
  const have=(cur&&cur.sources)||[],pending=opt.pending||[];
  let n=have.concat(pending).reduce((m,x)=>Math.max(m,+x.id.slice(1)),0);const nextId=()=>'S'+(++n);
  const f=fixNote(raw,{units:opt.units});
  /* sources sent with the note: reuse a matching record, renumber a clash */
  const map={},recs=[],known=new Map(have.concat(pending).map(x=>[x.id,x]));
  for(const r of sent||[]){
    const same=[...known.values()].find(x=>srcSame(x,r));
    if(same){if(r.id&&r.id!==same.id)map[r.id]=same.id;continue;}
    let id=r.id;if(!id||known.has(id)){const nid=nextId();if(id)map[id]=nid;id=nid;}else n=Math.max(n,+id.slice(1));
    const rec={...r,id,by,at:opt.now||new Date().toISOString()};known.set(id,rec);recs.push(rec);
  }
  let text=Object.keys(map).length?f.text.replace(/\[(S\d+)\]/g,(m,id)=>'['+(map[id]||id)+']'):f.text;
  const cv=convertSaid(text,nextId);text=cv.text;
  for(const s of cv.srcs){const rec={...s,by,at:opt.now||new Date().toISOString()};delete rec.auto;known.set(s.id,rec);recs.push(rec);}
  const p=parseNote(text,opt.shape);
  /* template lines a helper did not fill in are dropped, never stored */
  let drop=0;
  if(p.items.length){
    const keep=text.split('\n').filter(l=>{const v=l.replace(/^[A-Za-z ]+:\s?/,'').replace(/^(?:-\s|\d+\.\s)/,'').replace(/\s*\[S\d+\]\s*/g,' ').trim();
      if(v&&(isPlaceholder(v)||/^[A-Z][A-Z0-9 ,.'/()-]{5,}$/.test(v)&&/[A-Z]{3,}\s+[A-Z]{2,}/.test(v))){drop++;return false;}return true;});
    if(drop)text=keep.join('\n');
  }
  const p2=parseNote(text,opt.shape);
  const empty=!p2.lead.length&&!p2.items.some(x=>x.lines.length);
  const used=new Set((text.match(/\[S\d+\]/g)||[]).map(m=>m.slice(1,-1)));
  const srcs=recs.filter(r=>used.has(r.id)),unused=recs.filter(r=>!used.has(r.id)&&!cv.srcs.some(s=>s.id===r.id));
  const flags=empty?[]:lintNote(text,p2.shape,known,{});
  return{text,shape:p2.shape,flags,srcs,unused,fixes:f.fixes.concat(cv.srcs.length?['turned "Name date: said" into the fact and a source record']:[]),gaps:cv.gaps,empty,dropped:drop};
}
/* ---------- drawing a note ---------- */
function richText(str,card){
  const frag=document.createDocumentFragment(),src=new Map(((card&&card.sources)||[]).map(x=>[x.id,x]));
  for(const part of String(str).split(/(`[^`\n]*`|\[S\d+\])/)){
    if(!part)continue;
    if(/^`[^`]*`$/.test(part)){frag.append(h('code',{class:'nt-code',text:part.slice(1,-1)}));continue;}
    const m=/^\[(S\d+)\]$/.exec(part);
    if(m){const s=src.get(m[1]);
      frag.append(h('button',{class:'src-chip '+(s?s.cls:'missing'),type:'button',text:m[1],title:s?CLS_NAME[s.cls]+': '+srcLine(s):'No source record for '+m[1],
        'aria-label':'Source '+m[1]+(s?', '+CLS_NAME[s.cls]:', missing'),onclick:e=>{e.stopPropagation();showSource(m[1]);}}));continue;}
    frag.append(document.createTextNode(part));
  }
  return frag;
}
function srcLine(s){return[s.kind==='person'?'':s.kind.charAt(0).toUpperCase()+s.kind.slice(1),s.who,s.when,s.where?s.where:''].filter(Boolean).join(', ')+(s.what?'. '+s.what:'')+(s.quote?' "'+s.quote+'"':'');}
function showSource(id){const row=document.getElementById('src-'+id);if(!row)return;row.scrollIntoView({block:'nearest',behavior:RM?'auto':'smooth'});row.classList.remove('hit');void row.offsetWidth;row.classList.add('hit');}
function noteValue(lines,card){
  if(lines.length<=1)return h('div',{class:'nt-v'},richText((lines[0]||'').replace(/^(?:-\s|\d+\.\s)/,''),card));
  const ordered=lines.every(l=>/^\d+\.\s/.test(l)),list=h(ordered?'ol':'ul',{class:'nt-list'});
  for(const l of lines)list.append(h('li',null,richText(l.replace(/^(?:-\s|\d+\.\s)/,''),card)));
  return h('div',{class:'nt-v'},list);
}
function noteBody(x,card){
  const p=parseNote(x.text,x.shape),box=h('div',{class:'nt-b'});
  if(SHAPES[p.shape]&&p.items.length){
    if(p.lead.length)box.append(h('div',{class:'ai-t'},richText(p.lead.join('\n'),card)));
    const g=h('div',{class:'nt-grid'});
    for(const it of p.items){g.append(h('div',{class:'nt-l',text:it.label}),noteValue(it.lines,card));}
    box.append(g);
  }else box.append(h('div',{class:'ai-t'},richText(x.text,card)));
  if(x.flags&&x.flags.length)box.append(h('div',{class:'nt-flag',title:x.flags.map(id=>id+': '+(RULE_TEXT[id]||'')).join('\n')},'Breaks '+x.flags.join(', ')));
  return box;
}
function shapeChip(shape){return SHAPES[shape]?h('span',{class:'shp '+shape,text:SHAPES[shape].name}):null;}
/* The tile shows the bottom line only: the first label's value, without markers. */
function peekText(x){
  const p=parseNote(x.text,x.shape);
  if(SHAPES[p.shape]&&p.items.length){const it=p.items.find(i=>i.lines.length);if(it)return x.by+' · '+SHAPES[p.shape].name+': '+it.lines[0].replace(/^(?:-\s|\d+\.\s)/,'').replace(/\s*\[S\d+\]/g,'').replace(/`/g,'');}
  return x.by+': '+x.text;
}
/* Share of a helper's notes in the last 7 days that broke no rule. */
function passRates(){
  const since=new Date(Date.now()-7*864e5).toISOString(),m=new Map();
  for(const c of S.cards.values())for(const x of c.agent){if(x.t<since||!('flags' in x))continue;const r=m.get(x.by)||{n:0,ok:0};r.n++;if(!x.flags.length)r.ok++;m.set(x.by,r);}
  return m;
}
/* The work code as text, for AGENTS.md, Settings and the board's own prompts. */
function codeGuide(){
  const L=[];
  L.push('## How to write on this board','','Every note you send is one shape. Labels go on their own lines, in this order. The board draws every note the same way and checks it against the rules below. Your result file names each rule you broke, for example "W2" or "C1".','');
  L.push('| Shape | Labels in order | Must have | Template |','| --- | --- | --- | --- |');
  for(const [k,s] of Object.entries(SHAPES))L.push('| '+s.name+' | '+s.labels.join(', ')+' | '+s.need.join(', ')+' | '+(k==='update'?'note':k)+' |');
  L.push('','The loop: send a brief before you start, then updates, a blocked note at the first blocker, a question when the person must decide, and a finish with evidence for every "Done when" check.','');
  for(const [p,t] of [['W','Writing'],['F','Formatting'],['P','Conduct'],['C','Citations']]){L.push('### '+t,'');CODE[p].forEach((r,i)=>L.push('- '+p+(i+1)+'. '+r));L.push('');}
  L.push('### Sources','','Each marker such as [S1] in a note needs a record in "sources" in the same file:','');
  L.push('```json','{"id":"S1","kind":"email","who":"Supplier sales contact","when":"2026-11-05","where":"Email to purchasing","what":"Quote for the seal kit, 9 weeks from PO","cls":"reported"}','```','');
  L.push('- kind: '+SRC_KINDS.join(', ')+'.','- cls: measured (data you pulled or tested), confirmed (a document of record or two sources), reported (one person or one message), assumed (your own inference).','- what: 25 words or fewer. quote: only when the exact wording matters, 25 words or fewer.','- Records keep pointers and short summaries. Never paste whole emails or chats.','');
  L.push('### Before and after','','Before: "Rambo 11/05: said the supplier can ship in like 9 weeks probably!!"','','After:','','```','Result: Quoted lead time is 9 weeks from PO date [S1].','Next: Plan the seal order on 9 weeks. Check again on 2026-12-15.','```','');
  return L.join('\n');
}
const WRITE_SYS=' Write professional technical English: the main point first, short sentences, digits with units, dates as YYYY-MM-DD. No hype, praise, filler, emoji or exclamation marks.';
