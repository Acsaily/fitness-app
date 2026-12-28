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

function migrateBars(data){
 const training=root.FitnessTraining;
 let changed=false;
 const bars=new Map();
 function assign(entry,fields){
  for(const [key,value] of Object.entries(fields)){
   if(entry[key]===value)continue;
   entry[key]=value;changed=true;
  }
 }
 for(const action of data.actions){
  const bar=training.defaultBar(action);
  if(!bar)continue;
  bars.set(action.name,bar);
  if(action.unit!=='每侧挂片')action.legacyUnit??=action.unit;
  assign(action,{unit:'每侧挂片',...bar});
 }
 function update(row){
  const bar=bars.get(row.name)||training.defaultBar(row);
  if(!bar||!['杠铃总重','机台总载荷','每侧挂片','用杆'].includes(row.unit))return;
  if(row.unit==='杠铃总重'||row.unit==='机台总载荷'){
   if(Number.isFinite(row.kg)){
    const total=row.kg,plate=training.plateFor(total,bar.barKg,.25);
    assign(row,{legacyUnit:row.unit,legacyTotalLoad:total,legacyRawLoad:row.rawLoad??total,
     legacyMassUnit:row.massUnit||'kg',kg:plate,rawLoad:plate,massUnit:'kg',totalLoad:total});
   }
   assign(row,bar);
  }
  assign(row,{unit:'每侧挂片',barKg:row.barKg??bar.barKg,barPreset:row.barPreset??bar.barPreset});
  if(Number.isFinite(row.kg)&&row.totalLoad==null)assign(row,{totalLoad:training.total(row.kg,row.barKg)});
 }
 for(const session of [...Object.values(data.sessions),...(data.withdrawn||[]).map(entry=>entry.session)]){
  for(const row of session.logs)update(row);
  for(const feedback of [session.setFeedback,...Object.values(session.setFeedbackByAction||{})]){
   if(feedback?.row)update(feedback.row);
  }
  for(const draft of Object.values(session.setDrafts||{})){
   const bar=bars.get(draft.name)||training.defaultBar(draft);
   if(!bar||draft.unit==='每侧挂片'&&draft.massUnit==='kg')continue;
   const kg=draft.massUnit==='lb'?draft.weight*.45359237:draft.weight;
   const weight=training.barItem({...draft,kg},bar).kg;
   assign(draft,{unit:'每侧挂片',massUnit:'kg',weight:Number(weight.toFixed(2))});
  }
 }
 return changed;
}

function started(session){
 return session?.start!=null||hasRecordedSet(session);
}

function hasRecordedSet(session){
 return !!session?.logs.some(row=>!row.skip&&!row.skipped&&(row.reps>0||row.seconds>0));
}

