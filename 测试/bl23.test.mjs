import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('手机端训练.html');
const modules={structuredClone,crypto};
modules.window=modules;
for(const name of ['catalog','training','plan','session','archive','stats-model']){
 runInNewContext(read(`fitness-${name}.js`),modules);
}
const {FitnessArchive:archive,FitnessCatalog:catalog,FitnessStatsModel:stats}=modules;
const previous='2030-12-31',today='2031-01-01',future='2031-01-02';
const plan={name:'合成课',mode:'传统组',items:[{name:'杠铃深蹲',unit:'杠铃总重',method:1,sets:2,warmupSets:0}]};
const session=(...logs)=>({plan:structuredClone(plan),logs,start:null,seconds:null});
const work={name:'杠铃深蹲',reps:8,skip:false};

function pageFunction(name){
 const start=html.indexOf(`function ${name}(`);
 assert.notEqual(start,-1,name);
 const first=html.slice(start,html.indexOf('\n',start)).trimEnd();
 if(first.endsWith('}')&&first.split('{').length===first.split('}').length)return first;
 return html.slice(start,html.indexOf('\n}',start)+2);
}

class Element {
 constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.value='';this.textContent=''}
 append(...children){this.children.push(...children)}
 add(option){this.append(option)}
 replaceChildren(...children){this.children=children}
 setAttribute(key,value){this[key]=value}
 addEventListener(key,handler){this['on'+key]=handler}
 before(){}
 after(){}
 setPointerCapture(){}
 scrollIntoView(){}
 remove(){this.removed=true}
 showModal(){this.open=true}
 close(){this.open=false}
 focus(){}
 select(){}
 querySelector(){return null}
 querySelectorAll(){return []}
 get nodes(){return [this,...this.children.flatMap(child=>child.nodes||[])]}
 get text(){return this.textContent+this.children.map(child=>child.text??child).join('')}
}

function page(...functions){
 const elements=new Map();
 const state=archive.ensureGyms({sessions:{},plans:{},actions:[],templates:[]},today);
 archive.withNewActions(state,catalog);
 const context={...modules,...modules.FitnessPlan.create(()=>state.actions),state,structuredClone,
  gymKey:archive.gymKey,gymMovements:archive.gymMovements,day:today,checkedDate:today,
  document:{createElement:tag=>new Element(tag),querySelector:()=>null,querySelectorAll:()=>[]},
  $:id=>{
   if(['dayRetry','trainingNoteDialog'].includes(id))return null;
   if(!elements.has(id))elements.set(id,new Element('div'));
   return elements.get(id);
  }};
 context.window=context;
 const shared=['node','btn','label','dateKey','shiftDay','monday','started','actualSets','scheduleInfo','currentGym','scopedGym'];
 runInNewContext([...shared,...functions].map(pageFunction).join('\n'),context);
 return context;
}


test('过期空白、原课表、未练运行队列、计时及全跳过都显示休息，原排课只读可复制',()=>{
 const app=page('drawCalendar','transferPlan');
 Object.assign(app,{calendarDate:previous,calendarMonth:false,shortNames:['短','肌','耐']});
 const {state}=app;
 assert.equal(app.scheduleInfo(previous).tag,'休息');
 state.plans[previous]=structuredClone(plan);
 state.templates=[plan];
 assert.equal(app.scheduleInfo(previous).tag,'休息');
 state.sessions[previous]={...session({skip:true}),runtimeQueue:app.sequence(plan),start:123};
 const before=structuredClone(state);
 app.drawCalendar();
 const box=app.$('calDetail');
 assert.ok(app.$('calGrid').nodes.some(cell=>cell['aria-label']===previous+' 休息'));
 assert.match(box.text,/休息日.*原排课.*杠铃深蹲.*复制到该日/);
 assert.doesNotMatch(box.text,/待练|编辑|改期|管理模板|进入今日训练/);
 assert.deepEqual(structuredClone(state),before);
 app.saveCalendar=change=>change(state);
 app.transferPlan(true,today);
 assert.equal(state.plans[today],undefined);
 app.transferPlan(false,today);
 assert.equal(app.scheduleInfo(today).tag,'待练');
 assert.equal(state.plans[today].items[0].name,'杠铃深蹲');
 assert.deepEqual(structuredClone(state.sessions[previous]),before.sessions[previous]);
});

test('过去实绩保持锁定，未来只有计划，肌群和实做统计排除过期未练与未来记录',()=>{
 const app=page('muscleData','trainingContext','drawCalendar','transferPlan');
 app.statWeek=app.monday(today);
 const past='2030-12-30';
 app.state.sessions={[past]:session(work),[previous]:session(),[future]:session(work)};
 app.state.plans={[previous]:plan,[future]:plan};
 assert.equal(app.scheduleInfo(past).tag,'进行中');
 app.state.sessions[past].logs.push(work);
 assert.equal(app.scheduleInfo(past).tag,'已结束');
 assert.equal(app.scheduleInfo(past).locked,true);
 assert.equal(app.scheduleInfo(future).tag,'计划');
 Object.assign(app,{calendarDate:future,calendarMonth:false,shortNames:['短','肌','耐'],missingMovement:()=>false});
 app.drawCalendar();
 assert.doesNotMatch(app.$('calDetail').text,/查看训练记录|编辑|改期|设为休息日/);
 app.transferPlan(true,today);
 app.calendarDate=past;
 app.transferPlan(false,future);
 assert.equal(app.state.sessions[future].logs.length,1);
 assert.deepEqual(Array.from(app.actualSets(),entry=>entry.d),[past,past]);
 assert.deepEqual(Array.from(app.trainingContext(today),entry=>entry.date),[past]);
 assert.equal(app.muscleData(7).plans.length,1);
 assert.equal(app.muscleData(7).end,today);
});

function midnight(lesson){
 const app=page('checkDay','startToday','newLesson','commitState','finishSet');
 const instant=new Date(today+'T00:01:00').getTime();
 app.state.sessions[previous]=lesson;
 app.state.plans[today]=plan;
 app.$('stats').hidden=app.$('calendar').hidden=true;
 Object.assign(app,{day:previous,checkedDate:previous,lesson,switchToday:{hidden:true},
  Date:class extends Date{constructor(...args){super(...(args.length?args:[instant]))}static now(){return instant}},
  FitnessVoice:{targetSeconds:()=>60},voice:{stop(){},unlock(){}},
  storeState:data=>{app.saved=structuredClone(data)},render(){},revealActiveCard(){},drawCalendar(){},tab(){},
  active:()=>({...plan.items[0],round:app.lesson.logs.length+1,slotId:'slot',warmup:true}),
  queue:()=>app.sequence(plan),remainingRest:()=>0,beginRest:()=>null,elapsed:()=>null,
  rep:{val:()=>8},kg:{val:()=>12.25},actualRig:()=>({massUnit:'kg'}),measured:(meta,kg)=>({...meta,kg}),
  crypto:{randomUUID:()=> 'set-new'},currentBasis:()=>plan.items[0].unit,recordKind:()=> 'reps'});
 return app;
}

test('无首组跨年静默切日，草稿、倒数、计时结束、空队列或跳过均不定场',()=>{
 for(const extra of [{},{start:0},{seconds:15},{runtimeQueue:[]},{setDrafts:{}},{logs:[{skip:true,reps:8}]},{logs:[{reps:0,seconds:0}]}]){
  const app=midnight({...session(),...extra});
  assert.equal(app.checkDay(),false);
  assert.equal(app.day,today);
  assert.equal(app.switchToday.hidden,true);
  assert.equal(app.scheduleInfo(previous).tag,'休息');
  assert.equal(app.checkDay(),true);
  app.finishSet(false);
  assert.equal(app.saved.sessions[today].logs.length,1);
  assert.equal(app.saved.sessions[previous].logs.length,extra.logs?.length||0);
 }
});

