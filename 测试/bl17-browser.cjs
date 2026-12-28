const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'.cache','offline-checks');
fs.mkdirSync(output,{recursive:true});
const date='2030-12-31',tomorrow='2031-01-01',yesterday='2030-12-30';
const squat='杠铃深蹲',pull='反握高位下拉',smith='史密斯深蹲';
const errors=[],overflow=[],passed=[],matrix=[],screens=[];
let clicks=0,checks=0;
function seed(name=squat,sets=3){
 const item={name,method:1,unit:name===squat?'杠铃总重':'器械配重',sets,warmupSets:0,target:8,kg:null};
 const plan={name:'合成训练',mode:'传统组',gymId:'gym-default',items:[item]};
 return {initialized:true,actions:[],sessions:{},weights:[],templates:[],plans:{[date]:plan},voiceMode:'mute'};
}
function initialize(data){
 if(!localStorage.getItem('training.phone.preview.v1'))localStorage.setItem('training.phone.preview.v1',JSON.stringify(data));
}
async function exercise(browser,id,fixture,job){
 if(process.argv.length>2&&!process.argv.slice(2).includes(id))return;
 const context=await browser.newContext({viewport:{width:375,height:812},timezoneId:'Asia/Shanghai',locale:'zh-CN',isMobile:true,hasTouch:true});
 const page=await context.newPage();
 page.setDefaultTimeout(4500);
 const origin='http://127.0.0.1:17238/';
 const locator=selector=>typeof selector==='string'?page.locator(selector):selector;
 const button=(name,host='body')=>locator(host).getByRole('button',{name,exact:typeof name==='string'});
 const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)));
 const session=async()=>(await data()).sessions[date];
 const field=selector=>locator(selector).inputValue();
 const fill=(selector,value)=>locator(selector).fill(String(value));
 const dialogs=[];
 const reply=accept=>dialogs.push(accept);
 const messages=[];
 page.on('dialog',async dialog=>{
  messages.push(dialog.message());
  if(dialog.type()==='alert')return dialog.accept();
  if(!dialogs.length)errors.push([id,'unhandled',dialog.message()]);
  await (dialogs.shift()?dialog.accept():dialog.dismiss());
 });
 page.on('pageerror',error=>errors.push([id,error.stack]));
 page.on('console',message=>{if(message.type()==='error')errors.push([id,message.text()])});
 async function layout(label){
  const issues=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open]')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.id,el.clientWidth,el.scrollWidth]));
  checks++;if(issues.length)overflow.push([id,label,issues]);
 }
 async function click(selector){
  await locator(selector).click();clicks++;await layout(String(selector));
 }
 const press=(name,host)=>click(button(name,host));
 const tab=name=>click(`[data-page="${name}"]`);
 const shot=async label=>{
  const filename=`${id}-${label}.png`;
  await layout(filename);await page.screenshot({path:path.join(output,filename),animations:'disabled'});
  screens.push(filename);
 };
 async function reps(value=5){
  await click('#repPick');await fill('#exactQuantity',value);await click('#wheelDialog .primary');
 }
 async function weight(value){
  await click('#loadPick');await fill('#exactLoad',value);await click('#wheelDialog .primary');
 }
 async function record(){
  await reps();await click('[onclick="finishSet(false)"]');
 }
 const openGym=()=>press('换健身房');
 const create=async name=>{await openGym();await fill(page.getByLabel('新健身房名称'),name);await press('新建并切换')};
 const note=async text=>{await press('记想法');await fill('#trainingNoteDialog textarea',text)};
 const forceQuota=full=>page.evaluate(full=>{
  if(!full){localStorage.removeItem('filler');return}
  let low=0,high=6*1024*1024;
  while(high-low>1){
   const size=Math.floor((low+high)/2);
   try{localStorage.setItem('filler','Q'.repeat(size));low=size}catch{high=size}
  }
 },full);
 try{
  await context.route('**/*',route=>{
   const url=route.request().url(),filename=decodeURIComponent(url.slice(origin.length));
   if(!url.startsWith(origin)||!(/^(?:手机端训练\.html|fitness-[\w-]+\.js)$/.test(filename)))return route.abort();
   return route.fulfill({path:path.join(root,filename)});
  });
  await page.addInitScript(initialize,fixture);
  await page.clock.setFixedTime(new Date(`${date}T23:59:30+08:00`));
  await page.goto(origin+encodeURIComponent('手机端训练.html'));
  assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight]),[375,812]);
  await job({page,click,tab,press,button,data,session,field,fill,reply,messages,shot,reps,weight,record,openGym,create,note,forceQuota});
  assert.equal(dialogs.length,0);
  assert.deepEqual(errors.filter(row=>row[0]===id),[]);
  assert.deepEqual(overflow.filter(row=>row[0]===id),[]);
  console.log('PASS',id);passed.push(id);
 }catch(error){
  console.error(id,error,errors.slice(-2),overflow.slice(-2));
  await page.screenshot({path:path.join(output,`failed-${id}.png`)}).catch(()=>{});
  process.exitCode=1;
 }finally{await context.close()}
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.FITNESS_BROWSER_PATH,channel:process.env.FITNESS_BROWSER_PATH?undefined:'chrome',headless:true});
 const run=(id,job,data=seed())=>exercise(browser,id,data,job);
 try{
  await run('T01',async({page,click,press,record,shot,field,tab,data,note})=>{
   await record();
   await page.clock.setFixedTime(new Date(`${tomorrow}T00:01:00+08:00`));
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   await page.waitForSelector('#switchToday');await shot('cross-year-rest');
   assert.equal(await page.locator('dialog[open]').count(),0);
   await press('结束休息');await record();
   const continued=(await data()).sessions[date].logs;
   assert.equal(continued.length,2);
   assert.equal(continued[1].recordedAt,new Date(`${tomorrow}T00:01:00+08:00`).toISOString());
   await press('续练昨日 · 切到今日');
   assert.equal(await field('#weighDate'),tomorrow);assert.equal(await field('#logMonth'),'2031-01');
   await tab('calendar');assert.match(await page.locator('#calDetail').innerText(),/2031-01-01/);
   await tab('gym');await click('#addCard');await click(page.locator(`#actionPickerDialog [data-movement="${squat}"]`).first());
   await note('次晨合成');await press('保存想法');await record();
   const saved=await data();assert.equal(saved.trainingNotes[0].day,tomorrow);assert.equal(saved.sessions[tomorrow].logs.length,1);
   await tab('logs');await click('#historyRows summary');await shot('new-year');
   await page.reload();await tab('stats');assert.match(await page.locator('#weekRange').innerText(),/2031|01-0/);
   await tab('gym');await press('结束休息');
   if(await page.locator('#delay').isHidden())await click('#timerPhase');
   await click('#timer');await page.clock.setFixedTime(new Date('2031-02-01T12:00:00+08:00'));
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.waitForSelector('#switchToday');await page.evaluate(()=>handleBack());
   assert.equal(await page.locator('dialog[open]').count(),0);
   assert.ok(await page.locator('#switchToday').isVisible());
   await click('#switchToday');assert.equal(await field('#weighDate'),'2031-02-01');
   assert.equal((await data()).sessions[tomorrow].start,null);
   await page.clock.setFixedTime(new Date('2031-03-01T12:00:00+08:00'));
   await page.waitForFunction(()=>day==='2031-03-01');assert.equal(await field('#logMonth'),'2031-03');
  });
  await run('T02',async({page,click,press,shot,reps,session,forceQuota,data,fill})=>{
   await reps();await page.waitForTimeout(250);const before=await data();
   await forceQuota(true);await click('[onclick="finishSet(false)"]');
   await shot('full');assert.deepEqual(await data(),before);
   assert.deepEqual(await page.evaluate(()=>[lesson.logs.length,!!lesson.rest,rep.val(),currentGym().movements.length]),[0,false,5,0]);
   await forceQuota(false);await press('重试');await page.reload();
   const saved=await session();assert.equal(saved.logs.length,1);assert.ok(saved.rest);
   await click('.today-sets summary');await click('[data-set-id]');
   const memo='存储满时保留表单内容'.repeat(150);
   await fill('#todaySetCorrection textarea',memo);
   await forceQuota(true);await press('保存更正');
   assert.ok(await page.locator('#retrySave').isVisible());
   assert.deepEqual(await session(),saved);await forceQuota(false);await press('重试');
   assert.equal((await session()).logs[0].note,memo);
   await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
     if(key===KEY){Storage.prototype.setItem=original;throw new DOMException('blocked','QuotaExceededError')}
     return original.call(this,key,value);
    };
   });
   await click('#undo');assert.equal((await session()).logs.length,1);await press('重试');
   assert.equal((await session()).logs.length,0);
  });
  await run('T03',async({page,click,tab,press,shot,session,reply,record})=>{
   for(const delay of ['5','10','15']){
    if(await page.locator('#delay').isHidden())await click('#timerPhase');
    await page.selectOption('#delay',delay);await click('#timer');await press('取消倒数');
    await page.reload();assert.equal((await session()).start,null);
    await tab('calendar');assert.equal(await page.locator('#calDetail').getByText('编辑本课').count(),1);
    await tab('gym');
   }
   await tab('calendar');await shot('editable');reply(true);await press('设为休息日');
   await tab('gym');await press('安排训练');await press('保存排课');await record();
   assert.ok(await page.locator('#editBtn').isDisabled());
  });
  await run('T04',async({page,tab,click,press,fill,reply,shot,record,note,data,session})=>{
   await note('独立保留');await press('保存想法');await record();
   await tab('logs');await click('#historyRows summary');await click('button.log-set-line');
   const old=(await session()).logs[0].id;
   await fill('#todaySetCorrection input:first-of-type >> nth=0',77.25);
   await fill(page.getByLabel('次数',{exact:true}),7);await fill('#todaySetCorrection textarea','动作幅度已核对');
   await shot('correction');await press('保存更正');
   const corrected=(await session()).logs[0];assert.equal(corrected.kg,77.25);assert.equal(corrected.reps,7);assert.equal(corrected.id,old);
   await press(/撤回整场训练/);await fill('.decision input',yesterday);reply(true);await press('移动到该日');
   assert.equal((await data()).sessions[yesterday].logs[0].id,old);
   await press(/撤回整场训练/);await shot('withdraw');await press('确认撤回整场');
   const removed=await data();assert.equal(removed.trainingNotes[0].day,date);assert.equal(removed.sessions[yesterday],undefined);
   await press(/恢复 2030-12-30/);const restored=(await data()).sessions[yesterday].logs[0];
   assert.equal(restored.id,old);assert.equal(restored.note,'动作幅度已核对');
   await shot('restore');
  });
  await run('T05',async({page,note,press,shot,data,tab})=>{
   await note('私有未确认草稿');await press('查看全部便签');await shot('draft');
   await press('继续编辑');await press('查看全部便签');await press('保留草稿');
   await page.waitForTimeout(300);
   assert.ok(await page.evaluate(()=>!JSON.stringify(state.trainingNotes||[]).includes('私有未确认草稿')));
   await page.reload();await press('记想法');assert.equal(await page.locator('#trainingNoteDialog textarea').inputValue(),'私有未确认草稿');
   await press('查看全部便签');await press('保存后查看');assert.equal((await data()).trainingNotes.length,1);
   await tab('gym');await note('放弃');await page.evaluate(()=>handleBack());await press('继续编辑');
   await press('查看全部便签');await press('放弃');
   assert.equal((await data()).trainingNotes.length,1);assert.deepEqual((await data()).noteDrafts,{});
  });
  await run('T06',async({page,press,fill,click,record,shot,create,openGym,session,weight})=>{
   async function rig(){await press('自定义机台');await fill('[aria-label="机台名称"]','一号机');await press('使用')}
   await rig();await click('#loadPick');await click('#wheelLb');await fill('#exactLoad',30);await click('#wheelDialog .primary');
   await record();await press('结束休息');await create('乙馆');
   assert.equal(await page.locator('#loadValue').innerText(),'0');
   assert.match(await page.locator('#prior').innerText(),/本馆暂无记录 · 外馆曾用.*仅供查看/);
   await rig();await weight(77.25);await record();await press('结束休息');
   const rows=(await session()).logs;assert.notEqual(rows[0].rigId,rows[1].rigId);assert.notEqual(rows[0].gymId,rows[1].gymId);
   for(const [gym,value,unit] of [['当前健身房','30','lb'],['乙馆','77.25','kg']]){
    await openGym();await press(gym,'#gymDialog');await page.reload();
    assert.equal(await page.locator('#loadValue').innerText(),value);assert.match(await page.locator('#loadLabel').innerText(),new RegExp(unit));
    await page.locator('#prior').evaluate(element=>element.scrollIntoView({block:'center'}));await shot(unit);
   }
  },seed(pull));
  await run('T07',async({page,openGym,press,create,click,fill,reply,data,shot})=>{
   const manage=()=>click('#gymDialog details:last-child summary');
   await create('乙馆');await openGym();await fill(page.getByLabel('新健身房名称'),' 乙 馆 ');await press('新建并切换');
   assert.equal((await data()).gyms.length,2);
   await fill(page.getByLabel('当前健身房名称'),'当前 健身房');reply(false);await press('保存名称');await manage();
   reply(true);await press('归档当前馆');await openGym();await manage();await press('恢复 乙馆');
   await manage();await page.getByText('删除当前馆',{exact:true}).scrollIntoViewIfNeeded();
   await shot('merge');reply(true);await press('合并当前馆');assert.equal((await data()).gyms.length,1);
   await openGym();await manage();assert.match(await page.locator('#gymDialog').innerText(),/最后一个可用馆/);
   await press('关闭');await create('丙馆');await openGym();await manage();reply(true);await press('删除当前馆');
   assert.equal((await data()).gyms[0].name,'乙馆');
  });
  const equipment=seed();equipment.plans[tomorrow]=structuredClone(equipment.plans[date]);
  await run('T08',async({page,openGym,press,click,shot,data,tab})=>{
   const check=name=>click(page.getByRole('checkbox',{name,exact:true}));
   await openGym();await click('.gym-section summary');await check(squat);await check(pull);await check(squat);
   assert.match(await page.locator('.decision').innerText(),/2031-01-01/);await shot('affected');
   await press('取消移除');await check(squat);await press('保留排课并标红');await press('关闭');
   await tab('calendar');assert.match(await page.locator('#calDetail').innerText(),/本馆缺少/);
   await tab('gym');await openGym();await click('.gym-section summary');await check(squat);await check(squat);await press('替换动作');
   assert.equal((await data()).plans[tomorrow].items[0].name,pull);
   await check(pull);await press('保留排课并标红');await press('关闭');await click('#editBtn');
   await press('按所选健身房智能排课');assert.match(await page.locator('#mobileEdit').innerText(),/没有合适推荐/);await shot('empty');
  },equipment);
  await run('T09',async({page,press,tab,click,note,record,reply,data,shot})=>{
   await note('杠铃深蹲正文');await press('保存想法');await note('通用');await page.selectOption('#trainingNoteDialog select','');await press('保存想法');
   await record();await tab('logs');await press('历史动作批量更正');
   assert.match(await page.locator('#movementCorrection').innerText(),/关联便签 1 条/);
   await click(page.getByRole('checkbox',{name:/迁移/}));await shot('preview');reply(true);await press('确认更正…');
   const notes=(await data()).trainingNotes;assert.equal(notes[0].movement,smith);assert.equal(notes[0].text,'杠铃深蹲正文');assert.equal(notes[1].movement,'');
   await page.selectOption('#notesMovement',{label:smith});assert.match(await page.locator('#noteRows').innerText(),/杠铃深蹲正文/);
   assert.ok(await page.evaluate(()=>validateArchive(JSON.stringify({format:'fitness-mobile',version:1,data:state})).trainingNotes[0].originalMovement));
  });
  await run('T10',async({page,click,tab,press,fill,reply,shot,record})=>{
   async function compare(){
    const title=await page.locator('#course').innerText(),names=await page.locator('.ovrow').evaluateAll(rows=>rows.map(row=>row.dataset.movement));
    const counts=await page.locator('#progress').innerText();
    await tab('calendar');assert.equal(await page.locator('#calDetail h2').innerText(),title);
    assert.deepEqual(await page.locator('#calDetail [data-movement]').evaluateAll(rows=>rows.map(row=>row.dataset.movement)),names);
    assert.ok((await page.locator('#calDetail').innerText()).includes(counts.match(/工作 \d+ · 热身 \d+/)[0]));
    await tab('gym');
   }
   async function choose(name){
    await press(await page.locator('#work').isVisible()?'调整剩余训练':'加练一个动作');
    await page.selectOption('#tweak .gym-scope select','all');
    await fill('#tweak input[type=search]',name);await click(`#tweak [data-movement="${name}"]`);
   }
   await choose(pull);await press('仅替换当前组');await compare();
   await choose(smith);await press(/追加该动作（/);await compare();await shot('live-code');
   for(let index=0;index<2;index++){await click(page.locator('.card-meta button').first());await compare()}
   await click('.card-meta button');assert.ok(await page.locator('#restPanel').isVisible());
   assert.ok(await page.evaluate(()=>!state.sessions[day]&&!state.plans[day]));
   await click('#addCard');await click(page.locator(`#actionPickerDialog [data-movement="${squat}"]`).first());
   await compare();await record();await press('结束余组');await compare();
  });
  await run('T11',async({page,tab,press,fill,reply,data,shot})=>{
   await tab('calendar');await press('另存为模板');await press('另存为模板');await shot('duplicate');await press('覆盖已有模板');
   assert.equal((await data()).templates.length,1);await press('管理模板');await fill('.decision input','合成模板');await press('重命名');
   assert.match(await page.locator('#calDetail select').innerText(),/合成模板/);
   await press('管理模板');reply(true);await press('删除模板');assert.equal((await data()).templates.length,0);assert.deepEqual((await data()).plans,seed().plans);
  });
  const weights=seed();weights.weights=[{d:date,kg:77},{d:yesterday,kg:76.5}];
  await run('T12',async({page,tab,click,press,fill,reply,data,shot})=>{
   await tab('body');await click('#weights .log:first-child');await fill('#editWeighDate',yesterday);await fill('#editWeighValue',77.25);
   reply(false);await press('保存更正');assert.equal((await data()).weights.length,2);await shot('change-date');
   reply(true);await press('保存更正');assert.deepEqual((await data()).weights,[{d:yesterday,kg:77.25}]);
   await click('#weights .log');await press('删除体重');assert.match(await page.locator('#weights').innerText(),/暂无体重/);
   await page.reload();await tab('body');await press(/撤销删除/);assert.equal((await data()).weights[0].kg,77.25);
  },weights);
  await run('T13',async({page,click,press,tab,fill,shot,data,messages,record,weight,reply})=>{
   async function boundary(selector,save,read,low,high){
    for(const raw of ['77','76.5','77.25','1.25',String(low),String(high),'0','-1',String(high+1),'77.251','','abc','７７．２５']){
     if(selector==='#refKg'&&!await page.locator(selector).isVisible())await click('#refForm summary');
     await fill(selector,'');
     if(/[a-z０-９]/.test(raw)){await page.focus(selector);await page.keyboard.insertText(raw)}
     else await fill(selector,raw);
     const entered=await page.inputValue(selector);
     const normalized=raw.normalize('NFKC');
     const valid=normalized!==''&&Number(normalized)>=low&&Number(normalized)<=high&&raw!=='77.251';
     if(valid)assert.equal(entered,normalized);
     const previous=await read(),count=messages.length;
     if(valid&&selector==='#weighValue'&&previous!==undefined&&previous!==Number(entered))reply(true);
     await click(save);const actual=await read();
     assert.equal(actual,valid?Number(entered):previous,`${selector} ${raw}`);
     if(!valid)assert.match(messages[count],/两位小数/);
     matrix.push({selector,raw,entered,valid,actual});
     if(raw==='77.25'&&selector==='#weighValue')await shot('weight');
     if(raw==='1.25'&&selector==='#stepSize')await shot('micro-load');
    }
   }
   await tab('body');await boundary('#weighValue','[onclick="weigh()"]',async()=>(await data()).weights[0]?.kg,1,500);
   await tab('gym');await click('#editBtn');await fill('#mobileEdit .startload input[type=number]',77.25);await press('保存排课');
   assert.equal(await page.locator('#loadValue').innerText(),'77.25');
   await click('#stepSettings summary');await boundary('#stepSize','#saveStep',async()=>Object.values((await data()).loadSteps||{})[0]?.value,0.01,100);
   await fill('#stepSize',0.25);await click('#saveStep');await weight(77.25);await record();await tab('stats');
   await boundary('#refKg','#saveRef',async()=>(await data()).loadRefs?.[0]?.kg,0.1,1500);
   await click('#refForm summary');await fill('#refKg',102.25);await press('保存参考值');
   await page.reload();const saved=await data();assert.equal(saved.loadRefs[0].kg,102.25);assert.equal(saved.sessions[date].logs[0].kg,77.25);
   await tab('stats');await page.locator('#relativeInfo').evaluate(element=>element.scrollIntoView({block:'center'}));
   assert.match(await page.locator('#relativeInfo').innerText(),/102.25 kg/);await shot('reference');
   await tab('gym');await press('结束休息');await press('调整剩余训练');await page.selectOption('#tweak .gym-scope select','all');
   await fill('#tweak input[type=search]','跑步机');await click('#tweak [data-movement="跑步机走／跑"]');await press('仅替换当前组');
   await fill('[data-cardio=distanceKm]','1.25');await fill('[data-cardio=speedKmh]','7.25');await fill('[data-cardio=inclinePercent]','2.25');
   await record();const cardio=(await data()).sessions[date].logs.at(-1);
   assert.deepEqual([cardio.distanceKm,cardio.speedKmh,cardio.inclinePercent],[1.25,7.25,2.25]);
  });
 }finally{
  await browser.close();
  const result={chrome:browser.version(),viewport:'375x812',passed,clicks,checks,overflow,errors,matrix,screens};
  fs.writeFileSync(path.join(output,'chrome.json'),JSON.stringify(result,null,2));
  console.log('Chrome',result.chrome,passed.length,'passed,',clicks,'clicks,',checks,'layout checks,',matrix.length,'numeric cases,',screens.length,'screenshots');
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
