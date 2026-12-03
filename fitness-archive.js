(function(root){
'use strict';

function withNewActions(data, catalog){
 for(const move of catalog){
  const existing=data.actions.find(x=>x.name===move.name);
  if(existing){Object.assign(existing,{id:move.id,recordKind:move.recordKind});if(existing.unit==='器械')existing.unit=move.unit;}
  else data.actions.push({name:move.name,unit:move.unit,id:move.id,recordKind:move.recordKind});
 }
 return data;
}

function started(s){return !!s&&(s.locked||s.logs.length>0||s.start!=null||s.seconds!=null||!!s.runtimeQueue)}

function putPlan(state,d,p){
 state.plans[d]=structuredClone(p);
 if(state.restDays)delete state.restDays[d];
 if(state.fitnessPlanVersions)delete state.fitnessPlanVersions[d];
 if(state.sessions[d]&&!started(state.sessions[d])){
  state.sessions[d].plan=structuredClone(p);
  delete state.sessions[d].fitnessPlanVersion;delete state.sessions[d].setDrafts;delete state.sessions[d].setFeedback;
 }
}

function validateArchive(raw, {dateKey, areaMuscles, count, makeId}){
 const doc=JSON.parse(raw),data=doc?.data;
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&dateKey(new Date(x+'T12:00:00'))===x;
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 const positive=x=>Number.isFinite(x)&&x>=0;
 const item=x=>obj(x)&&str(x.name)&&int(x.method,0,2)&&int(x.sets,1,30)&&(x.warmupSets==null||int(x.warmupSets,0,5))&&(x.kg==null||positive(x.kg))&&(x.restSec==null||positive(x.restSec));
 const plan=p=>obj(p)&&['传统组','循环'].includes(p.mode)&&Array.isArray(p.items)&&p.items.length>0&&p.items.every(item)&&
  (p.focus==null||Array.isArray(p.focus)&&p.focus.every(a=>Object.hasOwn(areaMuscles,a)));
 const log=x=>obj(x)&&(x.rir==null||[0,1,2,'3+'].includes(x.rir))&&(x.pace==null||['稳定','掉速'].includes(x.pace))&&str(x.name)&&int(x.method,0,2)&&str(x.unit)&&typeof x.skip==='boolean'&&(x.skip||positive(x.kg)&&(['seconds','cardio'].includes(x.recordKind)?positive(x.seconds)&&x.seconds>0:int(x.reps,1,150)))&&(x.seconds==null||positive(x.seconds));
 function session(s){
  if(!obj(s)||!plan(s.plan)||!Array.isArray(s.logs)||!s.logs.every(log))return false;
  if(s.start!=null&&!positive(s.start)||s.seconds!=null&&!positive(s.seconds))return false;
  if(s.runtimeQueue!=null&&(!Array.isArray(s.runtimeQueue)||!s.runtimeQueue.every(x=>item(x)&&str(x.unit)&&int(x.round,1,30))))return false;
  if(s.runtimeQueue){const ids=s.runtimeQueue.map(x=>x.slotId).filter(Boolean);if(ids.some(x=>!str(x))||new Set(ids).size!==ids.length)return false;}
   if(s.setDrafts!=null&&(!obj(s.setDrafts)||!Object.values(s.setDrafts).every(x=>obj(x)&&str(x.name)&&int(x.method,0,2)&&str(x.unit)&&['kg','lb'].includes(x.massUnit)&&positive(x.weight)&&int(x.quantity,0,3600))))return false;
   const limit=s.runtimeQueue?.length??count(s.plan);
  return s.logs.length<=limit&&(!s.rest||obj(s.rest)&&[s.rest.sec,s.rest.started,s.rest.until].every(positive)&&Number.isFinite(s.rest.extra));
 }
 if(doc?.format!=='fitness-mobile'||doc.version!==1||!obj(data)||!Array.isArray(data.actions)||!data.actions.every(x=>obj(x)&&str(x.name)&&str(x.unit))||
  !Array.isArray(data.weights)||!data.weights.every(w=>obj(w)&&date(w.d)&&positive(w.kg)&&w.kg>0)||
  !obj(data.sessions)||!Object.entries(data.sessions).every(([d,s])=>date(d)&&session(s))||
  !obj(data.plans)||!Object.entries(data.plans).every(([d,p])=>date(d)&&plan(p))||!Array.isArray(data.templates)||!data.templates.every(plan))throw Error('格式或数据无效');
 if(data.restDays!=null&&(!obj(data.restDays)||!Object.entries(data.restDays).every(([d,v])=>date(d)&&v===true)))throw Error('休息日无效');
 if(data.loadSteps!=null&&(!obj(data.loadSteps)||!Object.values(data.loadSteps).every(x=>obj(x)&&['kg','lb'].includes(x.massUnit)&&positive(x.value)&&x.value>0&&x.value<=100)))throw Error('档距无效');
  if(data.loadRefs!=null&&(!Array.isArray(data.loadRefs)||!data.loadRefs.every(x=>obj(x)&&str(x.key)&&date(x.date)&&positive(x.kg)&&x.kg>0&&str(x.source))))throw Error('标定无效');
 // Earlier v1 backups predate stable set identifiers.
 for(const ses of Object.values(data.sessions)){
  ses.start??=null;ses.seconds??=null;
  for(const row of ses.logs)row.id??=makeId();
 }
 return data;
}

root.FitnessArchive={withNewActions,started,putPlan,validateArchive};
})(globalThis);
