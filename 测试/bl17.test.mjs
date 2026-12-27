import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const context={structuredClone};
context.window=context;
for(const name of ['catalog','training','plan','session','archive']){
 runInNewContext(readFileSync(new URL(`../fitness-${name}.js`,import.meta.url),'utf8'),context);
}
const {FitnessArchive:archive,FitnessTraining:training,FitnessSession:session}=context;
const rules=context.FitnessPlan.create(()=>context.FitnessCatalog);
const date='2030-12-31',tomorrow='2031-01-01',time='2030-12-31T14:20:00.000Z';
const item={...rules.ex('杠铃深蹲',1),unit:'杠铃总重',kg:77.25,warmupSets:0};
const plan={name:'合成课',mode:'传统组',items:[item]};
function fixture(){
 const current={plan:structuredClone(plan),logs:[],start:null,seconds:null};
 const data={plans:{[date]:structuredClone(plan)},templates:[],weights:[],actions:[],sessions:{[date]:current}};
 return archive.ensureGyms(data,time);
}
function log(data){
 return session.recordSet(data.sessions[date],{...item,round:1,slotId:'slot-test'},{
  id:'set-test',recordedAt:time,kind:'reps',unit:item.unit,load:{kg:77.25,rawLoad:77.25,gymId:'gym-default'},reps:8,skip:false,
 });
}
test('T01 BL-23 首组定场，空课自然换日，未完课、完成课、组间休息和计时均保留主动切日入口',()=>{
 const data=fixture(),current=data.sessions[date];
 assert.equal(archive.needsDayChoice(current,2),false);
 log(data);
 assert.equal(archive.needsDayChoice(current,2),true);
 assert.equal(archive.needsDayChoice(current,1),true,'完成最后一组也保留原场次，避免跨日加练错记');
 assert.ok(archive.needsDayChoice({...current,rest:{}},1));
 assert.ok(archive.needsDayChoice({...current,start:0},1));
});
const pageSource=readFileSync(new URL('../手机端训练.html',import.meta.url),'utf8');
function pageFunction(name){
 const start=pageSource.indexOf(`function ${name}(`);
 assert.notEqual(start,-1);
 return pageSource.slice(start,pageSource.indexOf('\n}',start)+2);
}
test('T02 存储拒绝后内存不变，成功后仅更新一次',()=>{
 const data=fixture(),calls=[];
 const sandbox={day:date,state:data,lesson:data.sessions[date],structuredClone,checkDay:()=>true,
  storeState:()=>{throw Error('quota')},$:()=>true};
 const apply=runInNewContext(`${pageFunction('commitState')}\n${pageFunction('changeLesson')}\nchangeLesson`,sandbox);
 const change=updated=>{updated.logs.push({id:'new'});updated.rest={sec:60}};
 assert.equal(apply(change),false);
 assert.equal(data.sessions[date].logs.length,0);assert.equal(sandbox.lesson.rest,undefined);assert.deepEqual(calls,[]);
 sandbox.storeState=()=>calls.push('write');
 assert.ok(apply(change,()=>calls.push('render')));assert.deepEqual(calls,['write','render']);
 assert.equal(sandbox.lesson.logs.length,1);
});
for(const delay of [5,10,15])test(`T03 取消 ${delay} 秒准备，停止计时及撤销后可换课`,()=>{
 const data=fixture(),current=data.sessions[date];
 current.locked=true;current.seconds=3;
 session.startTimer(current,delay,500);
 assert.ok(archive.started(current));session.stopTimer(current,1200);
 assert.equal(current.seconds,3);assert.equal(archive.started(current),false);
 session.startTimer(current,0,500);session.stopTimer(current,5000);
 assert.equal(archive.started(current),false);
 log(data);assert.ok(archive.started(current));session.undo(current);assert.equal(archive.started(current),false);
});
test('T04 离线撤回并恢复，组 ID 不变，重复日期拒绝覆盖',()=>{
 const data=fixture();log(data);
 archive.withdrawSession(data,date,'trash');
 archive.restoreSession(data,'trash');
 assert.equal(data.sessions[date].logs[0].id,'set-test');
 assert.throws(()=>archive.placeSession(data,date,{}),/已有训练/);
});
test('T05 草稿按日期和动作隔离',()=>{
 const key=runInNewContext(`(${pageSource.match(/function draftKey[^\n]+/)[0]})`);
 assert.equal(new Set([key(date,'动作'),key(date,''),key(tomorrow,'动作')]).size,3);
});
test('T06 同名机台、未标注、场馆、口径和热身参考隔离',()=>{
 const context={gymId:'a',rig:'一号机',rigId:archive.rigId('a','一号机'),unit:item.unit,massUnit:'kg'};
 const row={...context,...item,reps:8,kg:50};
 for(const extra of [{gymId:'b'},{gymId:null},{rigId:'other'},{unit:'每侧挂片'}]){
  assert.equal(training.compatibleRows([{...row,...extra}],item,context).length,0);
 }
 assert.equal(training.warmupLoad({[date]:{logs:[row,{...row,gymId:'b',kg:80}]}},tomorrow,item,context,null).base,50);
});
test('T07 重名拦截、合并及最后一馆保护',()=>{
 const data=fixture();log(data);
 const other=archive.addGym(data,{name:'新 馆',id:'b',createdAt:time});
 assert.equal(archive.addGym(other,{name:' 新馆 ',id:'c'}),other);
 const next=archive.selectGym(other,'gym-default');
 archive.retireGym(next,'b','合并');assert.equal(next.sessions[date].logs[0].gymId,'b');
 assert.equal(next.sessions[date].logs.length,1);assert.throws(()=>archive.retireGym(next,'b','删除'));
});
test('T08 在用排课、已开练及空器械库',()=>{
 const data=fixture();assert.equal(archive.affectedPlans(data,'gym-default',item.name,date).length,1);
 log(data);assert.equal(archive.affectedPlans(data,'gym-default',item.name,date).length,0);
 assert.equal(archive.gymMovements({movements:[]}),undefined);
 assert.equal(rules.suggestGymPlan({availableMovements:archive.gymMovements({movements:[],configured:true})}).length,0);
});
test('T09 仅迁移匹配归属，保留原名和正文',()=>{
 const data=fixture();log(data);
 data.trainingNotes=[{movement:item.name,text:item.name},{movement:'',text:item.name}];
 const options={fromName:item.name,toName:'史密斯深蹲',includeNotes:true};
 assert.equal(archive.renameHistoricalMovement(data,{...options,dryRun:true}).notes,1);
 assert.equal(data.trainingNotes[0].movement,item.name);
 archive.renameHistoricalMovement(data,options);assert.equal(data.trainingNotes[1].movement,'');
 assert.equal(data.trainingNotes[0].originalMovement,item.name);assert.equal(data.trainingNotes[0].text,item.name);
 assert.equal(data.trainingNotes[0].movement,options.toName);
});
test('T10 清空、追加后课号随有效队列变化，保留原计划',()=>{
 const current=fixture().sessions[date];current.runtimeQueue=[];
 assert.match(rules.courseCode(training.effectiveSessionPlan(current,rules.sequence)),/-0$/);
 current.runtimeQueue=training.appendMovement([],0,item,'append');
 assert.match(rules.courseCode(training.effectiveSessionPlan(current,rules.sequence)),/-1$/);
 assert.deepEqual(current.plan,plan);
});
test('T11 模板忽略名称，保留重量、方法和组数差异',()=>{
 const key=archive.templateKey(plan);
 assert.equal(key,archive.templateKey({...plan,name:'另一个名字'}));
 for(const extra of [{method:0},{kg:77.5},{sets:3}])assert.notEqual(key,archive.templateKey({...plan,items:[{...item,...extra}]}));
});
test('T12 体重改日期、覆盖和删除后恢复',()=>{
 let weights=archive.saveWeight([],date,77.25);
 weights=archive.saveWeight(weights,tomorrow,66);
 weights=archive.saveWeight(weights,tomorrow,77.25,date);
 assert.equal(weights.length,1);assert.equal(weights[0].kg,77.25);
 assert.equal(archive.saveWeight([],weights[0].d,weights[0].kg)[0].d,tomorrow);
});
for(const value of ['77','76.5','77.25','1.25','0.25','102.25','500'])test(`T13 合法两位以内 ${value}`,()=>{
 assert.equal(training.decimal(value,0.01,500),Number(value));
});
for(const value of ['0','-1','500.01','77.251','1e2','NaN','７７．２５',''])test(`T13 拒绝非法数值 ${value||'空'}`,()=>{
 assert.equal(training.decimal(value,1,500),null);
});