function gymKey(name){return name.normalize('NFKC').replace(/\s+/g,'').toLowerCase()}
const families=new Set(['dumbbell','barbell','cable','smith','bodyweight']);
const movementByName=new Map((root.FitnessCatalog||[]).map(move=>[move.name,move]));
function gymMovements(gym){
 if(!gym||!(gym.configured||gym.movements.length||gym.capabilities?.length||gym.excludedMovements?.length))return undefined;
 const names=new Set(gym.movements),ids=new Set(gym.capabilities);
 for(const move of movementByName.values())if(move.capabilities?.some(id=>ids.has(id)))names.add(move.name);
 for(const name of gym.excludedMovements||[])names.delete(name);
 return [...names];
}
function chestPressRig(gym){
 const flat=gym?.capabilities?.includes('chest_press_flat');
 const incline=gym?.capabilities?.includes('chest_press_incline');
 if(flat===incline)return undefined;
 return incline?'上斜推胸机':'平推胸机';
}
function gymPrompt(){
 const list=Object.entries(root.FitnessCapabilities).map(([id,label])=>`${id}（${label}）`).join('、');
 return `请根据器材照片识别本馆可做的训练，只列清晰可确认的功能。逐项核实辅助引体和屈臂撑、平推和上斜，勿推测其他功能。只返回 JSON，格式 {"capabilities":["dumbbell"]}，无把握返回空数组。只用以下 ID：${list}`;
}
function previewGymImport(gym,textOrObj){
 let input=textOrObj;
 if(typeof input==='string'){
  try{input=JSON.parse(input)}catch{throw Error('无法解析 JSON，请粘贴完整的识别结果。')}
 }
 if(!Array.isArray(input?.capabilities))throw Error('请提供包含 capabilities 数组的 JSON。');
 if(input.movements!==undefined&&!Array.isArray(input.movements))throw Error('movements 必须是动作名称数组。');
 const ids=new Set(gym.capabilities),movements=new Set(gym.movements),added=[],addedMovements=[],ignored=new Set();
 for(const id of input.capabilities){
  if(typeof id!=='string'||!Object.hasOwn(root.FitnessCapabilities,id)){ignored.add(typeof id==='string'?id:JSON.stringify(id));continue}
  if(!ids.has(id)){added.push(id);ids.add(id)}
 }
 for(const name of input.movements||[]){
  if(!movementByName.has(name)){ignored.add(typeof name==='string'?name:JSON.stringify(name));continue}
  if(!movements.has(name)){addedMovements.push(name);movements.add(name)}
 }
 const before=new Set(gymMovements(gym));
 const updated=added.length||addedMovements.length?{...gym,configured:true,capabilities:[...ids],movements:[...movements]}:gym;
 return {added,addedMovements,ignored:[...ignored],unlocked:(gymMovements(updated)||[]).filter(name=>!before.has(name)),updated};
}
function setGymMovement(gym,name,enabled){
 const movements=new Set(gym.movements),excluded=new Set(gym.excludedMovements);
 if(enabled){movements.add(name);excluded.delete(name)}
 else{movements.delete(name);excluded.add(name)}
 return {...gym,configured:true,movements:[...movements],excludedMovements:[...excluded]};
}
function rigId(gymId,name){return name&&name!=='未标机台'?JSON.stringify([gymId,name]):''}

function affectedPlans(state,gymId,name,today){
 return Object.keys(state.plans).filter(date=>{
  const plan=state.plans[date];
  return date>=today&&!started(state.sessions[date])&&!state.restDays?.[date]&&
   (plan.gymId||state.currentGymId)===gymId&&plan.items.some(item=>item.name===name);
 }).sort();
}

function retireGym(data,targetId,mode){
 const source=data.gyms.find(gym=>gym.id===data.currentGymId);
 const target=data.gyms.find(gym=>gym.id===targetId&&!gym.archived);
 if(!target||source===target)throw Error('请先选择其他健身房');
 const merge=mode==='合并';
 if(merge){
  target.movements=[...new Set([...target.movements,...source.movements])];
  for(const field of ['capabilities','excludedMovements']){
   if(source[field])target[field]=[...new Set([...(target[field]||[]),...source[field]])];
  }
  target.configured=!!(target.configured||source.configured);
 }
 function update(entry){
  if(entry?.gymId!==source.id)return;
  if(!merge){entry.gymName=source.name;return}
  entry.gymId=target.id;
  if(entry.rigId)entry.rigId=rigId(target.id,entry.rig);
 }
 for(const plan of [...Object.values(data.plans),...data.templates]){
  if(plan.gymId===source.id&&mode==='删除')plan.gymId=target.id;
  update(plan);
 }
 for(const session of [...Object.values(data.sessions),...(data.withdrawn||[]).map(entry=>entry.session)]){
  if(merge&&session.planGymId===source.id)session.planGymId=target.id;
  update(session.plan);
  for(const row of [...session.logs,...Object.values(session.setDrafts||{})])update(row);
 }
 if(merge){
  for(const [key,value] of Object.entries(data.bars||{})){
   const [gymId,name]=JSON.parse(key);
   if(gymId!==source.id)continue;
   data.bars[JSON.stringify([target.id,name])]??=value;
   delete data.bars[key];
  }
  function migrate(key){
   let parts;
   try{parts=JSON.parse(key)}catch{return key}
   if(!Array.isArray(parts)||parts[5]!==source.id)return key;
   parts[5]=target.id;if(parts.length>6)parts[6]=rigId(target.id,parts[3]);
   return JSON.stringify(parts);
  }
  for(const ref of data.loadRefs||[])ref.key=migrate(ref.key);
  for(const [key,value] of Object.entries(data.loadSteps||{})){
   const next=migrate(key);
   if(next!==key){data.loadSteps[next]??=value;delete data.loadSteps[key]}
  }
 }
 if(mode==='归档')source.archived=true;
 else data.gyms=data.gyms.filter(gym=>gym!==source);
 data.currentGymId=target.id;
}