test('首组定场，跨年后实做保留真实时间，非阻断入口切到今日，撤销唯一实绩后自动换日',()=>{
 assert.doesNotMatch(html,/dayChange|继续补完昨天/);
 const app=midnight(session({...work,recordedAt:new Date(previous+'T23:58:00').toISOString()}));
 assert.equal(app.checkDay(),true);
 assert.equal(app.day,previous);
 assert.equal(app.checkedDate,today);
 assert.equal(app.switchToday.hidden,false);
 assert.equal(app.switchToday.textContent,'续练昨日 · 切到今日');
 app.finishSet(false);
 const logs=app.saved.sessions[previous].logs;
 assert.equal(logs.length,2);
 assert.equal(logs[1].recordedAt,new Date(today+'T00:01:00').toISOString());
 assert.equal(app.checkDay(),true);
 app.startToday(today);
 assert.equal(app.day,today);
 assert.equal(app.switchToday.hidden,true);
 assert.deepEqual(app.saved.sessions[previous].logs,logs);
 assert.equal(app.saved.sessions[today].logs.length,0);
 const undo=midnight(session({seconds:45,recordKind:'seconds'}));
 assert.equal(undo.checkDay(),true);
 undo.FitnessSession.undo(undo.lesson);
 assert.equal(undo.checkDay(),false);
 assert.equal(undo.day,today);
});

test('相邻休息按自然日差减一，闰日、连续训练、30 天窗口首尾与未来排除',()=>{
 const dates=['2024-02-28','2024-02-29','2024-03-01','2024-03-05','2024-03-30'];
 const {intervals,average30}=stats.restIntervals(dates,'2024-03-29');
 assert.deepEqual(Array.from(intervals,entry=>entry.restDays),[0,0,3]);
 assert.equal(average30,1.5);
 assert.equal(stats.restIntervals(dates.slice(0,2)).average30,0);
 assert.equal(stats.restIntervals([]).average30,null);
 assert.equal(stats.restIntervals([previous],today).average30,null);
 assert.equal(stats.restIntervals([previous,today],'2031-03-01').average30,null);
 assert.equal(stats.restIntervals(['2024-02-28','2024-03-01']).intervals[0].restDays,1);
});

test('距上次只算已结束的休息日，区分无历史、今日、昨日和跨月',()=>{
 assert.equal(stats.daysSinceLastTraining([],today),null);
 assert.equal(stats.daysSinceLastTraining([future],today),null);
 assert.equal(stats.daysSinceLastTraining([today],today),0);
 assert.equal(stats.daysSinceLastTraining([previous,future],today),0);
 assert.equal(stats.daysSinceLastTraining(['2030-12-30'],today),1);
 assert.equal(stats.daysSinceLastTraining(['2030-12-29'],today),2);
});

test('自然周从周一开始，跨年、月末、同天多组、计时和有氧，排除跳过、热身、无效及未来',()=>{
 const rows=[{day:'2030-12-29',reps:1},{day:'2030-12-30',seconds:30,recordKind:'seconds'},
  {day:previous,reps:8},{day:previous,reps:4},{d:today,r:{seconds:60,recordKind:'cardio'}},
  {day:future,reps:8},{day:'2030-12-28',skip:true,reps:8},{day:'2030-12-27',skipped:true,reps:1},
  {day:'2030-12-26',warmup:true,reps:8},{day:'2030-12-25',reps:0}];
 assert.deepEqual({...stats.periodTrainingCounts(rows,today)},{weekDays:3,monthDays:1});
 assert.deepEqual({...stats.periodTrainingCounts(rows,today,previous)},{weekDays:3,monthDays:3});
 assert.deepEqual({...stats.periodTrainingCounts(rows,today,'2031-02-01')},{weekDays:0,monthDays:0});
});

test('统计卡只显示最近八练和七段间隔，区分今日与昨日并正确清空',()=>{
 const app=page('drawTrainingRhythm','readable');
 const rows=Array.from({length:10},(_,index)=>({d:stats.shiftDay(today,index-9),r:work}));
 app.drawTrainingRhythm(rows);
 assert.equal(app.$('rhythmDays').children.length,8);
 assert.equal(app.$('rhythmDays').text.match(/休 0 天/g).length,7);
 assert.match(app.$('averageRest').text,/平均休 0 天/);
 assert.match(app.$('trainingCounts').text,/本周训练3 天本月训练1 天/);
 assert.match(app.$('lastTraining').text,/今日已练/);
 app.drawTrainingRhythm(rows.slice(0,-1));
 assert.match(app.$('lastTraining').text,/昨日刚练/);
 app.drawTrainingRhythm([]);
 assert.match(app.$('rhythmDays').text,/暂无记录/);
});

function picker(){
 const app=page('pickerEntries','openActionPicker','actionSlot');
 const dialog=app.$('actionPickerDialog'),host={dataset:{gymScope:'current'}};
 const item={...plan.items[0],kg:77.25,rawLoad:77.25,rig:'合成机台',rigId:'old',massUnit:'kg'};
 app.state.actions.push({name:'自建Ａ动作',unit:'哑铃单只'});
 let refreshes=0;
 const open=()=>app.actionSlot(item,host,()=>refreshes++).children[0].onclick();
 const buttons=()=>dialog.nodes.filter(element=>element.dataset.movement);
 const names=()=>buttons().map(button=>button.dataset.movement);
 const press=text=>dialog.nodes.find(element=>element.tag==='button'&&element.textContent===text).onclick();
 function search(value){
  const field=dialog.nodes.find(element=>element.type==='search');
  field.value=value;field.oninput();
 }
 return {app,dialog,item,host,open,names,press,search,refreshes:()=>refreshes};
}

test('全部 78 个内置与自建动作均可从同一入口点击，回填口径且清除旧负荷，重选不丢精度',()=>{
 assert.match(pageFunction('editor'),/actionSlot\(x,host,rerender\)/);
 const {app,dialog,item,open,names,press,refreshes}=picker();
 assert.equal(catalog.length,78);
 open();
 assert.equal(names().length,79);
 assert.deepEqual(new Set(names()),new Set(app.state.actions.map(action=>action.name)));
 press(item.name);
 assert.equal(item.kg,77.25);assert.equal(refreshes(),0);
 for(const [index,action] of app.state.actions.entries()){
  open();assert.equal(dialog.open,true);
  press(action.name);
  assert.equal(dialog.open,false);
  assert.equal(item.name,action.name);
  assert.equal(item.unit,action.unit);
  assert.equal(item.kg,null);
  for(const key of ['rawLoad','massUnit','rig','rigId'])assert.equal(key in item,false);
  assert.equal(item.sets,2);assert.equal(item.method,1);
  assert.equal(refreshes(),index+1);
 }
});

test('实时搜索和部位、器械交集，复合动作可按第二部位找到，支持自建、全角及空结果',()=>{
 const {open,names,press,search,dialog}=picker();
 open();press('手臂');press('固定器械');
 assert.ok(names().includes('辅助双杠臂屈伸'));
 assert.ok(!names().includes('辅助引体向上'));
 search('哑铃');assert.deepEqual(names(),[]);
 assert.match(dialog.text,/没有匹配/);
 press('全部动作');search('背 固定器械 辅助');
 assert.deepEqual(names(),['辅助引体向上']);
 search('');press('其他');press('哑铃');search('自建a');
 assert.deepEqual(names(),['自建Ａ动作']);
 press('全部动作');assert.equal(names().length,79);
});

test('健身房跟随编辑范围，本馆空库、未配置、指定外馆与全部动作均可切换',()=>{
 const {app,host,dialog,open,names,press}=picker();
 const gym=app.currentGym();
 gym.configured=true;
 open();assert.deepEqual(names(),[]);
 press('全部动作');assert.equal(names().length,79);press('关闭');
 gym.movements=['举腿'];
 app.state.gyms.push({id:'other',name:'另一馆',movements:['硬拉']});
 host.dataset.gymScope='gym:other';
 open();assert.deepEqual(names(),['硬拉']);
 press('关闭');host.dataset.gymScope='all';open();
 assert.equal(names().length,79);
 const toggle=dialog.nodes.find(element=>element.type==='checkbox');
 toggle.checked=true;toggle.onchange();assert.deepEqual(names(),['举腿']);
 assert.deepEqual(gym.movements,['举腿']);
 assert.equal(host.dataset.gymScope,'all');
});

