
'use strict';
async function startPractice(D,readFile,cloud=null){
const $=s=>document.querySelector(s),Q=D.q,S=D.s,sets=D.sets||[];
// A fixed paper keeps its original order and its own attempt history, even when items overlap the practice bank.
const allItems=Q.concat(sets.flatMap(p=>p.items)),I=Object.fromEntries(allItems.map(q=>[q.id,q])),main=$('#main'),dlg=$('#dialog');
const moduleInfo={
  言语理解:['选词填空、阅读理解','M4 3h16v18H4zM8 8h8M8 12h8M8 16h5'],
  判断推理:['图形、类比、逻辑推理','M3 3h7v7H3zM17 3l4 7h-8zM10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M17 13l4 4-4 4-4-4z'],
  资料分析:['图表、增长率、比重','M3 3v18h18M8 17v-6m5 6V5m5 12V8'],
  公共基础:['公共基础、经济、法律','M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14'],
  数量关系:['基础运算、应用题','M3 7h7M6.5 3.5v7M14 7h7M4 15l5 5m0-5-5 5m10-1h7m-7-4h7'],
  集团知识:['集团概况、企业文化','M3 21h18M5 21V4h10v17m0-12h5v12M8 8h4m-4 4h4m-4 4h4'],
  主观题:['简答、论述、案例分析','M14 4H4v17h16V11M20 2l2 2-11 11-3 1 1-3z'],
  财务专业:['报表、预算、项目核算','M5 2h14v20H5zM8 6h8v3H8zM9 13h1m4 0h1m-6 4h1m4 0h1']
};
const priorityCats=['言语理解','判断推理'];
const aptitudeCats=[...priorityCats,'资料分析','公共基础','数量关系'];
const coreCats=[...aptitudeCats,'集团知识','主观题'];
const cats=[...coreCats,'其他主观题','财务专业'];
const coreQuestions=Q.filter(q=>coreCats.includes(q.category));
const writingGroups=[...new Set(Q.filter(q=>q.writing).map(q=>q.writing.group))];
const groupName=group=>'主观题 · '+group;
const companySet='集团新题';
const companyGroups=[...new Set(Q.filter(q=>q.company).map(q=>q.company.group))];
const moduleCats=[...coreCats,companySet,...companyGroups,...writingGroups.map(groupName),'其他主观题','财务专业'];
const inModule=(q,cat)=>q?.category===cat||!!q?.writing&&groupName(q.writing.group)===cat
  ||!!q?.company&&(cat===companySet||q.company.group===cat);
const recommended=sets.filter(p=>aptitudeCats.every(c=>p.items.some(q=>q.category===c)));
const pages={home:'练习',sources:'历年题库',guide:'知识手册',exam:'模拟考试',mine:'错题收藏'},ABC='ABCDEFGH';

const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])), html=(x)=>esc(x).replace(/\n/g,'<br>');
let db={marks:{},stars:{},answers:{},past:[],run:null},page='home',origin='home',session,source='',filters={cat:'',kind:'',year:'',query:'',type:''},mine='wrong',guideTab=0,limit=30,toastId;
if(typeof dlg.showModal!=='function'){
  dlg.showModal=()=>{dlg.classList.add('fallback');dlg.setAttribute('open','');dlg.open=true};
  dlg.close=()=>{dlg.removeAttribute('open');dlg.classList.remove('fallback');dlg.open=false};
}
let persistent=true;
const storageNote = document.getElementById('storageNotice');
const notebook=openNotebook(mode=>{
  let el=$('#status');
  persistent=mode!=='error';
  el.className='status'+(mode==='error'||mode==='local'?' warn':'');
  el.textContent=({ok:'本机已保存',saving:'保存中…',local:'本机备用存储',error:'存储异常'})[mode];
  storageNote.hidden=mode!=='error'&&mode!=='local';
  storageNote.textContent=mode==='error'?'记录可能未完整保存。请先导出备份，保留页面并检查可用空间。':'当前浏览器未能打开数据库，正使用备用存储。历史可能不完整，请及时备份。';
});
const initial=await notebook.load(), historyRows=initial.attempts;
let changed=new Map(), changedPapers=new Map(), viewMode='all',viewLimit=30;
const lastSeen=new Map();
db.stars=initial.state?.stars||{};
db.run=initial.state?.run||null;
db.past=initial.papers.sort((a,b)=>b.ended-a.ended);
function indexRow(row) {
  if(!I[row.id])return;
  const old=lastSeen.get(row.id);
  if(!old||old.date<=row.date){
    lastSeen.set(row.id,row);
    db.marks[row.id]={ok:row.ok,date:row.date};
    db.answers[row.id]=row.val;
  }
}
for(let a of historyRows.values())indexRow(a);
function remember(row){
  historyRows.set(row.uid,row);
  changed.set(row.uid,row);indexRow(row);
}
function saveMark(id,ok,val,r=session,missed=false) {
  if(r.reviewId&&r.reviewId!==id)return;
  r.uid=r.uid||notebook.freshId();
  const uid=r.reviewUid||r.uid+':'+id,prev=historyRows.get(uid);
  const now=Date.now(),q=I[id];
  remember({id,uid,ok:q.noScore?null:ok,val,missed,date:prev?.date||now,updated:now,
    key:q.answer.slice(),exam:r.exam,origin:r.name});
  if(r.ended&&r.exam&&!r.reviewUid){r.updated=now;changedPapers.set(r.uid,r)}
}
// Clocks also cover removals, so an older phone cannot restore a removed star or a submitted exam.
const account=initial.state?.account||{stars:{},closed:{},paused:{}};
for(const id of Object.keys(db.stars))account.stars[id]??=1;
let previousRun=db.run?JSON.parse(JSON.stringify(db.run)):null;
let mounted=false;
function toggleStar(id){
  if(db.stars[id])delete db.stars[id];else db.stars[id]=true;
  account.stars[id]=db.stars[id]?Date.now():-Date.now();
}
function trackRun(){
  const r=db.run,old=previousRun;
  if(old&&old.uid!==r?.uid&&!account.paused[old.uid])account.closed[old.uid]=true;
  if(!r){previousRun=null;return}
  const same=old?.uid===r.uid;
  if(same&&JSON.stringify(old)===JSON.stringify(r))return;
  const now=Date.now();
  r.cloudAt=now;r.edits=r.edits||{};
  for(const field of ['picks','draft','self']){
    const was=same?old[field]:{};
    for(const id of new Set([...Object.keys(was),...Object.keys(r[field])])){
      if(JSON.stringify(was[id])!==JSON.stringify(r[field][id]))r.edits[id]=now;
    }
  }
  previousRun=JSON.parse(JSON.stringify(r));
}
function ordered(dict){
  return Object.fromEntries(Object.entries(dict).sort(([a],[b])=>a<b?-1:a>b?1:0));
}
function snapshot(){
  const runs={...account.paused};
  if(db.run)runs[db.run.uid]=db.run;
  return {v:1,attempts:[...historyRows.values()].sort((a,b)=>a.uid<b.uid?-1:1),
    papers:db.past,stars:ordered(account.stars),study:{...study,marks:ordered(study.marks),positions:ordered(study.positions)},
    runs:ordered(runs),closed:ordered(account.closed)};
}
const runTime=r=>r.cloudAt||r.started;
function mergeRun(a,b){
  if(!a)return b;
  const [latest,earlier]=runTime(a)>runTime(b)?[a,b]:[b,a];
  latest.edits=latest.edits||{};
  for(const id of earlier.ids){
    const t=earlier.edits?.[id]||((id in earlier.picks||id in earlier.draft)?earlier.started:0);
    if(t<=(latest.edits[id]||0))continue;
    for(const field of ['picks','draft','self']){
      if(id in earlier[field])latest[field][id]=earlier[field][id];else delete latest[field][id];
    }
    latest.edits[id]=t;
  }
  return latest;
}
function mergeCloud(b){
  if(b.v!==1||!b.attempts||!b.runs||!b.study)throw Error('Unsupported data version');
  const before=db.run,wasWorking=before&&session===before&&page==='work';
  const oldStudy=study.updated;
  let modified=false;
  for(const a of b.attempts){
    const local=historyRows.get(a.uid);
    if(!local||local.updated<a.updated){remember(a);modified=true}
  }
  for(const [id,t] of Object.entries(b.stars)){
    if(Math.abs(account.stars[id]||0)>=Math.abs(t))continue;
    account.stars[id]=t;
    if(t>0)db.stars[id]=true;else delete db.stars[id];
    modified=true;
  }
  mergeStudy(b.study);
  const papers=new Map(db.past.map(p=>[p.uid,p]));
  for(const p of b.papers){
    const prev=papers.get(p.uid);
    if(!prev||(prev.updated||prev.ended)<(p.updated||p.ended)){
      papers.set(p.uid,p);changedPapers.set(p.uid,p);modified=true;
    }
  }
  db.past=[...papers.values()].sort((a,b)=>b.ended-a.ended);
  Object.assign(account.closed,b.closed);
  const runs={...account.paused};
  if(before)runs[before.uid]=before;
  for(const [id,r] of Object.entries(b.runs))runs[id]=mergeRun(runs[id],r);
  for(const [id,r] of Object.entries(runs)){
    if(account.closed[id]||papers.has(id))delete runs[id];
    else if(!r.ids.every(q=>I[q]))throw Error('Unknown question');
  }
  const newest=Object.values(runs).sort((x,y)=>runTime(y)-runTime(x))[0]||null;
  db.run=(wasWorking&&runs[before.uid])||newest;
  if(db.run)delete runs[db.run.uid];
  account.paused=runs;
  const moved=JSON.stringify(previousRun)!==JSON.stringify(db.run);
  previousRun=db.run?JSON.parse(JSON.stringify(db.run)):null;
  save(true);
  // Refresh the underlying page even when the account dialog initiated this sync.
  if(mounted&&page==='home'){
    main.innerHTML=home();
  }else if(mounted&&page==='exam'&&(moved||modified)){
    const fields=Array.from(main.querySelectorAll('select'),el=>[el.id,el.value]);
    main.innerHTML=exam();
    for(const [id,val] of fields){const el=document.getElementById(id);if(el)el.value=val}
    estimate();
  }else if(wasWorking){
    session=db.run;
    if(!session)go('home');
    else if(moved&&!dlg.open&&document.activeElement?.id!=='writtenAnswer')go('work',false);
  }else if(mounted&&!dlg.open){
    if(page==='study'&&study.updated>oldStudy){syncRender=true;try{go('study')}finally{syncRender=false}}
    else if((page==='mine'||page==='library')&&modified)showList();
    else if(page==='records'&&modified)go('records',false);
  }
}
let syncRender=false;
function save(remote=false){
  if(!remote)trackRun();
  notebook.save({stars:db.stars,run:db.run,study,account,hasHistory:historyRows.size>0},[...changed.values()],[...changedPapers.values()]);
  changed.clear();changedPapers.clear();
  if(!remote)cloud?.changed();
}

