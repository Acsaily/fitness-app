import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const app={structuredClone,crypto};
app.window=app;
for(const name of ['catalog','training','plan','session','archive']){
 runInNewContext(read(`fitness-${name}.js`),app);
}
const {FitnessTraining:training,FitnessCatalog:catalog,FitnessArchive:archive}=app;
const rules=app.FitnessPlan.create(()=>catalog);
const day='2031-01-01',recordedAt=day+'T03:00:00.000Z';
function row(name,unit,kg,extra={}){
 return {id:crypto.randomUUID(),name,method:1,unit,kg,rawLoad:kg,massUnit:'kg',reps:8,skip:false,
  gymId:'gym-default',recordedAt,recordKind:'reps',round:1,...extra};
}
function fixture(logs){
 const items=logs.map(({name,unit,method,kg})=>({name,unit,method,kg,sets:1,warmupSets:0}));
 const plan={name:'合成课',mode:'传统组',items};
 const data={actions:[],sessions:{[day]:{plan,logs,start:null,seconds:null}},plans:{},templates:[],weights:[]};
 return archive.ensureGyms(archive.withNewActions(data,catalog),recordedAt);
}
const wrap=data=>({format:'fitness-mobile',version:1,data});

test('BL26 · 15 个内置用杆动作和自建口径，原始总重、单侧及撤回档反复迁移不漂移',()=>{
 const standard=['硬拉','杠铃深蹲','杠铃平板卧推','杠铃俯身划船','杠铃前弓步','杠铃罗马尼亚硬拉','杠铃臀桥'];
 const curl=['坐姿杠铃颈前推举','坐姿杠铃颈后推举','杠铃弯举'];
 const smith=['史密斯卧推','史密斯上斜卧推','史密斯坐姿推肩','史密斯深蹲','史密斯罗马尼亚硬拉'];
 const totals=[30,40,50,60,70,80,10,45.25];
 const logs=totals.map(weight=>row('硬拉','杠铃总重',weight));
 const pounds=row('杠铃弯举','杠铃总重',45.3592,{massUnit:'lb',rawLoad:100});
 const plate=row('史密斯卧推','每侧挂片',12.25),custom=row('自建用杆','机台总载荷',60);
 const machine=row('腿举','机台总载荷',100),beforeMachine=structuredClone(machine);
 logs.push(pounds,plate,custom,machine,row('史密斯深蹲','机台总载荷',80),row('坐姿杠铃颈后推举','杠铃总重',30));
 const data=fixture(logs),session=data.sessions[day],snapshot=structuredClone(session.plan);
 data.actions.push({name:custom.name,unit:custom.unit,usesBar:true},{name:'自建曲杆',unit:'每侧挂片'},{name:'自建奥杆',unit:'杠铃总重'});
 data.withdrawn=[{session:structuredClone(session)}];
 session.setDrafts={slot:{name:'硬拉',unit:'杠铃总重',weight:70,massUnit:'kg'}};
 assert.equal(archive.migrateBars(data),true);
 for(const [names,preset,weight] of [[standard,'奥杆',20],[curl,'小曲杆',10],[smith,'史密斯杆',10],[['自建曲杆'],'小曲杆',10],[['自建奥杆',custom.name],'奥杆',20]]){
  for(const name of names){
   const action=data.actions.find(entry=>entry.name===name);
   assert.deepEqual([action.unit,action.barPreset,action.barKg],['每侧挂片',preset,weight],name);
  }
 }
 assert.deepEqual(logs.slice(0,totals.length).map(entry=>entry.kg),[5,10,15,20,25,30,0,12.75]);
 totals.forEach((total,index)=>{
  const entry=logs[index];
  assert.deepEqual([entry.kg,entry.rawLoad,entry.legacyTotalLoad,entry.totalLoad],[entry.kg,entry.kg,total,total]);
 });
 assert.deepEqual([pounds.massUnit,pounds.kg,pounds.legacyRawLoad,pounds.legacyMassUnit,pounds.totalLoad],['kg',17.75,100,'lb',45.3592]);
 assert.deepEqual([plate.kg,plate.rawLoad,plate.totalLoad,plate.legacyTotalLoad],[12.25,12.25,34.5,undefined]);
 assert.deepEqual([custom.kg,logs.at(-2).kg,logs.at(-1).kg],[20,35,10]);
 assert.deepEqual(machine,beforeMachine);
 assert.deepEqual(session.plan,snapshot);
 assert.equal(session.setDrafts.slot.weight,25);
 assert.equal(data.withdrawn[0].session.logs[0].kg,5);
 const once=JSON.stringify(data),reloaded=JSON.parse(once);
 assert.equal(archive.migrateBars(reloaded),false);
 assert.equal(JSON.stringify(reloaded),once);
});