test('最近常用按实做频次、同频最近排序，去重组 ID，不含热身、跳过或未来，随筛选更新',()=>{
 const {app,dialog,open,search}=picker();
 const rows=catalog.slice(0,8).map(action=>({...work,name:action.name}));
 app.state.sessions[previous]=session(...rows,{...work,id:'dup'},{...work,id:'dup'});
 app.state.sessions[today]=session(rows[0],{...rows[1],warmup:true},{...rows[1],skip:true});
 app.state.sessions[future]=session(rows[1],rows[1]);
 open();
 const recent=()=>dialog.nodes.find(element=>element.className==='picker-cards').children.map(button=>button.dataset.movement);
 assert.match(dialog.text,/最近常用/);
 assert.deepEqual(recent(),[0,2,7,6,5,4].map(index=>rows[index].name));
 search('杠铃深蹲');assert.deepEqual(recent(),['杠铃深蹲']);
});

test('手机端、Android 打包与 WebView 只加载七份离线脚本，清单无权限声明',()=>{
 const expected=['stats-model','voice','catalog','training','session','archive','plan'].map(name=>`fitness-${name}.js`);
 const sources=Array.from(html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi),match=>match[1]);
 assert.deepEqual(sources,expected);
 for(const source of sources)new Script(read(source));
 const gradle=read('android/app/build.gradle');
 const bundled=Array.from(gradle.matchAll(/from\(\s*rootProject\.file\(['"]\.\.\/([^'"]+\.js)['"]\)/g),match=>match[1]);
 const java=read('android/app/src/main/java/com/zhiwo/fitness/MainActivity.java');
 const whitelist=java.match(/for\s*\(String script\s*:\s*new String\[\]\s*\{([^}]*)\}/);
 assert.ok(whitelist,'未找到 WebView 脚本白名单');
 assert.deepEqual(bundled.sort(),expected.sort());
 assert.deepEqual(Array.from(whitelist[1].matchAll(/"([^"]+)"/g),match=>match[1]).sort(),expected);
 for(const variant of ['main','debug']){
  assert.doesNotMatch(read(`android/app/src/${variant}/AndroidManifest.xml`),/<(?:uses-permission|permission)\b/);
 }
 assert.match(html,/connect-src 'none'/);
});

function setupDials(element){
 for(const id of ['loadPick','repPick']){
  const dial=element(id);
  dial.previousElementSibling=new Element('button');dial.nextElementSibling=new Element('button');
  dial.append(new Element('small'),new Element('b'),new Element('small'));
 }
 element('gym').querySelector=selector=>selector==='.hero'?new Element('div'):null;
 element('fill').style={};
 const classes=new Set();
 element('timerBox').classList={
  toggle(name,enabled){if(enabled)classes.add(name);else classes.delete(name)},
  contains:name=>classes.has(name)
 };
}

test('仅按页面顺序执行本地脚本，首次启动、记组和重新打开均可用',()=>{
 const storage=new Map();
 function launch(){
  const elements=new Map(Array.from(html.split('<script')[0].matchAll(/\bid="([^"]+)"/g),match=>[match[1],new Element('div')]));
  const byId=id=>elements.get(id)??elements.get('overviewRows').nodes.find(child=>child.id===id);
  byId('gym').prepend=child=>byId('gym').children.unshift(child);
  byId('prior').getBoundingClientRect=()=>({bottom:450});
  setupDials(byId);
  const app={
   innerWidth:375,innerHeight:812,
   structuredClone,crypto,addEventListener(){},scrollTo(){},setInterval(){},setTimeout(){},
   Option:class {constructor(text,value){this.text=text;this.value=value}},
   localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
   document:{body:new Element('body'),getElementById:byId,addEventListener(){},querySelectorAll:()=>[],
    createElement(tag){const element=new Element(tag);if(tag==='select')element.add=option=>element.append(option);return element}}
  };
  app.window=app;
  for(const [,name,inline] of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)){
   runInNewContext(name?read(name):inline,app,{filename:name||'手机端训练.html'});
  }
  return app;
 }
 const app=launch();
 assert.equal(runInNewContext('state.voiceMode',app),'beep');
 runInNewContext('kg.set(30);rep.set(8);finishSet(false)',app);
 assert.equal(runInNewContext('lesson.logs.length',app),1);
 assert.equal(runInNewContext('lesson.logs[0].reps',launch()),8);
});

const {FitnessTraining:training,FitnessSession:sets,FitnessCapabilities:labels}=modules;
const rules=modules.FitnessPlan.create(()=>catalog);
const itemFor=(name,sets=2,method=1)=>({...rules.ex(name,method),unit:rules.asUnit(name),sets,warmupSets:0});
const queueFor=lesson=>training.slotQueue(lesson.runtimeQueue??rules.sequence(lesson.plan));
const fixture=()=>archive.ensureGyms({actions:[],plans:{},sessions:{},templates:[],weights:[]},today+'T00:00:00.000Z');
function acceptArchive(data){
 const doc={format:'fitness-mobile',version:1,data};
 const raw=JSON.stringify(doc);
 const checked=archive.validateArchive(raw,{...rules,dateKey:date=>date.toISOString().slice(0,10),makeId:()=>assert.fail('缺少日志 ID')});
 const received=JSON.parse(raw);
 assert.deepEqual(structuredClone(checked),received.data);
 return checked;
}
function record(lesson,id,skip=false){
 const slot=queueFor(lesson)[lesson.logs.length];
 return sets.recordSet(lesson,slot,{id,recordedAt:today+'T00:00:00.000Z',unit:slot.unit,
  kind:'reps',load:{kg:77.25,rawLoad:77.25,massUnit:'kg'},reps:8,skip});
}
test('78 项映射与五个通用家族自动点亮，旧馆按实绩推断，手动排除和跨馆隔离',()=>{
 assert.equal(catalog.length,78);
 assert.equal(Object.keys(labels).length,22);
 const individual=catalog.filter(move=>move.capability===move.id);
 assert.deepEqual(Array.from(individual,move=>move.name),['山羊挺身','独立臂器械下拉','器械侧平举','器械弯举','站姿提踵','坐姿提踵','器械卷腹']);
 for(const move of catalog){
  if(!individual.includes(move))assert.ok(Object.hasOwn(labels,move.capability),move.name);
  else assert.deepEqual([...archive.gymMovements(archive.recordGymMovement(fixture(),move).gyms[0])],[move.name]);
 }
 for(const [id,first,other] of [['dumbbell','高脚杯深蹲','哑铃侧平举'],['barbell','硬拉','杠铃深蹲'],
  ['bodyweight','平板支撑','对握引体向上'],['smith','史密斯深蹲','史密斯卧推'],['cable','绳索面拉','绳索下压']]){
  const base=fixture();
  assert.equal(archive.recordGymMovement(base,{name:first,skip:true}),base);
  let data=archive.recordGymMovement(base,{name:first,skip:false});
  assert.deepEqual([...data.gyms[0].capabilities],[id]);
  assert.ok(archive.gymMovements(data.gyms[0]).includes(other));
  data=archive.updateGym(data,gym=>archive.setGymMovement(gym,other,false));
  data=archive.recordGymMovement(data,{name:other});
  assert.ok(!archive.gymMovements(data.gyms[0]).includes(other));
  assert.ok(archive.gymMovements(archive.setGymMovement(data.gyms[0],other,true)).includes(other));
  const old=fixture();old.gyms[0].movements=['旧自建',first];
  old.sessions[today]=session({...work,name:first});
  archive.inferGymFamilies(old);
  assert.ok(archive.gymMovements(old.gyms[0]).includes(other));
  assert.ok(archive.gymMovements(old.gyms[0]).includes('旧自建'));
  assert.equal(archive.gymMovements(archive.addGym(old,{name:'新馆',id:'other'}).gyms[1]),undefined);
 }
});
test('辅助、专机与角度独立，预览白名单去重并保留本馆手动设置',()=>{
 const data=archive.recordGymMovement(fixture(),{name:'辅助引体向上'});
 const gym=data.gyms[0];
 assert.deepEqual([...archive.gymMovements(gym)],['辅助引体向上']);
 gym.excludedMovements=['哑铃侧平举','辅助双杠臂屈伸'];
 gym.capabilities=['chest_press_flat'];
 const before=structuredClone(gym);
 for(const id of Object.keys(labels))assert.ok(archive.gymPrompt().includes(id));
 for(const invalid of ['{', 'null','{"capabilities":"cable"}','[]'])assert.throws(()=>archive.previewGymImport(gym,invalid));
 const text=JSON.stringify({capabilities:['chest_press_flat','chest_press_incline','dumbbell','dumbbell','assisted_dip','unknown','__proto__',null,42],movements:['腿举']});
 const preview=archive.previewGymImport(gym,text);
 assert.deepEqual(structuredClone(gym),before);
 assert.deepEqual([...preview.added],['chest_press_incline','dumbbell','assisted_dip']);
 assert.equal(preview.ignored.length,4);
 assert.ok(preview.unlocked.includes('哑铃肩举'));
 assert.deepEqual([...preview.addedMovements],['腿举']);
 assert.ok(preview.unlocked.includes('腿举'));
 for(const name of [...gym.excludedMovements,'辅助引体向上'])assert.ok(!preview.unlocked.includes(name));
 assert.deepEqual([...preview.updated.excludedMovements],gym.excludedMovements);
 assert.equal(archive.previewGymImport(preview.updated,text).updated,preview.updated);
 assert.equal(archive.chestPressRig(gym),'平推胸机');
 assert.equal(archive.chestPressRig(preview.updated),undefined);
 assert.equal(archive.chestPressRig({capabilities:['chest_press_incline']}),'上斜推胸机');
 const pull=archive.previewGymImport(fixture().gyms[0],'{"capabilities":["assisted_pullup"]}');
 assert.deepEqual([...pull.unlocked],['辅助引体向上']);
});
test('换馆弹窗只在确认后写入，预览显示未知项，重新粘贴立即失效',async()=>{
 const app=page('gymImport');
 let writes=0,prompt='';
 app.navigator={clipboard:{writeText:async text=>{prompt=text}}};
 app.saveGym=(data,done)=>{app.state=data;writes++;done()};
 const box=app.gymImport(()=>{});
 const button=title=>box.nodes.find(element=>element.tag==='button'&&element.textContent===title);
 await button('复制 AI 拍照识图建馆提示词').onclick();
 assert.equal(prompt,archive.gymPrompt());
 const input=box.nodes.find(element=>element.placeholder);
 input.value='{"capabilities":["assisted_pullup","typo"]}';
 button('预览导入').onclick();
 assert.match(box.text,/辅助引体向上/);assert.match(box.text,/已忽略未知项.*typo/);
 assert.equal(writes,0);
 input.value='{"capabilities":["leg_press"]}';input.oninput();
 assert.equal(button('确认增补到本馆'),undefined);
 button('预览导入').onclick();button('确认增补到本馆').onclick();
 assert.equal(writes,1);assert.deepEqual([...app.currentGym().capabilities],['leg_press']);
 input.value='{"capabilities":[],"movements":["山羊挺身"]}';input.oninput();
 button('预览导入').onclick();
 assert.match(box.text,/新增确认动作 · 山羊挺身/);
 button('确认增补到本馆').onclick();
 assert.equal(writes,2);assert.deepEqual([...app.currentGym().movements],['山羊挺身']);
});
test('建馆对象和 JSON 同样按动作库去重，排除动作不解锁，未知能力和动作只作提示',()=>{
 const gym={...fixture().gyms[0],movements:['硬拉'],excludedMovements:['哑铃肩举','器械弯举']};
 const input={capabilities:['dumbbell','unknown'],movements:['硬拉','山羊挺身','山羊挺身','器械弯举','未知动作','未知动作']};
 for(const value of [input,JSON.stringify(input)]){
  const preview=archive.previewGymImport(gym,value);
  assert.deepEqual([...preview.added],['dumbbell']);
  assert.deepEqual([...preview.addedMovements],['山羊挺身','器械弯举']);
  assert.deepEqual([...preview.ignored],['unknown','未知动作']);
  assert.deepEqual([...preview.updated.movements],['硬拉','山羊挺身','器械弯举']);
  assert.deepEqual([...preview.updated.excludedMovements],gym.excludedMovements);
  assert.ok(preview.unlocked.includes('山羊挺身'));
  for(const name of gym.excludedMovements)assert.ok(!archive.gymMovements(preview.updated).includes(name));
  assert.equal(archive.previewGymImport(preview.updated,value).updated,preview.updated);
 }
 assert.deepEqual(gym.movements,['硬拉']);
 assert.throws(()=>archive.previewGymImport(gym,{capabilities:[],movements:'硬拉'}),/movements/);
});

test('卡片零组原地换、快调方法和组数，清理旧机台及失效草稿，不生成跳过记录',()=>{
 const lesson=session();
 lesson.plan.items=[{...itemFor('杠铃深蹲',3,2),kg:77.25,rig:'旧机台',warmupSets:1},itemFor('硬拉')];
 const order=queueFor(lesson),snapshot=structuredClone(order);
 const replace=training.cardChange(order,0,0,{type:'replace',item:itemFor('哑铃肩举')},'fresh');
 assert.deepEqual(structuredClone(order),snapshot);
 assert.equal(replace.length,order.length);assert.equal(replace[4],order[4]);
 assert.ok(replace.slice(0,4).every(slot=>slot.name==='哑铃肩举'&&slot.method===2&&slot.sets===3&&slot.itemIndex===0&&!slot.rig&&slot.kg===null));
 assert.equal(replace[0].warmup,true);
 assert.deepEqual(lesson.logs,[]);
 const drafts=Object.fromEntries(order.map(slot=>[slot.slotId,{name:slot.name,method:slot.method}]));
 assert.deepEqual(Object.keys(training.pendingDrafts(replace,0,drafts)),Object.keys(drafts).slice(4));
 const changed=training.cardChange(replace,0,0,{type:'method',method:0});
 assert.ok(changed.slice(0,4).every(slot=>slot.method===0));
 assert.equal(training.cardChange(changed,0,0,{type:'less'}).length,5);
});
for(const mode of ['传统组','循环'])test(`${mode} · 换卡保留已记组，原卡封口、新卡继承、双卡尾加和整卡后置`,()=>{
  const data=fixture(),lesson=session();
  lesson.plan={...plan,mode,items:[itemFor('硬拉',3,2),itemFor('杠铃深蹲',2)]};
  data.sessions[today]=lesson;data.plans[today]=structuredClone(lesson.plan);
  record(lesson,'first');
  if(mode==='循环')record(lesson,'second');
  const at=lesson.logs.length,order=queueFor(lesson),logs=structuredClone(lesson.logs);
  acceptArchive(data);
  const switched=training.cardChange(order,at,at,{type:'replace',mode,item:itemFor('哑铃肩举')},'new-card');
  assert.deepEqual(switched.slice(0,at),order.slice(0,at));
  assert.equal(switched.filter(slot=>slot.name==='硬拉').length,1);
  const fresh=switched.filter(slot=>slot.name==='哑铃肩举');
  assert.equal(fresh.length,3);assert.equal(switched[at],fresh[0]);
  assert.ok(fresh.every(slot=>slot.method===2&&slot.cardId==='new-card'&&slot.itemIndex!==order[0].itemIndex));
  if(mode==='循环')assert.equal(switched[at+1].name,'杠铃深蹲');
  const groups=training.sessionPlanGroups(switched,lesson.logs,mode,true);
  assert.equal(groups[0].firstPending,-1);assert.equal(groups[0].done,1);
  const oldExtra=training.cardChange(switched,at,0,{type:'add'},'old-extra');
  const both=training.cardChange(oldExtra,at,at,{type:'add'},'new-extra');
  assert.deepEqual(both.slice(0,-2),switched);
  assert.deepEqual(Array.from(both.slice(-2),slot=>slot.name),['硬拉','哑铃肩举']);
  assert.equal(new Set(both.map(slot=>slot.slotId)).size,both.length);
  assert.equal(training.sessionPlanGroups(both,lesson.logs,mode,true).length,3);
  assert.deepEqual(structuredClone(lesson.logs),logs);
  lesson.runtimeQueue=both;acceptArchive(data);
  const deferred=training.reorder(both,at,mode,'later');
  assert.deepEqual(deferred.slice(0,at),order.slice(0,at));
  assert.ok(deferred.slice(-4).every(slot=>slot.name==='哑铃肩举'));
  record(lesson,'third');
  assert.equal(lesson.logs[at].id,'third');
  assert.deepEqual(structuredClone(lesson.logs.slice(0,at)),logs);
  lesson.runtimeQueue=training.removeMovement(both,at+1,at+1);
  acceptArchive(data);
  assert.equal(archive.clearEmptyDay(data,today),false);
});
test('30 工作组上限、热身轮次分开、删减只影响待练组',()=>{
 const lesson=session();lesson.plan.items=[{...itemFor('硬拉',29),warmupSets:5}];
 const full=training.cardChange(queueFor(lesson),0,0,{type:'add'},'thirty');
 assert.equal(full.at(-1).round,30);
 assert.equal(training.cardChange(full,0,0,{type:'add'},'reject'),full);
 assert.equal(training.cardChange(full,full.length,0,{type:'less'}),full);
 assert.equal(training.cardChange(full,0,0,{type:'less'}).length,34);
});
test('休息与无计划直接开练，最后一张卡删除、5 秒撤销和重载均无空计划',()=>{
  const app=page('cardItem','directTraining','newLesson','commitState','updateTodayQueue','showCardUndo','removePendingMovement');
  Object.assign(app,{state:fixture(),lesson:session(),render(){},revealActiveCard(){},storeState(next){acceptArchive(next)},checkDay:()=>true,
   openActionPicker:(scope,selected,choose)=>choose('辅助引体向上'),voice:{stop(){}},tweak:{close(){}},
   queue:()=>queueFor(app.lesson),setTimeout:(callback,delay)=>{app.expire=callback;assert.equal(delay,5000)}});
  for(const rest of [false,true]){
   app.state=fixture();if(rest)app.state.restDays={[today]:true};
   app.directTraining();
   assert.equal(app.state.restDays?.[today],undefined);
   assert.equal(app.lesson.plan.items.length,1);assert.equal(app.lesson.plan.items[0].name,'辅助引体向上');
   assert.equal(app.queue()[0].warmup,false);
   app.removePendingMovement(0,false);
   assert.equal(Object.hasOwn(app.state.sessions,today),false);assert.equal(Object.hasOwn(app.state.plans,today),false);
   assert.equal(app.state.restDays[today],true);
   const toast=app.$('gym').children.at(-1);
   if(rest){app.expire();assert.ok(toast.removed)}
   else{toast.children.at(-1).onclick();assert.equal(app.state.sessions[today].plan.items.length,1)}
  }
});

test('删除最后空卡清除跳过日志，撤销时原组 ID 和跳过状态可从本地存档恢复',()=>{
 const data=fixture();
 archive.directCard(data,today,itemFor('硬拉'));
 record(data.sessions[today],'skipped',true);
 const original=structuredClone(data);
 assert.ok(archive.clearEmptyDay(data,today));
 assert.equal(data.sessions[today],undefined);
 assert.equal(data.plans[today],undefined);
 acceptArchive(data);
 const restored=acceptArchive(original);
 assert.equal(restored.sessions[today].logs[0].id,'skipped');
 assert.equal(restored.sessions[today].logs[0].skip,true);
});

function dials(){
 const app=page('queue','equipmentControls','select','saveGym','openStretch','closeStretch','barControls','wheel','currentBasis','switchLoadBasis','updateWheelValues','cardItem','recordKind','changeCard','updateTodayQueue','currentDraft','commitState',
  'actualContext','contextKey','feedbackKey','showFeedback','showQuickLoads','showStepSetting','readNumber','measured','readable','saveDraft','changeLesson',
  'openWheel','closeWheel','showWheelUnits','finishSet','remainingRest','beginRest','endRest','elapsed',
  'undoQueueChange','executionReferences','render','showOverview','cardRail','weightLabel','showLoad','loggedSetLoad','loggedSetValue','loggedSetQuantity','loggedSetTag');
 const element=app.$;
 setupDials(element);
 const lesson=session();
 const state=app.state;
 archive.migrateBars(state);
 state.sessions[today]=lesson;
 state.currentGymId='gym-default';
 for(const id of ['exactQuantity','exactLoad','stepSize'])Object.assign(element(id),{min:0,validity:{valid:true}});
 Object.assign(element('stepSize'),{min:.01,max:100});
 let serial=0;
 Object.assign(app,{lesson,modes:['短组','增肌','耐力'],cues:[],loadIn:training.loadIn,
  Option:class extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value}},
  showGymBar(){},showLock(){},missingMovement:()=>false,massPicker:()=>null,
  tick(){},active:()=>app.queue()[app.lesson.logs.length],
  crypto:{randomUUID:()=>`change-${++serial}`},
  tweak:{open:false},voice:{stop(){},unlock(){}},checkDay:()=>true,storeState(){},revealActiveCard(){},
  alert:message=>{app.warning=message},
  matchMedia:()=>({matches:true}),innerWidth:375});
 app.kg=app.wheel('kg',.5,500);app.rep=app.wheel('reps',1,150);
 return app;
}