const allRows=()=>[...historyRows.values()].sort((a,b)=>b.date-a.date);
const summarize=rows=>{
  let ok=0,bad=0,missed=0,unrated=0;
  for(const a of rows){if(a.missed)missed++;else if(a.ok===true)ok++;else if(a.ok===false)bad++;else unrated++}
  return {ok,bad,missed,unrated,total:ok+bad,pct:pct(ok,ok+bad)};
};
const formatDate=d=>{const t=new Date(d),pad=n=>String(n).padStart(2,'0');return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())+' '+pad(t.getHours())+':'+pad(t.getMinutes())+':'+pad(t.getSeconds())};
const letters=v=>Array.isArray(v)?v.map(i=>ABC[i]).join('')||'未答':v||'未填写';
const label=a=>I[a.id]?.noScore?'不计分':a.missed?'未答':a.ok===null?'待自评':a.ok?'答对':'答错';
function attemptCard(a){
  const q=I[a.id];
  return `<button class="item logrow" data-a="review" data-v="${esc(a.uid)}"><div class="meta">${meta(label(a),a.ok===false?'bad':a.ok===null?'alt':'')}${meta(q.category)}${a.exam?'模考':'练习'} · ${formatDate(a.date)}</div><span class="excerpt">${esc(q.pic?S[q.source].title+' · '+q.stem:q.stem)}</span><span class="tiny excerpt">我的作答　${esc(letters(a.val))}${q.options.length&&!q.noScore?'　　 参考答案　'+esc(letters(a.key)):''}</span></button>`
}
function logPanel(rows){
 const stat=summarize(rows);
 return `<div class="strip">${[[stat.total,'已判分'],[stat.ok,'答对'],[stat.bad,'答错'],[stat.pct,'正确率']].map(([n,s])=>'<div class="stat"><b>'+n+'</b><small>'+s+'</small></div>').join('')}</div><p class="tiny">每次作答独立统计，含主观题自评。另有 ${stat.unrated} 次未计分、${stat.missed} 次模考未答。</p>`
}
function records(){
 const list=allRows(),rows=list.filter(a=>viewMode==='all'||(viewMode==='wrong'&&a.ok===false&&!a.missed)||(viewMode==='right'&&a.ok===true)||(viewMode==='missed'&&a.missed)||(viewMode==='self'&&a.ok===null&&!I[a.id].noScore));
 return `<div class="row"><h1>答题记录</h1>${btn('备份与恢复','backup','','btn small')}</div>${logPanel(list)}
 <div class="panel"><div class="row"><strong>练习进度</strong><span>${seen().length} / ${Q.length} 题</span></div>${bar(seen().length,Q.length)}
 <details><summary>查看各专项统计</summary>${cats.map(c=>{const qs=Q.filter(q=>q.category===c),st=summarize(list.filter(a=>I[a.id].category===c));return `<div class="row topicline"><b>${c}</b><span class="tiny">已练 ${qs.filter(practiced).length}/${qs.length}　正确率 ${st.pct}</span></div>`}).join('')}</details></div>
 <div class="row title"><h2>历次作答</h2><span class="tiny">共 ${rows.length} 条</span></div>
 <div class="tabs">${[['all','全部'],['right','答对'],['wrong','答错'],['missed','未答'],['self','待自评']].map(([k,t])=>btn(t,'histFilter',k,k===viewMode?'on':'')).join('')}</div>
 <div class="panel">${rows.slice(0,viewLimit).map(attemptCard).join('')||'<p class="sub">还没有这类记录。</p>'}${rows.length>viewLimit?btn('继续显示','moreLogs','','text'):''}</div>`
}
function backup(){
  return `<div class="row">${btn('返回答题记录','records','','text')}</div><h1 class="title">备份与恢复</h1>
  <div class="panel"><h2>本机记录</h2><p class="sub">${historyRows.size} 条作答，${db.past.length} 份模考试卷，${Object.keys(db.stars).length} 道收藏。</p><p class="hint">记录仅保存在当前浏览器。清理微信数据、换手机或切换浏览器前，请将备份另存到个人文件。</p><div class="actions btnrow">${btn('保存备份文件','export','','btn primary')}${btn('复制备份文本','copyBackup')}</div>
  <div class="actions btnrow">${btn('从文件恢复','import')}${btn('粘贴备份恢复','pasteBackup')}</div>
  <p class="sub">恢复时会合并历史、试卷、收藏和背题标记，重复导入不会重复计数。本机有未完成的练习时优先保留本机进度。备份包含你的作答内容，请妥善保管。</p></div>`
}
let logBack=null;
function showReview(uid){
 const a=historyRows.get(uid);if(!a)return;
 if(dlg.open)dlg.close();
 const q=I[a.id];
 logBack={session,page,offset:scrollY};
 session={reviewId:a.id,reviewUid:a.uid,uid:a.uid.split(':')[0],ids:[a.id],name:a.origin,pos:0,exam:a.exam,ended:a.date,picks:{[a.id]:a.val},draft:{},self:a.ok===null?{}:{[a.id]:a.ok}};
 go('work');
}
function goBackLog(){
 const old=logBack;
 if(old){session=old.session;go(old.page);scrollTo(0,old.offset);logBack=null}
 else go('records')
}
function taskLog(id){
 const a=allRows().filter(x=>x.id===id);
 modal('本题作答记录',logPanel(a)+a.map(attemptCard).join(''));
}
function backupText(){return JSON.stringify({app:'pocket-review',v:3,exported:Date.now(),attempts:allRows(),stars:db.stars,study,run:db.run,papers:db.past})}
function backupBox(paste){
 modal(paste?'粘贴备份':'复制备份文本',`<p class="sub">${paste?'粘贴完整备份文本，确认后合并。':'长按下方文本并全选复制，保存在自己的备忘录中。'}</p><textarea id="backupData" autocorrect="off" spellcheck="false" ${paste?'':'readonly'}></textarea>${paste?btn('确认合并','mergePaste','','btn primary'):''}`);
 const e=$('#backupData');if(!paste){e.value=backupText();e.focus();e.select()}
}
async function exportBackup(){
 const name='练习记录-'+formatDate(Date.now()).slice(0,10)+'.json';
 const file=new File([backupText()],name,{type:'application/json'});
 if(navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
 }
 const url=URL.createObjectURL(file);
 download(name,url);setTimeout(()=>URL.revokeObjectURL(url),30000);msg('如未下载，请使用复制备份文本');
}
function restoreBackup(txt){
 try{
  let b=JSON.parse(txt);
  const valid=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(I,id);
  const answer=(id,val)=>valid(id)&&(I[id].options.length?Array.isArray(val)&&val.length<=I[id].options.length&&val.every(n=>Number.isInteger(n)&&n>=0&&n<I[id].options.length):typeof val==='string'&&val.length<=6000);
  const timestamp=t=>Number.isSafeInteger(t)&&t>0&&t<9e15;
  const validUid=u=>typeof u==='string'&&/^[A-Za-z0-9:_-]{1,150}$/.test(u);
  function check(test){if(!test)throw Error('invalid')}
  function checkPaper(r,finished){
    check(validUid(r.uid)&&Array.isArray(r.ids)&&r.ids.length&&r.ids.length<=allItems.length&&r.ids.every(valid)&&new Set(r.ids).size===r.ids.length);
    check(Number.isInteger(r.pos)&&r.ids[r.pos]&&typeof r.name==='string'&&typeof r.exam==='boolean'&&timestamp(r.started)&&(!r.exam||r.until===0||timestamp(r.until)));
    check(!r.reviewId&&!r.reviewUid&&typeof r.self==='object'&&r.self);
    for(let arr of [r.picks,r.draft])for(let [id,val] of Object.entries(arr))check(r.ids.includes(id)&&answer(id,val));
    for(let [id,v] of Object.entries(r.self))check(r.ids.includes(id)&&typeof v==='boolean');
    if(finished)check(r.exam&&timestamp(r.ended)&&[r.grade,r.good,r.total].every(Number.isFinite));
    else check(!r.ended);
  }
  if(b.v===2&&b.db){
    const old=b.db,papers=old.past||[],run=old.run||null;
    for(const r of [...papers,run].filter(Boolean))r.uid='v2-'+r.started;
    const attempts=Object.entries(old.marks).map(([id,m])=>{
      check(valid(id));
      const inRun=run&&Object.hasOwnProperty.call(run.picks,id);
      const val=old.answers[id]??(I[id].options.length?[]:'');
      return {uid:(inRun?run.uid:'v2-'+m.date)+':'+id,id,date:m.date,updated:m.date,origin:'离线版记录',exam:false,val,ok:m.ok,missed:Array.isArray(val)&&!val.length,key:I[id].answer}
    });
    b={app:'pocket-review',v:3,attempts,stars:old.stars,run,papers};
  }
  check(b.app==='pocket-review'&&b.v===3&&Array.isArray(b.attempts)&&Array.isArray(b.papers)&&b.stars);
  for(let a of b.attempts){
    check(validUid(a.uid)&&a.uid.endsWith(':'+a.id)&&answer(a.id,a.val)&&typeof a.origin==='string'&&typeof a.exam==='boolean'&&typeof a.missed==='boolean'&&timestamp(a.date)&&timestamp(a.updated)&&[true,false,null].includes(a.ok));
    check(Array.isArray(a.key)&&a.key.every(i=>Number.isInteger(i)&&I[a.id].options[i]!==undefined));
    if(I[a.id].noScore)check(a.ok===null);
    else if(I[a.id].options.length)check(a.ok===(!a.missed&&a.val.length===a.key.length&&a.val.every((v,i)=>v===a.key[i])));
  }
  for(const r of b.papers)checkPaper(r,true);
  if(b.run)checkPaper(b.run,false);
  for(let [id,v] of Object.entries(b.stars))check(valid(id)&&v===true);
  if(!confirm('合并这份备份中的 '+b.attempts.length+' 条作答记录？现有记录会保留。'))return;
  let count=0;
  for(let a of b.attempts){
    const old=historyRows.get(a.uid);
    if(!old){remember(a);count++}
    else if(!I[a.id].options.length&&old.updated<a.updated)remember(a);
  }
  const group=new Map(db.past.map(p=>[p.uid,p]));
  for(const r of b.papers)if(!group.has(r.uid)||(group.get(r.uid).updated||0)<(r.updated||0)){group.set(r.uid,r);changedPapers.set(r.uid,r)}
  db.past=[...group.values()].sort((a,b)=>b.ended-a.ended);
  for(const id of Object.keys(b.stars))if(!db.stars[id])toggleStar(id);
  mergeStudy(b.study);
  if(!db.run&&b.run&&!group.has(b.run.uid))db.run=b.run;
  save();session=null;go('records');msg('合并完成，新增 '+count+' 条作答');
 }catch{msg('备份无效，请选择完整的备份文件或文本')}
}
$('#import').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{restoreBackup(await file.text())}catch{msg('文件读取失败，请尝试粘贴备份文本')}finally{e.target.value=''}
};

