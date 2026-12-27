import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const context={structuredClone};
context.window=context;
const voiceScript=readFileSync(new URL('../fitness-voice.js',import.meta.url),'utf8');
runInNewContext(voiceScript,context);
const {FitnessVoice}=context;
{
 const events=[],clock=FitnessVoice.timeline((...names)=>events.push(names));
 for(const delay of [5,10,15]){
  events.length=0;
  const start=100000+delay*1000;
  for(let second=-delay;second<=60;second++){
   for(const offset of [0,150,999])assert.equal(clock.timer(start,start+second*1000+offset,99),second===60);
  }
  assert.deepEqual(events,[
   ...Array.from({length:delay},(_,index)=>[`prep_${delay-index}`]),['start'],
   ...Array.from({length:59},(_,index)=>[`up_${index+1}`]),['up_60','finish']
  ]);
  assert.equal(clock.timer(start,start+90000,99),true);
  assert.equal(events.length,delay+61);
 }
 events.length=0;
 clock.timer(30000,25000,12);
 clock.timer(30000,34400,12);
 clock.timer(30000,33300,12);
 clock.timer(30000,44000,12);
 clock.timer(null,44000);
 clock.timer(30000,30000,1);
 clock.timer(30000,31000,1);
 assert.deepEqual(events,[['prep_5'],['up_4'],['finish'],['start'],['up_1','finish']]);
 assert.deepEqual([null,'',0,-5,1,12.9,40,60,61].map(FitnessVoice.targetSeconds),[60,60,1,1,1,12,40,60,60]);
 events.length=0;
 clock.rest(5000,1000);
 clock.rest(35000,2000);
 clock.rest(35000,5000);
 assert.deepEqual(events,[]);
 clock.rest(35000,35000);
 clock.rest(35000,35100);
 clock.rest(40000,36000);
 clock.rest(null,37000);
 clock.rest(null,40000);
 assert.deepEqual(events,[['finish']]);
}
{
 const sounds=[];
 class TestAudio {
  state='suspended';
  currentTime=0;
  async resume(){this.state='running'}
  createGain(){return {connect(){},gain:{exponentialRampToValueAtTime(){}}}}
  createOscillator(){return {frequency:{},connect(){},start(){sounds.push('beep')},stop(){}}}
 }
 const audio={AudioContext:TestAudio};
 runInNewContext(voiceScript,audio);
 const player=audio.FitnessVoice.create();
 await player.preview();
 player.change('mute');
 await player.play('finish');
 assert.deepEqual(sounds,['beep']);
 player.change('beep');
 await player.play('finish');
 assert.deepEqual(sounds,['beep','beep']);
}
console.log('蜂鸣、静音、倒数、跳秒、60 秒上限和休息顺延通过。');
runInNewContext(readFileSync(new URL('../fitness-catalog.js',import.meta.url),'utf8'),context);
runInNewContext(readFileSync(new URL('../fitness-training.js',import.meta.url),'utf8'),context);
const {FitnessCatalog:catalog,FitnessTraining:rules}=context.window;
assert.equal(catalog.length,78);assert.equal(new Set(catalog.map(a=>a.id)).size,78);
assert.equal(rules.kind('平板支撑'),'seconds');assert.equal(rules.kind('跑步机走／跑'),'cardio');
const power={name:'硬拉',method:0},bench={name:'坐姿器械推胸',method:0};
assert.match(rules.guidance(power,{reps:4}),/最小加重档/);assert.match(rules.guidance(power,{reps:2}),/保持/);
assert.match(rules.guidance(bench,{reps:2}),/减轻/);
const rows=[{kg:50,reps:6},{kg:55,reps:3}];assert.equal(rules.reference(rows,bench,'器械配重').row.kg,50);
assert.equal(rules.reference([{kg:45,reps:12},{kg:50,reps:7}],{name:'坐姿器械推胸',method:1},'器械配重').row.kg,45);
assert.equal(rules.reference([{kg:40,reps:22,seconds:40},{kg:45,reps:12,seconds:20}],{name:'坐姿器械推胸',method:2},'器械配重').row.kg,40);
const from={...power,unit:'杠铃总重',kg:50},to=power,base={kind:'组间',sec:240};
const samples=(seconds,nextReps)=>Array.from({length:3},(_,i)=>[{...from,day:'2026-11-2'+i,reps:4,restAfter:{kind:'组间',actualSec:seconds,endedBy:'手动结束',nextName:to.name,nextMethod:0}},{...from,day:'2026-11-2'+i,reps:nextReps}]).flat();
assert.equal(rules.suggestedRest(base,samples(240,2),from,to),270);
assert.equal(rules.suggestedRest(base,samples(180,4),from,to),210);
assert.equal(rules.suggestedRest(base,samples(180,4).slice(0,2),from,to),240);
assert.equal(rules.suggestedRest(base,samples(240,2),{...from,kg:55},to),240);
console.log('78 动作 ID、三种方法承接、疲劳下降、恢复稳定及跨重量隔离均通过。');
const sampleQueue=[{itemIndex:0,name:'硬拉',method:0,round:1},{itemIndex:1,name:'坐姿器械推胸',method:0,round:1},{itemIndex:0,name:'硬拉',method:0,round:2},{itemIndex:1,name:'坐姿器械推胸',method:0,round:2}];
const slots=rules.slotQueue(sampleQueue),moved=rules.reorder(slots,1,'循环','defer');
assert.equal(moved[0].slotId,slots[0].slotId);assert.equal(new Set(moved.map(x=>x.slotId)).size,4);assert.equal(moved.length,slots.length);
const back=rules.reorder(moved,1,'循环','next',moved.findIndex((r,i)=>i>0&&r.name==='坐姿器械推胸'));assert.equal(back[1].slotId,slots[1].slotId);
const short={...bench,recordKind:'reps',unit:'器械配重',reps:6,kg:50};assert.equal(rules.progression(bench,[short],short).kind,'increase');
const muscle={...bench,method:1,unit:'器械配重',reps:12,kg:50};assert.equal(rules.progression(muscle,[muscle],muscle).kind,'observe');assert.equal(rules.progression(muscle,[muscle,muscle],muscle).kind,'increase');
const endurance={...bench,method:2,unit:'器械配重',reps:20,kg:40,seconds:40};assert.equal(rules.progression(endurance,[endurance],endurance).kind,'observe');assert.equal(rules.progression(endurance,[endurance,endurance],endurance).kind,'increase');
assert.equal(rules.progression(endurance,[{...endurance,seconds:null}],{...endurance,seconds:null}).kind,'hold');
const profile=new Map([['坐姿器械推胸',{main:['胸大肌'],support:['三角肌前束','肱三头肌']}]]),r={...short,id:'demo',day:'2026-11-30'};
const summary=rules.muscleSummary([r,r,{...r,id:'warm',warmup:true},{...r,id:'skip',skip:true}],[{...bench,sets:3}],profile);assert.equal(summary.groups.get('胸大肌').main,1);assert.equal(summary.groups.get('胸大肌').plan,3);assert.equal(summary.groups.get('肱三头肌').support,1);
console.log('1.5.0 新规则：稳定组 ID、循环改序、三方法进阶及肌群去重通过。');

