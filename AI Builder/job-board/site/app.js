/* Job Board: a Hebrew front end for a Google Sheet that job-search agents fill.
   It reads the Sheet two ways: inside Claude through the Google Sheets connector,
   or on its own site with the owner's Google sign-in. Values from the Sheet are
   always escaped before they reach the page. */
{
const CFG=window.JOB_BOARD||{};
const SID=String(CFG.sheetId||'').trim();
const SHEET={board:'Board',iv:'Interviews',tcv:'Tailored CVs',contacts:'Contacts',gaps:'Gaps',study:'Study plan',material:'Study material',golden:'Golden set',aside:'Set aside',profile:'Search profile',stages:'Stages'};
const LAST={board:'AZ1000',iv:'AZ300',tcv:'AZ500',contacts:'AZ1000',gaps:'AZ200',study:'AZ400',material:'AZ400',golden:'AZ200',aside:'AZ1000',profile:'C60',stages:'F60'};
const KEYS=Object.keys(SHEET),OPTIONAL=new Set(['material','stages']);
const VIEWS=[['board','לוח המשרות','board'],['interviews','ראיונות ומבחנים','iv'],['set-aside','הונחו בצד','aside'],['skill-gaps','פערי מיומנויות','gaps'],['study-plan','תוכנית לימוד','study'],['golden-set','סט הזהב','golden'],['stages','שלבי התהליך','stages']];
const OLD={gaps:'skill-gaps',contacts:'board',inbox:'board',activity:'board','tailored-cvs':'board'};
const DEF_STAGES=[['Not sent','לא נשלח',''],['Sent','נשלח',''],['Phone interview','ראיון טלפוני','interview'],['HR interview','ראיון HR','interview'],['Test after HR','מבחן','test'],['Professional interview','ראיון מקצועי','interview'],['Test','מבחן מקצועי','test'],['Professional interview 2','ראיון מקצועי 2','interview']];
const KEEP_STAGES=['not sent','sent'];
const KIND_HE={interview:'ראיון',test:'מבחן'};
const VERDICT=[[/^ready|^מוכן/i,'מוכן לשליחה','ok'],[/no change|אין צורך/i,'אין צורך בשינוי','ok'],[/needs your|צריך את/i,'צריך את התשובה שלך','hot'],[/don.?t send|לא לשלוח/i,'לא לשלוח','hot'],[/not tailored|לא הותאם/i,'לא הותאם',''],[/cv to build|ממתין לבנייה/i,'ממתין לבנייה','']];
const PARTIAL=/^\s*partial fit/i,MISSING=/^\s*עוד חסר\s*[:：\-–]?\s*/;
const RM_WHY={inactive:['Remove: inactive','משרה לא פעילה'],nofit:['Remove: not a fit','משרה לא מתאימה']};
function rmLabel(v){if(/^remove:\s*inactive/i.test(v))return 'משרה לא פעילה';if(/^remove:\s*not a fit/i.test(v))return 'משרה לא מתאימה';if(/^partial fit/i.test(v)){const t=String(v).replace(/^partial fit\s*:?\s*/i,'');return 'מתאימה חלקית'+(t?': '+t:'')}return 'הוסרה'}
const NOCHANGE=/no change|אין צורך/i,DONTSEND=/don.?t send|לא לשלוח/i,CLOSED=/closed|סגור/i,READY=/^ready|^מוכן|no change|אין צורך/i;
const TAGS=['מתאים לי','גבולי','לא מתאים','מעניין אותי','רחוק מדי','בכיר מדי','חסר לי כלי'];
const FIT_TAGS=['מתאים לי','גבולי','לא מתאים'];
const KEY='jobboard.v1';
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const D={},R={},T={},BUSY={};
let S={tab:'board',job:0,q:'',fam:'',area:'',lvl:'',st:'',cv:'',sort:'pri',studyAll:false,showRm:false,showRmAside:false,drafts:{}};
let E={},src=null,err=null,stale=false,held=false,toastT=0;

/* ---------- small helpers ---------- */
const pad=n=>String(n).padStart(2,'0');
const todayStr=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const isDate=s=>/^\d{4}-\d{2}-\d{2}/.test(s||'');
const toDate=s=>{const [y,m,d]=s.slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
const FD=new Intl.DateTimeFormat('he-IL',{day:'numeric',month:'short'}),FDY=new Intl.DateTimeFormat('he-IL',{day:'numeric',month:'short',year:'numeric'}),FW=new Intl.DateTimeFormat('he-IL',{weekday:'long'}),FT=new Intl.DateTimeFormat('he-IL',{hour:'2-digit',minute:'2-digit'});
function fmt(s){if(!isDate(s))return s||'';const d=toDate(s);return (d.getFullYear()===new Date().getFullYear()?FD:FDY).format(d)}
function fmtDay(s){if(!isDate(s))return s||'';return FW.format(toDate(s))+', '+fmt(s)}
function when(ms){const t=new Date(ms),n=new Date();return t.toDateString()===n.toDateString()?FT.format(t):FD.format(t)+', '+FT.format(t)}
const num=s=>{const m=String(s??'').match(/-?\d+(\.\d+)?/);return m?parseFloat(m[0]):null};
const https=s=>/^https:\/\/[^\s"'<>]+$/i.test(String(s||'').trim());
const norm=s=>String(s??'').trim().toLowerCase();
const clamp=n=>Math.max(0,Math.min(100,n));
const ofHe=s=>String(s||'').replace(/\bof\b/g,'מתוך');
function letter(i){let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s}
const qt=t=>/^[A-Za-z0-9_]+$/.test(t)?t:`'${t.replace(/'/g,"''")}'`;
const rangeOf=k=>`${qt(SHEET[k])}!A1:${LAST[k]}`;
const tone=p=>p==null?'':p<=33?'t-red':p<=66?'t-amber':'t-green';
const stageTone=i=>{const n=stageList().length-1,f=n>0?i/n:0;return f<=1/3+1e-9?'t-red':f<=2/3+1e-9?'t-amber':'t-green'};
const host=u=>{try{return new URL(u).hostname.toLowerCase()}catch(e){return ''}};
const pathOf=u=>{try{return new URL(String(u).trim()).pathname}catch(e){return ''}};
const isLinkedIn=u=>https(u)&&/(^|\.)linkedin\.com$/.test(host(u));
const isYouTube=u=>https(u)&&/(^|\.)(youtube\.com|youtu\.be)$/.test(host(u));
const aBtn=(u,label,cls='go')=>https(u)?`<a class="btn ${cls}" href="${esc(String(u).trim())}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';
const line=(k,v)=>v?`<p class="line"><span>${esc(k)}</span><bdi>${esc(v)}</bdi></p>`:'';
const dlist=items=>{const d=items.filter(([,v])=>v);return d.length?`<details><summary>פרטים נוספים</summary><dl>${d.map(([k,v])=>`<dt>${esc(k)}</dt><dd dir="auto">${esc(v)}</dd>`).join('')}</dl></details>`:''};
const meter=(label,p)=>`<div class="meter ${tone(p)}"><span class="lbl">${esc(label)}</span><div class="bar"><i style="width:${p==null?0:clamp(p)}%"></i></div><b>${p==null?'–':esc(Math.round(p))+'%'}</b></div>`;

function payloadOf(res){
  if(res&&res.payload!==undefined)return res.payload;
  const t=(res?.content||[]).find(b=>b&&b.type==='text');
  if(t){try{return JSON.parse(t.text)}catch(e){return t.text}}
  return null;
}
function valuesOf(p){
  if(typeof p==='string'){try{p=JSON.parse(p)}catch(e){return []}}
  const v=p?.values||p?.content?.values||p?.valueRange?.values||[];
  return Array.isArray(v)?v:[];
}
function rows(v){
  if(!v||!v.length)return [];
  const h=(v[0]||[]).map(x=>String(x??'').trim());
  const out=[];
  v.slice(1).forEach((r,i)=>{
    if(!Array.isArray(r)||!r.some(c=>String(c??'').trim()))return;
    const o={_r:i+2};h.forEach((k,j)=>{if(k&&!(k in o))o[k]=String(r[j]??'').trim()});out.push(o);
  });
  return out;
}
function col(o,...names){
  for(const n of names){const l=n.toLowerCase();for(const k in o){if(k!=='_r'&&k.toLowerCase().startsWith(l))return o[k]}}
  return '';
}
function colIdx(k,name){const h=(R[k]?.[0]||[]).map(norm);return h.findIndex(x=>x.startsWith(norm(name)))}
const has=(k,name)=>colIdx(k,name)>=0;
const flagged=v=>/\S/.test(v||'');

/* ---------- reading the tabs ---------- */
const kindOf=(k,name)=>/^none$/i.test(k||'')?'':/^interview|^ראיון/i.test(k||'')?'interview':/^test|^מבחן/i.test(k||'')?'test':/מבחן/.test(name||'')?'test':/ראיון/.test(name||'')?'interview':'';
let SL=null,SLof;
function stageList(){
  if(SL&&SLof===D.stages)return SL;
  const v=(D.stages||[]).map(o=>({r:o._r,order:num(col(o,'Order')),key:col(o,'Key'),he:col(o,'Name'),kraw:col(o,'Kind')})).filter(x=>x.key);
  const l=v.length?v.sort((a,b)=>(a.order??999)-(b.order??999)||a.r-b.r):DEF_STAGES.map(([key,he,k],i)=>({r:0,order:i+1,key,he,kraw:k}));
  SLof=D.stages;return SL=l.map(x=>({...x,he:x.he||x.key,kind:kindOf(x.kraw,x.he||x.key)}));
}
const sIdx=s=>{const t=norm(s),L=stageList();let i=L.findIndex(x=>norm(x.key)===t);if(i<0)i=L.findIndex(x=>norm(x.he)===t);if(i<0&&/^(applied|cv sent|submitted|referred)$/.test(t))i=Math.min(1,L.length-1);return i};
const stageHe=s=>{const i=sIdx(s);return i>=0?stageList()[i].he:(s||stageList()[0]?.he||'לא נשלח')};
function level(role){
  const r=role.toLowerCase();
  if(/\b(senior|sr|lead|principal|head)\b/.test(r))return 'בכיר';
  if(/\b(intern|internship|student)\b/.test(r))return 'סטודנטים';
  if(/\b(junior|jr|entry|graduate)\b/.test(r))return 'ג׳וניור';
  if(/\bmid\b/.test(r))return 'ביניים';
  return 'לא צוין';
}
const FAM=[['Data Analyst',/data analy|analytics/i],['Business Analyst',/business (data )?analy/i],['BI',/\bbi\b|business intelligence/i],['Data Science / AI',/\bai\b|\bml\b|machine learning|algorithm|data scien|deep learning/i],['Data Engineer',/data engineer/i],['Research / Clinical',/research|clinical|medical/i]];
function fams(role){const f=FAM.filter(([,re])=>re.test(role)).map(([n])=>n);if(f.length)return f;return [/analy/i.test(role)?'אנליסט אחר':'אחר']}
function area(loc){
  const l=(loc||'').trim();
  if(!l||/not stated|not named/i.test(l))return 'לא צוין';
  if(/^remote/i.test(l))return 'מרחוק';
  return l.split(/[,(;]/)[0].trim()||'לא צוין';
}
const jobKey=(c,r)=>norm(c)+'|'+norm(r);
function jobs(){
  return (D.board||[]).map(o=>{
    const role=col(o,'Role'),status=col(o,'Status')||'Not sent',loc=col(o,'Location'),close=col(o,'Close reason');
    const si=Math.max(0,sIdx(status));
    return {r:o._r,pri:num(col(o,'Priority')),company:col(o,'Company'),role,loc,area:area(loc),
      lvl:col(o,'Level')||level(role),fams:fams(role),match:num(col(o,'Match')),
      met:col(o,'Must-haves met'),must:col(o,'Must-haves in','Must-haves'),cv:col(o,'Best CV'),
      letter:col(o,'Best cover'),gap:col(o,'Gap or point','Gap or'),gapjob:col(o,'Gap in the job'),link:col(o,'Job link'),source:col(o,'Source'),
      li:col(o,'LinkedIn job'),coli:col(o,'Company LinkedIn'),id:col(o,'Job ID'),
      found:col(o,'Date found'),checked:col(o,'Last checked'),status,si,known:sIdx(status)>=0,next:col(o,'Next step'),
      follow:col(o,'Follow-up'),close,closed:!!close,rm:col(o,'Remove'),cvreq:col(o,'CV request'),removed:flagged(col(o,'Remove')),gone:flagged(col(o,'Remove'))&&!PARTIAL.test(col(o,'Remove'))};
  });
}
const isDue=j=>isDate(j.follow)&&j.follow.slice(0,10)<=todayStr()&&!j.closed&&!j.removed;
function liJob(j){
  if(isLinkedIn(j.li))return [j.li,'המשרה בלינקדאין'];
  if(isLinkedIn(j.link))return [j.link,'המשרה בלינקדאין'];
  return ['https://www.linkedin.com/jobs/search/?keywords='+encodeURIComponent([j.role,j.company].filter(Boolean).join(' ')),'חיפוש המשרה בלינקדאין'];
}
function liCo(company,u){
  if(isLinkedIn(u))return [u,'החברה בלינקדאין'];
  const c=String(company||'').replace(/\(.*?\)/g,'').split(/,| for /i)[0].trim();
  return c?['https://www.linkedin.com/search/results/companies/?keywords='+encodeURIComponent(c),'חיפוש החברה בלינקדאין']:['',''];
}
function contacts(){
  return (D.contacts||[]).map(o=>({r:o._r,id:col(o,'Job ID'),company:col(o,'Company'),name:col(o,'Name'),role:col(o,'Their role'),
    about:col(o,'About them'),how:col(o,'How you know'),profile:col(o,'Profile link'),
    sent:col(o,'Sent by you'),before:col(o,'Contacted before'),type:col(o,'Kind','Contact type'),link:col(o,'Job link'),apply:col(o,'Best way to apply')}));
}
const known=c=>c.name&&!/^not found/i.test(c.name);
function contacted(c){
  if(c.before)return /^\s*(yes|y|true|כן)/i.test(c.before);
  return /^true$/i.test(c.sent)||/been in touch|know them/i.test(c.type);
}
const contactNote=c=>String(c.before||'').replace(/^\s*(yes|no|y|n|true|false|כן|לא)\s*[:,.\-–]?\s*/i,'').trim();
function peopleFor(j){
  const I=norm(j.id),L=norm(j.link),C=norm(j.company);
  return contacts().filter(c=>I&&norm(c.id)?norm(c.id)===I:(L&&norm(c.link)===L)||(!norm(c.link)&&C&&norm(c.company)===C));
}
function interviews(){
  return (D.iv||[]).map(o=>({r:o._r,company:col(o,'Company'),role:col(o,'Role'),applied:col(o,'Applied'),found:col(o,'Found in'),
    stage:col(o,'Stage'),open:col(o,'Open or closed'),news:col(o,'Last news'),next:col(o,'Next step'),prep:col(o,'Interview prep'),
    people:col(o,'People'),fs:col(o,'Failures'),ask:col(o,'Confirm with you'),checked:col(o,'Last checked'),removed:flagged(col(o,'Remove')),
    id:col(o,'Job ID'),link:col(o,'Job link'),prepDays:num(col(o,'Prep days')),prepDone:col(o,'Prep done'),kind:kindOf(col(o,'Kind'),''),date:col(o,'Date'),files:col(o,'Files'),good:col(o,'What went well'),improve:col(o,'What to improve'),plan:col(o,'Action plan'),analysed:col(o,'Analysed on')})).map(x=>({...x,closed:CLOSED.test(x.open)}));
}
function ivLive(){const g=goneKeys();return interviews().filter(x=>!isGone(g,x))
}
function tcvs(){
  return (D.tcv||[]).map(o=>({r:o._r,date:col(o,'Date'),company:col(o,'Company'),role:col(o,'Role'),link:col(o,'Job link'),tag:col(o,'Tag'),base:col(o,'Base CV'),
    match:col(o,'Match after'),file:col(o,'Tailored CV'),verdict:col(o,'QA verdict'),changed:col(o,'What the Resume','What changed'),note:col(o,'QA note'),
    ad:col(o,'Ad checked'),reply:col(o,'Your reply'),after:col(o,'Changes after feedback'),id:col(o,'Job ID'),removed:flagged(col(o,'Remove')),
    cover:col(o,'Cover letter'),coverBase:col(o,'What the cover letter'),gcv:col(o,'Gap in the resume'),gcl:col(o,'Gap in the cover')}));
}
function goneKeys(){
  const s=new Set();
  jobs().filter(j=>j.gone).forEach(j=>{s.add('k:'+jobKey(j.company,j.role));if(j.link)s.add('l:'+norm(j.link));if(j.id)s.add('i:'+norm(j.id))});
  return s;
}
const isGone=(g,x)=>(x.id&&g.has('i:'+norm(x.id)))||g.has('k:'+jobKey(x.company,x.role))||(x.link&&g.has('l:'+norm(x.link)));
function sentKeys(){
  const s=new Set();
  jobs().filter(j=>j.si>=1).forEach(j=>{s.add('k:'+jobKey(j.company,j.role));if(j.link)s.add('l:'+norm(j.link));if(j.id)s.add('i:'+norm(j.id))});
  return s;
}
function tcvVisible(){const s=sentKeys(),g=goneKeys();return tcvs().filter(x=>!x.removed&&!isGone(g,x)&&!(x.id&&s.has('i:'+norm(x.id)))&&!s.has('k:'+jobKey(x.company,x.role))&&!(x.link&&s.has('l:'+norm(x.link))))}
const verdict=v=>{for(const [re,he,c] of VERDICT)if(re.test(v||''))return [he,c];return [v||'לא נבדק','']};
function aside(){
  return (D.aside||[]).map(o=>({r:o._r,company:col(o,'Company'),role:col(o,'Role'),loc:col(o,'Location'),match:num(col(o,'Match')),
    reason:col(o,'Reason'),link:col(o,'Job link'),id:col(o,'Job ID'),backv:col(o,'Back to Board'),back:flagged(col(o,'Back to Board')),rm:col(o,'Remove'),removed:flagged(col(o,'Remove'))}));
}
function asideTop(all){const g=goneKeys();return aside().filter(x=>!isGone(g,x)&&(all||!x.removed||BUSY[`aside:${x.r}:Remove`])).sort((a,b)=>(b.match??-1)-(a.match??-1)).slice(0,10)}
function gaps(){
  return (D.gaps||[]).map(o=>({rank:num(col(o,'Rank')),week:col(o,'Week of','Updated'),name:col(o,'Gap'),text:col(o,'The gap (up','The gap ('),why:col(o,'Why now'),
    prog:num(col(o,'Progress (%)','Progress')),sprint:col(o,'Sprint')})).filter(x=>x.name).sort((a,b)=>(a.rank??999)-(b.rank??999)).slice(0,10);
}
function minMatch(){
  const r=(D.profile||[]).find(o=>/^minimum match/i.test(col(o,'Setting')));
  const n=r?num(col(r,'Value')):null;return n==null?50:n;
}
function studyData(){
  const v=R.study||[];if(!v.length)return{sessions:[],sprints:[]};
  const h=v[0].map(norm);
  const ix=(n,from=0)=>{for(let i=from;i<h.length;i++)if(h[i].startsWith(n))return i;return -1};
  const first=h.indexOf('sprint'),s2=h.lastIndexOf('sprint')>first?h.lastIndexOf('sprint'):-1;
  const end=s2>0?s2:h.length;
  const c={n:ix('#'),sprint:ix('sprint'),gap:ix('gap'),date:ix('date'),session:ix('session'),goal:ix('one goal'),todo:ix('what to do'),src:ix('source'),hard:ix('hard-day'),proof:ix('proof'),status:ix('status'),nudge:ix('nudge')};
  const g=(r,i)=>i>=0&&i<end?String(r[i]??'').trim():'';
  const sessions=[];
  v.slice(1).forEach((r,i)=>{if(Array.isArray(r)&&(g(r,c.goal)||g(r,c.date)))sessions.push({r:i+2,n:g(r,c.n),sprint:g(r,c.sprint),gap:g(r,c.gap),date:g(r,c.date),session:g(r,c.session),goal:g(r,c.goal),todo:g(r,c.todo),src:g(r,c.src),hard:g(r,c.hard),proof:g(r,c.proof),status:g(r,c.status),nudge:g(r,c.nudge)})});
  let sprints=[];
  if(s2>0){const p=ix('progress (%)',s2),gp=ix('gap',s2),au=ix('auto progress',s2),ma=ix('manual progress',s2);
    sprints=v.slice(1).map((r,i)=>[r,i+2]).filter(([r])=>Array.isArray(r)&&String(r[s2]??'').trim()&&!/^all$/i.test(String(r[s2]).trim())).map(([r,row])=>({row,name:String(r[s2]??'').trim(),gap:gp>0?String(r[gp]??'').trim():'',prog:p>0?num(r[p]):null,auto:au>0?num(r[au]):null,manual:ma>0&&String(r[ma]??'').trim()?num(r[ma]):null}))}
  else{const seen=new Map();sessions.forEach(x=>{if(x.sprint&&!seen.has(x.sprint))seen.set(x.sprint,{name:x.sprint,gap:x.gap,prog:null})});sprints=[...seen.values()]}
  return{sessions,sprints,s2,c};
}
/* a topic = one Study plan key (B, "Sprint 1"); its sprints come from the start of Session (E) */
function splitSession(t){const m=String(t||'').match(/^(.*?)\s*·\s*([^·]*)$/);return m&&/ספרינט|sprint/i.test(m[1])?{sp:m[1].trim(),when:m[2].trim()}:{sp:'',when:String(t||'').trim()}}
function topics(){
  const {sessions,sprints}=studyData();
  return sprints.map((t,i)=>{
    const ss=sessions.filter(x=>x.sprint===t.name),done=ss.filter(x=>isDone(x.status)).length;
    const calc=ss.length?Math.round(100*done/ss.length):null;
    const pct=t.manual!=null?clamp(t.manual):calc!=null?calc:t.auto!=null?clamp(t.auto):(t.prog??0);
    const route=(String(t.name).match(/\d+/)||[String(i+1)])[0];
    const subs=[];ss.forEach(x=>{const k=splitSession(x.session).sp||'';let g=subs.find(y=>y.name===k);if(!g)subs.push(g={name:k,ss:[]});g.ss.push(x)});
    return {...t,i,ss,done,calc,pct,route,subs};
  });
}
function topicForGap(g,T){
  const k=norm(g.sprint);let t=k?T.find(x=>norm(x.name)===k):null;
  if(!t){const n=norm(g.name).slice(0,18);t=T.find(x=>n&&norm(x.gap).startsWith(n))||T.find(x=>{const a=norm(x.gap).slice(0,18);return a&&norm(g.name).startsWith(a)})}
  return t||null;
}
function parseJSON(t){try{return JSON.parse(String(t||''))}catch(e){return null}}
function quizOf(m){const q=parseJSON(m?.quiz);return Array.isArray(q)?q.filter(x=>x&&x.q&&Array.isArray(x.options)&&x.options.length>1&&Number.isInteger(x.answer)&&x.answer>=0&&x.answer<x.options.length):[]}
function gameOf(m){const g=parseJSON(m?.game);if(g?.type==='match'&&Array.isArray(g.pairs)){const p=g.pairs.filter(x=>Array.isArray(x)&&x[0]&&x[1]);return p.length>1?{type:'match',pairs:p}:null}
  if(g?.type==='order'&&Array.isArray(g.items)){const it=g.items.filter(Boolean).map(String);return it.length>1&&new Set(it).size===it.length?{type:'order',items:it}:null}return null}
function seeded(n,seed){const a=[...Array(n).keys()];let h=2166136261;for(const ch of String(seed))h=Math.imul(h^ch.charCodeAt(0),16777619);for(let i=n-1;i>0;i--){h=Math.imul(h^(h>>>13),1597334677)>>>0;const j=h%(i+1);[a[i],a[j]]=[a[j],a[i]]}
  if(n>1&&a.every((v,i)=>v===i))a.push(a.shift());return a}
const isDone=s=>/^(done|light|בוצע|חלקי)/i.test(s||'');
const doneWeight=s=>/^(done|בוצע)/i.test(s||'')?1:/^(light|חלקי)/i.test(s||'')?.5:0;
function material(){
  const m={};(D.material||[]).forEach(o=>{const n=col(o,'#');if(n)m[n]={text:col(o,'Learning material'),test:col(o,'Test'),answers:col(o,'Answers'),more:col(o,'More sources'),quiz:col(o,'Quiz'),game:col(o,'Game')}});return m;
}
function golden(){
  return (D.golden||[]).map(o=>({r:o._r,n:col(o,'#'),company:col(o,'Company'),role:col(o,'Role'),track:col(o,'Track'),level:col(o,'Level'),loc:col(o,'Location'),
    link:col(o,'Job link'),asks:col(o,'What the ad asks'),score:col(o,'Your score'),note:col(o,'Your note'),tags:col(o,'Your tags'),sys:col(o,'System score'),swap:col(o,'Better example')}));
}

/* ---------- state ---------- */
function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');if(s&&typeof s==='object')S={...S,...s,drafts:{...(s.drafts||{})}}}catch(e){}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}

/* ---------- chrome ---------- */
function renderBand(){
  const js=jobs().filter(j=>!j.removed),loaded=!!D.board;
  const live=js.filter(j=>!j.closed);
  const ivs=ivLive().filter(x=>!x.removed&&!x.closed);
  const inIv=new Set(live.filter(j=>j.si>=2).map(j=>jobKey(j.company,j.role)));ivs.forEach(x=>inIv.add(jobKey(x.company,x.role)));
  const ready=tcvVisible().filter(x=>READY.test(x.verdict)).length;
  const steps=[['בלוח',live.length],['קו״ח מוכנים',ready],['נשלחו',js.filter(j=>j.si>=1).length],['בתהליך ראיונות',inIv.size]];
  const due=js.filter(isDue).length;
  $('funnel').innerHTML=steps.map(([l,n])=>`<li><b>${loaded?n:'–'}</b><span>${l}</span></li>`).join('');
  const ts=Object.values(T);
  let sub='קורא את הגיליון שלך…';
  if(ts.length)sub=`מתעדכן מהגיליון שלך · עודכן ב-${when(Math.min(...ts))}`;
  if(stale&&ts.length)sub+=' · הרענון האחרון לא הצליח';
  $('sub').textContent=sub;
}
function tabCount(k){
  if(!D[k])return '';
  if(k==='board')return jobs().filter(j=>!j.removed&&!j.closed).length;
  if(k==='iv')return ivLive().filter(x=>!x.removed&&!x.closed).length;
  if(k==='tcv')return tcvVisible().length;
  if(k==='aside')return asideTop().length;
  if(k==='gaps')return gaps().length;
  if(k==='study'){return studyData().sessions.filter(x=>!isDone(x.status)).length}
  if(k==='golden'){return golden().filter(x=>!x.score).length||''}
  return '';
}
function renderTabs(){
  const cur=S.tab==='job'?'board':S.tab;
  $('tabs').innerHTML=VIEWS.filter(([id,,k])=>k!=='stages'||has('stages','Key')||S.tab==='stages').map(([id,l,k])=>`<a href="#${id}" class="tab${cur===id?' on':''}"${cur===id?' aria-current="page"':''}>${l}<span>${tabCount(k)}</span></a>`).join('');
  VIEWS.forEach(([id])=>{$('v-'+id).hidden=S.tab!==id});
  $('v-job').hidden=S.tab!=='job';
}
const MSG={
  nomcp:['האתר קורא את הגיליון רק כשהוא פתוח ב-Claude, מחובר לחשבון שלך.'],
  noconfig:['חסרות לאתר שתי הגדרות: מזהה הגיליון ומזהה הלקוח של Google.'],
  needs_reauth:['צריך להתחבר שוב ל-Google Sheets. אפשר לחבר מחדש בהגדרות של claude.ai, בחלק של המחברים, ואז ללחוץ על רענון.'],
  server_not_connected:['Google Sheets לא מחובר. כדאי לבדוק בהגדרות של claude.ai, בחלק של המחברים, ואז ללחוץ על רענון.'],
  selection_required:['יש לך יותר מחיבור אחד ל-Google Sheets. כש-Claude שואל, צריך לבחור אחד ואז ללחוץ על רענון.'],
  not_in_manifest:['האתר עוד לא קיבל ממך אישור לקרוא את הגיליון.','אישור קריאת הגיליון'],
  not_granted:['האתר עוד לא קיבל ממך אישור לקרוא את הגיליון.','אישור קריאת הגיליון'],
  consent_required:['האתר עוד לא קיבל ממך אישור לקרוא את הגיליון.','אישור קריאת הגיליון'],
  approval_required:['קריאת הגיליון צריכה את האישור שלך.','אישור קריאת הגיליון'],
  blocked_by_policy:['קריאת Google Sheets לא זמינה לדף הזה.'],
  rate_limited:['היו יותר מדי קריאות בזמן קצר. כדאי לחכות כמה דקות ואז ללחוץ על רענון.'],
  tool_error:['לא הצלחתי לקרוא את הגיליון. כדאי לבדוק שהוא עדיין קיים ושיש לך גישה אליו.'],
  response_too_large:['הגיליון החזיר יותר נתונים ממה שהדף יכול לקבל.'],
  signin_needed:['כדי לראות את הלוח צריך להתחבר עם חשבון Google שיש לו גישה לגיליון.','התחברות עם Google'],
  popup_closed:['חלון ההתחברות נסגר לפני שההתחברות הסתיימה.','התחברות עם Google'],
  signin_failed:['ההתחברות ל-Google לא הצליחה.','ניסיון נוסף'],
  no_access:['לחשבון שהתחברת איתו אין גישה לגיליון. כדאי להתחבר עם החשבון שהגיליון שייך לו.','התחברות עם חשבון אחר'],
  not_found:['הגיליון לא נמצא. כדאי לבדוק את מזהה הגיליון בהגדרות האתר.'],
  gis_failed:['לא הצלחתי לטעון את ההתחברות של Google. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.','ניסיון נוסף']
};
function setErr(e){const m=MSG[e?.code]||['לא הצלחתי לקרוא את הגיליון כרגע. אפשר ללחוץ על רענון ולנסות שוב.'];err={text:m[0],btn:m[1],code:e?.code};render()}
function renderMsg(){
  const m=$('msg');
  const si=!!err&&/^(signin_needed|popup_closed|signin_failed)$/.test(err.code||'');m.classList.toggle('signin',si);
  if(err){m.hidden=false;m.innerHTML=`${si?'<img class="msg-logo" src="logo-520.jpg" srcset="logo-360.jpg 360w, logo-520.jpg 520w" sizes="(max-width: 600px) 180px, 240px" alt="" width="240" height="240">':''}<p>${esc(err.text)}</p>${err.btn?`<button type="button" id="allow">${esc(err.btn)}</button>`:''}`}
  else if(!D.board){m.hidden=false;m.innerHTML='<p>קורא את הגיליון שלך…</p>'}
  else m.hidden=true;
}
function toast(text,undo){
  const t=$('toast');clearTimeout(toastT);
  t.innerHTML=`<span>${esc(text)}</span>${undo?'<button type="button" data-act="undo-last">ביטול</button>':''}`;
  t.hidden=false;toast.undo=undo||null;
  toastT=setTimeout(()=>{t.hidden=true;toast.undo=null},undo?9000:4000);
}

/* ---------- views ---------- */
const RENDER={board:()=>renderBoard(),interviews:()=>renderIv(),'set-aside':()=>renderAside(),'skill-gaps':()=>renderGaps(),'study-plan':()=>renderStudy(),'golden-set':()=>renderGolden(),stages:()=>renderStages(),job:()=>renderJob()};
function typing(){const a=document.activeElement;return !!(a&&a.closest&&a.closest('main')&&/^(TEXTAREA|INPUT)$/.test(a.tagName)&&(a.dataset.draft||a.dataset.gold||a.closest('section:not(#v-board)')))}
function render(){
  renderBand();renderTabs();renderMsg();
  if(typing()){held=true;return}
  held=false;(RENDER[S.tab]||RENDER.board)();
}
function opts(id,label,vals,order,show){
  const el=$(id);
  const list=[...new Set(vals.filter(Boolean))].sort(order||((a,b)=>a.localeCompare(b,'he')));
  E[id]=list.includes(S[id])?S[id]:'';
  el.innerHTML=`<option value="">${esc(label)}</option>`+list.map(v=>`<option value="${esc(v)}">${esc(show?show(v):v)}</option>`).join('');
  el.value=E[id];
}
function stepsHtml(k,r,si,clickable){
  const L=stageList(),n=L.length-1;
  const segs=Array.from({length:n},(_,i)=>{const on=i<si,st=L[i+1],cls=`${on?'on':''}${st.kind?' k-'+st.kind:''}`,t=st.he+(st.kind?' · '+KIND_HE[st.kind]:'');
    return clickable?`<button type="button" class="${cls}" data-act="stage" data-k="${k}" data-r="${r}" data-i="${i+1}" aria-label="סימון השלב: ${esc(t)}" title="${esc(t)}"></button>`:`<i class="${cls}" title="${esc(t)}"></i>`}).join('');
  return `<div class="steps">${segs}</div>`;
}
function stageMeter(k,r,status,si,clickable){
  const busy=BUSY[`${k}:${r}:stage`];
  return `<div class="meter ${stageTone(si)}"><span class="lbl">שלב בתהליך: <b>${esc(stageHe(status))}</b>${busy==='busy'?' · שומר…':''}</span>${stepsHtml(k,r,si,clickable&&busy!=='busy')}</div>${busy&&busy.err?`<p class="err">${esc(busy.err)}</p>`:''}`;
}
function confirmBox(id,question,yes){
  return `<div class="box"><p>${esc(question)}</p><div class="row"><button type="button" class="pop" data-act="yes" data-id="${esc(id)}">${esc(yes)}</button><button type="button" data-act="no" data-id="${esc(id)}">ביטול</button></div></div>`;
}
function busyNote(id){const b=BUSY[id];if(b==='busy')return '<p class="small">שומר בגיליון…</p>';if(b&&b.err)return `<p class="err">${esc(b.err)}</p>`;return ''}
function removeArea(id,removed,question,doneText,yesLabel,btnLabel){
  if(BUSY[id]==='busy')return busyNote(id);
  if(removed)return `<div class="box"><p>${esc(doneText)}</p><div class="row"><button type="button" data-act="unmark" data-id="${esc(id)}">ביטול הסימון</button></div></div>`;
  if(BUSY[id]==='confirm')return confirmBox(id,question,yesLabel);
  return `${busyNote(id)}<div class="row"><button type="button" class="warn" data-act="ask" data-id="${esc(id)}">${esc(btnLabel)}</button></div>`;
}
const routeId=j=>/^[A-Za-z][A-Za-z0-9]*$/.test(j.id||'')?j.id:String(j.r);
function jobLinks(j,cv){
  const [lu,ll]=liJob(j),[cu,cl]=liCo(j.company,j.coli);
  const n=peopleFor(j).filter(known).length;
  return `<div class="links">${cv?aBtn(cv.file,'קורות החיים למשרה'):''}${aBtn(j.link,'המודעה')}${aBtn(lu,ll)}${aBtn(cu,cl)}<a class="btn pop" href="#job-${esc(routeId(j))}">אנשי קשר${n?` (${n})`:''}</a></div>`;
}
function boardRemove(j,id){
  const b=BUSY[id];
  if(b==='busy')return busyNote(id);
  if(j.removed)return `<div class="box"><p>${j.gone?'הוסרה מהלוח ומכל הרשימות. הריצה הבאה תמחק אותה מהגיליון.':/^partial fit/i.test(j.rm)?'ירדה מהלוח. הסקירה הבאה תחליט אם היא נכנסת לעשר המשרות שהונחו בצד או יורדת לגמרי.':'סומנה להסרה. היא תרד מהלוח בריצה הבאה.'}</p><div class="row"><button type="button" data-act="unmark" data-id="${esc(id)}">ביטול הסימון</button></div></div>`;
  if(b==='confirm')return `<div class="box"><p>למה להוריד את המשרה?</p><div class="row"><button type="button" class="pop" data-act="rmwhy" data-v="inactive" data-id="${esc(id)}">משרה לא פעילה</button><button type="button" class="pop" data-act="rmwhy" data-v="nofit" data-id="${esc(id)}">משרה לא מתאימה</button><button type="button" data-act="rmwhy" data-v="partial" data-id="${esc(id)}">מתאימה חלקית</button><button type="button" data-act="no" data-id="${esc(id)}">ביטול</button></div><p class="small">שתי האפשרויות הראשונות מורידות את המשרה מכל הרשימות.</p></div>`;
  if(b==='partial'){const did=id+':why';return `<div class="box reply"><label for="d-${esc(did)}">מה מתאים ומה לא? (לא חובה)</label><textarea id="d-${esc(did)}" data-draft="${esc(did)}" maxlength="300" placeholder="למשל: התחום מתאים, אבל מבקשים 3 שנות ניסיון">${esc(S.drafts[did]??'')}</textarea><div class="row"><button type="button" class="pop" data-act="rmpartial" data-id="${esc(id)}">שמירה והורדה מהלוח</button><button type="button" data-act="no" data-id="${esc(id)}">ביטול</button></div><p class="small">הסקירה הבאה תבדוק אם המשרה נכנסת לעשר המשרות שהונחו בצד, ואם לא, היא תוסר.</p></div>`}
  return `${busyNote(id)}<div class="row"><button type="button" class="warn" data-act="ask" data-id="${esc(id)}">הסרה מהלוח</button></div>`;
}
function strip(j){
  const id=`board:${j.r}:Remove`,cv=tcvFor(j);
  return `<article class="job${j.closed||j.removed?' dim':''}">
<div class="jh">
 <div>
  <div class="tags">${j.pri!=null?`<span class="pri">#${esc(j.pri)}</span>`:''}${j.removed?`<span class="chip hot">${esc(rmLabel(j.rm))}</span>`:''}${j.closed?`<span class="chip">נסגרה</span>`:''}${isDue(j)?`<span class="due">מעקב: ${esc(fmt(j.follow))}</span>`:''}${MISSING.test(j.next)&&!j.removed?'<span class="chip hot">עוד בהכנה</span>':''}</div>
  <h3 dir="auto">${esc(j.role||'תפקיד בלי שם')}</h3>
  <p class="co" dir="auto">${esc(j.company)}</p>
  <p class="meta"><bdi>${esc(j.loc||'מיקום לא צוין')}</bdi>${j.lvl&&j.lvl!=='לא צוין'?` · ${esc(j.lvl)}`:''}</p>
 </div>
 <div class="meters">
  ${meter('התאמה לקורות החיים'+(j.met?` · ${ofHe(j.met)} דרישות`:''),j.match)}
  ${stageMeter('board',j.r,j.status,j.si,has('board','Status')&&!j.removed)}
 </div>
 ${jobLinks(j,cv)}
</div>
<div class="jb">
 ${j.close?line('סיבת הסגירה',j.close):''}
 ${MISSING.test(j.next)?`<p class="ask"><span>עוד חסר</span><bdi>${esc(j.next.replace(MISSING,'').trim())}</bdi></p>`:line('הצעד הבא',j.next)}
 ${line('מה לבדוק',j.gap)}
 ${gapJob(j)}
 ${cv?cvBox(j,cv):cvReq(j,true)}
 ${ivAdd(j)}
 ${dlist([['דרישות החובה במודעה',j.must],['קורות החיים המתאימים',j.cv],['מכתב מקדים',j.letter],['מקור',j.source],['נמצאה',fmt(j.found)],['נבדקה לאחרונה',fmt(j.checked)],['תאריך מעקב',fmt(j.follow)]])}
 ${has('board','Remove')?boardRemove(j,id):''}
</div>
</article>`;
}
function renderBoard(){
  const js=jobs();
  opts('fam','כל סוגי התפקידים',js.flatMap(j=>j.fams));
  opts('area','כל האזורים',js.map(j=>j.area));
  opts('lvl','כל הרמות',js.map(j=>j.lvl));
  opts('st','כל השלבים',js.map(j=>j.status),(a,b)=>((sIdx(a)+99)%99)-((sIdx(b)+99)%99)||a.localeCompare(b),stageHe);
  opts('cv','כל קורות החיים',js.map(j=>j.cv));
  $('q').value=S.q;$('sort').value=S.sort;
  if(!D.board){$('count').textContent='';$('jobList').innerHTML='';return}
  const q=S.q.trim().toLowerCase();
  const list=js.filter(j=>(S.showRm||!j.removed||BUSY[`board:${j.r}:Remove`])&&(!q||[j.role,j.company,j.loc,j.cv,j.gap,j.next,j.must,j.status,stageHe(j.status)].join(' ').toLowerCase().includes(q))
    &&(!E.fam||j.fams.includes(E.fam))&&(!E.area||j.area===E.area)&&(!E.lvl||j.lvl===E.lvl)&&(!E.st||j.status===E.st)&&(!E.cv||j.cv===E.cv));
  const big=9e9,by={
    pri:(a,b)=>(a.pri??big)-(b.pri??big)||(b.match??-1)-(a.match??-1),
    match:(a,b)=>(b.match??-1)-(a.match??-1)||(a.pri??big)-(b.pri??big),
    stage:(a,b)=>b.si-a.si||(b.match??-1)-(a.match??-1),
    new:(a,b)=>(b.found||'').localeCompare(a.found||'')||(a.pri??big)-(b.pri??big),
    follow:(a,b)=>(a.follow||'9999').localeCompare(b.follow||'9999')||(a.pri??big)-(b.pri??big)};
  list.sort((a,b)=>(a.removed-b.removed)||(a.closed-b.closed)||(by[S.sort]||by.pri)(a,b));
  const live=js.filter(j=>!j.removed).length,nrm=js.length-live;
  $('count').innerHTML=esc(`מוצגות ${list.length} מתוך ${S.showRm?js.length:live} משרות · בלוח נשארות משרות שעוברות את סף ההתאמה שלך (${minMatch()}%)`)+(nrm?` · ${nrm} הוסרו <button type="button" class="ghost" data-act="showrm" style="min-height:32px;padding:0 10px;font-size:14px">${S.showRm?'הסתרה':'הצגה'}</button>`:'');
  $('jobList').innerHTML=list.length?list.map(strip).join(''):`<p class="empty">${js.length?'אין משרות שמתאימות לסינון הזה.':'הלוח ריק כרגע. משרות חדשות יגיעו לכאן אחרי ריצת החיפוש הבאה.'}</p>`;
}
function renderJob(){
  const el=$('v-job');
  const j=jobs().find(x=>routeId(x)===String(S.job));
  if(!D.board){el.innerHTML='<p class="empty">קורא…</p>';return}
  if(!j||j.gone){el.innerHTML='<a class="btn back" href="#board">חזרה ללוח</a><p class="empty">'+(j?'המשרה הזו הוסרה מכל הרשימות.':'המשרה הזו כבר לא נמצאת בלוח.')+'</p>';return}
  const all=peopleFor(j),ppl=all.filter(known).sort((a,b)=>contacted(b)-contacted(a)),apply=all.find(c=>c.apply)?.apply,cv=tcvFor(j);
  const [lu,ll]=liJob(j),[cu,cl]=liCo(j.company,j.coli);
  el.innerHTML=`<a class="btn back" href="#board">חזרה ללוח</a>
<article class="job"><div class="jh"><div><h3 dir="auto">${esc(j.role)}</h3><p class="co" dir="auto">${esc(j.company)}</p><p class="meta"><bdi>${esc(j.loc||'מיקום לא צוין')}</bdi></p></div>
<div class="meters">${meter('התאמה לקורות החיים',j.match)}</div>
<div class="links">${cv?aBtn(cv.file,'קורות החיים למשרה'):''}${aBtn(j.link,'המודעה')}${aBtn(lu,ll)}${aBtn(cu,cl)}</div></div>
<div class="jb">${apply?line('הדרך הטובה להגיש',apply):''}${gapJob(j)}${cv?cvBox(j,cv):cvReq(j,true)}${ivAdd(j)}</div></article>
<h2 style="margin-top:24px">אנשי קשר למשרה</h2>
${ppl.length?`<div class="people">${ppl.map(c=>`<article class="card person">
<h3 dir="auto">${esc(c.name)}</h3>
${c.role?`<p dir="auto"><b>מקצוע:</b> <bdi>${esc(c.role)}</bdi></p>`:''}
${(c.about||c.how)?`<p dir="auto">${esc(c.about||c.how)}</p>`:''}
<p>קשר קודם: ${contacted(c)?'<span class="yes">כן</span>':'<span class="no">עוד לא</span>'}${contactNote(c)?` · <bdi>${esc(contactNote(c))}</bdi>`:''}</p>
${isLinkedIn(c.profile)?`<div class="row">${aBtn(c.profile,/^\/search\//i.test(pathOf(c.profile))?'חיפוש בלינקדאין':'הפרופיל בלינקדאין')}</div>`:''}
</article>`).join('')}</div>`:'<p class="empty">עוד לא נמצאו אנשי קשר למשרה הזו.</p>'}`;
}
function tcvFor(j){
  const L=norm(j.link),K=jobKey(j.company,j.role),I=norm(j.id);
  const l=tcvs().filter(x=>!x.removed);
  return l.find(x=>I&&norm(x.id)===I)||l.find(x=>!x.id&&L&&norm(x.link)===L)||l.find(x=>!x.id&&jobKey(x.company,x.role)===K)||null;
}
const marked=v=>/^\s*(כן|yes|true|x|v|✓)\s*$/i.test(v||'');
function cvBox(j,x){
  if(!x)return '';
  const [vh,vc]=verdict(x.verdict),nochange=NOCHANGE.test(x.verdict),rid=`tcv:${x.r}:Your reply`,hasCover=has('tcv','Cover letter');
  const fixed=(k,v)=>`<p class="line"><span>${esc(k)}</span><bdi>${v?esc(ofHe(v)):'<span class="small">עוד לא נכתב</span>'}</bdi></p>`;
  const mark=(h,label,v)=>{const id=`tcv:${x.r}:${h}`,on=marked(v);return has('tcv',h)?`<button type="button" class="mark" data-act="cvmark" data-id="${esc(id)}" data-v="${on?'':'כן'}" aria-pressed="${on}"${BUSY[id]==='busy'?' disabled':''}>${on?'✓ ':''}${esc(label)}</button>`:''};
  const marks=mark('Gap in the resume','פער בקורות החיים',x.gcv)+mark('Gap in the cover letter','פער במכתב המקדים',x.gcl);
  return `<details class="cv"${S.openCv===x.r?' open':''} data-cv="${x.r}"><summary>${hasCover?'קורות החיים והמכתב למשרה':'קורות החיים למשרה'} · <span class="chip ${vc}">${esc(vh)}</span></summary>
<div class="jb" style="border:0;padding-top:6px">
<div class="row">${aBtn(x.file,'פתיחת קורות החיים','pop')}${hasCover?(https(x.cover)?aBtn(x.cover,'פתיחת המכתב המקדים','pop'):'<span class="small">המכתב המקדים עוד נכתב.</span>'):''}</div>
${x.base?`<p class="small">קורות החיים נבנו מתוך: <bdi>${esc(x.base)}</bdi></p>`:''}${x.coverBase?`<p class="small">המכתב נבנה מתוך: <bdi>${esc(x.coverBase)}</bdi></p>`:''}
${fixed('התאמה אחרי הבדיקה',x.match)}
${x.note&&!nochange?`<p class="ask"><span>מה לבדוק לפני השליחה</span><bdi>${esc(x.note)}</bdi></p>`:fixed('מה לבדוק לפני השליחה',x.note)}
${fixed('מה שונה בקורות החיים',x.changed)}
${line('מה שיניתי אחרי ההערות שלך',x.after)}
${marks?`<div class="row marks">${marks}</div>${busyNote(`tcv:${x.r}:Gap in the resume`)}${busyNote(`tcv:${x.r}:Gap in the cover letter`)}`:''}
${has('tcv','Your reply')?replyBox(rid,x.reply,nochange):''}
${cvReq(j)}
</div></details>`;
}
function gapJob(j){
  if(!j||j.removed||!has('board','Gap in the job'))return '';
  const id=`board:${j.r}:Gap in the job`,b=BUSY[id];
  if(b==='busy')return busyNote(id);
  if(b==='open'){const d=S.drafts[id]??j.gapjob;return `<div class="box"><label for="d-${esc(id)}"><b>פער במשרה</b></label><textarea id="d-${esc(id)}" data-draft="${esc(id)}" maxlength="500" placeholder="מה חסר לך מול הדרישות של המשרה הזו?">${esc(d)}</textarea>
<div class="row"><button type="button" class="pop" data-act="gjsave" data-r="${j.r}">שמירה</button><button type="button" data-act="no" data-id="${esc(id)}">ביטול</button></div></div>`}
  return `${j.gapjob?line('פער במשרה',j.gapjob):''}${busyNote(id)}<div class="row"><button type="button" data-act="gjopen" data-id="${esc(id)}">${j.gapjob?'עריכת הפער במשרה':'פער במשרה'}</button></div>`;
}
function cvReq(j,alone){
  if(!j||!has('board','CV request')||j.removed)return '';
  const id=`board:${j.r}:CV request`;
  if(BUSY[id]==='busy')return busyNote(id);
  const pre=alone?'<p class="line"><span>קורות החיים למשרה</span><bdi>עוד לא נבנו</bdi></p>':'';
  if(j.cvreq)return `${pre}${busyNote(id)}<div class="row"><span class="small">ביקשת קורות חיים מעודכנים. הריצה הבאה תבנה אותם מחדש.</span><button type="button" class="ghost" data-act="cvreq" data-r="${j.r}" data-v="">ביטול הבקשה</button></div>`;
  return `${pre}${busyNote(id)}<div class="row"><button type="button" data-act="cvreq" data-r="${j.r}" data-v="Refresh">עדכון קורות חיים</button></div>`;
}
function ivFor(j){const I=norm(j.id),K=jobKey(j.company,j.role);return interviews().filter(x=>!x.removed&&(I&&norm(x.id)===I||!x.id&&jobKey(x.company,x.role)===K))}
function ivPick(j,kind){
  const id=`ivadd:${j.r}`,L=stageList(),st=L.map((x,i)=>[x,i]).filter(([x])=>x.kind);
  const d=S.drafts[id+':stage'];if(d&&st.some(([x])=>x.key===d))return d;
  return (st.find(([x,i])=>i>=j.si&&x.kind===kind)||st.find(([x])=>x.kind===kind)||st[0]||[{}])[0].key||'';
}
function ivAdd(j){
  if(!j||j.removed||!has('iv','Kind')||!has('iv','Date'))return '';
  const id=`ivadd:${j.r}`,b=BUSY[id],L=stageList();
  const n=ivFor(j).length,list=n?`<p class="line"><span>ראיונות ומבחנים</span><bdi><a href="#interviews">${n===1?'רשומה אחת':n+' רשומות'} בלשונית</a></bdi></p>`:'';
  if(b==='busy')return list+busyNote(id);
  if(b!=='open')return `${list}${busyNote(id)}<div class="row"><button type="button" data-act="ivopen" data-r="${j.r}">הוספת ראיון או מבחן</button></div>`;
  const dk=S.drafts[id+':kind']||'interview',ds=S.drafts[id+':date']||'';
  const st=L.map((x,i)=>[x,i]).filter(([x])=>x.kind);
  const pick=ivPick(j,dk);
  return `<div class="box"><p><b>הוספת ראיון או מבחן</b></p>
<div class="ivf"><label><span>מה זה</span><select data-dsel="${id}:kind"><option value="interview"${dk==='interview'?' selected':''}>ראיון</option><option value="test"${dk==='test'?' selected':''}>מבחן</option></select></label>
<label><span>תאריך</span><input type="date" data-draft="${id}:date" value="${esc(ds)}"></label>
${has('iv','Stage')&&st.length?`<label><span>שלב בתהליך</span><select data-dsel="${id}:stage">${st.map(([x])=>`<option value="${esc(x.key)}"${x.key===pick?' selected':''}>${esc(x.he)}</option>`).join('')}</select></label>`:''}</div>
${busyNote(id+':err')}<div class="row"><button type="button" class="pop" data-act="ivsave" data-r="${j.r}">הוספה לראיונות ומבחנים</button><button type="button" data-act="no" data-id="${id}">ביטול</button></div></div>`;
}
function replyBox(id,reply,nochange){
  const d=S.drafts[id]??'',done=/^\s*טופל/.test(reply||'');
  return `<div class="reply">
${reply?`<p class="said"><span>${done?'ההערה שלך טופלה':'ההערה ששלחת, מחכה לריצה הבאה'}</span><bdi>${esc(String(reply).replace(/^\s*טופל[^:]*:\s*/,''))}</bdi></p>`:''}
${nochange&&!reply?`<div class="row"><button type="button" class="pop" data-act="approve" data-id="${esc(id)}">מאשר, אין צורך בשינוי</button></div>`:''}
<label for="d-${esc(id)}">הערות</label>
<textarea id="d-${esc(id)}" data-draft="${esc(id)}" placeholder="מה לתקן בקורות החיים או במכתב למשרה הזו?">${esc(d)}</textarea>
<p class="small">ההערות משפרות גם את קורות החיים והמכתבים למשרות דומות.</p>
<div class="row"><button type="button" data-act="send" data-id="${esc(id)}">שליחה</button></div>
${busyNote(id)}
</div>`;
}
function ivJob(x){
  const I=norm(x.id),K=jobKey(x.company,x.role),js=jobs().filter(j=>!j.gone);
  return (I&&js.find(j=>norm(j.id)===I))||(!I||!js.some(j=>norm(j.id)===I)?js.find(j=>jobKey(j.company,j.role)===K):null)||null;
}
function ivLinks(x){
  const j=ivJob(x),ad=https(x.link)?x.link:j&&https(j.link)?j.link:'';
  const own=j?`<a class="btn go" href="#job-${esc(routeId(j))}">דף המשרה</a>`:'';
  const b=own+aBtn(ad,'המודעה');
  return b?`<div class="links">${b}</div>`:'<div></div>';
}
/* the prep plan is one text; a line per day starts "Day N:" (or "יום N:"), and Milestone/Material close it */
function parsePrep(t){
  const s=String(t||'').trim();if(!s)return {intro:'',days:[],extra:[]};
  const parts=s.split(/(?:^|\s|\.|;)\s*(?:Day|יום)\s*(\d{1,2})\s*[:.\-–]\s*/i);
  const intro=parts[0].trim(),days=[];
  for(let i=1;i<parts.length;i+=2)days.push({n:Number(parts[i]),text:String(parts[i+1]||'').trim()});
  const extra=[];
  if(days.length){const last=days[days.length-1],m=last.text.split(/\s+(?=(?:Milestones?|Material|אבן דרך|חומר)\s*:)/i);last.text=m.shift().trim();m.forEach(x=>{const k=x.match(/^([^:]+):\s*(.*)$/s);if(k)extra.push([/^mile|^אבן/i.test(k[1])?'אבן דרך':'חומר',k[2].trim()])})}
  return {intro,days:days.filter(d=>d.text),extra};
}
const prepSet=v=>new Set(String(v||'').split(/[,\s]+/).map(Number).filter(n=>n>0));
function prepBox(x){
  if(!x.prep&&!has('iv','Prep days'))return '';
  const p=parsePrep(x.prep),done=prepSet(x.prepDone),n=p.days.length,canTick=has('iv','Prep done')&&n>0&&!x.closed;
  const pct=n?Math.round(100*p.days.filter(d=>done.has(d.n)).length/n):0,id=`iv:${x.r}:prep`,b=BUSY[id];
  const when=k=>{if(!isDate(x.date)||!n)return '';const d=toDate(x.date);d.setDate(d.getDate()-(n-k+1));return FD.format(d)};
  const pick=has('iv','Prep days')&&!x.closed?`<label class="pd"><span>כמה ימים יש לך להכנה?</span><select data-prepdays="${x.r}">${x.prepDays||n?'':'<option value="">לבחור</option>'}${[1,2,3,4,5,6,7].map(k=>`<option value="${k}"${(x.prepDays??n)===k?' selected':''}>${k===1?'יום אחד':k+' ימים'}</option>`).join('')}</select></label>`:'';
  const wait=x.prepDays&&n&&x.prepDays!==n?`<p class="small">ביקשת תוכנית ל-${x.prepDays===1?'יום אחד':x.prepDays+' ימים'}. הריצה הבאה תכתוב אותה מחדש.</p>`:x.prepDays&&!n?'<p class="small">הריצה הבאה תכתוב את התוכנית לפי הימים שבחרת.</p>':'';
  return `<div class="prep"><p class="line"><span>תוכנית הכנה</span><bdi>${p.intro?esc(p.intro):x.prep?'':(pick?'עוד אין תוכנית. אפשר לבחור כמה ימים יש לך, והריצה הבאה תכתוב אותה.':'')}</bdi></p>
${pick}${wait}
${n&&has('iv','Prep done')?meter(`התקדמות בהכנה: ${p.days.filter(d=>done.has(d.n)).length} מתוך ${n} ימים`,pct):''}
${n?`<ol class="days">${p.days.map(d=>`<li>${canTick?`<button type="button" class="tick${done.has(d.n)?' on':''}" data-act="prep" data-r="${x.r}" data-d="${d.n}" aria-pressed="${done.has(d.n)}"${b==='busy'?' disabled':''} aria-label="סימון: סיימתי את יום ${d.n}">${done.has(d.n)?'✓':''}</button>`:''}<div><b>יום ${d.n}${when(d.n)?` · ${when(d.n)}`:''}</b><p dir="auto">${esc(d.text)}</p></div></li>`).join('')}</ol>`:x.prep&&!p.intro?'':''}
${!n&&x.prep&&p.intro===''?`<p dir="auto">${esc(x.prep)}</p>`:''}
${p.extra.map(([k,v])=>line(k,v)).join('')}
${busyNote(id)}</div>`;
}
function ivFiles(x){return String(x.files||'').split(/\n+/).map(t=>t.trim()).filter(https)}
function ivReview(x){
  const f=ivFiles(x),wait=/תמלול|transcript/i.test(x.analysed||'');
  const st=f.length&&!x.analysed?'<p class="small">הקבצים מחכים לניתוח בריצה הבאה.</p>':wait?'<p class="small">מחכה לתמלול לפני הניתוח.</p>':'';
  return `${f.length?`<div class="row">${f.map((u,i)=>aBtn(u,f.length>1?`קובץ ${i+1}`:'הקובץ','ghost')).join('')}</div>`:''}${st}
${line('מה הלך טוב',x.good)}${line('מה לשפר',x.improve)}${line('תוכנית פעולה',x.plan)}${upArea(x)}`;
}
const PENDING={};
const UP_ACCEPT='audio/*,video/mp4,.mp4,.m4a,.mp3,.wav,.json,.txt,.vtt,.srt,image/*,application/json,text/plain';
function upArea(x){
  if(!has('iv','Files')||x.closed)return '';
  if(!src?.upload)return https(CFG.siteUrl)?`<p class="small">העלאת הקלטות ותמלולים עובדת <a href="${esc(CFG.siteUrl)}" target="_blank" rel="noopener noreferrer">באתר העצמאי</a>.</p>`:'';
  const id=`up:${x.r}`,b=BUSY[id],p=PENDING[x.r]||[];
  if(b&&b.n)return `<p class="small">מעלה קובץ ${b.i} מתוך ${b.n} · ${Math.round((b.p||0)*100)}%</p>`;
  if(b!=='open')return `${busyNote(id)}<div class="row"><button type="button" data-act="upopen" data-r="${x.r}">העלאת קבצים</button></div>`;
  return `<div class="box"><p><b>העלאת קבצים לראיון</b></p><p class="small">הקלטה, וידאו, תמלול (TXT או JSON) או תמונות. הקבצים נשמרים בתיקייה פרטית ב-Drive שלך, והריצה הבאה תנתח אותם.</p>
<input type="file" multiple accept="${UP_ACCEPT}" data-upfile="${x.r}" aria-label="בחירת קבצים">
${p.length?`<p class="small">נבחרו: ${p.map(f=>`<bdi>${esc(f.name)}</bdi>`).join(', ')}</p>`:''}
${busyNote(id+':err')}<div class="row"><button type="button" class="pop" data-act="upgo" data-r="${x.r}">העלאה</button><button type="button" data-act="upno" data-r="${x.r}">ביטול</button></div></div>`;
}
async function addFileLink(r,link){
  const k='iv',ids=IDS[k].map(n=>colIdx(k,n)).filter(i=>i>=0),c=colIdx(k,'Files'),w=colIdx(k,'Analysed on');
  if(c<0)throw {code:'no_col'};
  const row=(await src.readRange(`${qt(SHEET[k])}!A${r}:${letter(Math.max(...ids,c,w))}${r}`))[0]||[],cur=R[k][r-1]||[];
  if(!row.length)throw {code:'gone'};
  for(const i of ids)if(norm(row[i])!==norm(cur[i]))throw {code:'moved'};
  const list=String(row[c]||'').split(/\n+/).map(t=>t.trim()).filter(Boolean);if(!list.includes(link))list.push(link);
  await src.write(`${qt(SHEET[k])}!${letter(c)}${r}`,[[list.join('\n')]]);cur[c]=list.join('\n');
  if(w>=0&&String(row[w]||'').trim()){await src.write(`${qt(SHEET[k])}!${letter(w)}${r}`,[['']]);cur[w]=''}
  R[k][r-1]=cur;D[k]=rows(R[k]);src.after(k);
}
function renderIv(){
  const el=$('ivList');
  if(!D.iv){el.innerHTML='<p class="empty">קורא…</p>';return}
  const canRm=has('iv','Remove');
  const l=ivLive().filter(x=>!x.removed||BUSY[`iv:${x.r}:Remove`]).sort((a,b)=>a.closed-b.closed||Math.max(0,sIdx(b.stage))-Math.max(0,sIdx(a.stage)));
  el.innerHTML=l.length?l.map(x=>{const si=Math.max(0,sIdx(x.stage)),closed=x.closed,id=`iv:${x.r}:Remove`;
  return `<article class="job${closed?' dim':''}">
<div class="jh"><div><div class="tags">${closed?'<span class="chip">התהליך נסגר</span>':'<span class="chip hot">פתוח</span>'}${x.kind?`<span class="chip">${KIND_HE[x.kind]}</span>`:''}${isDate(x.date)?`<span class="due">${esc(fmtDay(x.date))}</span>`:''}</div>
<h3 dir="auto">${esc(x.role||'תפקיד בלי שם')}</h3><p class="co" dir="auto">${esc(x.company)}</p></div>
<div class="meters">${stageMeter('iv',x.r,x.stage,si,false)}</div>${ivLinks(x)}</div>
<div class="jb">
${line('עדכון אחרון',x.news)}
${line('הצעד הבא',x.next)}
${x.ask?`<p class="ask"><span>שאלה אליך</span><bdi>${esc(x.ask)}</bdi></p>`:''}
${ivReview(x)}
${prepBox(x)}
${dlist([['מתי ואיך הגשת',x.applied],['איפה נמצאה',x.found],['אנשים',x.people],['מה עבד ומה לשנות',x.fs],['נבדק לאחרונה',fmt(x.checked)]])}
${canRm?removeArea(id,x.removed,'להסיר את התהליך מהלשונית? הוא יימחק לגמרי בריצה הבאה.','סומן להסרה. הוא יימחק בריצה הבאה.','הסרה','הסרה'):''}
</div></article>`}).join(''):'<p class="empty">עוד אין ראיונות. משרה שמתקדמת אחרי ״נשלח״ תופיע כאן.</p>';
}
function renderAside(){
  const el=$('asideList');
  if(!D.aside){el.innerHTML='<p class="empty">קורא…</p>';return}
  const canBack=has('aside','Back to Board'),canRm=has('aside','Remove');
  const nrm=asideTop(true).filter(x=>x.removed).length;
  const l=asideTop(S.showRmAside).sort((a,b)=>a.removed-b.removed);
  const head=nrm?`<p class="count">${nrm} הוסרו מכאן <button type="button" class="ghost" data-act="showrmaside" style="min-height:32px;padding:0 10px;font-size:14px">${S.showRmAside?'הסתרה':'הצגה'}</button></p>`:'';
  el.innerHTML=head+(l.length?l.map(x=>{const bid=`aside:${x.r}:Back to Board`,rid=`aside:${x.r}:Remove`;
  let ctl='';
  if(BUSY[bid]==='busy'||BUSY[rid]==='busy')ctl='<p class="small">שומר בגיליון…</p>';
  else if(x.removed)ctl=`<div class="box"><p>${esc(rmLabel(x.rm))}: הוסרה מכל הרשימות. הריצה הבאה תמחק אותה מהגיליון.</p><div class="row"><button type="button" data-act="unmark" data-id="${esc(rid)}">ביטול הסימון</button>${canBack?`<button type="button" class="pop" data-act="back" data-id="${esc(bid)}">החזרה ללוח במקום</button>`:''}</div></div>`;
  else if(x.back&&BUSY[rid]!=='confirm')ctl=`<div class="box"><p>תחזור ללוח בריצה הבאה.</p><div class="row"><button type="button" data-act="unmark" data-id="${esc(bid)}">ביטול</button>${canRm?`<button type="button" class="warn" data-act="ask" data-id="${esc(rid)}">הסרה במקום</button>`:''}</div></div>`;
  else if(BUSY[rid]==='confirm')ctl=`<div class="box"><p>למה להסיר את המשרה?</p><div class="row"><button type="button" class="pop" data-act="asrm" data-v="inactive" data-id="${esc(rid)}">משרה לא פעילה</button><button type="button" class="pop" data-act="asrm" data-v="nofit" data-id="${esc(rid)}">משרה לא מתאימה</button><button type="button" data-act="no" data-id="${esc(rid)}">ביטול</button></div><p class="small">המשרה תרד מכל הרשימות.</p></div>`;
  else ctl=`${busyNote(bid)}${busyNote(rid)}<div class="row">${canBack?`<button type="button" class="pop" data-act="back" data-id="${esc(bid)}">החזרה ללוח</button>`:''}${canRm?`<button type="button" class="warn" data-act="ask" data-id="${esc(rid)}">הסרה</button>`:''}</div>`;
  return `<article class="job${x.removed?' dim':''}">
<div class="jh"><div>${x.removed?`<div class="tags"><span class="chip hot">${esc(rmLabel(x.rm))}</span></div>`:''}<h3 dir="auto">${esc(x.role||'תפקיד בלי שם')}</h3><p class="co" dir="auto">${esc(x.company)}</p>${x.loc?`<p class="meta"><bdi>${esc(x.loc)}</bdi></p>`:''}</div>
<div class="meters">${meter('התאמה לקורות החיים',x.match)}</div>
<div class="links">${aBtn(x.link,'המודעה')}</div></div>
<div class="jb">${line('למה היא כאן',x.reason||'לא נכתבה סיבה')}
${canBack||canRm?ctl:''}
</div></article>`}).join(''):'<p class="empty">אין משרות בצד.</p>');
}
function renderGaps(){
  const el=$('gapList');
  if(!D.gaps){el.innerHTML='<p class="empty">קורא…</p>';return}
  const g=gaps(),T=D.study?topics():[];
  el.innerHTML=g.length?g.map((x,i)=>`<article class="gap">
<div class="rank">${esc(x.rank??i+1)}</div>
<h3 dir="auto">${esc(x.name)}</h3>
${(x.text||x.why)?`<p dir="auto">${esc(x.text||x.why)}</p>`:''}
${(()=>{const t=topicForGap(x,T);return t?`${meter('התקדמות בלימוד',t.pct)}<div class="row"><a class="btn ghost" href="#study-${esc(t.route)}">ללמוד את הנושא</a></div>`:x.prog!=null?meter('התקדמות בלימוד',x.prog):''})()}
</article>`).join(''):'<p class="empty">עוד לא נכתבו פערים.</p>';
  const w=g.find(x=>x.week)?.week;
  $('gapLead').textContent='עשר המיומנויות החשובות והריאליות ביותר ללמוד עכשיו, מהחשובה ביותר. הרשימה מתעדכנת בכל יום ראשון ב-6:00, אחרי סקירת כל המשרות.'+(w?` העדכון האחרון: ${fmt(w)}.`:'');
}
const SESS={morning:'בוקר',evening:'ערב',noon:'צהריים',afternoon:'אחר הצהריים'};
function translateLink(u,lang){
  if(!https(u)||isYouTube(u)||/\.il$/.test(host(u))||/\/he(-il)?(\/|$)/i.test(pathOf(u))||/עברית|hebrew/i.test(lang||''))return '';
  return `<a href="${esc('https://translate.google.com/translate?sl=auto&tl=iw&u='+encodeURIComponent(String(u).trim()))}" target="_blank" rel="noopener noreferrer">תרגום לעברית</a>`;
}
function sourceLine(name,u,lang){
  if(!https(u))return name?`<p dir="auto">${esc(name)}</p>`:'';
  const tl=translateLink(u,lang);
  return `<p><a href="${esc(String(u).trim())}" target="_blank" rel="noopener noreferrer" dir="auto">${esc(name||host(u))}</a>${lang?` <span class="hint">(${esc(lang)})</span>`:''}${tl?` · ${tl}`:''}${isYouTube(u)?'<br><span class="hint">כתוביות בעברית: גלגל השיניים בנגן ← כתוביות ← תרגום אוטומטי ← עברית</span>':''}</p>`;
}
function moreSources(t){
  return String(t||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>{const p=s.split('|').map(x=>x.trim());const u=p.find(https)||'';const name=p.find(x=>x&&!https(x))||'';const lang=p.length>2?p[p.length-1]:'';return sourceLine(name,u,https(lang)?'':lang)}).join('');
}
function topicCard(t,open){
  const busy=BUSY['topic:'+t.name],mid=`topic:${t.name}:manual`,canManual=t.row&&has('study','Manual progress');
  const subs=t.subs.map(g=>{const d=g.ss.filter(x=>isDone(x.status)).length,sp=`${t.name}|${g.name}`,b=BUSY['sprint:'+sp];
    const segs=g.ss.map((x,i)=>has('study','Status')&&b!=='busy'?`<button type="button" class="${isDone(x.status)?'on':''}" data-act="sprint" data-sp="${esc(sp)}" data-i="${i+1}" aria-label="סימון עד מפגש ${i+1}: ${esc(x.goal)}" title="מפגש ${i+1}"></button>`:`<i class="${isDone(x.status)?'on':''}"></i>`).join('');
    return `<div class="sub"><p class="small" dir="auto">${esc(g.name||'מפגשים')} · ${d} מתוך ${g.ss.length}${b==='busy'?' · שומר…':''}</p><div class="meter ${tone(g.ss.length?100*d/g.ss.length:0)}"><div class="steps">${segs}</div></div>${b&&b.err?`<p class="err">${esc(b.err)}</p>`:''}</div>`}).join('');
  const how=t.manual!=null?'לפי המספר שקבעת':t.ss.length?`${t.done} מתוך ${t.ss.length} מפגשים`:'';
  return `<article class="card topic" id="topic-${esc(t.route)}">
<p class="small">נושא ${t.i+1}${t.ss.length?` · ${t.ss.length} מפגשים`:''}</p><h3 dir="auto">${esc(t.gap||t.name)}</h3>
<div class="meter ${tone(t.pct)}"><span class="lbl">התקדמות${how?`: <b>${esc(how)}</b>`:''}${busy==='busy'?' · שומר…':''}</span><div class="bar"><i style="width:${clamp(t.pct)}%"></i></div><b>${Math.round(t.pct)}%</b></div>
${busy&&busy.err?`<p class="err">${esc(busy.err)}</p>`:''}
${subs}
${open&&canManual?`<div class="box manual"><p class="small">אפשר לקבוע את ההתקדמות בעצמך. המספר שלך גובר על החישוב מהבחנים.</p><div class="row"><input type="number" min="0" max="100" inputmode="numeric" data-draft="${esc(mid)}" value="${esc(S.drafts[mid]??(t.manual??''))}" aria-label="התקדמות באחוזים" style="max-width:120px"><button type="button" class="pop" data-act="manual" data-t="${esc(t.name)}">שמירה</button>${t.manual!=null?`<button type="button" class="ghost" data-act="manual" data-t="${esc(t.name)}" data-clear="1">חזרה לחישוב</button>`:''}</div></div>`:''}
<div class="row">${open?'<a class="btn ghost" href="#study-plan">כל הנושאים</a>':`<a class="btn" href="#study-${esc(t.route)}">פתיחת הנושא</a>`}</div>
</article>`;
}
function quizBox(x,m){
  const q=quizOf(m);if(!q.length)return '';
  const st=(S.quiz||{})[x.n]||{a:[]},ans=st.a||[],n=q.length,got=q.filter((y,i)=>ans[i]===y.answer).length,all=q.every((y,i)=>ans[i]!=null),need=Math.ceil(n*2/3),pass=all&&got>=need;
  return `<details class="play"${all||ans.length||S.openPlay===x.n+':q'?' open':''} data-play="${esc(x.n)}:q"><summary>בוחן (${n} שאלות)</summary>
${q.map((y,i)=>{const c=ans[i];return `<div class="qz"><p dir="auto"><b>${i+1}.</b> ${esc(y.q)}</p><div class="opts">${y.options.map((o,j)=>{const cls=c==null?'':j===y.answer?' ok':j===c?' bad':'';return `<button type="button" class="opt${cls}" data-act="qz" data-n="${esc(x.n)}" data-q="${i}" data-o="${j}"${c!=null?' disabled':''} dir="auto">${esc(o)}</button>`}).join('')}</div>${c!=null?`<p class="small" dir="auto">${c===y.answer?'נכון.':'לא נכון.'} ${esc(y.why||'')}</p>`:''}</div>`}).join('')}
${all?`<p class="${pass?'pass':'err'}">ענית נכון על ${got} מתוך ${n}. ${pass?(isDone(x.status)?'עברת, והמפגש מסומן כבוצע.':'עברת.'):`צריך ${need} נכונות כדי לסמן את המפגש.`}</p><div class="row"><button type="button" class="ghost" data-act="qzreset" data-n="${esc(x.n)}">בוחן מחדש</button></div>`:''}
${busyNote(`study:${x.r}:Status`)}
</details>`;
}
function gameBox(x,m){
  const g=gameOf(m);if(!g)return '';
  const st=(S.game||{})[x.n]||{},won=g.type==='match'?(st.ok||[]).length===g.pairs.length:(st.got||[]).length===g.items.length;
  let body='';
  if(g.type==='match'){
    const L=seeded(g.pairs.length,x.n+'L'),Rt=seeded(g.pairs.length,x.n+'R'),ok=new Set(st.ok||[]);
    body=`<p class="small">לוחצים על מושג, ואז על ההסבר שלו.</p><div class="match"><div>${L.map(i=>`<button type="button" class="tile${ok.has(i)?' ok':st.sel===i?' sel':''}" data-act="gm" data-n="${esc(x.n)}" data-side="l" data-i="${i}"${ok.has(i)?' disabled':''} dir="auto">${esc(g.pairs[i][0])}</button>`).join('')}</div><div>${Rt.map(i=>`<button type="button" class="tile${ok.has(i)?' ok':''}" data-act="gm" data-n="${esc(x.n)}" data-side="r" data-i="${i}"${ok.has(i)?' disabled':''} dir="auto">${esc(g.pairs[i][1])}</button>`).join('')}</div></div>`;
  }else{
    const got=st.got||[],left=seeded(g.items.length,x.n+'O').filter(i=>!got.includes(i));
    body=`<p class="small">לוחצים על השלבים לפי הסדר הנכון.</p>${got.length?`<ol class="seq">${got.map(i=>`<li dir="auto">${esc(g.items[i])}</li>`).join('')}</ol>`:''}<div class="opts">${left.map(i=>`<button type="button" class="tile" data-act="gm" data-n="${esc(x.n)}" data-side="o" data-i="${i}" dir="auto">${esc(g.items[i])}</button>`).join('')}</div>`;
  }
  return `<details class="play"${st.t||S.openPlay===x.n+':g'?' open':''} data-play="${esc(x.n)}:g"><summary>משחק${g.type==='match'?': התאמה':': סדר נכון'}</summary>${body}
${st.miss&&!won?`<p class="small">${esc(st.miss)}</p>`:''}${won?'<p class="pass">כל הכבוד, הכל נכון.</p>':''}
${st.t?`<div class="row"><button type="button" class="ghost" data-act="gmreset" data-n="${esc(x.n)}">משחק מחדש</button></div>`:''}</details>`;
}
function prepNote(m){
  if(!has('material','Quiz')&&!has('material','Game'))return '';
  const q=has('material','Quiz')&&!quizOf(m).length,g=has('material','Game')&&!gameOf(m);
  if(!q&&!g)return '';
  return `<p class="small">${q&&g?'הבוחן והמשחק למפגש הזה עוד בהכנה.':q?'הבוחן למפגש הזה עוד בהכנה.':'המשחק למפגש הזה עוד בהכנה.'}${q?' בינתיים אפשר לסמן ״סיימתי״ כשמסיימים, וזה נספר בהתקדמות.':''}</p>`;
}
function sessionCard(x,M,t){
  const d=isDone(x.status),m=M[x.n]||{},id=`study:${x.r}:Status`,canMark=has('study','Status'),sp=splitSession(x.session);
  return `<article class="card">
<div class="row">${isDate(x.date)?`<span class="chip${x.date.slice(0,10)===t?' today':''}">${esc(fmtDay(x.date))}${sp.when?` · ${esc(SESS[norm(sp.when)]||sp.when)}`:''}</span>`:sp.when?`<span class="chip">${esc(SESS[norm(sp.when)]||sp.when)}</span>`:''}${d?'<span class="chip ok">בוצע</span>':''}</div>
<p class="small" dir="auto">${esc([sp.sp||x.sprint,x.gap].filter(Boolean).join(' · '))}</p>
<h3 dir="auto">${esc(x.goal)}</h3>
${line('מה עושים',x.todo)}
${line('גרסה ליום קשה',x.hard)}
${line('איך יודעים שסיימתי',x.proof)}
${x.src||m.more?`<div class="src">${sourceLine('המקור',x.src,'')}${moreSources(m.more)}</div>`:''}
${m.text?`<details><summary>חומר לימוד</summary><div class="material" dir="auto">${esc(m.text)}</div></details>`:''}
${quizBox(x,m)}${gameBox(x,m)}${prepNote(m)}
${m.test?`<details><summary>תרגיל</summary><div class="material" dir="auto">${esc(m.test)}</div>${m.answers?`<details><summary>תשובה</summary><div class="material" dir="auto">${esc(m.answers)}</div></details>`:''}</details>`:''}
${canMark?`<div class="row"><button type="button" class="done-btn" data-act="done" data-id="${esc(id)}" data-v="${d?'':'Done'}" aria-pressed="${d}"${BUSY[id]==='busy'?' disabled':''}>${d?'בוצע ✓':'סימון: סיימתי'}</button></div>${busyNote(id)}`:''}
</article>`;
}
function renderStudy(){
  if(!D.study){$('sprintList').innerHTML='<p class="empty">קורא…</p>';$('sessionList').innerHTML='';$('studyPills').innerHTML='';return}
  const {sessions}=studyData(),M=material(),T=topics(),t=todayStr();
  const cur=S.topic?T.find(x=>x.route===S.topic):null;
  if(cur){
    $('sprintList').innerHTML=topicCard(cur,true);$('studyPills').innerHTML='';
    $('sessionList').innerHTML=cur.subs.map(g=>`<h3 class="subh" dir="auto">${esc(g.name||'מפגשים')}</h3>${g.ss.map(x=>sessionCard(x,M,t)).join('')}`).join('')||'<p class="empty">עוד אין מפגשים בנושא הזה.</p>';
    return;
  }
  const main=T.slice(0,5),late=T.slice(5);
  $('sprintList').innerHTML=main.map(x=>topicCard(x,false)).join('')+(late.length?`<article class="card later"><p class="small">נושאים שכמעט סיימת</p>${late.map(x=>`<p><a href="#study-${esc(x.route)}" dir="auto">${esc(x.gap||x.name)}</a> · ${Math.round(x.pct)}%</p>`).join('')}</article>`:'');
  const names=new Set(main.map(x=>x.name));
  const inPlan=sessions.filter(x=>!names.size||names.has(x.sprint));
  const open=inPlan.filter(x=>!isDone(x.status));
  const next=open.filter(x=>!isDate(x.date)||x.date.slice(0,10)>=t).slice(0,6);
  const list=S.studyAll?inPlan:next;
  $('studyPills').innerHTML=`<button type="button" data-act="studyv" data-v="next" aria-pressed="${!S.studyAll}">המפגשים הבאים</button><button type="button" data-act="studyv" data-v="all" aria-pressed="${!!S.studyAll}">כל ${inPlan.length} המפגשים</button>`;
  $('sessionList').innerHTML=list.length?list.map(x=>sessionCard(x,M,t)).join(''):`<p class="empty">${sessions.length?'לא נשארו מפגשים מהיום והלאה.':'עוד אין מפגשי לימוד.'}</p>`;
}
/* the topic's percent goes to Auto progress (%), next to its key in the summary block */
async function writeTopic(name,pairs){
  const {sprints,s2}=studyData(),tp=sprints.find(x=>x.name===name);if(!tp||s2<0)throw {code:'gone'};
  const cols=pairs.map(([n])=>colIdx('study',n));if(cols.some(c=>c<0))throw {code:'no_col'};
  const r=tp.row,row=(await src.readRange(`${qt(SHEET.study)}!A${r}:${letter(Math.max(s2,...cols))}${r}`))[0]||[];
  if(norm(row[s2])!==norm(name))throw {code:'moved'};
  const cur=R.study[r-1]||[];
  for(let i=0;i<pairs.length;i++){await src.write(`${qt(SHEET.study)}!${letter(cols[i])}${r}`,[[pairs[i][1]]]);cur[cols[i]]=pairs[i][1]}
  R.study[r-1]=cur;D.study=rows(R.study);src.after('study');
}
async function syncAuto(name){
  if(!has('study','Auto progress'))return;
  const t=topics().find(x=>x.name===name);if(!t||t.calc==null||t.auto===t.calc)return;
  try{await writeTopic(name,[['Auto progress (%)',t.calc]])}catch(e){}
}
function renderGolden(){
  const el=$('goldList');
  if(!D.golden){el.innerHTML='<p class="empty">קורא…</p>';$('goldCount').textContent='';return}
  const l=golden(),canTag=has('golden','Your tags'),canScore=has('golden','Your score');
  const done=l.filter(x=>x.score).length;
  $('goldCount').textContent=`דירגת ${done} מתוך ${l.length} משרות.`;
  el.innerHTML=l.length?l.map(x=>{const id=`golden:${x.r}`,dr=S.drafts[id]||{};
    const sc=dr.score??x.score,nt=dr.note??x.note,tg=dr.tags??x.tags,picked=new Set(String(tg||'').split(',').map(s=>s.trim()).filter(Boolean));
    return `<article class="job">
<div class="jh"><div><div class="tags">${x.n?`<span class="pri">#${esc(x.n)}</span>`:''}${x.score?`<span class="chip ok">דירגת: ${esc(x.score)}</span>`:'<span class="chip">עוד לא דורג</span>'}</div>
<h3 dir="auto">${esc(x.role)}</h3><p class="co" dir="auto">${esc(x.company)}</p><p class="meta"><bdi>${esc([x.track,x.level,x.loc].filter(Boolean).join(' · '))}</bdi></p></div>
<div>${x.score&&x.sys?`<p class="small">ציון המערכת: <bdi>${esc(x.sys)}</bdi></p>`:''}</div>
<div class="links">${aBtn(x.link,'המודעה')}</div></div>
<div class="jb">${line('מה המודעה דורשת',x.asks)}
${x.swap?`<p class="ask"><span>הצעה להחלפה במשרה שמייצגת אותך יותר</span><bdi>${esc(x.swap)}</bdi></p>`:''}
${canScore?`<div class="gform">
<label>הציון שלך (1 עד 100)<span class="score"><input type="range" id="gr-${x.r}" min="1" max="100" value="${esc(num(sc)??50)}" data-gold="${x.r}" data-f="score" aria-label="הציון שלך"><input type="number" id="gn-${x.r}" min="1" max="100" inputmode="numeric" value="${esc(sc??'')}" data-gold="${x.r}" data-f="score" placeholder="–"></span></label>
${canTag?`<div><p class="small" style="color:var(--jmute)">תגיות</p><div class="tagset">${TAGS.filter(t=>!FIT_TAGS.includes(t)||!FIT_TAGS.some(f=>f!==t&&picked.has(f))).map(t=>`<button type="button" data-act="tag" data-r="${x.r}" data-t="${esc(t)}" aria-pressed="${picked.has(t)}">${esc(t)}</button>`).join('')}</div>
<input type="text" id="gt-${x.r}" value="${esc(tg||'')}" data-gold="${x.r}" data-f="tags" placeholder="תגיות משלך, מופרדות בפסיק" style="margin-top:8px"></div>`:''}
<label>הערה<textarea id="gx-${x.r}" data-gold="${x.r}" data-f="note" placeholder="מה הכריע את הציון?">${esc(nt||'')}</textarea></label>
<div class="row"><button type="button" class="pop" data-act="gsave" data-r="${x.r}"${BUSY[id]==='busy'?' disabled':''}>שמירה</button></div>${busyNote(id)}
</div>`:''}
</div></article>`}).join(''):'<p class="empty">עוד אין משרות בסט הזהב.</p>';
}

/* ---------- data sources ---------- */
function stageUse(st){
  const k=norm(st.key),h=norm(st.he);
  const b=jobs().filter(j=>!j.gone&&(norm(j.status)===k||norm(j.status)===h)),v=interviews().filter(x=>!x.removed&&(norm(x.stage)===k||norm(x.stage)===h));
  const ks=new Set([...b,...v].map(x=>x.id?'i:'+norm(x.id):'k:'+jobKey(x.company,x.role)));
  return {b,v,n:ks.size};
}
function renderStages(){
  const el=$('stageEdit');
  if(!D.stages){el.innerHTML='<p class="empty">קורא…</p>';return}
  if(!has('stages','Key')){el.innerHTML='<p class="empty">לשונית השלבים עוד לא קיימת בגיליון.</p>';return}
  const L=stageList().filter(x=>x.r),bz=BUSY.stages;
  const busy=bz==='busy'?'<p class="small">שומר בגיליון…</p>':bz&&bz.err?`<p class="err">${esc(bz.err)}</p>`:'';
  el.innerHTML=busy+L.map((x,i)=>{
    const u=stageUse(x),id=`stg:${x.r}`,keep=KEEP_STAGES.includes(norm(x.key)),del=BUSY[id+':del'];
    const name=S.drafts[id]??x.he,others=L.filter(y=>y.r!==x.r);
    let box='';
    if(del==='open')box=u.n?`<div class="box"><p>${u.n===1?'משרה אחת נמצאת':u.n+' משרות נמצאות'} בשלב הזה. לאן להעביר ${u.n===1?'אותה':'אותן'} לפני המחיקה?</p>
<label><span>שלב חדש</span><select id="stto-${x.r}">${others.map(y=>`<option value="${esc(y.key)}">${esc(y.he)}</option>`).join('')}</select></label>
<div class="row"><button type="button" class="warn" data-act="stdelgo" data-r="${x.r}">העברה ומחיקת השלב</button><button type="button" data-act="no" data-id="${id}:del">ביטול</button></div></div>`
      :`<div class="box"><p>למחוק את השלב ״${esc(x.he)}״? אין בו משרות כרגע.</p><div class="row"><button type="button" class="warn" data-act="stdelgo" data-r="${x.r}">מחיקה</button><button type="button" data-act="no" data-id="${id}:del">ביטול</button></div></div>`;
    return `<article class="card stg">
<div class="sh"><span class="pri">${i+1}</span>
<label class="nm"><span>שם השלב</span><input data-draft="${id}" value="${esc(name)}" maxlength="40"></label>
<label><span>סימון על הפס</span><select data-stkind="${x.r}"><option value=""${!x.kind?' selected':''}>בלי סימון</option><option value="interview"${x.kind==='interview'?' selected':''}>ראיון</option><option value="test"${x.kind==='test'?' selected':''}>מבחן</option></select></label></div>
<div class="row"><button type="button" class="pop" data-act="stname" data-r="${x.r}">שמירת השם</button>
<button type="button" data-act="stmove" data-r="${x.r}" data-d="-1"${i?'':' disabled'} aria-label="הזזה למעלה">למעלה</button>
<button type="button" data-act="stmove" data-r="${x.r}" data-d="1"${i<L.length-1?'':' disabled'} aria-label="הזזה למטה">למטה</button>
${keep?'':`<button type="button" class="warn" data-act="stdel" data-r="${x.r}">מחיקה</button>`}
<span class="small">${u.n?(u.n===1?'משרה אחת בשלב הזה':u.n+' משרות בשלב הזה'):'אין משרות בשלב הזה'}</span></div>
${keep?'<p class="small">הריצות צריכות את השלב הזה, אז אפשר רק לשנות לו שם ומקום.</p>':''}
${box}</article>`}).join('')+`<article class="card stg"><h3>שלב חדש</h3>
<div class="sh"><label class="nm"><span>שם השלב</span><input data-draft="stg:new" value="${esc(S.drafts['stg:new']||'')}" maxlength="40" placeholder="למשל: ראיון עם המנכ״ל"></label>
<label><span>סימון על הפס</span><select data-dsel="stg:newkind"><option value="">לפי השם</option><option value="interview"${S.drafts['stg:newkind']==='interview'?' selected':''}>ראיון</option><option value="test"${S.drafts['stg:newkind']==='test'?' selected':''}>מבחן</option><option value="none"${S.drafts['stg:newkind']==='none'?' selected':''}>בלי סימון</option></select></label></div>
<div class="row"><button type="button" class="pop" data-act="stadd">הוספה בסוף הרשימה</button></div></article>`;
}
async function stageOrder(L){
  for(let i=0;i<L.length;i++)if(L[i].order!==i+1)await writeCells('stages',L[i].r,[['Order',i+1]]);
}
function mcpSource(mcp){
  const SRV='Google Sheets';let unsub=[];
  return {
    kind:'claude',
    async start(onData,onErr){
      this.stop();
      onData('board',valuesOf(payloadOf(await mcp.callTool(SRV,'get_values',{spreadsheetId:SID,range:rangeOf('board')}))),Date.now());
      for(const k of KEYS){
        try{unsub.push(mcp.watchTool(SRV,'get_values',{spreadsheetId:SID,range:rangeOf(k)},ev=>{
          if(ev.type==='data')onData(k,valuesOf(payloadOf(ev.result)),ev.result?.cache?.storedAt||Date.now());else onErr(k,ev.error);
        },{cache:{staleTime:300000},refetchInterval:900000}))}catch(e){onErr(k,e)}}
    },
    stop(){unsub.forEach(u=>{try{u()}catch(e){}});unsub=[]},
    refresh(){return mcp.invalidate(SRV,'get_values')},
    async readRange(range){return valuesOf(payloadOf(await mcp.callTool(SRV,'get_values',{spreadsheetId:SID,range},{cache:false})))},
    async write(range,values){await mcp.callTool(SRV,'update_values',{spreadsheetId:SID,range,values})},
    after(k){mcp.invalidate(SRV,'get_values',{spreadsheetId:SID,range:rangeOf(k)}).catch(()=>{})}
  };
}
function googleSource(){
  const API='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(SID);
  const SCOPE='https://www.googleapis.com/auth/spreadsheets';
  let token=null,exp=0,timer=0,titles=null,client=null,cb=null,gis=null,onTok=null,onTokErr=null;
  const DSCOPE='https://www.googleapis.com/auth/drive.file',DAPI='https://www.googleapis.com';
  let dtok=null,dexp=0,dclient=null,onD=null,onDErr=null;
  try{const t=JSON.parse(sessionStorage.getItem('jobboard.tok')||'null');if(t&&t.exp>Date.now()+60000){token=t.token;exp=t.exp}}catch(e){}
  try{const t=JSON.parse(sessionStorage.getItem('jobboard.dtok')||'null');if(t&&t.exp>Date.now()+60000){dtok=t.token;dexp=t.exp}}catch(e){}
  const driveReady=()=>!!dtok&&Date.now()<dexp-30000;
  async function dfail(r){
    if(r.status===401){dtok=null;try{sessionStorage.removeItem('jobboard.dtok')}catch(e){}return {code:'drive_signin'}}
    let t='';try{t=await r.text()}catch(e){}
    if(r.status===403&&/accessNotConfigured|SERVICE_DISABLED|has not been used|is disabled/i.test(t))return {code:'drive_api_off'};
    if(r.status===403&&/insufficient/i.test(t))return {code:'drive_signin'};
    return {code:'upload_failed',status:r.status};
  }
  async function dapi(path,opt={}){
    if(!driveReady())throw {code:'drive_signin'};
    const r=await fetch(DAPI+path,{...opt,headers:{Authorization:'Bearer '+dtok,'Content-Type':'application/json; charset=UTF-8',...(opt.headers||{})}});
    if(!r.ok)throw await dfail(r);
    return r;
  }
  async function folder(){
    const FK='jobboard.folder';let id='';try{id=localStorage.getItem(FK)||''}catch(e){}
    if(id){try{const f=await (await dapi('/drive/v3/files/'+encodeURIComponent(id)+'?fields=id,trashed')).json();if(f.id&&!f.trashed)return id}catch(e){if(e.code!=='upload_failed')throw e}}
    const name='לוח המשרות - קבצי ראיונות';
    const q=encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${name}' and trashed=false`);
    const l=await (await dapi('/drive/v3/files?q='+q+'&fields=files(id)&spaces=drive')).json();
    id=l.files?.[0]?.id||(await (await dapi('/drive/v3/files?fields=id',{method:'POST',body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder'})})).json()).id;
    try{localStorage.setItem(FK,id)}catch(e){}
    return id;
  }
  function loadGis(){
    if(gis)return gis;
    gis=new Promise((res,rej)=>{if(window.google?.accounts?.oauth2)return res();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=()=>res();s.onerror=()=>{gis=null;rej({code:'gis_failed'})};document.head.appendChild(s)});
    return gis;
  }
  async function api(path,opt={}){
    if(!token||Date.now()>exp-30000)throw {code:'signin_needed'};
    const r=await fetch(API+path,{...opt,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
    if(r.status===401){token=null;try{sessionStorage.removeItem('jobboard.tok')}catch(e){}throw {code:'signin_needed'}}
    if(r.status===403)throw {code:'no_access'};
    if(r.status===404)throw {code:'not_found'};
    if(r.status===429)throw {code:'rate_limited',retryable:true};
    if(!r.ok)throw {code:'tool_error',status:r.status};
    return r.json();
  }
  async function loadAll(){
    if(!titles){const m=await api('?fields=sheets.properties.title');titles=new Set((m.sheets||[]).map(s=>s.properties?.title))}
    const ks=KEYS.filter(k=>titles.has(SHEET[k]));
    const d=await api('/values:batchGet?'+ks.map(k=>'ranges='+encodeURIComponent(rangeOf(k))).join('&'));
    const now=Date.now();
    (d.valueRanges||[]).forEach((vr,i)=>cb.onData(ks[i],vr.values||[],now));
    KEYS.filter(k=>!titles.has(SHEET[k])).forEach(k=>cb.onData(k,[],now));
  }
  return {
    kind:'google',
    signedIn:()=>!!token&&Date.now()<exp-30000,
    prepare:loadGis,
    signIn(){
      /* must run inside the click, so the browser lets the pop-up open */
      return new Promise((res,rej)=>{
        if(!window.google?.accounts?.oauth2){loadGis().catch(()=>{});return rej({code:'gis_failed'})}
        client=client||google.accounts.oauth2.initTokenClient({client_id:CFG.googleClientId,scope:SCOPE,callback:r=>onTok&&onTok(r),error_callback:e=>onTokErr&&onTokErr(e)});
        onTok=r=>{if(r.error)return rej({code:'signin_failed'});token=r.access_token;exp=Date.now()+(Number(r.expires_in)||3600)*1000;try{sessionStorage.setItem('jobboard.tok',JSON.stringify({token,exp}))}catch(e){}res()};
        onTokErr=e=>rej({code:e?.type==='popup_closed'?'popup_closed':'signin_failed'});
        client.requestAccessToken({prompt:token?'':'select_account'});
      });
    },
    signOut(){if(window.google?.accounts?.oauth2){if(token)google.accounts.oauth2.revoke(token,()=>{});if(dtok)google.accounts.oauth2.revoke(dtok,()=>{})}token=null;exp=0;dtok=null;dexp=0;try{sessionStorage.removeItem('jobboard.tok');sessionStorage.removeItem('jobboard.dtok')}catch(e){}this.stop()},
    async start(onData,onErr){
      cb={onData,onErr};this.stop();
      await loadAll();
      timer=setInterval(()=>{if(document.visibilityState==='visible')loadAll().catch(e=>onErr('all',e))},300000);
    },
    stop(){clearInterval(timer);timer=0},
    refresh(){titles=null;return loadAll()},
    async readRange(range){return (await api('/values/'+encodeURIComponent(range))).values||[]},
    driveReady,
    driveSignIn(){
      /* must run inside the click, so the browser lets the pop-up open */
      return new Promise((res,rej)=>{
        if(!window.google?.accounts?.oauth2){loadGis().catch(()=>{});return rej({code:'gis_failed'})}
        dclient=dclient||google.accounts.oauth2.initTokenClient({client_id:CFG.googleClientId,scope:DSCOPE,callback:r=>onD&&onD(r),error_callback:e=>onDErr&&onDErr(e)});
        onD=r=>{
          if(r.error)return rej({code:'drive_denied'});
          const ok=google.accounts.oauth2.hasGrantedAllScopes?google.accounts.oauth2.hasGrantedAllScopes(r,DSCOPE):String(r.scope||DSCOPE).includes(DSCOPE);
          if(!ok)return rej({code:'drive_denied'});
          dtok=r.access_token;dexp=Date.now()+(Number(r.expires_in)||3600)*1000;try{sessionStorage.setItem('jobboard.dtok',JSON.stringify({token:dtok,exp:dexp}))}catch(e){}res();
        };
        onDErr=e=>rej({code:e?.type==='popup_closed'?'popup_closed':'drive_denied'});
        dclient.requestAccessToken({prompt:''});
      });
    },
    async upload(file,name,onProgress){
      const parent=await folder(),type=file.type||'application/octet-stream';
      const r=await dapi('/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink',{method:'POST',headers:{'X-Upload-Content-Type':type,'X-Upload-Content-Length':String(file.size)},body:JSON.stringify({name,parents:[parent]})});
      const loc=r.headers.get('Location');
      if(!loc||!/^https:\/\/www\.googleapis\.com\//.test(loc))throw {code:'upload_failed'};
      const f=await new Promise((res,rej)=>{
        const x=new XMLHttpRequest();x.open('PUT',loc);x.setRequestHeader('Content-Type',type);
        x.upload.onprogress=e=>{if(e.lengthComputable&&onProgress)onProgress(e.loaded/e.total)};
        x.onload=()=>{if(x.status>=200&&x.status<300){try{res(JSON.parse(x.responseText))}catch(e){rej({code:'upload_failed'})}}else rej({code:x.status===401?'drive_signin':'upload_failed'})};
        x.onerror=()=>rej({code:'upload_failed'});x.send(file);
      });
      if(!f?.id)throw {code:'upload_failed'};
      return https(f.webViewLink)?f.webViewLink:'https://drive.google.com/file/d/'+encodeURIComponent(f.id)+'/view';
    },
    async write(range,values){await api('/values/'+encodeURIComponent(range)+'?valueInputOption=RAW',{method:'PUT',body:JSON.stringify({range,majorDimension:'ROWS',values})})},
    after(){}
  };
}
function take(k,v,at){
  R[k]=v;D[k]=rows(v);T[k]=at||Date.now();
  if(k==='board'){err=null;stale=false}
  render();
}
const DROP=['needs_reauth','server_not_connected','selection_required','server_not_found','not_in_manifest','blocked_by_policy','not_granted','consent_required','user_changed','capability_disabled','capability_removed','signin_needed','no_access'];
function onErr(k,e){
  const c=e?.code;
  if(OPTIONAL.has(k)&&!DROP.includes(c)){R[k]=[];D[k]=[];return}
  if(c==='rate_limited'){src?.stop();setErr(e);return}
  if(DROP.includes(c)){for(const x in D)delete D[x];setErr(e);return}
  if(c==='approval_required'){setErr(e);return}
  stale=true;render();
}
async function boot(){
  if(!SID){setErr({code:'noconfig'});return}
  if(!src){
    let mcp=null;
    if(window.claude?.use){try{mcp=await window.claude.use('mcp')}catch(e){mcp=null}}
    if(mcp)src=mcpSource(mcp);
    else if(window.claude?.use){setErr({code:'nomcp'});return}
    else if(CFG.googleClientId)src=googleSource();
    else{setErr({code:'noconfig'});return}
  }
  $('sheet').href='https://docs.google.com/spreadsheets/d/'+encodeURIComponent(SID)+'/edit';$('sheet').hidden=false;
  if(src.kind==='google'){
    $('signout').hidden=!src.signedIn();
    if(!src.signedIn()){src.prepare().catch(()=>{});setErr({code:'signin_needed'});return}
  }
  try{await src.start(take,onErr)}catch(e){setErr(e)}
}
async function refresh(){
  if(err||!src){err=null;stale=false;render();return boot()}
  $('sub').textContent='מרענן…';
  try{await src.refresh()}catch(e){onErr('all',e)}
  renderBand();
}

/* ---------- writing one cell, after checking the row is still the same job ---------- */
const IDS={board:['Job ID','Company','Role'],iv:['Company','Role'],tcv:['Job ID','Company','Role'],aside:['Job ID','Company','Role'],golden:['#','Company','Role'],study:['#','One goal'],stages:['Key']};
const WMSG={approval_required:'השינוי צריך את האישור שלך. אפשר ללחוץ שוב ולאשר.',not_in_manifest:'לדף הזה אין הרשאה לשנות את הגיליון.',blocked_by_policy:'שינוי הגיליון לא זמין לדף הזה.',needs_reauth:'צריך להתחבר שוב ל-Google Sheets.',signin_needed:'צריך להתחבר שוב עם Google.',no_access:'לחשבון הזה אין הרשאת עריכה בגיליון.',moved:'הגיליון השתנה מאז שהדף נטען, אז לא שמרתי כלום. הדף מתרענן, ואפשר לנסות שוב.',gone:'השורה הזו כבר לא נמצאת בגיליון.',no_col:'העמודה הזו עוד לא קיימת בגיליון.',drive_denied:'לא קיבלתי הרשאה לשמור קבצים ב-Drive. אפשר לנסות שוב ולאשר בחלון של Google.',drive_signin:'צריך לאשר שוב את שמירת הקבצים ב-Drive. אפשר ללחוץ שוב על העלאה.',popup_closed:'חלון האישור של Google נסגר לפני האישור. אפשר לנסות שוב.',gis_failed:'החיבור ל-Google עוד נטען. אפשר לנסות שוב בעוד רגע.',drive_api_off:'שמירת קבצים ב-Drive עוד לא מופעלת בפרויקט של האתר.',upload_failed:'ההעלאה לא הצליחה. אפשר לנסות שוב.',too_big:'הקובץ גדול מדי (עד 1GB לקובץ).'};
async function writeCells(k,r,pairs){
  const v=R[k];if(!v||!src)throw {code:'gone'};
  const ids=IDS[k].map(n=>colIdx(k,n)).filter(i=>i>=0);
  const cols=pairs.map(([n])=>colIdx(k,n));if(cols.some(c=>c<0))throw {code:'no_col'};
  const row=(await src.readRange(`${qt(SHEET[k])}!A${r}:${letter(Math.max(...ids,...cols))}${r}`))[0]||[];
  const cur=v[r-1]||[];
  if(!row.length)throw {code:'gone'};
  for(const i of ids)if(norm(row[i])!==norm(cur[i]))throw {code:'moved'};
  for(let i=0;i<pairs.length;i++){await src.write(`${qt(SHEET[k])}!${letter(cols[i])}${r}`,[[pairs[i][1]]]);cur[cols[i]]=pairs[i][1]}
  R[k][r-1]=cur;D[k]=rows(R[k]);
  src.after(k);
}
async function act(busyId,k,r,pairs,okText,undoPairs){
  BUSY[busyId]='busy';render();
  try{await writeCells(k,r,pairs);delete BUSY[busyId];render();if(okText)toast(okText,undoPairs?()=>act(busyId,k,r,undoPairs,'בוטל'):null);return true}
  catch(e){BUSY[busyId]={err:WMSG[e?.code]||'לא הצלחתי לשמור בגיליון כרגע. אפשר לנסות שוב.'};render();if(e?.code==='moved'||e?.code==='gone')refresh();return false}
}
/* a new row goes right under the last row that has an identity cell; only the named cells are written */
async function appendRow(k,pairs){
  if(!R[k]||!src)throw {code:'gone'};
  const cols=pairs.map(([n])=>colIdx(k,n));if(cols.some(c=>c<0))throw {code:'no_col'};
  const ids=IDS[k].map(n=>colIdx(k,n)).filter(i=>i>=0);
  const fresh=await src.readRange(rangeOf(k)),filled=row=>Array.isArray(row)&&ids.some(c=>String(row[c]??'').trim());
  let last=0;fresh.forEach((row,i)=>{if(i&&filled(row))last=i});R[k].forEach((row,i)=>{if(i&&filled(row))last=Math.max(last,i)});
  const r=last+2,watch=[...new Set([...ids,...cols])];
  const chk=(await src.readRange(`${qt(SHEET[k])}!A${r}:${letter(Math.max(...watch))}${r}`))[0]||[];
  if(watch.some(c=>String(chk[c]??'').trim()))throw {code:'moved'};
  const cur=[...chk];
  for(let i=0;i<pairs.length;i++){if(pairs[i][1]==='')continue;await src.write(`${qt(SHEET[k])}!${letter(cols[i])}${r}`,[[pairs[i][1]]]);cur[cols[i]]=pairs[i][1]}
  R[k]=fresh;R[k][r-1]=cur;D[k]=rows(R[k]);
  src.after(k);return r;
}
async function runWrites(busyId,fn,okText){
  BUSY[busyId]='busy';render();
  try{await fn();delete BUSY[busyId];render();if(okText)toast(okText);return true}
  catch(e){BUSY[busyId]={err:WMSG[e?.code]||'לא הצלחתי לשמור בגיליון כרגע. אפשר לנסות שוב.'};render();if(e?.code==='moved'||e?.code==='gone')refresh();return false}
}
const parseId=id=>{const [k,r,...h]=String(id).split(':');return {k,r:Number(r),h:h.join(':')}};

/* ---------- events ---------- */
function fromHash(){
  let h=location.hash.slice(1);if(OLD[h]){h=OLD[h];try{history.replaceState(null,'','#'+h)}catch{}}
  const m=h.match(/^job-([A-Za-z0-9]+)$/),st=h.match(/^study-(\d+)$/);
  if(m){S.tab='job';S.job=m[1]}
  else if(st){S.tab='study-plan';S.topic=st[1]}
  else if(h==='study-plan'){S.tab=h;S.topic=''}
  else if(VIEWS.some(v=>v[0]===h))S.tab=h;
  else if(!h)S.tab=S.tab==='job'?'board':S.tab;
}
addEventListener('hashchange',()=>{fromHash();save();render();scrollTo(0,0)});
$('refresh').addEventListener('click',refresh);
$('signout').addEventListener('click',()=>{if(src?.signOut){src.signOut();for(const x in D)delete D[x];setErr({code:'signin_needed'});$('signout').hidden=true}});
document.addEventListener('click',async e=>{
  const b=e.target?.closest?.('button');if(!b)return;
  if(b.id==='allow'){
    if(src?.kind==='google'&&/^(signin_needed|popup_closed|signin_failed|no_access|gis_failed)$/.test(err?.code||'')){
      try{await src.signIn();err=null;$('signout').hidden=false;render();await src.start(take,onErr)}catch(x){setErr(x)}
      return;
    }
    err=null;render();boot();return;
  }
  const a=b.dataset.act;if(!a)return;
  if(a!=='tag'){const f=document.activeElement;if(f&&f!==b&&/^(TEXTAREA|INPUT)$/.test(f.tagName))f.blur()}
  if(a==='undo-last'){const u=toast.undo;$('toast').hidden=true;toast.undo=null;if(u)u();return}
  if(a==='stage'){
    const k=b.dataset.k,r=Number(b.dataset.r);let i=Number(b.dataset.i);
    const j=jobs().find(x=>x.r===r);if(!j)return;
    if(j.si===i)i-=1;
    const L=stageList();if(!L[i])return;
    const prev=j.known?j.status:L[j.si]?.key||'';
    act(`${k}:${r}:stage`,k,r,[['Status',L[i].key]],`השלב עודכן: ${L[i].he}`,[['Status',prev]]);return;
  }
  if(a==='cvreq'){
    const r=Number(b.dataset.r),j=jobs().find(x=>x.r===r),v=b.dataset.v;if(!j)return;
    act(`board:${r}:CV request`,'board',r,[['CV request',v]],v?'הבקשה נשמרה. הריצה הבאה תבנה קורות חיים מעודכנים למשרה':'הבקשה בוטלה',[['CV request',j.cvreq]]);return;
  }
  if(a==='ivopen'){BUSY['ivadd:'+b.dataset.r]='open';delete BUSY['ivadd:'+b.dataset.r+':err'];render();return}
  if(a==='ivsave'){
    const r=Number(b.dataset.r),j=jobs().find(x=>x.r===r);if(!j)return;
    const id='ivadd:'+r,kind=S.drafts[id+':kind']==='test'?'test':'interview',date=String(S.drafts[id+':date']||'').trim();
    if(date&&!isDate(date)){BUSY[id+':err']={err:'התאריך לא נראה תקין.'};render();return}
    if(ivFor(j).some(x=>x.kind===kind&&String(x.date).slice(0,10)===date)){BUSY[id+':err']={err:`כבר יש ${KIND_HE[kind]} למשרה הזו${date?' באותו תאריך':' בלי תאריך'}.`};render();return}
    const pairs=[['Company',j.company],['Role',j.role],['Job ID',j.id],['Kind',kind],['Date',date],['Stage',ivPick(j,kind)],['Open or closed','Open']].filter(([n])=>has('iv',n));
    delete BUSY[id+':err'];
    if(await runWrites(id,()=>appendRow('iv',pairs),`${KIND_HE[kind]} נוסף לראיונות ומבחנים`)){for(const x of [':kind',':date',':stage'])delete S.drafts[id+x];save();render()}
    return;
  }
  if(a==='stname'){
    const r=Number(b.dataset.r),L=stageList().filter(y=>y.r),x=L.find(y=>y.r===r),t=String(S.drafts['stg:'+r]||'').replace(/\s+/g,' ').trim().slice(0,40);
    if(!x||!t)return;
    if(t===x.he){toast('אין שינוי לשמור');return}
    if(L.some(y=>y.r!==r&&(norm(y.he)===norm(t)||norm(y.key)===norm(t)))){BUSY.stages={err:'כבר יש שלב בשם הזה.'};render();return}
    if(await act('stages','stages',r,[['Name (Hebrew)',t]],'השם נשמר',[['Name (Hebrew)',x.he]])){delete S.drafts['stg:'+r];save();render()}
    return;
  }
  if(a==='stmove'){
    const r=Number(b.dataset.r),d=Number(b.dataset.d),L=stageList().filter(y=>y.r),i=L.findIndex(y=>y.r===r),k=i+d;
    if(i<0||k<0||k>=L.length)return;
    [L[i],L[k]]=[L[k],L[i]];
    runWrites('stages',()=>stageOrder(L),'הסדר נשמר');return;
  }
  if(a==='stdel'){BUSY[`stg:${b.dataset.r}:del`]='open';render();return}
  if(a==='stdelgo'){
    const r=Number(b.dataset.r),L=stageList().filter(y=>y.r),x=L.find(y=>y.r===r);if(!x||KEEP_STAGES.includes(norm(x.key)))return;
    const u=stageUse(x),to=u.n?($('stto-'+r)?.value||''):'',target=L.find(y=>y.key===to&&y.r!==r);
    if(u.n&&!target)return;
    delete BUSY[`stg:${r}:del`];
    runWrites('stages',async()=>{
      for(const j of u.b)await writeCells('board',j.r,[['Status',target.key]]);
      for(const v of u.v)await writeCells('iv',v.r,[['Stage',target.key]]);
      await writeCells('stages',r,[['Order',''],['Key',''],['Name (Hebrew)',''],['Kind','']]);
      await stageOrder(stageList().filter(y=>y.r&&y.r!==r));
    },u.n?`השלב ״${x.he}״ נמחק, ו-${u.n===1?'משרה אחת עברה':u.n+' משרות עברו'} ל״${target.he}״`:`השלב ״${x.he}״ נמחק`);
    return;
  }
  if(a==='stadd'){
    const t=String(S.drafts['stg:new']||'').replace(/\s+/g,' ').trim().slice(0,40),L=stageList().filter(y=>y.r);
    if(!t){BUSY.stages={err:'צריך לכתוב שם לשלב.'};render();return}
    if(L.some(y=>norm(y.he)===norm(t)||norm(y.key)===norm(t))){BUSY.stages={err:'כבר יש שלב בשם הזה.'};render();return}
    const kd=S.drafts['stg:newkind']||'',kind=kd==='none'?(kindOf('',t)?'none':''):kd;
    if(await runWrites('stages',()=>appendRow('stages',[['Order',L.length+1],['Key',t],['Name (Hebrew)',t],['Kind',kind]]),'השלב נוסף בסוף הרשימה')){delete S.drafts['stg:new'];delete S.drafts['stg:newkind'];save();render()}
    return;
  }
  if(a==='upopen'){BUSY['up:'+b.dataset.r]='open';delete BUSY['up:'+b.dataset.r+':err'];render();return}
  if(a==='upno'){const r=b.dataset.r;delete BUSY['up:'+r];delete BUSY['up:'+r+':err'];delete PENDING[r];render();return}
  if(a==='upgo'){
    const r=Number(b.dataset.r),id='up:'+r,files=[...(PENDING[r]||[])],x=interviews().find(y=>y.r===r);
    if(!x||!src?.upload)return;
    if(!files.length){BUSY[id+':err']={err:'צריך לבחור קובץ אחד לפחות.'};render();return}
    if(files.some(f=>f.size>1073741824)){BUSY[id+':err']={err:WMSG.too_big};render();return}
    delete BUSY[id+':err'];
    if(!src.driveReady()){try{await src.driveSignIn()}catch(e){BUSY[id+':err']={err:WMSG[e?.code]||WMSG.drive_denied};render();return}}
    let done=0;
    try{
      for(const f of files){
        BUSY[id]={i:done+1,n:files.length,p:0};render();
        const tag=[x.company,x.role,x.kind?KIND_HE[x.kind]:'',isDate(x.date)?x.date.slice(0,10):''].filter(Boolean).join(' · ');
        const link=await src.upload(f,`${tag} · ${f.name}`.slice(0,200),p=>{BUSY[id]={i:done+1,n:files.length,p};renderIv()});
        await addFileLink(r,link);done++;
      }
      delete BUSY[id];delete PENDING[r];render();toast(done===1?'הקובץ נשמר ב-Drive, והריצה הבאה תנתח אותו':`${done} קבצים נשמרו ב-Drive, והריצה הבאה תנתח אותם`);
    }catch(e){BUSY[id]='open';BUSY[id+':err']={err:(done?`${done} קבצים נשמרו. `:'')+(WMSG[e?.code]||WMSG.upload_failed)};PENDING[r]=files.slice(done);render();if(e?.code==='moved'||e?.code==='gone')refresh()}
    return;
  }
  if(a==='cvmark'){const {k,r,h}=parseId(b.dataset.id),v=b.dataset.v;act(b.dataset.id,k,r,[[h,v]],v?`סימנתי: ${h==='Gap in the resume'?'פער בקורות החיים':'פער במכתב המקדים'}. הריצה הבאה תתקן`:'הסימון בוטל',[[h,v?'':'כן']]);return}
  if(a==='gjopen'){BUSY[b.dataset.id]='open';render();setTimeout(()=>$('d-'+b.dataset.id)?.focus(),0);return}
  if(a==='gjsave'){
    const r=Number(b.dataset.r),j=jobs().find(x=>x.r===r),id=`board:${r}:Gap in the job`;if(!j)return;
    const t=String(S.drafts[id]??j.gapjob).replace(/\s+/g,' ').trim().slice(0,500);
    if(t===j.gapjob){delete BUSY[id];delete S.drafts[id];save();render();return}
    if(await act(id,'board',r,[['Gap in the job',t]],t?'הפער במשרה נשמר':'הפער במשרה נמחק',[['Gap in the job',j.gapjob]])){delete S.drafts[id];save();render()}
    return;
  }
  if(a==='prep'){
    const r=Number(b.dataset.r),d=Number(b.dataset.d),x=interviews().find(y=>y.r===r);if(!x)return;
    const p=parsePrep(x.prep),set=prepSet(x.prepDone);if(set.has(d))set.delete(d);else set.add(d);
    const list=[...set].filter(k=>p.days.some(y=>y.n===k)).sort((a,b)=>a-b),pct=p.days.length?Math.round(100*list.length/p.days.length):0;
    const pairs=[['Prep done',list.join(',')]],undo=[['Prep done',x.prepDone]];
    if(has('iv','Prep progress')){pairs.push(['Prep progress (%)',pct]);undo.push(['Prep progress (%)',''])}
    act(`iv:${r}:prep`,'iv',r,pairs,set.has(d)?`יום ${d} סומן: ${pct}% מההכנה`:`הסימון של יום ${d} בוטל`,undo);return;
  }
  if(a==='ask'){BUSY[b.dataset.id]='confirm';render();return}
  if(a==='showrm'){S.showRm=!S.showRm;save();renderBoard();return}
  if(a==='rmwhy'){
    const id=b.dataset.id,{k,r,h}=parseId(id),v=b.dataset.v;
    if(v==='partial'){BUSY[id]='partial';render();setTimeout(()=>$('d-'+id+':why')?.focus(),0);return}
    const [val,he]=RM_WHY[v]||[];if(!val)return;
    act(id,k,r,[[h,val]],`${he}: המשרה ירדה מהלוח ומכל הרשימות`,[[h,'']]);return;
  }
  if(a==='rmpartial'){
    const id=b.dataset.id,{k,r,h}=parseId(id),t=String(S.drafts[id+':why']||'').replace(/\s+/g,' ').trim().slice(0,300);
    if(await act(id,k,r,[[h,'Partial fit: '+t]],'ירדה מהלוח. הסקירה הבאה תחליט אם היא נכנסת לעשר המשרות שהונחו בצד',[[h,'']])){delete S.drafts[id+':why'];save()}
    return;
  }
  if(a==='no'){delete BUSY[b.dataset.id];render();return}
  if(a==='yes'){const {k,r,h}=parseId(b.dataset.id);act(b.dataset.id,k,r,[[h,'Remove']],'סומן להסרה',[[h,'']]);return}
  if(a==='unmark'){const {k,r,h}=parseId(b.dataset.id);act(b.dataset.id,k,r,[[h,'']],'הסימון בוטל');return}
  if(a==='back'){
    const {k,r,h}=parseId(b.dataset.id),x=aside().find(y=>y.r===r);
    const pairs=[[h,'Back']],undo=[[h,x?.backv||'']];
    if(x?.rm&&has('aside','Remove')){pairs.push(['Remove',''],);undo.push(['Remove',x.rm])}
    act(b.dataset.id,k,r,pairs,'המשרה תחזור ללוח בריצה הבאה',undo);return;
  }
  if(a==='asrm'){
    const id=b.dataset.id,{k,r,h}=parseId(id),x=aside().find(y=>y.r===r),[val,he]=RM_WHY[b.dataset.v]||[];if(!val)return;
    const pairs=[[h,val]],undo=[[h,x?.rm||'']];
    if(x?.backv&&has('aside','Back to Board')){pairs.push(['Back to Board','']);undo.push(['Back to Board',x.backv])}
    act(id,k,r,pairs,`${he}: המשרה הוסרה מכל הרשימות`,undo);return;
  }
  if(a==='showrmaside'){S.showRmAside=!S.showRmAside;save();renderAside();return}
  if(a==='approve'){const {k,r,h}=parseId(b.dataset.id);act(b.dataset.id,k,r,[[h,'מאשר']],'האישור נשמר');return}
  if(a==='send'){
    const id=b.dataset.id,{k,r,h}=parseId(id),t=(S.drafts[id]||'').trim();
    if(!t){BUSY[id]={err:'צריך לכתוב משהו לפני השליחה.'};render();return}
    if(await act(id,k,r,[[h,t]],'התשובה נשמרה, ואטפל בה בריצה הבאה')){delete S.drafts[id];save();render()}
    return;
  }
  if(a==='done'){const {k,r,h}=parseId(b.dataset.id),x=studyData().sessions.find(y=>y.r===r);if(await act(b.dataset.id,k,r,[[h,b.dataset.v]],b.dataset.v?'סומן כבוצע':'הסימון בוטל',[[h,b.dataset.v?'':'Done']])&&x){await syncAuto(x.sprint);render()}return}
  if(a==='qz'){
    const n=b.dataset.n,q=Number(b.dataset.q),o=Number(b.dataset.o),M=material(),x=studyData().sessions.find(y=>y.n===n);
    S.quiz=S.quiz||{};const st=S.quiz[n]=S.quiz[n]||{a:[]};if(st.a[q]!=null)return;st.a[q]=o;S.openPlay=n+':q';save();
    const qq=quizOf(M[n]),all=qq.every((y,i)=>st.a[i]!=null),got=qq.filter((y,i)=>st.a[i]===y.answer).length;
    renderStudy();
    if(all&&got>=Math.ceil(qq.length*2/3)&&x&&!isDone(x.status)&&has('study','Status')){
      if(await act(`study:${x.r}:Status`,'study',x.r,[['Status','Done']],'עברת את הבוחן, והמפגש סומן כבוצע',[['Status','']])){await syncAuto(x.sprint);render()}
    }
    return;
  }
  if(a==='qzreset'){const n=b.dataset.n;if(S.quiz)delete S.quiz[n];S.openPlay=n+':q';save();renderStudy();return}
  if(a==='gm'){
    const n=b.dataset.n,g=gameOf(material()[n]);if(!g)return;
    S.game=S.game||{};const st=S.game[n]=S.game[n]||{};st.t=1;S.openPlay=n+':g';const i=Number(b.dataset.i),side=b.dataset.side;
    if(g.type==='match'){
      st.ok=st.ok||[];
      if(side==='l'){st.sel=i;st.miss=''}
      else if(st.sel==null)st.miss='קודם בוחרים מושג מהטור הראשון.';
      else if(st.sel===i){st.ok.push(i);st.sel=null;st.miss=''}
      else{st.miss='זה לא ההסבר של המושג הזה. נסה הסבר אחר.'}
    }else{
      st.got=st.got||[];
      if(g.items[i]===g.items[st.got.length]){st.got.push(i);st.miss=''}else st.miss='זה לא השלב הבא. נסה שלב אחר.';
    }
    save();renderStudy();return;
  }
  if(a==='gmreset'){const n=b.dataset.n;if(S.game)delete S.game[n];S.openPlay=n+':g';save();renderStudy();return}
  if(a==='manual'){
    const name=b.dataset.t,t=topics().find(x=>x.name===name);if(!t)return;
    const mid=`topic:${name}:manual`,clear=!!b.dataset.clear,v=clear?'':String(S.drafts[mid]??'').trim();
    let val='';if(!clear){const n=num(v);if(v===''||n==null||n<0||n>100){BUSY['topic:'+name]={err:'צריך מספר בין 0 ל-100.'};render();return}val=Math.round(n)}
    BUSY['topic:'+name]='busy';render();
    try{await writeTopic(name,[['Manual progress (%)',val]]);delete BUSY['topic:'+name];delete S.drafts[mid];save();render();toast(clear?'ההתקדמות חוזרת לחישוב מהבחנים':`ההתקדמות נשמרה: ${val}%`)}
    catch(e){BUSY['topic:'+name]={err:WMSG[e?.code]||'לא הצלחתי לשמור בגיליון כרגע. אפשר לנסות שוב.'};render();if(e?.code==='moved'||e?.code==='gone')refresh()}
    return;
  }
  if(a==='sprint'){
    const sp=b.dataset.sp,[tn,sn]=sp.includes('|')?[sp.slice(0,sp.indexOf('|')),sp.slice(sp.indexOf('|')+1)]:[sp,null];let n=Number(b.dataset.i);
    const ss=studyData().sessions.filter(x=>x.sprint===tn&&(sn==null||(splitSession(x.session).sp||'')===sn));
    const cur=ss.filter(x=>isDone(x.status)).length;
    if(n===cur&&isDone(ss[n-1]?.status))n-=1;
    const ch=ss.map((x,i)=>[x,i<n?(isDone(x.status)?x.status:'Done'):'']).filter(([x,v])=>x.status!==v);
    if(!ch.length)return;
    BUSY['sprint:'+sp]='busy';render();
    try{for(const [x,v] of ch)await writeCells('study',x.r,[['Status',v]]);delete BUSY['sprint:'+sp];await syncAuto(tn);render();toast(`ההתקדמות נשמרה: ${n} מתוך ${ss.length}`)}
    catch(x){BUSY['sprint:'+sp]={err:WMSG[x?.code]||'לא הצלחתי לשמור בגיליון כרגע. אפשר לנסות שוב.'};render();if(x?.code==='moved'||x?.code==='gone')refresh()}
    return;
  }
  if(a==='studyv'){S.studyAll=b.dataset.v==='all';save();renderStudy();return}
  if(a==='tag'){
    const r=b.dataset.r,id='golden:'+r,x=golden().find(g=>String(g.r)===r);const dr=S.drafts[id]=S.drafts[id]||{};
    const set=String(dr.tags??x?.tags??'').split(',').map(s=>s.trim()).filter(Boolean);const t=b.dataset.t;
    const i=set.indexOf(t);if(i<0){if(FIT_TAGS.includes(t))for(const f of FIT_TAGS){const j=set.indexOf(f);if(j>=0)set.splice(j,1)}set.push(t)}else set.splice(i,1);dr.tags=set.join(', ');save();renderGolden();return;
  }
  if(a==='gsave'){
    const r=Number(b.dataset.r),id='golden:'+r,x=golden().find(g=>g.r===r),dr=S.drafts[id]||{};
    const pairs=[];
    if(dr.score!=null&&String(dr.score)!==String(x?.score)){const n=num(dr.score);if(n==null||n<1||n>100){BUSY[id]={err:'הציון צריך להיות מספר בין 1 ל-100.'};render();return}pairs.push(['Your score',Math.round(n)])}
    if(dr.note!=null&&dr.note!==x?.note)pairs.push(['Your note',dr.note]);
    if(dr.tags!=null&&dr.tags!==x?.tags&&has('golden','Your tags'))pairs.push(['Your tags',dr.tags]);
    if(!pairs.length){toast('אין שינוי לשמור');return}
    if(await act(id,'golden',r,pairs,'הדירוג נשמר')){delete S.drafts[id];save();render()}
    return;
  }
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset?.draft){S.drafts[t.dataset.draft]=t.value;save();return}
  if(t.dataset?.gold){
    const r=t.dataset.gold,id='golden:'+r,dr=S.drafts[id]=S.drafts[id]||{};dr[t.dataset.f]=t.value;save();
    if(t.dataset.f==='score'){const o=t.type==='range'?$('gn-'+r):$('gr-'+r);if(o&&t.value)o.value=t.value}
  }
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t instanceof HTMLInputElement&&t.dataset.upfile){PENDING[t.dataset.upfile]=[...(t.files||[])];delete BUSY['up:'+t.dataset.upfile+':err'];renderIv();return}
  if(!(t instanceof HTMLSelectElement))return;
  if(t.dataset.dsel){S.drafts[t.dataset.dsel]=t.value;if(/:kind$/.test(t.dataset.dsel))delete S.drafts[t.dataset.dsel.replace(/:kind$/,':stage')];save();render();return}
  if(t.dataset.prepdays){
    const r=Number(t.dataset.prepdays),x=interviews().find(y=>y.r===r),v=t.value?Number(t.value):'';if(!x)return;
    const pairs=[['Prep days',v]],undo=[['Prep days',x.prepDays??'']];
    if(has('iv','Prep done')&&x.prepDone){pairs.push(['Prep done','']);undo.push(['Prep done',x.prepDone])}
    act(`iv:${r}:prep`,'iv',r,pairs,v?`נשמר: ${v===1?'יום אחד':v+' ימים'} להכנה. הריצה הבאה תכתוב את התוכנית`:'הבחירה בוטלה',undo);return;
  }
  if(t.dataset.stkind){
    const r=Number(t.dataset.stkind),x=stageList().find(y=>y.r===r);if(!x)return;
    const v=t.value||(kindOf('',x.he)?'none':'');
    act('stages','stages',r,[['Kind',v]],'הסימון נשמר',[['Kind',x.kraw]]);
  }
});
document.addEventListener('toggle',e=>{const d=e.target;if(d instanceof Element&&d.matches('details.play')){if(d.open)S.openPlay=d.dataset.play;else if(S.openPlay===d.dataset.play)S.openPlay=null;return}if(d instanceof Element&&d.matches('details.cv')){const r=Number(d.dataset.cv);if(d.open)S.openCv=r;else if(S.openCv===r)S.openCv=null}},true);
document.addEventListener('focusout',()=>setTimeout(()=>{if(held&&!typing())render()},0));
['fam','area','lvl','st','cv','sort'].forEach(id=>$(id).addEventListener('change',()=>{S[id]=$(id).value;save();renderBoard()}));
$('q').addEventListener('input',()=>{S.q=$('q').value;save();renderBoard()});
$('clear').addEventListener('click',()=>{Object.assign(S,{q:'',fam:'',area:'',lvl:'',st:'',cv:''});save();renderBoard()});

/* ---------- start ---------- */
const hot=window.claude?.hot;
function start(d){
  load();
  if(d&&typeof d==='object')S={...S,...d,drafts:{...S.drafts,...(d.drafts||{})}};
  if(location.hash)fromHash();
  try{hot?.snapshot?.(()=>S)}catch(e){}
  render();
  boot();
}
if(hot?.ready)hot.ready(start);else start(hot?.data??{});
}