const msg=t=>{$('#toast').textContent=t;clearTimeout(toastId);toastId=setTimeout(()=>$('#toast').textContent='',2600)};
function btn(text,action,arg='',cls='btn',disabled=false){return `<button ${action=="star"?'aria-label="收藏或取消收藏"':""} class="${cls}" data-a="${action}" data-v="${esc(arg)}" ${disabled?'disabled':''}>${esc(text)}</button>`}
const meta=(t,c='')=>`<span class="tag ${c}">${esc(t)}</span>`,title=(a,b='')=>`<div class="row title"><h2>${a}</h2>${b}</div>`,bar=(n,total)=>`<div class="track"><i style="width:${total?Math.min(100,n/total*100):0}%"></i></div>`;
function select(id,arr,v='',label=''){return `<select aria-label="${label||id}" id="${id}">`+arr.map(x=>{let [k,n]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${String(v)==String(k)?'selected':''}>${esc(n)}</option>`}).join('')+'</select>'}
function modal(h,t){dlg.innerHTML=`<div class="row"><h2>${esc(h)}</h2>${btn('关闭','close','','text')}</div>${t}`;if(!dlg.open)dlg.showModal();let u=dlg.querySelector('.here');if(u)u.scrollIntoView({block:'center'})}
function type(q){return q.options.length?(q.multiple||q.answer.length>1?'多选':q.options.length===2?'判断':'单选'):'主观'}
const practiced=q=>!!db.marks[q.id],wrong=q=>db.marks[q.id]?.ok===false,starred=q=>!!db.stars[q.id],from=(q,id)=>q.source===id||q.also?.includes(id),pct=(x,n)=>n?Math.round(x/n*100)+'%':'—',shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},score=(v,q)=>Array.isArray(v)&&v.length===q.answer.length&&v.every((t,i)=>t===q.answer[i]);
const bySrc=id=>Q.filter(q=>from(q,id)),seen=()=>Q.filter(practiced),correct=()=>Q.filter(q=>db.marks[q.id]?.ok===true),unrated=()=>Q.filter(q=>practiced(q)&&db.marks[q.id].ok===null);

// Reading and self-ratings never create graded attempts or replace a paused exercise.
const studyModes={quick:'极速背题',full:'完整背题',cover:'遮挡答案'};
const studyFlags={all:'全部题目',focus:'重点记忆',unlearned:'未掌握',known:'已掌握',star:'已收藏',wrong:'待订正'};
const studyOrder=cats.flatMap(cat=>Q.filter(q=>q.category===cat));
const studyYears=[...new Set(Q.map(q=>String(S[q.source].year)))].sort().reverse();
const studyKinds=['公开题','原创','改编','延伸','模拟卷'];
const blankScope=()=>({cat:'',year:'',kind:'',flag:'all',ids:[],label:''});
function readStudy(value) {
  const s={mode:'quick',scope:blankScope(),marks:{},positions:{},at:'',updated:0};
  if(!value)return s;
  const validId=id=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(I,id);
  const oneOf=(x,choices,fallback)=>choices.includes(x)?x:fallback;
  const f=value.scope||{};
  s.mode=oneOf(value.mode,Object.keys(studyModes),'quick');
  s.scope.cat=oneOf(f.cat,moduleCats,'');
  s.scope.year=oneOf(f.year,studyYears,'');
  s.scope.kind=oneOf(f.kind,studyKinds,'');
  s.scope.flag=oneOf(f.flag,Object.keys(studyFlags),'all');
  if(Array.isArray(f.ids)){
    s.scope.ids=[...new Set(f.ids.filter(validId))];
    if(s.scope.ids.length)s.scope.label=String(f.label||'已选题目').slice(0,120);
  }
  for(const cat of moduleCats){
    const m=value.positions?.[cat];
    if(m&&validId(m.id)&&inModule(I[m.id],cat)&&I[m.id].kind!=='模拟卷'&&Number.isSafeInteger(m.updated)){
      s.positions[cat]={id:m.id,updated:m.updated};
    }
  }
  if(validId(value.at))s.at=value.at;
  if(Number.isSafeInteger(value.updated))s.updated=value.updated;
  for(const [id,m] of Object.entries(value.marks||{})){
    if(validId(id)&&m&&['','known','focus'].includes(m.tag)&&Number.isSafeInteger(m.updated)){
      s.marks[id]={tag:m.tag,updated:m.updated};
    }
  }
  return s;
}
let study=readStudy(initial.state?.study);
function mergeStudy(value){
  const other=readStudy(value);
  for(const [id,m] of Object.entries(other.marks)){
    if(!study.marks[id]||study.marks[id].updated<m.updated)study.marks[id]=m;
  }
  for(const [cat,m] of Object.entries(other.positions)){
    if(!study.positions[cat]||study.positions[cat].updated<m.updated)study.positions[cat]=m;
  }
  if(other.updated>study.updated)study={...other,marks:study.marks,positions:study.positions};
}
const studyTag=q=>study.marks[q.id]?.tag||'';
function matchesFlag(q,flag){
  if(flag==='wrong')return wrong(q);
  if(flag==='star')return starred(q);
  if(flag==='unlearned')return studyTag(q)!=='known';
  return flag==='all'||studyTag(q)===flag;
}
function studyRows(f){
  const base=f.ids.length?f.ids.map(id=>I[id]):!f.cat&&f.flag==='all'&&!f.year&&!f.kind?studyOrder.filter(q=>coreCats.includes(q.category)):studyOrder;
  return base.filter(q=>(!f.cat||inModule(q,f.cat))&&(!f.year||String(S[q.source].year)===f.year)
    &&(!f.kind||q.kind===f.kind)&&matchesFlag(q,f.flag));
}
const deck={rows:[],start:0,end:0,shown:new Set(),previous:'home',scroll:0};
let studyTimer,scrollFrame;
function fullModule(f){
  return f.cat&&!f.ids.length&&f.flag==='all'&&!f.year&&!f.kind;
}
function saveStudy(){
  clearTimeout(studyTimer);studyTimer=null;
  study.updated=Date.now();
  const f=study.scope;
  if(fullModule(f)&&inModule(I[study.at],f.cat)){
    study.positions[f.cat]={id:study.at,updated:study.updated};
  }
  save();
}
function leaveStudy(){
  cancelAnimationFrame(scrollFrame);scrollFrame=0;
  if(studyTimer)saveStudy();
}
function showStudy(items,label){
  if(page!=='study'){deck.previous=page;deck.scroll=scrollY}
  if(items){
    study.scope={...blankScope(),ids:items.map(q=>q.id),label};
    study.at='';
  }
  deck.shown.clear();
  go('study');
}
function studyToolbar(){
  const f=study.scope;
  const tags=[f.label,f.cat,f.year&&f.year+' 年',f.kind,f.flag!=='all'&&studyFlags[f.flag]].filter(Boolean);
  return `<div id="studyBar">
    <div class="row"><button data-a="studyBack" class="studyBack" aria-label="返回"><svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><path d="M12 4 6 10l6 6" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>快速背题</button>
    <div class="actions"><button id="studyCounter" data-a="studyJump" aria-label="跳转题号" ${!deck.rows.length?'disabled':''}></button>
    <button class="studyFilter" data-a="studyFilter"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M2 5h16M5 10h10M8 15h4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7"/></svg>筛选</button></div></div>
    <div class="studyModes">${Object.entries(studyModes).map(([k,t])=>`<button data-a="studyMode" data-v="${k}" aria-pressed="${study.mode===k}">${t}</button>`).join('')}</div>
    ${tags.length?`<div class="row studyScope"><button data-a="studyFilter">${esc(tags.join(' · '))}</button>${btn('清除筛选','studyReset','','text')}</div>`:''}
    <div class="track"><i></i></div></div>`;
}
function studyView(){
  deck.rows=studyRows(study.scope);
  const index=Math.max(0,deck.rows.findIndex(q=>q.id===study.at));
  study.at=deck.rows[index]?.id||'';
  deck.start=Math.max(0,Math.floor(index/20)*20-20);
  deck.end=Math.min(deck.rows.length,index+20);
  return `<div class="quiz study">${studyToolbar()}
    ${deck.rows.length?`<div id="studyBefore">${deck.start?btn('加载前面的题目','studyEarlier','','text'):''}</div>
    <div id="studyCards">${deck.rows.slice(deck.start,deck.end).map((q,i)=>studyCard(q,deck.start+i)).join('')}</div>
    <div id="studyEnd">${studyEnd()}</div>`:`<div class="panel studyEmpty"><h3>当前没有符合条件的题目</h3><p class="sub">可以调整筛选条件，或回到全部题目。</p>${btn('查看全部题目','studyReset','','btn primary')}</div>`}
    </div>`;
}
function studyEnd(){
  if(deck.end<deck.rows.length)return btn('继续加载','studyMore','','text');
  return `<p class="sub">已到本组最后一题</p><div class="actions">${btn('从头再背','studyFirst')+btn('只看重点','studyFocus','','btn primary')}</div>`;
}
function answerSource(q){
  return q.credit?'<p class="tiny">'+esc(q.credit)+'</p>':'';
}
function readingBlock(q){
  if(!q.reading)return '';
  return `<section class="readingBlock"><div class="row"><strong>阅读材料 · 摘要</strong><a class="text" href="${esc(q.readingUrl)}" target="_blank" rel="noopener noreferrer">查看原文 ↗</a></div>${q.reading.split('\n\n').map(line=>'<p>'+esc(line)+'</p>').join('')}</section>`;
}
// Only a reviewed full-width space separates blanks. Keep each phrase intact on narrow screens.
function optionText(text){
  if(!text.includes('　'))return '<span>'+html(text)+'</span>';
  return '<span class="wordParts">'+text.split('　').map(part=>'<span>'+esc(part)+'</span>').join(' ')+'</span>';
}
function writtenAnswer(q){
  const w=q.writing;
  const link=(name,url)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`;
  const alternate=w.alternate?link(w.alternate[0]+' · '+w.alternate[2],w.alternate[1]):'';
  return `<div class="essayText">
    <div class="answerPlan">${w.points.map(point=>'<span>'+esc(point)+'</span>').join('')}</div>
    <b class="tiny">参考范文 · ${q.explanation.replace(/\s/g,'').length} 字</b>
    ${q.explanation.split('\n').map(p=>'<p>'+esc(p)+'</p>').join('')}
    <details><summary>题目出处与范文依据</summary>
      ${esc(w.label)} · ${esc(q.number)}
      ${link(S[q.source].title,w.url)}${alternate}
      <div>本站撰写的参考范文，依据以下资料</div>
      ${w.links.map(k=>link(...D.writingRefs[k])).join('')}
    </details>
  </div>`;
}
function studyAnswers(q,visible){
  if(q.writing)return visible?`<div class="modelAnswer"><strong>答题思路</strong>${writtenAnswer(q)}</div>`:'';
  if(!q.options.length)return visible?`<div class="modelAnswer"><strong>参考作答</strong><div>${html(q.explanation)}</div></div>`:'';
  if(q.noScore){
    const options=q.pic?'':'<div class="studyOptions">'+q.options.map((o,i)=>`<div class="studyChoice"><b>${ABC[i]}</b>${optionText(o)}</div>`).join('')+'</div>';
    return options+(visible?`<div class="hint"><b>争议题 · 不计分</b><br>${html(q.explanation)}</div>`:'');
  }
  if(q.pic&&!q.tableOnly)return visible?`<div class="studyCorrect">参考答案　${letters(q.answer)}</div>`:'';
  const ids=study.mode==='quick'?q.answer:q.options.map((_,i)=>i);
  return `<div class="studyOptions">${ids.map(i=>{
    const correct=visible&&q.answer.includes(i);
    return `<div class="studyChoice${correct?' studyCorrect':''}"><b>${ABC[i]}</b>${optionText(q.options[i])}${correct&&study.mode!=='quick'?'<em aria-label="正确">✓</em>':''}</div>`
  }).join('')}</div>`;
}
function studyCard(q,i){
  const mode=study.mode,id=q.id,tag=studyTag(q);
  const visible=mode!=='cover'||deck.shown.has(id);
  const expanded=mode==='full'||deck.shown.has(id);
  const reasoning=expanded&&q.options.length&&!q.noScore?(q.pic?analysisImage(q):`<div class="studyReason">${html(q.explanation)}</div>`):'';
  const note=expanded&&!q.writing?`<div class="tiny studySource">${esc(S[q.source].title)} · ${esc(q.number)}${q.refs&&ref(q.refs)?'<br>'+esc(ref(q.refs)):''}</div>`:'';
  const topic=`<span>${esc(q.writing?.group||q.category)} · ${type(q)} · ${esc(S[q.source].year)}</span>`;
  return `<article class="panel studyCard" id="card-${id}" data-n="${i}">
    <div class="row"><div class="meta"><strong>${String(i+1).padStart(2,'0')}</strong>${topic}${meta(q.kind,q.kind==='公开题'?'':'alt')}</div>
    <button class="studyStar" data-a="studyStar" data-v="${id}" aria-label="收藏" aria-pressed="${starred(q)}">${starred(q)?'★':'☆'}</button></div>
    ${readingBlock(q)}${q.pic?clip(q,q.pic):''}${!q.pic||q.tableOnly?`<h3>${html(q.stem)}</h3>`:''}
    ${studyAnswers(q,visible)}${visible?answerSource(q):''}
    ${mode==='cover'?btn(visible?'收起答案':'查看答案','studyReveal',id,'studyReveal'):''}
    ${reasoning}${note}${expanded?companyLinks(q):''}
    <div class="studyMarks">
      <button data-a="studyKnown" data-v="${id}" aria-pressed="${tag==='known'}"><span>✓</span>已掌握</button>
      <button data-a="studyFocusMark" data-v="${id}" aria-pressed="${tag==='focus'}"><span>⚑</span>重点记忆</button>
      ${mode==='quick'&&!q.writing?btn(expanded?'收起':q.noScore?'出处':q.options.length?'解析':'出处','studyReveal',id,'text'):''}
    </div></article>`;
}
function studyPosition(i){
  const n=deck.rows.length;
  study.at=deck.rows[i]?.id||'';
  $('#studyCounter').textContent=(n?i+1:0)+' / '+n;
  $('#studyBar i').style.width=(n?(i+1)*100/n:0)+'%';
}
function afterStudyRender(){
  const i=Math.max(0,deck.rows.findIndex(q=>q.id===study.at));
  studyPosition(i);
  if(i>0){
    const card=document.getElementById('card-'+study.at);
    scrollBy(0,card.getBoundingClientRect().top-$('#studyBar').offsetHeight-8);
  }
  if(!syncRender)saveStudy();
}
function moreStudy(earlier){
  const cards=$('#studyCards');
  const prev=deck.start;
  if(earlier){
    const first=cards.firstElementChild,top=first.getBoundingClientRect().top;
    deck.start=Math.max(0,prev-20);
    cards.insertAdjacentHTML('afterbegin',deck.rows.slice(deck.start,prev).map((q,i)=>studyCard(q,deck.start+i)).join(''));
    if(!deck.start)$('#studyBefore').innerHTML='';
    scrollBy(0,first.getBoundingClientRect().top-top);
  }else if(deck.end<deck.rows.length){
    const start=deck.end;
    deck.end=Math.min(deck.rows.length,start+20);
    cards.insertAdjacentHTML('beforeend',deck.rows.slice(start,deck.end).map((q,i)=>studyCard(q,start+i)).join(''));
    $('#studyEnd').innerHTML=studyEnd();
  }
  pictures(cards);
}
function trackStudy(){
  scrollFrame=0;
  if(page!=='study'||!deck.rows.length||dlg.open)return;
  if(deck.end<deck.rows.length&&$('#studyEnd').getBoundingClientRect().top<innerHeight+650)moreStudy(false);
  const list=$('#studyCards').children,edge=$('#studyBar').getBoundingClientRect().bottom+52;
  let lo=0,hi=list.length-1;
  while(lo<hi){
    const mid=(lo+hi+1)>>1;
    if(list[mid].getBoundingClientRect().top<=edge)lo=mid;else hi=mid-1;
  }
  // The last card can be too short to reach the sticky toolbar.
  const atEnd=deck.end===deck.rows.length&&scrollY>0&&
    Math.ceil(scrollY+innerHeight)>=document.documentElement.scrollHeight-2;
  const i=atEnd?deck.rows.length-1:Number(list[lo].dataset.n);
  if(study.at!==deck.rows[i].id){
    studyPosition(i);
    clearTimeout(studyTimer);
    studyTimer=setTimeout(saveStudy,250);
  }
}
window.addEventListener('scroll',()=>{
  if(page==='study'&&!scrollFrame)scrollFrame=requestAnimationFrame(trackStudy);
},{passive:true});
function flushStudy(){
  if(page!=='study')return;
  if(scrollFrame){cancelAnimationFrame(scrollFrame);trackStudy()}
  if(studyTimer)saveStudy();
}
window.addEventListener('pagehide',flushStudy);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushStudy()});
function studyFilter(){
  const f=study.scope;
  const opts=Object.entries(studyFlags).map(([k,t])=>[k,t+' · '+studyRows({...f,flag:k}).length]);
  modal('筛选题目',`<div class="studyFields">
    ${f.ids.length?`<label class="subsetCheck"><input type="checkbox" id="keepSubset" checked>限定在${esc(f.label)}（${f.ids.length} 题）</label>`:''}
    <label>专项${select('studyCat',[['','推荐专项'],...moduleCats],f.cat,'专项')}</label>
    <label>资料年份${select('studyYear',[['','全部年份'],...studyYears],f.year,'资料年份')}</label>
    <label>题目来源${select('studyKind',[['','全部来源'],...studyKinds.filter(k=>k!=='模拟卷'||f.ids.some(id=>I[id]?.kind===k))],f.kind,'题目来源')}</label>
    <label>复习状态${select('studyFlag',opts,f.flag,'复习状态')}</label>
    </div><p class="tiny">年份按资料标注。背题不计入答题正确率。</p>
    <div class="actions">${btn('清除筛选','studyReset')+btn('查看 '+deck.rows.length+' 题','studyApply','','btn primary')}</div>`);
}
function pendingScope(){
  const scope=$('#keepSubset')?.checked?{...study.scope}:blankScope();
  return {...scope,cat:$('#studyCat').value,year:$('#studyYear').value,kind:$('#studyKind').value,flag:$('#studyFlag').value};
}
dlg.addEventListener('change',()=>{
  if(!$('#studyFlag'))return;
  const f=pendingScope();
  for(const opt of $('#studyFlag').options){
    opt.textContent=studyFlags[opt.value]+' · '+studyRows({...f,flag:opt.value}).length;
  }
  dlg.querySelector('[data-a="studyApply"]').textContent='查看 '+studyRows(f).length+' 题';
});
function refreshStudyCard(id){
  const q=I[id],card=document.getElementById('card-'+id);
  if(!matchesFlag(q,study.scope.flag)){
    const n=Number(card.dataset.n);
    study.at=(deck.rows[n+1]||deck.rows[n-1])?.id||'';
    go('study');return;
  }
  card.outerHTML=studyCard(q,Number(card.dataset.n));
  pictures(document.getElementById('card-'+id));
  saveStudy();
}
function studyAction(a,v){
  switch(a){
    case 'studySet':{
      const set=sets.find(p=>p.source===v);
      if(study.scope.label===set.title&&study.scope.ids.length===set.items.length&&study.scope.flag==='all'&&!study.scope.cat&&!study.scope.kind&&!study.scope.year)showStudy();
      else showStudy(set.items,set.title);
      return;
    }
    case 'studyModule':{
      const f=study.scope;
      if(f.cat!==v||!fullModule(f)){
        study.scope={...blankScope(),cat:v};
        study.at=study.positions[v]?.id||'';
      }
      showStudy();return;
    }
    case 'studyAdded':showStudy(coreQuestions.filter(q=>q.recheck),'新题练习');return;
    case 'studyOpen':showStudy();return;
    case 'studyList':showStudy(rows,'当前题目列表');return;
    case 'studySource':showStudy(bySrc(v),S[v].title);return;
    case 'studyBack':go(deck.previous);scrollTo(0,deck.scroll);return;
    case 'studyFilter':studyFilter();return;
    case 'studyEarlier':moreStudy(true);return;
    case 'studyMore':moreStudy(false);return;
    case 'studyJump':{
      const i=deck.rows.findIndex(q=>q.id===study.at);
      modal('跳转题号',`<form id="jumpStudy"><label>当前范围共 ${deck.rows.length} 题<input type="number" id="readNo" min="1" max="${deck.rows.length}" value="${i+1}" required inputmode="numeric"></label><button class="btn primary">跳转</button></form>`);
      $('#jumpStudy').onsubmit=e=>{e.preventDefault();const row=deck.rows[Number($('#readNo').value)-1];if(row){study.at=row.id;go('study')}};
      $('#readNo').select();return;
    }
    case 'studyMode':if(study.mode===v)return;flushStudy();study.mode=v;deck.shown.clear();go('study');return;
    case 'studyApply':study.scope=pendingScope();break;
    case 'studyReset':study.scope=blankScope();break;
    case 'studyFirst':break;
    case 'studyFocus':study.scope.flag='focus';break;
    case 'studyReveal':
      if(deck.shown.has(v))deck.shown.delete(v);else deck.shown.add(v);
      refreshStudyCard(v);return;
    case 'studyKnown':
    case 'studyFocusMark':{
      const tag=a==='studyKnown'?'known':'focus';
      study.marks[v]={tag:studyTag(I[v])===tag?'':tag,updated:Date.now()};
      refreshStudyCard(v);return;
    }
    case 'studyStar':
      toggleStar(v);
      refreshStudyCard(v);return;
    default:return;
  }
  study.at='';deck.shown.clear();go('study');
}