function templateKey(plan){
 return JSON.stringify([plan.mode,plan.spacing||'',plan.items.map(item=>[
  item.name,item.method,item.sets,item.warmupSets||0,item.target??null,
  item.unit||root.FitnessCatalog?.find(action=>action.name===item.name)?.unit,
  item.kg??null,item.rawLoad??item.kg??null,item.massUnit||'kg',item.rig||'',item.restSec??null
 ])]);
}

function withdrawSession(data,date,id){
 const session=data.sessions[date];
 if(!session?.logs.length||session.start!=null)throw Error('请先停止计时并确认训练记录');
 (data.withdrawn??=[]).push({id,date,session});
 delete data.sessions[date];
}

function placeSession(data,date,session){
 const existing=data.sessions[date];
 if(existing&&(existing.logs.length||existing.start!=null||existing.runtimeQueue||existing.seconds!=null||Object.keys(existing.setDrafts||{}).length))
  throw Error('目标日已有训练或草稿，请先处理该日记录。');
 data.sessions[date]=session;
}

function restoreSession(data,id){
 const entry=data.withdrawn.find(item=>item.id===id);
 if(!entry)throw Error('未找到已撤回训练');
 placeSession(data,entry.date,entry.session);
 delete entry.session.setFeedbackByAction;
 data.withdrawn=data.withdrawn.filter(item=>item!==entry);
}

function saveWeight(weights,date,kg,previous){
 return [...weights.filter(row=>row.d!==date&&row.d!==previous),{d:date,kg}];
}

function ensureGyms(state,createdAt){
 if(state.gyms)return state.currentGymId?state:{...state,currentGymId:state.gyms.find(gym=>!gym.archived)?.id};
 const movements=[...new Set(Object.values(state.sessions).flatMap(session=>session.logs.filter(row=>!row.skip).map(row=>row.name)))];
 const gym={id:'gym-default',name:'当前健身房',movements,createdAt};
 return {...state,gyms:[gym],currentGymId:gym.id};
}

function selectGym(state,id){
 return state.currentGymId!==id&&state.gyms.some(gym=>gym.id===id&&!gym.archived)?{...state,currentGymId:id}:state;
}

function addGym(state,{id,name,createdAt}){
 name=name.trim();
 if(!name||!id||state.gyms.some(gym=>gym.id===id||gymKey(gym.name)===gymKey(name)))return state;
 return {...state,gyms:[...state.gyms,{id,name,movements:[],createdAt}],currentGymId:id};
}

function updateGym(state,change){
 const current=state.gyms.find(gym=>gym.id===state.currentGymId),updated=change(current);
 if(updated===current||!gymKey(updated.name)||updated.name!==current.name&&state.gyms.some(gym=>gym!==current&&gymKey(gym.name)===gymKey(updated.name)))return state;
 return {...state,gyms:state.gyms.map(gym=>gym===current?updated:gym)};
}

function recordGymMovement(state,row){
 if(row.skip||row.skipped)return state;
 const id=movementByName.get(row.name)?.capability;
 return updateGym(state,gym=>{
  const infer=families.has(id)&&!gym.capabilities?.includes(id);
  const add=!gym.movements.includes(row.name)&&!gym.excludedMovements?.includes(row.name);
  if(!add&&!infer)return gym;
  return {...gym,...(add?{movements:[...gym.movements,row.name]}:{}),
   ...(infer?{capabilities:[...(gym.capabilities||[]),id]}:{})};
 });
}