test('BL26 · 手机旧备份导入、启动回读、二次恢复结果一致',()=>{
 const html=read('手机端训练.html'),storage=fixture([row('硬拉','杠铃总重',80)]);
 const context={...app,...rules,today:new Date(recordedAt),device:{load:()=>JSON.stringify(storage)},dateKey:date=>date.toISOString().slice(0,10)};
 context.window=context;
 const section=(from,to)=>html.slice(html.indexOf(`function ${from}(`),html.indexOf(`function ${to}(`));
 const boot=runInNewContext([section('withNewActions','demos'),section('read','storeState'),section('validateArchive','restoreArchive'),'state'].join('\n'),context);
 const imported=context.validateArchive(JSON.stringify(wrap(storage)));
 assert.equal(imported.sessions[day].logs[0].kg,30);
 assert.deepEqual(structuredClone(imported),structuredClone(boot));
 assert.deepEqual(context.validateArchive(JSON.stringify(wrap(imported))),imported);
 assert.equal(runInNewContext('gymsMigrated',context),true);
});

test('BL26 · 本地 JSON 备份保留分馆选杆，空杆和跳过组重复导入不漂移',()=>{
 const data=archive.addGym(fixture([row('硬拉','杠铃总重',20),row('硬拉','杠铃总重',null,{skip:true,reps:null})]),
  {id:'second',name:'合成乙馆',createdAt:recordedAt});
 const key=JSON.stringify(['second','硬拉']);
 data.bars={[key]:{barPreset:'自定义',barKg:12.5}};
 const restore=source=>{
  const restored=archive.validateArchive(JSON.stringify(wrap(source)),{...rules,dateKey:date=>date.toISOString().slice(0,10),makeId:()=>crypto.randomUUID()});
  archive.migrateBars(restored);
  return restored;
 };
 const restored=restore(data),[empty,skipped]=restored.sessions[day].logs;
 assert.deepEqual([empty.kg,empty.totalLoad,empty.barKg],[0,20,20]);
 assert.deepEqual([skipped.unit,skipped.kg,skipped.totalLoad],['每侧挂片',null,undefined]);
 assert.equal(training.barFor(restored,empty).barKg,12.5);
 assert.equal(training.barFor(restored,empty,'gym-default').barKg,20);
 assert.deepEqual(restore(restored),restored);
 data.bars[key].barKg=-1;
 assert.throws(()=>restore(data),/杆型记录无效/);
});

test('BL26 · 杆重口径对齐、空杆、换杆后跨组进阶及更正保留迁移前总重',()=>{
 const first=row('硬拉','每侧挂片',30,{barKg:20,totalLoad:80,reps:12,legacyTotalLoad:80});
 const next={...first,kg:35,barKg:10};
 assert.equal(training.total(0,0),0);
 assert.equal(training.total(0,20),20);
 assert.equal(training.suggestedLoad(first,next),35);
 assert.equal(training.progression(first,[first,next],next).kind,'increase');
 assert.equal(training.progression(first,[first,{...next,totalLoad:70,kg:30}],first).kind,'observe');
 assert.equal(training.nextPlate(first,10),36.25);
 assert.deepEqual({...training.warmupFor(80,first)},{base:80,weight:15,totalLoad:50});
 assert.equal(training.warmupFor(20,first).weight,0);
 const changed=training.correctLoggedSet(first,{rawLoad:0,quantity:10});
 assert.deepEqual([changed.kg,changed.rawLoad,changed.totalLoad,changed.legacyTotalLoad],[0,0,20,80]);
});

test('BL26 · 按实做肌群去重排序，忽略跳过、热身、旧动作、空组，双档时长及 20 分钟边界',()=>{
 const logs=['硬拉','杠铃深蹲','杠铃平板卧推','杠铃平板卧推','杠铃平板卧推','哑铃肩举'].map(name=>row(name,'每侧挂片',10));
 const ignored=[{name:'哑铃侧平举',warmup:true,reps:8},{name:'器械弯举',skip:true,reps:8},
  {name:'绳索面拉',skipped:true,reps:8},{name:'站姿提踵',reps:0}];
 const end=Date.parse(recordedAt);
 const build=(home,elapsed)=>training.stretchPlan([...logs,...ignored,logs[0]],rules.movementProfiles,home,end+elapsed);
 const total=plan=>plan.steps.reduce((sum,step)=>sum+step.seconds,0);
 const quick=build(false,0),home=build(true,1200000),late=build(true,1200001);
 assert.equal(training.stretchCards.length,18);
 assert.ok(training.stretchCards.every(card=>card.cue&&card.breath&&typeof card.unilateral==='boolean'));
 assert.equal(quick.cards[0].muscle,'胸大肌');
 assert.equal(quick.cards.length,3);assert.equal(home.cards.length,6);
 assert.equal(total(quick),180);assert.equal(total(home),360);assert.equal(total(late),420);
 assert.match(late.steps[0].title,/1 分钟轻活动暖身/);
 assert.equal(new Set(home.cards.map(card=>card.muscle)).size,home.cards.length);
 assert.ok(home.cards.every(card=>!['屈肘肌群','小腿肌群','三角肌后束'].includes(card.muscle)));
 assert.equal(training.stretchPlan(ignored,rules.movementProfiles,true,end).steps.length,0);
 const replaced=training.stretchPlan([row('坐姿腿屈伸','器械配重',20)],rules.movementProfiles,false,end);
 assert.deepEqual(Array.from(replaced.cards,card=>card.muscle),['股四头肌']);
 assert.equal(total(replaced),180);
});