test('WebView 记完本组先记录再防连点，400 毫秒后可重试',context=>{
 const app=dials(),button=app.$('recordSet');
 const inline=html.match(/<button\b[^>]*\bid="recordSet"[^>]*\bonclick="([^"]+)"/)?.[1];
 assert.equal(inline,'finishSet(false)');
 const handlers=[()=>runInNewContext(inline,app)];
 button.addEventListener=(type,handler,options)=>{
  assert.equal(type,'click');
  assert.ok(options!==true&&!options?.capture,'记组按钮不能在捕获阶段禁用');
  handlers.push(handler);
 };
 const binding=html.match(/\$\(['"]recordSet['"]\)\.addEventListener\(['"]click['"][\s\S]*?\n\}[^\n]*\);/g);
 assert.equal(binding?.length,1);
 runInNewContext(binding[0],app);
 context.mock.timers.enable({apis:['setTimeout']});
 app.setTimeout=setTimeout;
 function click(){
  for(const handler of handlers){
   if(button.disabled)return;
   handler({currentTarget:button});
  }
 }
 app.lesson.plan.items=[itemFor('杠铃深蹲',3)];
 app.render();app.rep.set(8);click();
 assert.equal(app.lesson.logs.length,1);
 assert.ok(app.remainingRest()>0);
 app.endRest();app.rep.set(9);
 context.mock.timers.tick(399);click();
 assert.equal(app.lesson.logs.length,1);
 context.mock.timers.tick(1);click();
 assert.equal(app.lesson.logs.length,2);
 assert.equal(app.lesson.logs[1].reps,9);
 app.endRest();app.rep.set(0);
 context.mock.timers.tick(400);click();
 assert.match(app.$('msg').textContent,/先选择实际完成/);
 assert.equal(app.lesson.logs.length,2);
 app.rep.set(10);context.mock.timers.tick(400);click();
 assert.equal(app.lesson.logs[2].reps,10);
});

test('活跃卡与同条件末组自动承接，动态刻度和休息中拨动不抹零，单击才打开精确输入',()=>{
 const app=dials(),dial=app.$('loadPick');
 const item=itemFor('杠铃深蹲'),row={...item,unit:'每侧挂片',barKg:20,kg:77.25,reps:9,gymId:app.state.currentGymId,skip:false};
 app.lesson.plan.items=[item];
 app.state.sessions[previous]=session({...row,kg:70,reps:12},row,{...row,gymId:'other',kg:44},{...row,method:2,reps:1});
 app.lesson.rest={until:99999999};
 app.render();
 assert.ok(app.$('overviewRows').nodes.includes(app.$('work')));
 assert.deepEqual([app.kg.val(),app.rep.val()],[77.25,9]);
 assert.deepEqual(dial.children.map(cell=>cell.textContent),[76,77.25,78.5]);
 dial.nextElementSibling.onclick();
 const draft=app.lesson.setDrafts[app.active().slotId];
 assert.deepEqual([draft.weight,draft.quantity],[78.5,9]);
 dial.previousElementSibling.onclick();app.kg.restore();assert.equal(app.kg.val(),77.25);
 app.kg.set(350.25);dial.onwheel({deltaY:1,preventDefault(){}});
 assert.equal(app.kg.val(),351.5);assert.equal(app.lesson.rest.until,99999999);
 for(const value of [0,1.25,77.25,300.25,499.99,500]){
  app.kg.set(value);app.kg.restore();assert.equal(dial.children[1].textContent,value);
 }
 dial.onclick({detail:1});assert.equal(app.wheelField,'kg');assert.ok(app.$('wheelDialog').open);
 assert.match(html,/id="exactLoad"[^>]*step="0.01"/);
 assert.match(html,/\.dial-center\{touch-action:pan-x/);
});
test('辅助铭牌与进阶方向，连续向下拨过 0 保持纯自重，仅手动转负重',()=>{
 const app=dials(),item=itemFor('辅助引体向上'),dial=app.$('loadPick');
 app.lesson.plan.items=[item];app.render();
 assert.match(app.$('overviewRows').text,/辅助配重 · 数值越大越轻松，越小越强 ↓/);
 app.kg.set(1.25);
 const pointer={isPrimary:true,button:0,pointerId:1,clientY:10};
 dial.onpointerdown(pointer);dial.onpointermove({...pointer,clientY:150});dial.onpointerup(pointer);
 dial.onclick({detail:1});assert.equal(app.wheelField,undefined);assert.ok(!app.$('wheelDialog').open);
 assert.equal(app.kg.val(),0);assert.equal(app.$('zeroAssist').hidden,false);
 dial.previousElementSibling.onclick();assert.equal(app.currentBasis(item),'辅助重量');
 dial.nextElementSibling.onclick();assert.equal(app.kg.val(),.5);
 app.switchLoadBasis('额外负重');assert.equal(app.currentBasis(item),'辅助重量');
 dial.previousElementSibling.onclick();app.switchLoadBasis('额外负重');
 assert.equal(app.currentBasis(item),'额外负重');assert.ok(app.$('assistInfo').hidden);
 app.switchLoadBasis('辅助重量');assert.equal(app.currentBasis(item),'辅助重量');
 const row={...item,kg:5,reps:12};
 assert.match(training.progression(item,[row,row],row).text,/减少辅助量/);
 row.kg=0;assert.equal(training.progression(item,[row,row],row).kind,'hold');
});
test('静力按秒、有氧按分钟显示，自动带出历史时长，限制刻度并隐藏有氧负荷',()=>{
 for(const [name,kind,seconds,value,limit] of [['平板支撑','seconds',59,59,3600],['跑步机走／跑','cardio',900,15,180]]){
  const app=dials(),item=itemFor(name);
  app.lesson.plan.items=[item];
  app.state.sessions[previous]=session({...item,recordKind:kind,kg:0,seconds,gymId:app.state.currentGymId,skip:false});
  app.render();
  assert.equal(app.rep.val(),value);
  assert.equal(app.$('repPick')['aria-valuemax'],limit);
  assert.equal(app.$('loadColumn').hidden,kind==='cardio');
  assert.equal(app.$('repLabel').textContent,kind==='cardio'?'有氧分钟':'保持秒数');
 }
});
test('卡头横滑过滤外馆、排除项和其他部位，忽略安卓边缘与竖滑，点标题进入全库',()=>{
 const app=dials(),gym=app.currentGym(),changes=[];
 gym.movements=['硬拉','杠铃深蹲','杠铃前弓步','哑铃肩举'];gym.excludedMovements=['杠铃前弓步'];
 app.changeCard=(index,change)=>changes.push([index,change.item.name]);
 app.openActionPicker=(scope,name)=>{app.picked=[scope,name]};
 const rail=app.cardRail({item:itemFor('硬拉'),firstPending:3});
 const pointer={isPrimary:true,pointerId:1,clientX:180,clientY:50,button:0,target:rail};
 rail.onpointerdown({...pointer,clientX:12});rail.onpointerup(pointer);
 rail.onpointerdown(pointer);rail.onpointerup({...pointer,clientX:130,clientY:220});
 assert.deepEqual(changes,[]);
 rail.onpointerdown(pointer);rail.onpointerup({...pointer,clientX:100});
 rail.children[0].onclick();rail.children[2].onclick();
 assert.deepEqual(changes,Array(3).fill([3,'杠铃深蹲']));
 rail.children[1].onclick();assert.deepEqual([...app.picked],['all','硬拉']);
});
test('实做后从卡头切换，卡面保留实绩、刷新休息目标、双卡按钮追加与草稿隔离',()=>{
 const app=dials(),previous=record(app.lesson,'logged');
 const old=app.queue()[1];
 app.lesson.setDrafts={[old.slotId]:{...old,weight:77.25,quantity:9,massUnit:'kg',gymId:app.state.currentGymId}};
 app.lesson.rest={started:1000,until:91000,sec:90,extra:0,nextName:old.name};
 app.currentGym().movements=['杠铃深蹲','硬拉'];
 const cards=()=>app.$('overviewRows').children.filter(row=>row.tag==='article');
 const click=(index,title)=>cards()[index].nodes.find(element=>element.tag==='button'&&element.textContent===title).onclick();
 app.render();assert.equal(app.kg.val(),77.25);
 click(0,'▶');
 assert.equal(cards().length,2);assert.match(cards()[0].text,/已完成.*1\/1.*77.25 kg/);
 assert.ok(cards()[1].nodes.includes(app.$('work')));
 assert.equal(app.lesson.rest.nextName,'硬拉');assert.equal(app.lesson.rest.started,1000);
 assert.equal(app.lesson.setDrafts[old.slotId],undefined);assert.equal(app.kg.val(),0);
 click(1,'40秒耐力');click(1,'−');click(0,'＋ 加一组');click(1,'＋ 加一组');
 assert.equal(cards().length,2);
 assert.deepEqual(Array.from(app.queue(),slot=>[slot.name,slot.method]),[['杠铃深蹲',1],['硬拉',2],['杠铃深蹲',1],['硬拉',2]]);
 assert.equal(app.lesson.logs.length,1);assert.equal(app.lesson.logs[0],previous);
});

function currentCard(app){
 return app.$('overviewRows').children.find(row=>row.nodes.includes(app.$('work')));
}
function clickMethod(app,title){
 currentCard(app).nodes.find(node=>node.tag==='button'&&node.textContent===title).onclick();
}
function swipeCard(app,direction){
 const rail=currentCard(app).nodes.find(node=>node.className==='card-rail');
 const pointer={target:rail,isPrimary:true,pointerId:1,button:0,clientX:180,clientY:50};
 rail.onpointerdown(pointer);rail.onpointerup({...pointer,clientX:180+direction*80});
}
test('切方法与动作即时刷新次数参考和上限，精确输入可放宽至 150，重绘保留草稿',()=>{
 const app=dials(),dial=app.$('repPick'),input=app.$('exactQuantity');
 app.currentGym().movements=['杠铃深蹲','硬拉'];
 app.render();
 function check(low,high){
  assert.equal(app.$('repLabel').textContent,`次数 · ${low}–${high} 次`);
  assert.equal(dial['aria-label'],app.$('repLabel').textContent);
  assert.equal(dial['aria-valuemax'],high);
  app.rep.set(high);dial.nextElementSibling.onclick();assert.equal(app.rep.val(),high);
  assert.equal(dial.children[2].textContent,'');
 }
 check(8,12);
 clickMethod(app,'短组');check(4,6);
 swipeCard(app,-1);assert.equal(app.active().name,'硬拉');check(2,4);
 dial.onclick({detail:1});assert.ok(app.$('wheelDialog').open);assert.equal(input.max,150);
 input.value='151';app.closeWheel(true);
 assert.ok(app.$('wheelDialog').open);assert.match(app.warning,/150/);assert.equal(app.rep.val(),4);
 input.value='15';app.closeWheel(true);
 assert.equal(dial['aria-valuemax'],150);assert.equal(app.rep.val(),15);
 app.render();assert.equal(dial['aria-valuemax'],150);assert.equal(app.rep.val(),15);
 dial.onclick({detail:1});input.value='150';app.closeWheel(true);
 dial.nextElementSibling.onclick();assert.equal(app.rep.val(),150);
 clickMethod(app,'40秒耐力');check(1,40);
 clickMethod(app,'增肌');check(8,12);
 clickMethod(app,'短组');check(2,4);
});

test('热身不受短组限制，历史推荐及末组超限均放宽，快捷按钮回填重量和次数',()=>{
 const app=dials(),item=itemFor('硬拉',2,0),dial=app.$('repPick'),quick=app.$('quickLoads');
 app.lesson.plan.items=[{...item,warmupSets:1}];
 const row={...item,unit:'每侧挂片',barKg:20,gymId:app.state.currentGymId,kg:77.25,reps:9,skip:false};
 app.state.sessions[previous]=session(row,{...row,kg:82.5,reps:1});
 app.render();assert.equal(dial['aria-valuemax'],150);assert.equal(quick.hidden,false);
 assert.match(quick.text,/填推荐热身.*填上次重量/);
 app.rep.set(20);app.finishSet(false);
 assert.equal(app.lesson.logs[0].reps,20);
 assert.equal(dial['aria-valuemax'],150);assert.equal(quick.hidden,false);
 assert.match(quick.text,/推荐重量.*77.25 kg.*9 次.*上次实做.*82.5 kg.*1 次/);
 quick.children[0].onclick();assert.deepEqual([app.kg.val(),app.rep.val()],[77.25,9]);
 app.render();assert.deepEqual([app.kg.val(),app.rep.val()],[77.25,9]);
 quick.children[1].onclick();assert.deepEqual([app.kg.val(),app.rep.val()],[82.5,1]);
});

test('上次实做超限只放宽同方法，换方法后清空参考和最近反馈',()=>{
 const app=dials(),item=itemFor('硬拉',2,0),dial=app.$('repPick'),quick=app.$('quickLoads');
 app.lesson.plan.items=[item];
 app.state.sessions[previous]=session({...item,unit:'每侧挂片',barKg:20,gymId:app.state.currentGymId,kg:77.25,reps:9,skip:false});
 app.render();assert.equal(dial['aria-valuemax'],150);assert.equal(app.rep.val(),9);
 clickMethod(app,'增肌');
 assert.equal(dial['aria-valuemax'],12);assert.equal(app.rep.val(),0);
 assert.ok(quick.children.every(button=>button.disabled));assert.equal(app.$('progressAdvice').textContent,'');
});

test('增肌连续达标在休息中进阶，杠铃加档、辅助减档至多降到零，下一组重绘保留',()=>{
 for(const [name,weight,expected] of [['杠铃深蹲',77.25,78.75],['辅助引体向上',10,8.75],['辅助引体向上',.5,0]]){
  const app=dials(),box=app.$('setFeedback'),recent=app.$('progressAdvice');
  app.lesson.plan.items=[itemFor(name,3)];app.render();
  app.$('stepSize').value='1.25';app.$('saveStep').onclick();
  app.kg.set(weight);app.rep.set(12);app.finishSet(false);
  assert.equal(box.hidden,false);assert.match(box.text,/再观察/);assert.doesNotMatch(box.text,/选择下一档重量/);
  app.endRest();app.finishSet(false);
  assert.equal(box.hidden,false);assert.match(box.text,/可以尝试进阶/);
  assert.match(box.text,expected>weight?/增加阻力/:/减少辅助量/);
  assert.match(recent.textContent,/最近实做反馈.*12 次/);
  const until=app.lesson.rest.until;
  box.children.find(node=>node.textContent==='选择下一档重量').onclick();
  assert.equal(app.$('loadPick').children[1].textContent,expected);
  assert.equal(app.rep.val(),12);assert.ok(box.hidden);assert.equal(app.lesson.rest.until,until);
  assert.match(recent.textContent,/连续可比组达标/);
  app.render();assert.equal(app.kg.val(),expected);assert.ok(box.hidden);
  assert.equal(app.lesson.logs.at(-1).kg,weight);
  if(!expected){assert.equal(app.currentBasis(app.active()),'辅助重量');assert.equal(app.$('zeroAssist').hidden,false)}
 }
});

test('短组进阶随横滑和方法切换隔离，返回同动作同方法后可用默认档距',()=>{
 const app=dials(),box=app.$('setFeedback'),recent=app.$('progressAdvice'),quick=app.$('quickLoads');
 app.currentGym().movements=['杠铃深蹲','硬拉'];
 app.currentGym().excludedMovements=catalog.map(move=>move.name).filter(name=>!app.currentGym().movements.includes(name));
 app.lesson.plan.items=[itemFor('杠铃深蹲',2,0)];
 app.render();app.kg.set(80);app.rep.set(6);app.finishSet(false);
 assert.match(box.text,/杠铃深蹲 · 可以尝试进阶/);
 const stale=box.children.find(node=>node.textContent==='选择下一档重量');
 const staleQuick=quick.children[1];
 function checkEmpty(){
  assert.ok(box.hidden);assert.equal(box.text,'');assert.equal(recent.textContent,'');
  assert.ok(quick.children.every(button=>button.disabled));assert.deepEqual([app.kg.val(),app.rep.val()],[0,0]);
 }
 swipeCard(app,-1);assert.equal(app.active().name,'硬拉');stale.onclick();staleQuick.onclick();checkEmpty();
 swipeCard(app,1);assert.equal(app.active().name,'杠铃深蹲');assert.equal(box.hidden,false);
 clickMethod(app,'增肌');checkEmpty();
 clickMethod(app,'短组');assert.equal(box.hidden,false);assert.match(quick.text,/80 kg.*6 次/);
 box.children.find(node=>node.textContent==='选择下一档重量').onclick();
 assert.deepEqual([app.kg.val(),app.rep.val()],[81.25,6]);
});

test('40 秒耐力按两组计时和节奏达标，切换辅助与负重时重新匹配提醒',()=>{
 const app=dials(),box=app.$('setFeedback');
 app.lesson.plan.items=[itemFor('辅助引体向上',3,2)];
 app.render();app.kg.set(5);app.rep.set(18);app.lesson.seconds=40;app.finishSet(false);
 assert.match(box.text,/继续观察/);
 app.endRest();app.rep.set(19);app.lesson.seconds=39;app.finishSet(false);
 assert.match(box.text,/可以尝试进阶.*减少辅助量/);
 app.kg.set(0);app.switchLoadBasis('额外负重');
 assert.ok(box.hidden);assert.equal(app.$('progressAdvice').textContent,'');
 assert.ok(app.$('quickLoads').children.every(button=>button.disabled));
 app.switchLoadBasis('辅助重量');
 assert.equal(box.hidden,false);assert.deepEqual([app.kg.val(),app.rep.val()],[5,19]);
});

test('进阶、最近反馈与快捷按钮均位于活跃卡滚轮旁，Android 资源清单包含统计模型',()=>{
 const work=html.slice(html.indexOf('id="work"'),html.indexOf('id="recordSet"'));
 assert.match(work,/id="progressAdvice"[^>]*><\/p>\s*<div id="setFeedback"[^>]*><\/div>\s*<div id="barControls"[^>]*><\/div>\s*<div class="small" id="prior"><\/div>\s*<div class="wheelrow">[\s\S]*id="repPick"[\s\S]*id="quickLoads"/);
 assert.doesNotMatch(work,/<details/);
 const gradle=read('android/app/build.gradle');
 assert.ok(gradle.includes("from(rootProject.file('../fitness-stats-model.js'))"));
});

function switchedGym(name,warmupSets=1){
 const app=dials(),item={...itemFor(name),unit:app.asUnit(name),warmupSets};
 app.lesson.plan.items=[item];
 app.currentGym().name='原场馆';
 const bar=training.defaultBar(item);
 const row={...item,id:'foreign',gymId:app.state.currentGymId,kg:30,rawLoad:30,reps:9,skip:false,
  ...(bar?{...bar,totalLoad:training.total(30,bar.barKg)}:{})};
 app.state.sessions[previous]=session(row,{...row,kg:100,skip:true},{...row,kg:100,warmup:true});
 app.render();app.kg.set(87);app.saveDraft();
 app.saveGym(archive.addGym(app.state,{id:'new',name:'新馆',createdAt:today}),()=>{});
 return {app,row};
}

test('BL26 · 新馆自动回填杠铃、小曲杆和哑铃，热身可点填，较早的本馆组优先',()=>{
 for(const [name,warm] of [['硬拉',15],['杠铃弯举',17.5],['哑铃肩举',19]]){
  const {app,row}=switchedGym(name),quick=app.$('quickLoads');
  assert.match(app.$('prior').text,/跨馆参考 · 来自 原场馆/);
  assert.equal(app.kg.val(),warm);
  app.rep.set(16);quick.children[1].onclick();
  assert.equal(app.kg.val(),30);assert.equal(app.rep.val(),16);
  quick.children[0].onclick();assert.equal(app.kg.val(),warm);
  app.finishSet(false);
  assert.equal(app.kg.val(),30);assert.equal(app.rep.val(),9);
  assert.match(app.$('prior').text,/跨馆参考 · 来自 原场馆/);
  app.state.sessions['2030-12-01']=session({...row,id:'local',gymId:'new',kg:10,rawLoad:10,totalLoad:row.barKg?20+row.barKg:undefined});
  app.render();assert.equal(app.kg.val(),10);assert.doesNotMatch(app.$('prior').text,/跨馆/);
 }
});

test('BL26 · 专机、绳索、辅助与史密斯的外馆负荷只读，本馆目标可反推热身和点填',()=>{
 for(const name of ['坐姿器械推胸','绳索面拉','辅助引体向上','史密斯深蹲']){
  const {app}=switchedGym(name),quick=app.$('quickLoads');
  assert.match(app.$('prior').text,/本馆暂无记录 · 外馆曾用/);
  assert.equal(app.kg.val(),0);assert.ok(quick.children.every(button=>button.disabled));
  app.kg.set(30);app.$('targetWarmup').onclick();
  const warm=name==='史密斯深蹲'?17.5:19;
  assert.equal(app.kg.val(),warm);assert.ok(quick.children[1].disabled);
  app.kg.set(0);quick.children[0].onclick();assert.equal(app.kg.val(),warm);
  if(name==='史密斯深蹲')assert.match(app.$('prior').text,/建议每侧 17.5 kg（总重 45 kg）/);
  app.rep.set(10);app.finishSet(false);
  assert.equal(app.kg.val(),0);assert.equal(app.rep.val(),0);
  assert.match(app.$('prior').text,/仅供查看/);
 }
});

test('BL26 · 选杆按馆与动作记忆，步进与空杆联动，换杆保持历史总重，旧计划快照不变',()=>{
 const app=dials(),item={...itemFor('硬拉'),unit:'杠铃总重',kg:80,rawLoad:80};
 app.lesson.plan.items=[item];app.render();
 assert.match(app.$('barTotal').text,/总重 = 80 kg（每侧 30×2 \+ 奥杆 20 kg）/);
 const controls=()=>app.$('barControls').children;
 function choose(label){
  const picker=controls()[0];
  picker.value=picker.children.find(option=>option.textContent===label).value;picker.onchange();
 }
 const steps=controls()[2];steps.value='2.5';steps.onchange();app.$('loadPick').nextElementSibling.onclick();
 assert.equal(app.kg.val(),32.5);assert.match(app.$('barTotal').text,/总重 = 85 kg/);
 choose('女子杆 15 kg');assert.match(app.$('barTotal').text,/总重 = 80 kg/);
 choose('自定义');const input=controls()[1];input.value='12';input.validity={valid:true};input.onchange();
 assert.equal(app.actualRig().barKg,12);
 assert.equal(training.barFor(app.state,item,'other').barKg,20);
 assert.equal(training.barFor(app.state,itemFor('杠铃深蹲')).barKg,20);
 app.kg.set(0);app.rep.set(8);app.finishSet(false);
 const first=app.lesson.logs[0];
 assert.deepEqual([first.unit,first.rawLoad,first.kg,first.totalLoad,first.barKg],['每侧挂片',0,0,12,12]);
 assert.match(app.loggedSetLoad(first),/每侧挂片 0 kg · 总重 12 kg/);
 choose('纯挂片/无杆 0 kg');
 assert.equal(app.kg.val(),6.25);assert.equal(first.totalLoad,12);
 assert.deepEqual(app.lesson.plan.items[0],item);
});

test('BL26 · 早期课表省略口径时沿用原总重，旧快照保留，显式每侧不重复折算',()=>{
 const app=dials();
 app.lesson.plan.items=[{...app.ex('硬拉',1),kg:60,warmupSets:0}];
 app.render();
 assert.equal(app.kg.val(),20);assert.match(app.$('barTotal').text,/总重 = 60 kg/);
 assert.equal(app.lesson.plan.items[0].unit,undefined);
 app.lesson.plan.items[0].unit='每侧挂片';
 app.render();assert.equal(app.kg.val(),60);assert.match(app.$('barTotal').text,/总重 = 140 kg/);
});

test('BL26 · 同一动作换杆后按总重排名和统计负荷量，原始每侧记录不变',()=>{
 const app=page('drawTrend','sessionReference','readable','loggedSetValue','showLoad','canonicalSeriesKey');
 app.Option=class{constructor(text,value){this.text=text;this.value=value}};
 app.document.createElementNS=(_,tag)=>new Element(tag);
 app.metricKey='volume';app.selectedPoint=today;
 const select=app.$('statMetric');
 Object.defineProperty(select,'selectedOptions',{get:()=>select.children.filter(option=>option.value===select.value)});
 const records=[[30,20],[32.5,10]].map(([plate,barKg])=>({d:today,r:{
  name:'硬拉',method:1,reps:8,unit:'每侧挂片',kg:plate,rawLoad:plate,barKg,totalLoad:training.total(plate,barKg)
 }}));
 app.drawTrend(records);
 assert.match(app.$('plotDetail').text,/按总重.*1240 kg·次.*最重组.*每侧挂片 30 kg · 总重 80 kg/);
 assert.deepEqual(records.map(entry=>entry.r.kg),[30,32.5]);
 assert.equal(app.canonicalSeriesKey('["硬拉",1,"杠铃总重",""]'),'["硬拉",1,"每侧挂片",""]');
});

test('BL26 · 实际换卡后结算才出现拉伸，暂停、换边、下一项、跳过和补拉不写入档案',()=>{
 const app=dials(),sounds=[],host=app.$('stretch');
 app.voice.play=name=>sounds.push(name);
 app.lesson.plan.items=[itemFor('硬拉',1)];
 app.render();assert.ok(host.hidden);assert.ok(app.$('stretchEntry').hidden);
 app.changeCard(0,{type:'replace',item:itemFor('坐姿器械推胸',1)});
 app.rep.set(10);app.finishSet(false);
 const snapshot=JSON.stringify(app.state);
 assert.equal(app.$('done').hidden,false);assert.equal(host.hidden,false);
 assert.match(host.text,/胸大肌/);assert.doesNotMatch(host.text,/臀大肌|腘绳肌/);
 const click=title=>host.nodes.find(node=>node.tag==='button'&&node.textContent===title).onclick();
 click('回家舒展 · 约 6 分钟');click('馆内速拉 · 约 3 分钟');
 click('开始');click('暂停');host.advance(Date.now()+61000);
 assert.match(host.text,/左侧/);click('继续');host.advance(Date.now()+31000);
 assert.match(host.text,/换边 · 右侧/);click('下一项');click('跳过拉伸');
 assert.ok(host.hidden);assert.equal(host.advance,null);assert.ok(!app.$('stretchEntry').hidden);
 app.openStretch();assert.match(host.text,/静态拉伸用于放松/);assert.ok(sounds.includes('start'));
 assert.equal(JSON.stringify(app.state),snapshot);
});