function inferGymFamilies(state){
 const byGym=new Map(state.gyms.map(gym=>[gym.id,new Set(gym.capabilities)]));
 for(const session of Object.values(state.sessions))for(const row of session.logs){
  if(row.skip||row.skipped||!(row.reps>0||row.seconds>0))continue;
  const id=movementByName.get(row.name)?.capability;
  if(families.has(id))byGym.get(row.gymId||session.planGymId||session.plan.gymId||'gym-default')?.add(id);
 }
 for(const gym of state.gyms){
  const ids=byGym.get(gym.id);
  if(ids.size)gym.capabilities=[...ids];
 }
 return state;
}

function clearEmptyDay(data,date){
 const current=data.sessions[date];
 if(hasRecordedSet(current))return false;
 delete data.sessions[date];delete data.plans[date];
 (data.restDays??={})[date]=true;
 return true;
}

function directCard(data,date,item){
 if(started(data.sessions[date]))return false;
 const plan={name:'自由训练',gymId:data.currentGymId,mode:'传统组',items:[item]};
 putPlan(data,date,plan);
 if(!data.sessions[date])resetLesson(data,date,plan);
 return true;
}

function putPlan(state,d,p){
 state.plans[d]=structuredClone(p);
 if(state.restDays)delete state.restDays[d];
 if(state.sessions[d]&&!started(state.sessions[d])){
  resetLesson(state,d,p);
 }
}

function resetLesson(state,date,plan){
 state.sessions[date]={plan:structuredClone(plan),logs:[],start:null,seconds:null};
}

function renameHistoricalMovement(state,{fromName,toName,targetUnit='',includePlans=true,includeNotes=false,dryRun=false}){
 const hits={days:0,sets:0,entries:0,notes:0};
 if(!fromName||!toName||fromName===toName)return hits;
 for(const note of state.trainingNotes||[]){
  if(note.movement!==fromName)continue;
  hits.notes++;
  if(includeNotes&&!dryRun){note.originalMovement??=fromName;note.movement=toName}
 }
 function update(row){
  if(row.name!==fromName)return false;
  if(!dryRun){row.name=toName;if(targetUnit)row.unit=targetUnit;}
  return true;
 }
 function updateItems(items=[]){for(const row of items)if(update(row))hits.entries++;}
 for(const session of Object.values(state.sessions)){
  let affected=false;
  for(const row of session.logs){
   if(update(row)){hits.sets++;affected=true;}
  }
  if(affected)hits.days++;
  if(!includePlans)continue;
  updateItems(session.plan.items);
  updateItems(session.runtimeQueue);
  updateItems(Object.values(session.setDrafts||{}));
  if(!dryRun){
   for(const slot of session.lastQueueChange?.queue||[])update(slot);
   if(session.rest?.nextName===fromName)session.rest.nextName=toName;
   if(session.setFeedback?.name===fromName)delete session.setFeedback;
   for(const [key,feedback] of Object.entries(session.setFeedbackByAction||{})){
    if(feedback.name===fromName)delete session.setFeedbackByAction[key];
   }
  }
 }
 if(includePlans){
  for(const plan of Object.values(state.plans))updateItems(plan.items);
  for(const plan of state.templates)updateItems(plan.items);
 }
 if(hits.sets&&!dryRun){
  for(const gym of state.gyms||[])if(gym.movements.includes(fromName))
   gym.movements=[...new Set(gym.movements.map(name=>name===fromName?toName:name))];
 }
 return hits;
}