test('BL26 · 18 张拉伸卡和暖身各有独立离线姿势、肌群高亮、方向和要点，换边只镜像图形',()=>{
 const shapes=new Set(),logs=[row('合成动作','自重',0)],end=Date.parse(recordedAt);
 function checkPose(svg,label){
  assert.match(svg,/^<svg\b[^>]*viewBox="0 0 260 140"[^>]*>[\s\S]+<\/svg>$/,label);
  assert.doesNotMatch(svg,/<(?:image|script|foreignObject)\b|href=|url\(/i);
  assert.match(svg,/<circle\b[^>]+r="\d+"/);
  assert.match(svg,/<path d="M[^"]+" stroke="#(?:ff8c5a|ee6d45)"/);
  assert.match(svg,/<path d="M[^"]+" stroke="#7bd0ff"/);
  assert.ok(svg.includes(`>${label}</text>`));
  assert.match(svg,/<text\b[^>]*>[^<]+<\/text>\s*<\/g>\s*<\/svg>$/);
  const body=Array.from(svg.matchAll(/<path d="([^"]+)" stroke="#(?:f1f8ff|97b8d7)"/g),match=>match[1]);
  assert.ok(body.length>=2,label);
  shapes.add(body.join('|'));
 }
 assert.equal(training.stretchCards.length,18);
 for(const card of training.stretchCards){
  checkPose(card.svg,card.muscle);
  const profiles=new Map([['合成动作',{main:[card.muscle],support:[]}]]);
  const [first,second]=training.stretchPlan(logs,profiles,false,end).steps;
  assert.equal(first.svg,card.svg);
  assert.equal(first.side,card.unilateral?'左侧':'双侧');
  if(card.unilateral){
   assert.equal(second.side,'右侧');
   assert.match(second.svg,/<g transform="translate\(156 0\) scale\(-1 1\)">(?:<[^>]+\/>)+<\/g>/);
   assert.equal(second.svg.replace(' transform="translate(156 0) scale(-1 1)"',''),first.svg);
  }
 }
 assert.equal(shapes.size,18);
 const late=training.stretchPlan([row('坐姿腿屈伸','器械配重',20)],rules.movementProfiles,true,end+1200001);
 checkPose(late.steps[0].svg,'轻活动');
 assert.equal(shapes.size,19);
});

test('BL26 · 手机清单切换同步图文和计时，可返回暖身、换边、结束后重选',()=>{
 const html=read('手机端训练.html'),logs=[row('合成动作','自重',0)];
 const profiles=new Map([['合成动作',{main:['胸大肌','上背肌群','股四头肌'],support:[]}]]);
 const createElement=tag=>({
  tag,children:[],dataset:{},append(...items){this.children.push(...items)},
  replaceChildren(...items){this.children=items},setAttribute(key,value){this[key]=value},scrollIntoView(){}
 });
 const host=createElement('section'),now=Date.parse(recordedAt)+1200001;
 const context={...app,document:{createElement},$:id=>id==='stretch'?host:{},active:()=>false,
  lesson:{logs},movementProfiles:profiles,day,checkedDate:day,Date:{now:()=>now},voice:{unlock(){},play(){},stop(){}}};
 const section=(from,to)=>html.slice(html.indexOf(`function ${from}(`),html.indexOf(`function ${to}(`));
 runInNewContext(section('node','select')+section('closeStretch','tick'),context);
 context.openStretch(false,true);
 const plan=training.stretchPlan(logs,profiles,true,now);
 const panel=host.children.find(item=>item.className==='timerbox'),lines=host.children.find(item=>item.tag==='ol').children;
 const field=tag=>panel.children.find(item=>item.tag===tag);
 const [toggle,next]=field('div').children;
 function check(step){
  assert.ok(field('b').textContent.includes(step.title));
  if(step.side)assert.ok(field('b').textContent.includes(step.side));
  assert.equal(field('p').textContent,step.cue+step.breath);
  assert.equal(field('output').textContent,step.seconds+' 秒');
  assert.equal(field('img').hidden,false);
  assert.equal(field('img').src,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(step.svg));
  assert.deepEqual(lines.filter(line=>line['aria-current']==='true').map(line=>line.dataset.title),[step.title]);
 }
 const choose=title=>lines.find(line=>line.children[0].textContent.includes(title)).children[0].onclick();
 const warm=plan.steps[0],left=plan.steps[1],right=plan.steps[2];
 check(warm);
 assert.equal(lines.length,plan.cards.length+1);
 toggle.onclick();
 for(const card of plan.cards){
  choose(card.title);
  host.advance(now+90000);
  check(plan.steps.find(step=>step.title===card.title));
  assert.equal(toggle.textContent,'开始');
 }
 choose(warm.title);check(warm);
 choose(left.title);check(left);
 toggle.onclick();host.advance(now+left.seconds*1000);check(right);
 for(let index=3;index<=plan.steps.length;index++)next.onclick();
 assert.equal(host.advance,null);
 assert.ok(field('img').hidden);
 choose(left.title);check(left);
 toggle.onclick();host.advance(now+left.seconds*1000);check(right);
});