const warmupContext={unit:'器械配重',rig:'平推机 A',massUnit:'kg'};
const work={...bench,...warmupContext,reps:6,kg:100};
const warmupSessions={
 '2030-01-06':{logs:[{...work,kg:160}]},
 '2030-01-07':{logs:[work,{...work,kg:80},{...work,kg:150,warmup:true},{...work,kg:175,skip:true}]},
 '2030-01-08':{logs:[{...work,kg:180,rig:'平推机 B'},{...work,kg:190,unit:'每侧挂片'},{...work,kg:200,method:1},{...work,kg:210,side:'左'}]},
 '2030-01-09':{logs:[{...work,kg:220}]},
 '2030-01-10':{logs:[{...work,kg:230}]}
};
const warmupFor=(sessions,context=warmupContext,plan=null)=>rules.warmupLoad(sessions,'2030-01-09',bench,context,plan);
const warmupKg=warmupFor(warmupSessions,warmupContext,{kg:120});
assert.equal(warmupKg.day,'2030-01-07');
assert.equal(warmupKg.base,100);
assert.equal(warmupKg.weight,(100/0.8)*0.5);
assert.equal(warmupFor(warmupSessions,{...warmupContext,massUnit:'lb'}).weight,138);
const poundsWork={...work,kg:45.3592,rawLoad:100,massUnit:'lb'};
assert.equal(warmupFor({'2030-01-07':{logs:[poundsWork]}},{...warmupContext,massUnit:'lb'}).weight,62.5);
assert.equal(warmupFor({'2030-01-07':{logs:[poundsWork]}}).weight,28.5);
assert.equal(warmupFor({},warmupContext,{kg:80}).weight,50);
assert.equal(warmupFor({}, {...warmupContext,massUnit:'lb'}, {kg:80}).weight,110);
assert.equal(warmupFor({}).weight,0);
assert.equal(warmupFor({'2030-01-07':{logs:[{...work,kg:0}]}},warmupContext,{kg:80}).weight,0);
console.log('热身规则通过：最近同条件历史日取最大工作组，过滤其他机台、口径、练法、侧别、跳过与热身组，覆盖 kg/lb、课表和零重量回退。');