function validateArchive(raw, {dateKey, areaMuscles, count, makeId}){
 const doc=JSON.parse(raw),data=doc?.data;
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&dateKey(new Date(x+'T12:00:00'))===x;
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
 const positive=x=>Number.isFinite(x)&&x>=0;
 const timestamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&date(x.slice(0,10))&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x.slice(0,19));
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
 if(data.withdrawn!=null&&(!Array.isArray(data.withdrawn)||!data.withdrawn.every(entry=>obj(entry)&&str(entry.id)&&date(entry.date)&&session(entry.session)&&entry.session.logs.every(row=>str(row.id)))))throw Error('撤回记录无效');
 if(data.noteDrafts!=null&&(!obj(data.noteDrafts)||!Object.entries(data.noteDrafts).every(([key,value])=>{
  const parts=JSON.parse(key);
  return Array.isArray(parts)&&parts.length===2&&date(parts[0])&&typeof parts[1]==='string'&&str(value);
 })))throw Error('便签草稿无效');
 if(data.deletedWeight!=null&&(!date(data.deletedWeight.d)||!positive(data.deletedWeight.kg)||!data.deletedWeight.kg))throw Error('已删除体重无效');
 if(Object.hasOwn(data,'gyms')){
  const gyms=data.gyms;
  if(!Array.isArray(gyms)||!gyms.some(gym=>gym&&!gym.archived)||!gyms.every(gym=>obj(gym)&&str(gym.id)&&str(gym.name)&&timestamp(gym.createdAt)&&
    ['movements','excludedMovements','capabilities'].every(key=>{
     const list=gym[key];
     return key!=='movements'&&list===undefined||Array.isArray(list)&&list.every(str)&&new Set(list).size===list.length&&
      (key!=='capabilities'||list.every(id=>Object.hasOwn(root.FitnessCapabilities,id)));
    }))||
    new Set(gyms.map(gym=>gym.id)).size!==gyms.length)throw Error('健身房器械库无效');
 }
 if(Object.hasOwn(data,'currentGymId')&&(!str(data.currentGymId)||!data.gyms?.some(gym=>gym.id===data.currentGymId&&!gym.archived)))
  throw Error('当前健身房无效');
 if(Object.hasOwn(data,'trainingNotes')){
  const notes=data.trainingNotes;
  if(!Array.isArray(notes)||!notes.every(n=>obj(n)&&str(n.id)&&date(n.day)&&(n.movement===''||str(n.movement))&&str(n.text)&&timestamp(n.createdAt)&&timestamp(n.updatedAt)&&Date.parse(n.updatedAt)>=Date.parse(n.createdAt))||
    new Set(notes.map(n=>n.id)).size!==notes.length)throw Error('训练想法无效');
 }
 if(data.loadSteps!=null&&(!obj(data.loadSteps)||!Object.values(data.loadSteps).every(x=>obj(x)&&['kg','lb'].includes(x.massUnit)&&positive(x.value)&&x.value>0&&x.value<=100)))throw Error('档距无效');
 if(data.bars!=null&&(!obj(data.bars)||!Object.entries(data.bars).every(([key,bar])=>{
  const pair=JSON.parse(key);
  return Array.isArray(pair)&&pair.length===2&&pair.every(str)&&obj(bar)&&str(bar.barPreset)&&positive(bar.barKg);
 })))throw Error('杆型记录无效');
  if(data.loadRefs!=null&&(!Array.isArray(data.loadRefs)||!data.loadRefs.every(x=>obj(x)&&str(x.key)&&date(x.date)&&positive(x.kg)&&x.kg>0&&str(x.source))))throw Error('标定无效');
 // Earlier v1 backups predate stable set identifiers.
 const identifiers=new Set();
 for(const ses of Object.values(data.sessions)){
  ses.start??=null;ses.seconds??=null;
  for(const row of ses.logs){
   row.id??=makeId();
   if(!str(row.id)||identifiers.has(row.id))throw Error('训练组编号重复或无效');
   identifiers.add(row.id);
  }
 }
 return data;
}

root.FitnessArchive={withNewActions,migrateBars,started,hasRecordedSet,needsDayChoice:hasRecordedSet,ensureGyms,selectGym,addGym,updateGym,recordGymMovement,putPlan,resetLesson,renameHistoricalMovement,validateArchive,
 gymKey,gymMovements,chestPressRig,gymPrompt,previewGymImport,setGymMovement,inferGymFamilies,clearEmptyDay,directCard,
 rigId,affectedPlans,retireGym,templateKey,withdrawSession,placeSession,restoreSession,saveWeight};
})(globalThis);