function nav(){const cur=page==='study'?'home':page=='work'?origin:page;$('#nav').innerHTML=Object.entries(pages).map(([k,n])=>btn(n,'go',k,k==cur?'active':'')).join('')}
function go(p,top=true){if(page==='study')leaveStudy();if(dlg.open)dlg.close();page=p;nav();main.innerHTML=({home,study:studyView,sources,guide,exam,mine:collection,records,backup,work:work,finish:finish,library,archive}[page]||home)();if(top)scrollTo(0,0);if($('#results'))showList();pictures();if(page==='study')afterStudyRender();if(page==='exam')estimate();tick()}
function resumeBlock(){
  const paused=Object.values(account.paused).sort((a,b)=>runTime(b)-runTime(a));
  const line=(r,active)=>`<div class="panel row"><div><b>${r.exam?'模拟考试进行中':'上次练习'} · ${esc(r.name)}</b><div class="tiny">已答 ${Object.keys(r.picks).length} / ${r.ids.length} ${active&&r.until?'<span class="time"></span>':''}</div></div>${btn('继续作答',active?'resume':'resumeOther',active?'':r.uid,'btn primary small')}</div>`;
  return (db.run?line(db.run,true):'')+paused.map(r=>line(r,false)).join('');
}
function bridge(){
  const cables=[185,382].map((x,j)=>Array.from({length:9},(_,i)=>{
    const y=40+j*13+i*6,w=12+i*9;
    return `<path d="M${x-w} 158L${x} ${y}L${x+w} 158"/>`;
  }).join('')).join('');
  return `<svg viewBox="0 0 520 215" fill="none" aria-hidden="true">
    <path fill="#71b9a0" opacity=".15" d="M0 179L130 120L190 147L287 79L377 138L475 62L543 89V215H0Z"/>
    <path fill="#0d3839" opacity=".46" d="M0 211L150 138L287 189L410 100L473 132L521 87V216H0Z"/>
    <g stroke="#b0dbbf" opacity=".64">${cables}</g>
    <path stroke="#9acfb7" stroke-width="3" d="M185 30V197M382 43V175M72 159H520M110 161V194M284 161V191M462 161V189"/>
    <path fill="#f4dfab" d="M296 21A22 22 0 1 0 296 65A22 22 0 1 0 296 21"/>
    <path stroke="#fae4b5" d="M72 156H520"/>
    <path fill="#13504f" d="M0 209L138 175L264 193L376 163L520 187V215H0Z"/>
    <path stroke="#a6d0c4" opacity=".48" d="M62 198H198m34 0h61m80 0h122m-184 8h48m-215-1h69"/>
  </svg>`;
}
const attempted=q=>practiced(q)&&!lastSeen.get(q.id)?.missed;
function moduleRow(cat){
  const a=Q.filter(q=>inModule(q,cat)),n=a.filter(attempted).length;
  const writing=writingGroups.find(g=>groupName(g)===cat);
  const [caption,shape]=moduleInfo[writing?'主观题':cat===companySet?'集团知识':cat];
  const active=moduleActive(cat);
  return `<div class="moduleRow">
    <button class="moduleName" data-a="category" data-v="${cat}" aria-label="${cat}题目列表">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${shape}"/></svg>
      <span><strong>${writing||(cat==='公共基础'?'常识判断':cat==='集团知识'?'集团全部题':cat)}</strong>${priorityCats.includes(cat)?meta('优先'):''}
      <small>${n?'已练 '+n+' / '+a.length:writing||cat===companySet||cat==='集团知识'?a.length+' 题':caption}</small></span>
    </button>
    <div class="moduleButtons" role="group" aria-label="${cat}">${btn('背题','studyModule',cat,'text')+btn(active?'继续':n===a.length?'重练':'练习','moduleRun',cat,'btn small'+(active||cat===companySet||priorityCats.includes(cat)?' primary':''))}</div>
  </div>`;
}
function moduleActive(cat){
  return db.run&&!db.run.exam&&db.run.name===cat&&db.run.ids.every(id=>inModule(I[id],cat));
}
function practiceModule(cat){
  if(moduleActive(cat))return action('resume');
  const items=Q.filter(q=>inModule(q,cat)),fresh=items.filter(q=>!attempted(q));
  start(fresh.length?fresh:items,cat);
}
function recommendedPapers(){
  return recommended.map(p=>`<button class="setLink" data-a="showSet" data-v="${esc(p.source)}">
    <span>${meta(p.supplement?'补充卷':'模拟卷',p.supplement?'alt':'')}<strong>${esc(p.title)}</strong></span>
    <small>${p.items.length} 题</small><span class="chevron" aria-hidden="true">›</span></button>`).join('');
}
function home(){
  const count=seen().length,bad=allItems.filter(wrong).length,totals=summarize(historyRows.values());
  return `<div class="hero sprint">${bridge()}
    <div class="eyebrow">建议复习时间</div>
    <h1>行测 <em>75%</em></h1>
    <p><span>集团知识 <b>15%</b></span><span>主观题 <b>10%</b></span></p>
    <div class="actions">${btn('快速背题','studyOpen','','btn gold')+btn(bad?'错题本 '+bad:'错题本','mine','wrong','btn ghost')+btn('主观题','writingJump','','btn ghost')}</div>
  </div>
  ${resumeBlock()}
  <div class="plan">
    <section class="mainFocus">
      ${title('行测专项',btn('行测整卷','go','exam','text'))}
      <div class="panel modules">${aptitudeCats.map(moduleRow).join('')}</div>
    </section>
    <section class="companyFocus">
      ${title('集团知识',btn('集团速记','companyGuide','','text'))}
      <div class="panel modules">${moduleRow(companySet)}${moduleRow('集团知识')}</div>
    </section>
    <section class="extras" id="writingFocus">
      ${title('主观题',btn('全部 '+Q.filter(q=>q.writing).length+' 题','category','主观题','text'))}
      <div class="panel modules">${writingGroups.map(g=>moduleRow(groupName(g))).join('')}</div>
    </section>
    ${recommended.length?`<section class="setFocus">
      ${title('行测整卷',btn('全部 '+sets.length+' 套','go','exam','text'))}
      <div class="panel modules">${recommendedPapers()}</div>
    </section>`:''}
  </div>
  ${title('练习记录',btn('答题记录与备份','records','','text'))}
  <div class="strip">${[[count,'已练专项题','library','done'],[totals.pct,'累计正确率','records',''],[bad,'待订正','mine','wrong'],[allItems.filter(starred).length,'已收藏','mine','star']].map(([a,b,c,d])=>btnStat(a,b,c,d)).join('')}</div>
  ${title('全部题目',btn('题目列表 · '+Q.length,'library','','text'))}
  <div class="panel browseAll"><div class="actions">${btn('随机刷题','random','','btn small')+btn('背新题','studyAdded','','btn small')+btn('练新题','added','','btn small')}</div>
  ${['公开题','改编','原创','延伸'].map((k,i)=>`<button class="row item" data-a="kind" data-v="${k}">${meta(k,i?'alt':'')}<b>${Q.filter(q=>q.kind===k).length} 题</b></button>`).join('')}</div>
  <p class="notice">${persistent?'记录保存在当前浏览器，清理缓存或更换设备前请先备份。':'当前浏览器不能持久保存，请在退出前导出记录。'}</p>`;
}