// Categorization keeps shared IDs, known equipment and ranking in each leaf.
assert.equal(catalog.filter(m=>m.equipmentType).length,78);
assert.equal(rules.arrangementEquipment('正手高位下拉','器械配重'),'绳索');
assert.equal(rules.arrangementEquipment('坐姿器械推胸','器械配重'),'固定器械');
assert.equal(rules.arrangementEquipment('史密斯卧推','每侧挂片'),'史密斯架');
assert.equal(rules.arrangementEquipment('山羊挺身','额外负重'),'固定器械');
const entry=(name,areas)=>({item:{name},areas,profile:null});
const movements=[entry('坐姿器械推胸',['胸']),entry('正手高位下拉',['背']),entry('反握高位下拉',['背']),entry('屈臂撑',['手臂','胸']),entry('跑步机走／跑',[]),entry('自建动作',[])];
const grouped=rules.arrangementGroups(movements,['背'],'',()=>null);
assert.equal(grouped[0].key,'背');assert.equal(grouped[0].equipment[0][0],'绳索');assert.equal(grouped[0].equipment[0][1][0],movements[1]);assert.equal(grouped[0].equipment[0][1][1],movements[2]);
assert.ok(grouped.find(g=>g.key==='胸').entries.includes(movements[3]));assert.ok(grouped.find(g=>g.key==='手臂').entries.includes(movements[3]));assert.ok(grouped.find(g=>g.key==='有氧').entries.includes(movements[4]));assert.ok(grouped.find(g=>g.key==='待分类').entries.includes(movements[5]));
assert.equal(rules.arrangementGroups([movements[3]],[],'肱三头肌',()=>null).length,1);
console.log('动作分类：全部已知器械、专项优先、组内排序、复合动作、肌群筛选和未标注动作通过。');

for(const name of ['fitness-plan','fitness-archive']){
 runInNewContext(readFileSync(new URL(`../${name}.js`,import.meta.url),'utf8'),context);
}
const {FitnessPlan,FitnessArchive}=context;
const planRules=FitnessPlan.create(()=>catalog);
const squat={...planRules.ex('杠铃深蹲',1),unit:'杠铃总重',kg:45.3592,rawLoad:100,massUnit:'lb'};
const chest={...planRules.ex('坐姿器械推胸',1),unit:'器械配重',warmupSets:0,sets:1};
const pulldown={...planRules.ex('正手高位下拉',1),unit:'器械配重',warmupSets:0,sets:1};
const smith={...squat,name:'史密斯深蹲',unit:'机台总载荷'};
const leg={...planRules.ex('坐姿腿屈伸',1),unit:'器械配重',warmupSets:0,sets:1};
const plan={name:'合成测试课',mode:'传统组',focus:['胸'],items:[squat,chest,pulldown]};
const baseOrder=rules.slotQueue(planRules.sequence(plan));
const classifyReplacement=(item,order=baseOrder,at=0,currentPlan=plan)=>planRules.classify(currentPlan,item,[],{order,at});
assert.equal(classifyReplacement(smith).suitable,true);
assert.equal(classifyReplacement(smith).sameArea,true);
assert.equal(classifyReplacement(squat).repeat,false);
assert.equal(classifyReplacement(squat,baseOrder,1).repeat,true);
assert.equal(classifyReplacement(chest).repeat,true);
assert.equal(classifyReplacement(pulldown,[...baseOrder.slice(0,-1)]).suitable,false);
const benchCandidate=planRules.ex('上斜哑铃卧推',1);
assert.equal(classifyReplacement(benchCandidate,baseOrder.slice(0,3)).suitable,true);
const tight={...plan,spacing:'紧凑衔接'};
const interfering=classifyReplacement({...chest,method:0},[...baseOrder.slice(0,3),{...benchCandidate,itemIndex:1}],0,tight);
assert.equal(interfering.advice.level,2);
assert.match(interfering.advice.context,/坐姿器械推胸 → 上斜哑铃卧推/);
assert.equal(interfering.suitable,false);
assert.equal(catalog.find(move=>move.id==='move-055').name,smith.name);
console.log('换动作：排除自身占位，已练重复不推荐，同部位及专项推荐，检查替换后前后衔接。');

const now='2030-01-08T00:00:00.000Z',day='2030-01-08',next='2030-01-09';
const makeRow=(slot,id,skip=false)=>({
 id,recordedAt:now,slotId:slot.slotId,name:slot.name,unit:slot.unit,method:slot.method,
 skip,recordKind:'reps',warmup:slot.warmup,kg:skip?null:slot.kg??0,
 ...(skip?{}:{rawLoad:slot.rawLoad??slot.kg??0,massUnit:slot.massUnit??'kg'}),
 reps:skip?null:8,seconds:null,
});
const original={plan,logs:[],start:1,seconds:null};
assert.deepEqual(rules.effectiveSessionPlan(original),plan);
assert.deepEqual(rules.effectiveSessionPlan({...original,runtimeQueue:baseOrder}),plan);
const mixed={
 ...original,
 runtimeQueue:[baseOrder[0],{...baseOrder[1],name:leg.name,method:2,unit:leg.unit,target:35,kg:null,rawLoad:undefined},
  {...baseOrder[2],...leg,rawLoad:undefined,massUnit:undefined,extra:true,itemIndex:3},{...baseOrder[4]}],
 logs:[makeRow(baseOrder[0],'warmup'),makeRow({...baseOrder[1],name:leg.name,method:2,unit:leg.unit},'skip-one',true)],
};
const snapshot=JSON.stringify(mixed),effective=rules.effectiveSessionPlan(mixed,planRules.sequence);
assert.equal(JSON.stringify(mixed),snapshot);
assert.deepEqual(structuredClone(effective.items.map(({name,sets,warmupSets,unit,method,target})=>[name,sets,warmupSets,unit,method,target])),[
 [squat.name,0,1,squat.unit,1,8],[leg.name,1,0,leg.unit,2,35],[leg.name,1,0,leg.unit,1,8],[pulldown.name,1,0,pulldown.unit,1,8],
]);
assert.equal(effective.focus,plan.focus);
assert.equal(effective.mode,plan.mode);
const groups=rules.sessionPlanGroups(rules.sessionDisplayQueue(mixed,planRules.sequence),mixed.logs,plan.mode);
assert.equal(groups[1].skipped,1);
const reusable=rules.reusableSessionPlan(effective);
assert.equal(planRules.count(reusable),planRules.count(effective));
const legacy=rules.effectiveSessionPlan({...original,logs:[makeRow({...baseOrder[0],name:leg.name,unit:leg.unit},'legacy')]});
assert.equal(legacy.items[0].name,leg.name);
assert.equal(legacy.items[1].name,squat.name);
assert.equal(rules.reusableSessionPlan(rules.effectiveSessionPlan({...original,runtimeQueue:[]})),null);
const circuit={...plan,mode:'循环',items:[squat,{...chest,sets:2}]};
const circuitOrder=rules.slotQueue(planRules.sequence(circuit));
const swapped=rules.effectiveSessionPlan({...original,plan:circuit,runtimeQueue:[circuitOrder[0],circuitOrder[2],circuitOrder[1],circuitOrder[4],circuitOrder[3]]},planRules.sequence);
assert.equal(swapped.mode,'循环');
assert.deepEqual(structuredClone(swapped.items.map(item=>item.sets)),[2,2]);
console.log('有效课表：保留原快照；覆盖仅换一组、追加、结束剩余、跳过、旧日志回退、循环聚合和复用总组数。');