function btnStat(v,n,a,d){return `<button class="stat" data-a="${a}" data-v="${d}"><b>${v}</b><small>${n}</small></button>`}
function sources(){
let years=[2026,2025,2024,2023,2022];
return `<h1>历年题库</h1><div class="tabs">${['全部',...years,'财务专项','命题依据'].map(t=>btn(t,'year',t,filters.year==String(t)||(!filters.year&&t=='全部')?'on':'')).join('')}</div><div id="sources">${[...years,'财务专项','命题依据'].map(t=>{
if(filters.year&&filters.year!='全部'&&filters.year!=t)return '';
let list=Object.values(S).filter(s=>{if(s.id.startsWith('da')||['finbao','finhui','finda'].includes(s.id))return t=='财务专项';if(s.id.startsWith('fin')||s.id=='sd'||s.id==='company2026')return t=='命题依据';return s.year===t});
return title(t+(typeof t=='number'?' 年':''),meta(list.length+' 份'))+list.map(s=>{
let set=sets.find(p=>p.source===s.id),a=bySrc(s.id),n=a.filter(q=>q.kind=='公开题').length,raw=D.raw[s.id],pic=D.pics[s.id],pdf=D.pdfs[s.id];
const tag=set?meta((set.supplement?'补充卷':'模拟卷')+' · '+set.items.length+' 题'):a.length?meta('分题练习','alt'):'';
const files=(raw||pic?btn(pic?'查看原图':'文字摘录','archive',s.id,'text'):'')+(pdf?btn('查看 PDF','pdf',s.id,'text'):'');
const whole=set?'<div class="actions btnrow">'+btn('整卷练习','showSet',s.id,'btn small primary')+btn('背整卷','studySet',s.id,'btn small')+'</div>':'';
const counts=[n?'公开题 '+n+' 道':'',a.length>n?'配套练习 '+(a.length-n)+' 道':''].filter(Boolean).join(' · ');
const drills=(n?btn('练公开题','original',s.id,'btn small primary'):'')+btn('背题','studySource',s.id,'btn small')+btn('题目列表','source',s.id,'btn small');
const separate=!a.length?'':set?`<details><summary class="text">分题练习</summary><p class="sub">${counts}</p><div class="actions btnrow">${drills}</div></details>`:`<p class="sub">${counts}</p><div class="actions btnrow">${drills}</div>`;
return `<article id="source-${esc(s.id)}" class="panel"><div class="row"><div>${tag}</div><div class="actions">${files}</div></div><h3 class="sourceTitle" style="margin-top:7px">${esc(s.title)}</h3>${whole}${separate}</article>`}).join('')}).join('')}</div>`}
async function readText(k){
  const target=$('#rawText');if(!target)return;
  target.textContent='正在加载原文…';
  try{target.textContent=new TextDecoder().decode(await readFile(D.raw[k]))
  }catch{target.innerHTML='原文暂时未加载成功。 '+btn('重试','reloadText',k,'btn small')}
}
function archive(){let pics=D.pics[source],v=D.raw[source];return `<div class="actions">${btn('返回资料','backsrc','','text')}${bySrc(source).length?btn('查看配套题','source',source,'text'):''}</div><h2 class="title">${esc(S[source].title)}</h2>${pics?`<div class="tabs">${pics.map((_,i)=>btn('第 '+(i+1)+' 页','sheet',i)).join('')}</div>`+pics.map((_,i)=>`<img class="origpage archive" id="p${i}" loading="lazy" alt="预览第${i+1}页" data-picture="${pics[i]}">`).join(''):`<div id="rawText" class="reader panel" role="status">正在加载原文…</div>`}${btn('回到顶部','top','','text')}`}
function companyLinks(q){
  if(!q.company)return '';
  const links=q.company.refs.map(k=>{
    const [name,url]=D.companySources[k];
    return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`;
  });
  return '<details class="companyLinks"><summary>查阅依据</summary>'+links.join('')+'</details>';
}
let companySearch='';
function companyChapters(){
  const key=companySearch.trim().replace(/\s/g,'').toLowerCase();
  return companyGroups.map(group=>{
    const all=Q.filter(q=>q.company?.group===group);
    const found=all.filter(q=>[group,q.company.label,q.explanation].join(' ').replace(/\s/g,'').toLowerCase().includes(key));
    if(!found.length)return '';
    const active=moduleActive(group),n=all.filter(attempted).length;
    return `<details class="panel chapter" ${key?'open':''}>
      <summary>${esc(group)}<small>${key?'匹配 '+found.length+' 条':n?'已练 '+n+' / '+all.length:all.length+' 题'}</small></summary>
      <div class="actions">${btn('背本章','studyModule',group,'text')+btn(active?'继续练习':'练本章','moduleRun',group,'btn small primary')}</div>
      ${found.map(q=>`<div class="guide"><b>${esc(q.company.label)}</b><div>${esc(q.explanation)}${companyLinks(q)}</div></div>`).join('')}
    </details>`;
  }).join('')||'<p class="sub">没有匹配的知识点，换个关键词试试。</p>';
}
function guide(){
  const sections=D.guide.split('#').filter(Boolean).map(s=>s.trim().split('\n'));
  const tabs=['集团速记',...sections.map(s=>s[0]),'成员名录'];
  const header=`<h1>知识手册</h1><div class="tabs">${tabs.map((t,i)=>btn(t,'guide',i,i===guideTab?'on':'')).join('')}</div>`;
  if(guideTab===0)return header+`<input type="search" id="companySearch" aria-label="搜索集团速记" placeholder="搜速记，如蜀道装备、两路、支柱" value="${esc(companySearch)}">
    <div id="companyChapters">${companyChapters()}</div>`;
  const body=guideTab===tabs.length-1?'<p class="sub">官网直属企业信息公开目录的 31 个条目，含分公司和中心，按页面顺序排列。</p>'+D.names.map((a,i)=>`<div class="panel"><b>官网第 ${i+1} 页</b><ol start="${1+i*15}">${a.map(n=>'<li>'+esc(n)+'</li>').join('')}</ol></div>`).join(''):
    '<div class="panel">'+sections[guideTab-1].slice(1).map(r=>{let [t,a,u]=r.split('|');return `<div class="guide"><b>${esc(t)}</b><div>${esc(a)}<p class="tiny">${ref(u)}</p></div></div>`}).join('')+'</div>';
  return header+body+`<div class="actions btnrow">${btn('练集团知识','category','集团知识','btn primary')}${btn('练财务专业','category','财务专业')}</div>`;
}
main.addEventListener('input',e=>{
  if(e.target.id!=='companySearch')return;
  companySearch=e.target.value;
  $('#companyChapters').innerHTML=companyChapters();
});
function ref(u){return (u||'').split(',').map(t=>/^\d+$/.test(t)?'募集说明书 PDF 第 '+t+' 页':({turn10search0:'官网名录 1',turn10search5:'官网名录 2',dir3:'官网名录 3',turn10search1:'集团官网简介',turn96search1:'集团 2026 年 11 月新闻',business:'官网业务板块',turn10search6:'集团 2025 年报道',turn27search2:'集团揭牌公告',turn29search0:'官网企业文化',turn104search1:'企业会计准则第 33 号',turn39search3:'服务区调研',turn87search1:'集团三季度经营分析会',turn25search0:'管理提升推进会',turn25search3:'财务总监培训',turn77search1:'财务共享',reits:'达渝高速案例',turn86search14:'信用评级报告'}[t]||'')).join('　')}


let rows=[],sourceScroll=0,oldPage='home',listPos=0;
function filterUI(){return `<div class="filters"><input id="search" type="search" value="${esc(filters.query)}" placeholder="搜题干、知识点或选项" aria-label="搜索">${select('cat',[['','所有专项'],...moduleCats],filters.cat,'专项')}${select('kind',[['','全部来源'],'公开题','改编','原创','延伸',...(page==='mine'?['模拟卷']:[])],filters.kind,'来源类型')}${select('type',[['','所有题型'],'单选','多选','判断','主观'],filters.type,'题型')}${select('done',[['','全部进度'],['done','已练'],['new','未练']],filters.done,'进度')}</div><div id="results"></div>`}
function library(){return `${source?btn('返回历年题库','backsrc','','text'):''}<h1>${source?esc(S[source].title):(filters.added?'新题练习':filters.cat||'全部题目')}</h1>${filterUI()}`}
function collection(){return `<h1>错题与收藏</h1><div class="tabs">${[['wrong','错题本'],['star','我的收藏'],['done','练习历史']].map(([k,t])=>btn(t,'mine',k,k==mine?'on':'')).join('')}</div><p class="tiny">错题重新答对后自动移出错题本，收藏会保留。主观题按自评记录。</p>${filterUI()}`}
function matchesQuery(q,query){
  const text=[q.stem,q.topic,q.company?.label,q.company?.group,...q.options,S[q.source].title].join(' ').toLowerCase();
  if(text.includes(query))return true;
  const compact=query.replace(/\s+/g,'');
  return q.options.some(o=>o.includes('　')&&o.replaceAll('　','').includes(compact));
}
function showList(){
const query=filters.query?.trim().toLowerCase();
let a=page=='mine'?allItems.filter(mine=='star'?starred:mine=='wrong'?wrong:practiced).sort((a,b)=>(db.marks[b.id]?.date||0)-(db.marks[a.id]?.date||0)):source?bySrc(source):Q;
rows=a.filter(q=>(!filters.added||q.recheck&&coreCats.includes(q.category))&&(!filters.cat||inModule(q,filters.cat))&&(!filters.kind||q.kind==filters.kind)&&(!filters.type||type(q)==filters.type)&&(!filters.done||practiced(q)==(filters.done=='done'))&&(!query||matchesQuery(q,query)));
$('#results').innerHTML=`<div class="row"><strong>${rows.length} 道题</strong><div class="actions">${btn('背题','studyList','','btn small',!rows.length)+btn('顺序练习','begin','seq','btn primary small',!rows.length)}${btn('随机练习','begin','shuffle','btn small',!rows.length)}</div></div><div class="panel">${rows.length?rows.slice(0,limit).map((q,i)=>`<button class="item" data-a="at" data-v="${i}"><div class="meta">${meta(q.category)}${meta(q.kind,q.kind=='公开题'?'':'alt')} ${type(q)} · ${S[q.source].year} ${starred(q)?'★':''} ${wrong(q)?meta('待订正','bad'):practiced(q)?'已练':''}</div><span class="excerpt">${esc(q.pic?S[q.source].title+' · '+q.stem:q.stem)}</span></button>`).join(''):'<p class="sub">当前没有符合条件的题目。</p>'}${rows.length>limit?btn('继续显示 30 道','more','','text'):''}</div>`}
function list(fields={},src='',mode=''){source=src;filters={year:filters.year,...fields};mine=mode;limit=30;go(mode?'mine':'library')}
function papers(){
  const other=sets.filter(p=>!recommended.includes(p));
  return `<div class="row"><h1>模拟考试</h1>${btn('自主组卷','builder','','text')}</div>
    ${recommended.length?'<h2 class="title">行测整卷</h2>'+paperCards(recommended):''}
    ${other.length?'<h2 class="title">其他试卷</h2>'+paperCards(other):''}`;
}
function paperCards(group){
  return group.map(p=>{
    const completed=db.past.filter(r=>r.paper===p.source);
    const active=db.run?.paper===p.source;
    const excluded=p.items.filter(q=>q.noScore).length;
    const details=Object.entries(p.parts).map(([name,n])=>name+' '+n).join(' · ');
    return `<article id="paper-${esc(p.source)}" class="panel paper" style="scroll-margin-top:125px"><div class="row"><h3>${esc(p.title)}</h3>${meta((p.supplement?'补充卷':'模拟卷')+' · '+p.items.length+' 题',p.supplement?'alt':'')}</div>
      <p class="sub">${esc(details)}</p>
      <details><summary class="text">来源与计分</summary><p class="tiny">${esc(S[p.source].title)}</p>${p.credit?'<p class="tiny">'+esc(p.credit)+'</p>':''}
      <p class="tiny">${p.items.filter(q=>q.options.length&&!q.noScore).length} 道客观题等分折算为 100 分，多选需全部选对。${excluded?excluded+' 道争议题保留原位，不影响成绩。':''}</p></details>
      ${completed.length?`<p class="tiny">已交卷 ${completed.length} 次 · 上次 ${completed[0].grade} 分　${btn('查看上次答卷','past',db.past.indexOf(completed[0]),'text')}</p>`:''}
      <div class="row btnrow">${active?'<span class="tiny">已答 '+Object.keys(db.run.picks).length+' / '+p.items.length+'</span>':select('limit-'+p.source,[[0,'不限时'],...[30,45,60,90,120,150].map(t=>[t,t+' 分钟'])],0,p.title+' 时长')}
      <div class="actions">${btn('背整卷','studySet',p.source,'btn small')}${active?btn('继续作答','resume','','btn primary small'):btn('开始作答','startSet',p.source,'btn primary small')}</div></div>
    </article>`;
  }).join('');
}
function exam(){return `${resumeBlock()}${papers()}
<div class="panel" id="examBuilder"><h2>自主组卷</h2><div class="examfields">
<label>出题范围${select('scope',[['aptitude','行测综合卷'],['mix','总部财务综合卷'],['all','全部专项随机'],...aptitudeCats,'集团知识','财务专业'])}</label><label>题目来源${select('what',[['','全部题目'],'公开题','改编','原创','延伸'])}</label>
<label>客观题数量${select('size',[10,20,30,50,80,100],30)}</label><label>答题时间${select('minutes',[10,20,30,45,60,90,120].map(n=>[n,n+' 分钟']),45)}</label><label>另加主观题${select('written',[[0,'不加'],[1,'1 道'],[2,'2 道'],[3,'3 道']],0)}</label></div><div id="estimate" class="hint"></div>${btn('开始计时','startExam','','btn primary')}</div>
${db.past.length?title('历次模拟考试')+db.past.map((v,i)=>`<div class="panel row"><div><b>${esc(v.name)} · ${v.grade} 分</b><div class="tiny">${new Date(v.ended).toLocaleString('zh-CN')}　客观题答对 ${v.good}/${v.total}</div></div>${btn('查阅试卷','past',i,'btn small')}</div>`).join(''):''}`}
function pool(){
  const kind=$('#what').value,scope=$('#scope').value;
  const a=Q.filter(q=>!kind||q.kind===kind);
  const included=q=>scope==='aptitude'?aptitudeCats.includes(q.category):scope==='mix'||scope==='all'||q.category===scope;
  return [a.filter(q=>q.options.length&&included(q)),a.filter(q=>!q.options.length&&(scope==='mix'||scope==='财务专业'||scope==='all'||q.writing))];
}
function estimate(){
  const [a,b]=pool(),n=Math.min(+$('#size').value,a.length),k=Math.min(+$('#written').value,b.length);
  const message=`${n} 道客观题${k?' · '+k+' 道主观题（自评）':''} · ${$('#minutes').value} 分钟后自动交卷`;
  if($('#estimate').textContent!==message)$('#estimate').textContent=message;
  $('[data-a="startExam"]').disabled=!n;
}
function startExam(){
  const [a,b]=pool(),n=+$('#size').value,minutes=+$('#minutes').value;
  const weights={aptitude:aptitudeOrder,mix:financeOrder}[$('#scope').value];
  const z=weights?balanced(a,n,weights):shuffle(a).slice(0,n);
  if(z.length)start([...z,...shuffle(b).slice(0,+$('#written').value)],$('#scope').selectedOptions[0].textContent,0,minutes);
}
const aptitudeOrder=['言语理解','判断推理','资料分析','言语理解','判断推理',
  '公共基础','言语理解','判断推理','数量关系','资料分析',
  '言语理解','判断推理','公共基础','言语理解','判断推理'];
const financeOrder=['财务专业','集团知识','财务专业','言语理解','判断推理','集团知识','资料分析','财务专业','公共基础','数量关系'];
function balanced(a,n,order){
  // Keep each slot in its subject even when all questions in that subject have been seen.
  const rank=q=>!practiced(q)?0:wrong(q)?1:2;
  const left=shuffle(a).sort((x,y)=>rank(x)-rank(y)),result=[];
  for(let i=0;i<n&&left.length;i++){
    const j=left.findIndex(q=>q.category===order[i%order.length]);
    result.push(left.splice(j<0?0:j,1)[0]);
  }
  return result;
}

function start(a,name,pos=0,minutes=0,paper=null){if(!a.length)return msg('没有符合条件的题目');if(page==='finish'){origin='home';listPos=0}
if(db.run&&db.run.exam){if(!confirm('还有一场考试未交卷。现在交卷并开始新的练习？'))return;submit(db.run,true)}
if(db.run&&!db.run.exam&&Object.keys(db.run.picks).length<db.run.ids.length&&(Object.keys(db.run.draft||{}).length||Object.keys(db.run.picks).length||db.run.pos)&&!confirm('开始新练习会替换上次练习的答题卡，已答记录、错题和收藏保留。继续吗？'))return;
if(page!=='finish'){origin=page;listPos=scrollY}session=db.run={uid:notebook.freshId(),ids:a.map(x=>x.id),name,pos,paper,exam:!!minutes||!!paper,until:minutes?Date.now()+minutes*60000:0,picks:{},draft:{},self:{},started:Date.now()};save();go('work')}
function stats(r){let a=r.ids.map(t=>I[t]),obj=a.filter(q=>q.options.length&&!q.noScore),good=obj.filter(q=>score(r.picks[q.id],q)).length,total=obj.length,answered=Object.keys(r.picks).length;
return {good,total,answered,grade:total?Math.round(good*1000/total)/10:0,miss:obj.filter(q=>!score(r.picks[q.id],q)),sub:a.filter(q=>!q.options.length).length,disputed:a.filter(q=>q.noScore).length}}
function submit(r,quiet=false){if(!r||r.ended)return;let st=stats(r);r.ended=Date.now();r.grade=st.grade;r.good=st.good;r.total=st.total;
if(r.exam){for(let id of r.ids){let q=I[id];if(q.options.length||r.picks[id])saveMark(id,q.options.length?!!score(r.picks[id],q):null,r.picks[id]||[],r,!r.picks[id])}r.updated=r.ended;changedPapers.set(r.uid,r);db.past=[r,...db.past]}
db.run=null;session=r;save();if(!quiet)go('finish')}
function tick(){if(!db.run?.exam||!db.run.until)return;let sec=Math.ceil((db.run.until-Date.now())/1000);
if(sec<=0){submit(db.run);msg('时间到，已自动交卷');return}
document.querySelectorAll('.time').forEach(e=>e.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'))}
function jump(r){return `<div class="jump">${r.ids.map((id,i)=>{let q=I[id],v=r.picks[id],key=r.exam&&!r.ended;
return btn(i+1,'jump',i,((key?v?'right':'':q.noScore?'neutral':q.options.length?(v?score(v,q)?'right':'miss':r.ended&&r.exam?'miss':''):r.self[id]===false?'miss':v?'right':'')+(i==r.pos?' here':''))) }).join('')}</div>`}
function clip(q,clips){
  const pages=clips.map(([p,top,bottom,left=0,right=1000])=>{
    const width=right-left;
    const file=q.recheck?D.recheckPages[q.source][p]:D.pics[q.source][p-1];
    const position=`width:${100000/width}%;transform:translate(-${left/10}%,-${top/10}%)`;
    return `<div class="clip" style="aspect-ratio:${width} / ${(bottom-top)*1.416}"><img alt="第 ${p} 页原文" style="top:0;${position}" data-picture="${file}"></div>`;
  }).join('');
  if(!q.recheck)return '<div class="scans">'+pages+'</div>';
  return `<div class="scans compactScan">${pages}</div><button class="text zoomScan" type="button" aria-pressed="false">放大原图</button>`;
}
document.addEventListener('click',e=>{
  const button=e.target.closest('.zoomScan');
  if(!button)return;
  const scan=button.previousElementSibling;
  const expanded=scan.classList.toggle('zoomed');
  button.setAttribute('aria-pressed',String(expanded));
  button.textContent=expanded?'适应屏宽':'放大原图';
  scan.scrollLeft=0;
  if(scan.getBoundingClientRect().top<80)scan.scrollIntoView({block:'start'});
});
function analysisImage(q){
  if(q.noScore||q.ownReason)return '<p class="prose">'+esc(q.explanation)+'</p>';
  if(q.correction)return '<p class="prose">'+esc(q.explanation)+'</p><details><summary>查看有误的原卷解析</summary>'+clip(q,q.analysisPic)+'</details>';
  return clip(q,q.analysisPic);
}
function work(){
let r=session,id=r.ids[r.pos],q=I[id],done=r.ended,testing=r.exam&&!done,locked=!!done||(!testing&&r.picks[id]!==undefined),v=r.picks[id]??r.draft[id]??(q.options.length?[]:''),correct=!!score(r.picks[id],q),multi=q.multiple||q.answer.length>1,answered=Object.keys(r.picks).length;
const imageOptions=q.pic&&!q.tableOnly;
let opts=q.options.map((o,i)=>{let picked=v.includes(i),a=q.answer.includes(i);return `<button data-a="pick" data-v="${i}" aria-pressed="${picked}" class="option ${multi?'multi':''} ${imageOptions?'gridopt':''} ${locked&&!q.noScore?(a?'good':picked?'err':''):picked?'selected':''}" ${locked?'disabled':''}><i>${ABC[i]}</i>${imageOptions?'':optionText(o)}${locked&&!q.noScore&&(a||picked)&&!imageOptions?'<b>'+(a?'正确':'误选')+'</b>':''}</button>`}).join('');
let subj=!q.options.length,explain=locked?`<div class="result ${!subj&&!correct&&!q.noScore?'bad':''}"><b>${q.writing?'答题思路':subj?'参考作答':q.noScore?'争议题 · 不计分　所选 '+letters(v):(correct?'回答正确':v.length?'回答错误':'未答')+'　参考答案 '+q.answer.map(i=>ABC[i]).join('')+(correct?'':'　所选 '+(v.map(i=>ABC[i]).join('')||'无'))}</b>${answerSource(q)}${q.writing?writtenAnswer(q):q.pic?analysisImage(q):'<p class="prose">'+esc(q.explanation)+'</p>'}${companyLinks(q)}${q.refs?'<p class="tiny">'+esc(ref(q.refs))+'</p>':''}${subj?`<div class="actions btnrow">${btn('已掌握','self','ok','btn small '+(r.self[id]===true?'primary':''))}${btn('加入错题','self','no','btn small '+(r.self[id]===false?'primary':''))}</div>`:''}</div>`:'';
return `<div class="quiz"><div class="qtop"><div class="row">${r.reviewUid?btn('返回记录','backLog','','text'):btn(done?'成绩':'暂存退出','leave','','text')}<div class="actions">${r.reviewUid?'<span class="tiny">'+formatDate(r.ended)+'</span>':testing&&r.until?'<span class="time"></span>':''}${r.reviewUid?'':btn((r.pos+1)+' / '+r.ids.length+' · 答题卡','jumpList','','btn small')}${done?'':btn(testing?'交卷':'结束练习','submit','','btn small')}</div></div>${bar(answered,r.ids.length)}</div>
<div class="panel question"><div class="row"><div class="meta">${meta(type(q)+'题')}${meta(q.writing?.group||q.category)}${meta(q.kind,'alt')}${esc(q.topic||'')}</div>${btn(starred(q)?'★':'☆','star',id,'fav')}</div>
<p class="tiny" style="margin-top:12px">${esc(S[q.source].title)}　·　${q.kind=='延伸'?'参考题号 ':''}${esc(q.number)}</p>
${readingBlock(q)}${q.pic?clip(q,q.pic):''}${imageOptions?'':'<div class="stem">'+esc(q.stem)+'</div>'}
${subj?`<textarea id="writtenAnswer" maxlength="6000" ${locked?'readonly':''} placeholder="写下答题要点，或在纸上作答">${esc(v)}</textarea>`:imageOptions?'<div class="optgrid">'+opts+'</div>':opts}
${explain}${locked&&lastSeen.has(id)?'<div class="btnrow">'+btn('本题作答记录','pastAnswers',id,'text')+'</div>':''}<div class="bottom">${r.reviewUid?btn('返回记录','backLog')+btn('重做这道题','redoOne',id,'btn primary'):`${btn('上一题','prev','','btn',r.pos===0)}
${!locked&&!testing?btn(subj?'查看参考作答':'确认答案','confirm','','btn primary',!subj&&!v.length):''}
${r.pos===r.ids.length-1?btn(done?'查看成绩':testing?'提交试卷':'查看小结',done?'finish':'submit','','btn '+(locked||testing?'primary':'')):btn(!locked&&!testing?'跳过':'下一题','next','','btn '+(locked||testing?'primary':''))}`}</div></div></div>`}
function finish(){let r=session,st=stats(r),attempted=st.total-st.miss.filter(q=>!r.picks[q.id]).length,mistakes=st.miss.filter(q=>r.exam||r.picks[q.id]);return `<div class="quiz"><h1>${r.exam?'考试成绩':'练习小结'}</h1><p class="sub">${esc(r.name)}</p><div class="strip">${[[r.exam?st.grade:pct(st.good,attempted),r.exam?'客观题成绩':'客观题正确率'],[st.good,'答对'],[r.ids.length-st.answered,'未答'],[st.sub,'主观题']].map(([v,k])=>btnStat(v,k,'jumpList','')).join('')}</div><div class="actions">${btn('逐题查看','jump',0,'btn primary')}${mistakes.length?btn('重练错题 '+mistakes.length,'retry'):''}${btn('回到练习','home')}</div><div class="panel"><h2>答题卡</h2><p class="sub">点击题号查看解析。${r.exam?'未答的计分题按错题计入。':''}${st.sub?'主观题请自行对照参考答案。':''}${st.disputed?st.disputed+' 道争议题不计分，标为灰色。':''}</p>${jump(r)}</div></div>`}


function download(file,url){let a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove()}
const objectUrls=new Map();
function readMedia(path,type){
  if(!objectUrls.has(path)){
    const p=readFile(path).then(buf=>URL.createObjectURL(new Blob([buf],{type}))).catch(e=>{objectUrls.delete(path);throw e});
    objectUrls.set(path,p)
  }
  return objectUrls.get(path)
}
async function loadImage(img) {
  try{
    img.src=await readMedia(img.dataset.picture,'image/jpeg');
  }catch{
    if(!img.isConnected)return;
    const b=document.createElement('button');b.className='btn small';b.textContent='图片加载失败，点此重试';
    b.onclick=()=>{b.remove();loadImage(img)};
    (img.closest('.scans')||img).before(b)
  }
}
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){observer.unobserve(target);loadImage(target)}
},{rootMargin:'600px 0px'}):null;
function pictures(root=main){
  if(root===main)observer?.disconnect();
  for(let img of root.querySelectorAll('img[data-picture]:not([data-watching])')){
    img.dataset.watching='true';
    if(observer&&(page==='study'||img.classList.contains('archive')))observer.observe(img);else loadImage(img)
  }
}
async function localPDF(k){
  modal(S[k].title,'<p class="sub" id="pdfStage">正在读取 PDF…</p>');
  const stage=$('#pdfStage');
  try{
    let url=await readMedia(D.pdfs[k],'application/pdf');
    if(!stage.isConnected||!dlg.open)return;
    stage.innerHTML='<a class="btn primary" href="'+esc(url)+'" target="_blank" rel="noopener">打开 PDF</a><br><br>如微信未能显示 PDF，请从右上角菜单选择在浏览器中打开。';
  }catch{
    stage.innerHTML='读取失败，请检查网络。 '+btn('重试','pdf',k);
  }
}
function write(v){let r=session,id=r.ids[r.pos],dest=r.exam?r.picks:r.draft;if(!v.length)delete dest[id];else dest[id]=v;save()}
function doSubmit(){let r=session;let remaining=r.ids.length-Object.keys(r.picks).length;
modal(r.exam?'交卷确认':'结束本轮练习',`<p class="sub">${remaining?'有 '+remaining+' 道题尚未作答。':'所有题目均已作答。'}${r.exam?'未答的计分题按错误计算。':'已提交的答案会保留。'}</p><div class="actions">${btn('继续答题','close')}${btn(r.exam?'确认交卷':'查看小结','final','','btn primary')}</div>`)}
function action(a,v){
if(a.startsWith('study'))return studyAction(a,v);
let r=session,id=r?.ids[r.pos],q=I[id];
if(a=='go'||a=='home'){if(v=='sources')filters.year='';go(v||'home');return}
switch(a){
case 'writingJump':$('#writingFocus').scrollIntoView({block:'start'});break;
case 'companyGuide':guideTab=0;companySearch='';go('guide');break;
case 'moduleRun':practiceModule(v);break;
case 'account':cloud?.show(modal);break;
case 'syncNow':cloud?.sync();break;
case 'signOut':cloud?.logout();break;
case 'resumeOther':{
  const next=account.paused[v];if(!next)break;
  if(db.run)account.paused[db.run.uid]=db.run;
  delete account.paused[v];db.run=next;previousRun=null;
  next.cloudAt=Date.now();previousRun=JSON.parse(JSON.stringify(next));
  save();action('resume');break;
}
case 'added':list({added:true});break;
case 'category':list({cat:v});break;case 'kind': list({kind:v});break;case 'library':list({done:v});break;
case 'mine':list({},'',v);break;
case 'records':viewMode='all';viewLimit=30;go('records');break;
case 'backup':go('backup');break;
case 'histFilter':viewMode=v;viewLimit=30;go('records',false);break;
case 'moreLogs':viewLimit+=30;go('records',false);break;
case 'review':showReview(v);break;
case 'pastAnswers':taskLog(v);break;
case 'backLog':goBackLog();break;
case 'redoOne':{logBack=null;go('records');start([I[v]],'单题复习');break}
case 'copyBackup':backupBox(false);break;
case 'pasteBackup':backupBox(true);break;
case 'mergePaste':restoreBackup($('#backupData').value.trim());break;
case 'guide':guideTab=+v;go('guide',false);break;
case 'year':filters.year=v;go('sources');break;
case 'backsrc':go('sources');scrollTo(0,sourceScroll);break;
case 'source':if(page=='sources')sourceScroll=scrollY;list({},v);break;
case 'archive':sourceScroll=scrollY;source=v;go('archive');if(D.raw[v])readText(v);break;
case 'reloadText':readText(v);break;
case 'sheet':$('#p'+v).scrollIntoView();break;
case 'pdf':localPDF(v);break;

case 'top':scrollTo(0,0);break;
case 'random':start(shuffle(coreQuestions),'随机练习');break;
case 'begin':start(v=='seq'?rows:shuffle(rows),filters.cat||S[source]?.title||pages[page]||'筛选练习');break;
case 'original':start(bySrc(v).filter(q=>q.kind=='公开题'),S[v].title);break;
case 'at':start(rows,filters.cat||S[source]?.title||'选题练习',+v);break;
case 'more':limit+=30;showList();break;
case 'resume':origin=page;listPos=scrollY;session=db.run;go('work');break;
case 'leave':if(r.ended)go('finish');else{go(origin);scrollTo(0,listPos)}break;
case 'showSet':
 go('exam');document.getElementById('paper-'+v)?.scrollIntoView({block:'start'});break;
case 'startSet':{
 const p=sets.find(x=>x.source===v);
 start(p.items,p.title,0,Number($('#limit-'+v).value),v);break;
}
case 'builder':$('#examBuilder').scrollIntoView({block:'start'});break;
case 'startExam':startExam();break;
case 'past':session=db.past[+v];origin='exam';go('finish');break;
case 'retry':start(stats(r).miss.filter(q=>r.exam||r.picks[q.id]),'错题重练');break;
case 'close':dlg.close();break;
case 'star':{toggleStar(v);save();$('.fav').textContent=starred(I[v])?'★':'☆';msg(starred(I[v])?'已收藏':'已取消收藏');break}
case 'pick':{if(r.ended||(!r.exam&&r.picks[id]))return;let prev=(r.exam?r.picks:r.draft)[id]||[],n=+v;write(type(q)!=='多选'?[n]:(prev.includes(n)?prev.filter(x=>x!==n):[...prev,n].sort()));go('work',false);break}
case 'confirm':{if(r.exam||r.ended)return;let val=r.draft[id]??'';if(q.options.length&&!val.length)return;r.picks[id]=val;saveMark(id,q.options.length?score(val,q):null,val);save();go('work',false);if($('.result').getBoundingClientRect().top>innerHeight-130)$('.result').scrollIntoView({block:'start'});break}
case 'self':r.self[id]=v=='ok';saveMark(id,v=='ok',r.picks[id]||'');
if(r.reviewUid){
 for(const other of [db.run,...db.past]){
  if(other&&other.uid+':'+id===r.reviewUid){other.self[id]=v==='ok';if(other.ended){other.updated=Date.now();changedPapers.set(other.uid,other)}}
 }
}
save();go('work',false);msg(v=='ok'?'已记录掌握':'已加入错题');break;
case 'submit':doSubmit();break;
case 'final':submit(r);break;
case 'finish':go('finish');break;
case 'jumpList':modal('答题卡',`<p class="sub">${r.exam&&!r.ended?'绿色为已作答':'绿色为已答对或自评题，橙色为错题，灰色为争议题'}，点题号跳转。</p>${jump(r)}`);break;
case 'next':case 'prev':case 'jump':r.pos=a=='next'?r.pos+1:a=='prev'?r.pos-1:+v;save();go('work');break;
case 'export':exportBackup();break;
case 'import':$('#import').click();break;
}}
document.addEventListener('click',e=>{let b=e.target.closest('[data-a]');if(b&&!b.disabled)action(b.dataset.a,b.dataset.v||'')});
document.addEventListener('input',e=>{if(e.target.id=='writtenAnswer')write(e.target.value);if(e.target.id=='search'){filters.query=e.target.value;limit=30;showList()}});
document.addEventListener('change',e=>{if(e.target.tagName!='SELECT'||dlg.contains(e.target))return;if($('#results')){filters[e.target.id]=e.target.value;limit=30;showList()}else if(page=='exam')estimate()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
window.addEventListener('pageshow',()=>tick());
if(cloud)await cloud.start({snapshot,merge:mergeCloud});
mounted=true;
go('home');setInterval(tick,1000);
document.addEventListener('pointerdown',()=>{try{navigator.storage?.persist?.().catch(()=>{})}catch{}},{once:true});



}