const note={id:'demo-note',day,movement:squat.name,text:'合成想法',createdAt:now,updatedAt:now};
const archivedPlan={...plan,items:[squat]};
const squatOrder=rules.slotQueue(planRules.sequence(archivedPlan));
const state=structuredClone({
 actions:catalog.filter(move=>[squat.name,smith.name].includes(move.name)),
 weights:[],plans:{[day]:archivedPlan},templates:[archivedPlan],
 sessions:{
  [day]:{plan:archivedPlan,runtimeQueue:squatOrder,logs:squatOrder.map((slot,index)=>makeRow(slot,`demo-${index}`)),start:null,seconds:null,
   setDrafts:{'synthetic-draft':{name:squat.name,method:1,unit:squat.unit,massUnit:'lb',quantity:8,weight:100}}},
  [next]:{plan:archivedPlan,logs:[makeRow(squatOrder[0],'demo-next',true)],start:null,seconds:null},
 },
});
state.plans[day]=structuredClone(archivedPlan);
state.templates=[structuredClone(archivedPlan)];
for(const session of Object.values(state.sessions))session.plan=structuredClone(archivedPlan);
const archive=data=>({format:'fitness-mobile',version:1,exportedAt:now,data});
const dateKey=date=>Number.isFinite(date.getTime())?[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'):'';
const validate=data=>FitnessArchive.validateArchive(JSON.stringify(archive(data)),{...planRules,dateKey,makeId:()=>{throw Error('已有 ID 不应重建');}});
assert.equal(Object.hasOwn(validate(state),'trainingNotes'),false);
state.trainingNotes=[note,{...note,id:'general-note',movement:''}];
assert.deepEqual(structuredClone(validate(state).trainingNotes),state.trainingNotes);
for(const trainingNotes of [null,{},[note,note],[{...note,day:'2030-02-30'}],[{...note,id:''}],[{...note,movement:null}],
 [{...note,text:' '}],[{...note,updatedAt:'2030-01-07T00:00:00.000Z'}],[{...note,createdAt:'2030-01-08T24:00:00Z'}]]){
 assert.throws(()=>validate({...state,trainingNotes}),/训练想法无效/);
}
console.log('训练想法存档：旧档、动作想法和通用想法通过；拒绝坏结构、重复 ID、空内容、无效日与时间。');

const options={fromName:squat.name,toName:smith.name,targetUnit:smith.unit};
const preview=FitnessArchive.renameHistoricalMovement(state,{...options,dryRun:true});
assert.deepEqual(structuredClone(preview),{days:2,sets:4,entries:8,notes:state.trainingNotes.filter(note=>note.movement===squat.name).length});
const noPlans=structuredClone(state);
assert.equal(FitnessArchive.renameHistoricalMovement(noPlans,{...options,targetUnit:'',includePlans:false}).entries,0);
assert.equal(noPlans.sessions[day].logs[0].unit,squat.unit);
assert.equal(noPlans.sessions[day].plan.items[0].name,squat.name);
assert.equal(noPlans.sessions[day].runtimeQueue[0].name,squat.name);

const fixture=structuredClone(state);
assert.deepEqual(FitnessArchive.renameHistoricalMovement(fixture,options),preview);
validate(fixture);
assert.equal(fixture.sessions[day].runtimeQueue[0].name,smith.name);
assert.equal(fixture.sessions[day].setDrafts['synthetic-draft'].unit,smith.unit);
assert.equal(fixture.plans[day].items[0].name,smith.name);
assert.equal(fixture.templates[0].items[0].name,smith.name);
assert.equal(fixture.sessions[next].plan.items[0].name,smith.name);
assert.deepEqual(fixture.trainingNotes,state.trainingNotes);
const copied={...state,templates:[reusable],plans:{[next]:reusable},sessions:{}};
validate(copied);

const extraItem={...leg,sets:3,warmupSets:1},logs=[makeRow(baseOrder[0],'r1-warmup')];
const appended=rules.appendMovement(baseOrder,logs.length,extraItem,'r1-extra');
const extra=appended.slice(3,7);
assert.deepEqual(structuredClone(appended.map(slot=>slot.name)),[
 squat.name,squat.name,squat.name,leg.name,leg.name,leg.name,leg.name,chest.name,pulldown.name,
]);
assert.deepEqual(structuredClone(extra.map(slot=>[slot.round,slot.warmup,slot.sets,slot.warmupSets,slot.extra])),[
 [1,true,3,1,true],[2,false,3,1,true],[3,false,3,1,true],[4,false,3,1,true],
]);
assert.equal(new Set(extra.map(slot=>slot.itemIndex)).size,1);
assert.ok(extra[0].itemIndex>Math.max(...baseOrder.map(slot=>slot.itemIndex)));
assert.equal(new Set(appended.map(slot=>slot.slotId)).size,appended.length);
assert.equal(rules.appendMovement(baseOrder,1,{...extraItem,sets:16},'invalid'),baseOrder);
assert.equal(rules.appendMovement(baseOrder,1,{...extraItem,warmupSets:1.5},'invalid'),baseOrder);
const single=rules.appendMovement(appended,appended.length,{...extraItem,sets:1,warmupSets:0},'r1-single');
assert.equal(single.length,appended.length+1);
assert.equal(single.at(-1).warmup,false);
assert.notEqual(single.at(-1).itemIndex,extra[0].itemIndex);
const extraCircuit=rules.appendMovement(circuitOrder,1,extraItem,'r1-circuit');
assert.equal(extraCircuit[4].slotId,'r1-circuit-1');
assert.equal(extraCircuit.at(-1).slotId,circuitOrder.at(-1).slotId);
assert.equal(planRules.restBetween(circuit,extraCircuit[4],extraCircuit[5]).kind,'组间');
assert.deepEqual(structuredClone(rules.sessionPlanGroups(appended,logs,plan.mode).map(group=>[group.item.name,group.sets,group.warmupSets,group.firstPending])),[
 [squat.name,2,1,1],[leg.name,3,1,3],[chest.name,1,0,7],[pulldown.name,1,0,8],
]);

const r1Session={...original,start:null,logs,runtimeQueue:appended};
const r1Fixture={...state,sessions:{[day]:r1Session}};
function verifyQueue(order,previous){
 r1Session.runtimeQueue=order;
 if(previous)r1Session.lastQueueChange={at:logs.length,queue:previous};
 else delete r1Session.lastQueueChange;
 validate(r1Fixture);

 assert.equal(r1Session.plan,plan);
 assert.equal(order[0].slotId,logs[0].slotId);
 return rules.effectiveSessionPlan(r1Session,planRules.sequence);
}
const adjusted=verifyQueue(appended,baseOrder);
assert.deepEqual(structuredClone(adjusted.items[1]),extraItem);
const asTemplate=rules.reusableSessionPlan(adjusted);
assert.deepEqual(structuredClone(asTemplate.items[1]),extraItem);
verifyQueue(r1Session.lastQueueChange.queue);
const withoutFuture=rules.removeMovement(appended,logs.length,3);
assert.deepEqual(structuredClone(withoutFuture),structuredClone(baseOrder));
assert.deepEqual(verifyQueue(withoutFuture,appended),plan);
assert.deepEqual(verifyQueue(r1Session.lastQueueChange.queue),adjusted);
const withoutCurrent=rules.removeMovement(appended,logs.length,1);
const partial=verifyQueue(withoutCurrent,appended);
assert.equal(partial.items[0].sets,0);
assert.equal(partial.items[0].warmupSets,1);
assert.equal(withoutCurrent[logs.length].name,leg.name);
assert.deepEqual(verifyQueue(r1Session.lastQueueChange.queue),adjusted);
const finalAction=rules.removeMovement(rules.removeMovement(withoutCurrent,logs.length,5),logs.length,5);
const finished=rules.removeMovement(finalAction,logs.length,1);
assert.equal(finished.length,logs.length);
verifyQueue(finished,finalAction);
verifyQueue(r1Session.lastQueueChange.queue);
assert.equal(r1Session.runtimeQueue[logs.length].name,leg.name);
const resumed=rules.appendMovement(finished,logs.length,extraItem,'r1-resumed');
assert.deepEqual(structuredClone(verifyQueue(resumed,finished).items[1]),extraItem);
console.log('R1 整动作：1 热身 + 3 工作、单组退化、已结束加练、循环聚合、日程和模板；移除后续 / 当前 / 最后一项及撤销均通过本地全档校验。');

const batchTwo=structuredClone(state),batchTwoSession=batchTwo.sessions[day];
const originalRows=batchTwoSession.logs;
const regrouped=[originalRows[0],{...originalRows[1],skip:true},originalRows[2],
 {...originalRows[0],method:0},{...originalRows[0],name:leg.name},{...originalRows[1]}];
const regroupedSnapshot=structuredClone(regrouped);
const stacked=rules.groupDayLogs(regrouped);
assert.deepEqual(structuredClone(stacked.map(group=>[group.name,group.method,group.rows.length,group.warmups,group.skipped])),[
 [squat.name,1,3,1,1],[squat.name,0,1,1,0],[leg.name,1,1,1,0],[squat.name,1,1,0,0],
]);
assert.deepEqual(stacked.flatMap(group=>group.rows.map(row=>row.id)).join(),regrouped.map(row=>row.id).join());
assert.deepEqual(regrouped,regroupedSnapshot);
assert.equal(rules.groupDayLogs([]).length,0);

const strength=originalRows[1];
const correctedLb=rules.correctLoggedSet(strength,{rawLoad:125,quantity:11});
assert.deepEqual(structuredClone(correctedLb),{...strength,kg:56.699,rawLoad:125,reps:11});
const legacyLoad={...strength,rig:'合成机台'};
delete legacyLoad.massUnit;
const correctedKg=rules.correctLoggedSet(legacyLoad,{rawLoad:80.25,quantity:150});
assert.deepEqual(structuredClone(correctedKg),{...legacyLoad,massUnit:'kg',kg:80.25,rawLoad:80.25,reps:150});
for(const input of [{quantity:0,rawLoad:100},{quantity:151,rawLoad:100},{quantity:3.5,rawLoad:100},{quantity:8,rawLoad:-1},{quantity:8,rawLoad:NaN}]){
 assert.equal(rules.correctLoggedSet(strength,input),null);
}
assert.equal(rules.correctLoggedSet({...strength,skip:true},{rawLoad:100,quantity:8}),null);
assert.equal(rules.correctLoggedSet({...strength,id:undefined},{rawLoad:100,quantity:8}),null);
const staticSet={...strength,recordKind:'seconds',reps:null,seconds:30};
const cardioSet={...strength,recordKind:'cardio',reps:null,seconds:600,distanceKm:1};
assert.deepEqual(structuredClone(rules.correctLoggedSet(staticSet,{quantity:45})),{...staticSet,seconds:45});
assert.deepEqual(structuredClone(rules.correctLoggedSet(cardioSet,{quantity:12.75})),{...cardioSet,seconds:765});
assert.equal(rules.correctLoggedSet(cardioSet,{quantity:181}),null);
assert.equal(rules.correctLoggedSet(staticSet,{quantity:3601}),null);
console.log('第 2 批分组与更正：连续同动作＋练法、热身/跳过、顺序不变；lb/kg、次数边界、静力秒数/有氧分钟、拒绝跳过组通过。');

assert.equal(Object.hasOwn(validate(batchTwo),'gyms'),false);
batchTwo.sessions[next].logs[0].name='仅跳过的合成动作';
const migrated=FitnessArchive.ensureGyms(batchTwo,now);
assert.equal(Object.hasOwn(batchTwo,'gyms'),false);
assert.deepEqual(structuredClone(migrated.gyms),[{id:'gym-default',name:'当前健身房',movements:[squat.name],createdAt:now}]);
assert.equal(FitnessArchive.ensureGyms(migrated,now),migrated);
const extraGym={id:'company-gym',name:' 公司健身房 ',createdAt:now};
let gyms=FitnessArchive.addGym(migrated,extraGym);
assert.equal(gyms.currentGymId,extraGym.id);
assert.equal(gyms.gyms.at(-1).name,'公司健身房');
assert.equal(gyms.gyms.at(-1).movements.length,0);
assert.equal(FitnessArchive.addGym(gyms,extraGym),gyms);
assert.equal(FitnessArchive.selectGym(gyms,'invalid-gym'),gyms);
assert.equal(FitnessArchive.recordGymMovement(gyms,{name:leg.name,skip:true}),gyms);
gyms=FitnessArchive.recordGymMovement(gyms,{name:leg.name,skip:false});
assert.equal(FitnessArchive.recordGymMovement(gyms,{name:leg.name}),gyms);
assert.deepEqual(structuredClone(gyms.gyms.at(-1).movements),[leg.name]);
gyms=FitnessArchive.selectGym(gyms,'gym-default');
gyms=FitnessArchive.recordGymMovement(gyms,{name:smith.name});
gyms=FitnessArchive.updateGym(gyms,gym=>({...gym,name:'家附近健身房'}));
const renameFixture=structuredClone(gyms);
FitnessArchive.renameHistoricalMovement(renameFixture,{...options,dryRun:true});
assert.deepEqual(renameFixture,structuredClone(gyms));
FitnessArchive.renameHistoricalMovement(renameFixture,{...options,includePlans:false});
assert.deepEqual(structuredClone(renameFixture.gyms.map(gym=>gym.movements)),[[smith.name],[leg.name]]);
assert.equal(validate(gyms).currentGymId,'gym-default');
const imported=FitnessArchive.previewGymImport(gyms.gyms[0],'{"capabilities":["lat_pulldown","lat_pulldown","unknown"],"movements":["山羊挺身"]}');
const importedState=FitnessArchive.updateGym(gyms,()=>imported.updated);
const reloaded=validate(importedState).gyms[0];
assert.deepEqual(structuredClone(reloaded.capabilities),['smith','lat_pulldown']);
assert.ok(FitnessArchive.gymMovements(reloaded).includes('山羊挺身'));
assert.ok(FitnessArchive.gymMovements(reloaded).includes(pulldown.name));
assert.throws(()=>validate({...importedState,gyms:[{...reloaded,capabilities:['unknown']}]}),/器械库无效/);
const {currentGymId,...withoutGymSelection}=gyms;
assert.equal(FitnessArchive.ensureGyms(validate(withoutGymSelection),now).currentGymId,currentGymId);
for(const invalid of [
 {...gyms,gyms:null},{...gyms,gyms:[]},{...gyms,gyms:[gyms.gyms[0],gyms.gyms[0]]},{...gyms,currentGymId:'unknown'},
 {...batchTwo,currentGymId:'gym-default'},...['',null].map(name=>({...gyms,gyms:[{...gyms.gyms[0],name}]})),
 ...[[leg.name,leg.name],['']].map(movements=>({...gyms,gyms:[{...gyms.gyms[0],movements}]})),
 {...gyms,gyms:[{...gyms.gyms[0],createdAt:'2030-02-30T00:00:00Z'}]},
])assert.throws(()=>validate(invalid),/健身房/);
console.log('第 2 批器械库：旧档回填、跳过过滤、新建空馆、切换、实练去重、改名和非法存档拒绝通过。');

const available=[squat.name,chest.name,pulldown.name,'平板支撑','哑铃肩举'];
const recentHistory=[{ago:1,actual:true,totals:{臀腿:14}},{ago:6,actual:true,totals:{背:2}}];
const suggestion={actions:catalog,availableMovements:available,history:recentHistory,method:1,mode:'循环',spacing:'充分休息'};
const suggested=planRules.suggestGymPlan(suggestion);
assert.ok(suggested.length>=3&&suggested.length<=5);
assert.ok(suggested.every(item=>available.includes(item.name)&&item.method===1&&item.sets===2&&item.warmupSets===(rules.kind(item.name)==='reps'?1:0)));
assert.equal(new Set(suggested.map(item=>item.name)).size,suggested.length);
assert.notEqual(suggested[0].name,squat.name);
const suggestedPlan={...suggestion,items:suggested};
assert.ok(planRules.transitions(suggestedPlan).some(edge=>edge.wrap));
for(const {from,to} of planRules.transitions(suggestedPlan))assert.ok(planRules.pairAdvice(suggested[from],suggested[to],suggestedPlan).level<2);
const focused=planRules.suggestGymPlan({...suggestion,focus:['胸']});
assert.deepEqual(structuredClone(focused.map(item=>item.name)),[chest.name]);
assert.equal(planRules.suggestGymPlan({...suggestion,focus:['胸'],availableMovements:[squat.name]}).length,0);
assert.equal(planRules.suggestGymPlan({...suggestion,focus:['胸'],availableMovements:[]}).length,0);
const fallback=planRules.suggestGymPlan({...suggestion,focus:['胸'],availableMovements:FitnessArchive.gymMovements({movements:[]})});
assert.ok(fallback.length>=3&&fallback.every(item=>planRules.bodyAreas(item.name).includes('胸')));
assert.deepEqual(fallback,planRules.suggestGymPlan({...suggestion,focus:['胸'],availableMovements:undefined}));
const fatigueOptions={actions:catalog,availableMovements:[chest.name,pulldown.name],method:1};
const baselineChoice=planRules.suggestGymPlan(fatigueOptions)[0].name;
const tired=planRules.bodyAreas(baselineChoice)[0];
assert.notEqual(planRules.suggestGymPlan({...fatigueOptions,history:[{ago:7,actual:true,totals:{[tired]:17}}]})[0].name,baselineChoice);
assert.equal(planRules.suggestGymPlan({...fatigueOptions,history:[{ago:8,actual:true,totals:{[tired]:17}}]})[0].name,baselineChoice);
console.log('第 2 批智能排课：器械白名单、部位、7 天恢复排序、默认组数、循环跨轮衔接、空馆回退及范围内无候选通过。');
