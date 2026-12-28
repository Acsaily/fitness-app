const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const filename = '手机端训练.html';
const plannerFile = '电脑端排课.html';
const manualFile = 'guides/movements.html';
const baselineRef = process.argv[2];
const baseline = baselineRef && Object.fromEntries([filename,plannerFile].map(name=>[name,execFileSync('git',['show',`${baselineRef}:${name}`],{cwd:root})]));
const fixed = new Date('2030-01-08T08:00:00+08:00');
const server = http.createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const [, revision, ...parts] = pathname.split('/');
    if (!parts.length || parts.some(part => !part || part.startsWith('.') || /[\\:]/.test(part))) throw Error('Invalid asset name');
    const name = parts.join('/');
    const bytes = revision === 'baseline' && baseline?.[name] ? baseline[name] : fs.readFileSync(path.join(root, name));
    const types = { '.js':'application/javascript; charset=utf-8', '.html':'text/html; charset=utf-8',
      '.css':'text/css; charset=utf-8', '.txt':'text/plain; charset=utf-8' };
    response.setHeader('Content-Type', types[path.extname(name)] || 'application/octet-stream');
    response.end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});

async function exercise(browser, revision) {
  const context = await browser.newContext({ viewport:{width:425,height:920}, timezoneId:'Asia/Shanghai', acceptDownloads:true });
  try {
    await context.addInitScript(() => {
      let counter = 0;
      Object.defineProperty(crypto, 'randomUUID', { value:() => `00000000-0000-4000-8000-${String(++counter).padStart(12,'0')}` });
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    await context.route('**/*', route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(fixed);
    await page.goto(`${origin}/${revision}/${encodeURIComponent(filename)}`);
    const click = selector => page.locator(selector).first().click();
    const take = () => page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).sessions[day]);

    if (await page.locator('#delay').isHidden()) await click('#timerPhase');
    await page.locator('#delay').selectOption('0');
    await click('#timer');
    assert.equal((await take()).start, fixed.getTime());
    await page.clock.setFixedTime(new Date(fixed.getTime()+4200));
    await click('#timer');
    const stopped = await take();
    assert.equal(stopped.start,null);
    assert.equal(stopped.seconds,4);

    if(revision==='baseline')await click('#repPick');
    await page.locator(revision==='baseline'?'#reps':'#repPick').focus();
    for(let step=0;step<8;step++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(90);}
    const quantity=await page.evaluate(()=>rep.val());
    assert.ok(quantity>0);
    if(revision==='baseline')await click('[onclick="closeWheel(true)"]');
    else assert.equal(await page.locator('#wheelDialog').isVisible(),false);
    await click('[onclick="finishSet(false)"]');
    const completed = await take();
    assert.equal(completed.logs.length,1);
    assert.equal(completed.logs[0].reps,Number(quantity));
    assert.ok(completed.logs[0].reps>0);
    assert.equal(completed.logs[0].seconds,4);
    await page.reload();
    assert.deepEqual(await take(),completed);

    page.once('dialog', dialog => dialog.accept());
    await click('[onclick="confirmSkip()"]');
    const skipped = await take();
    assert.equal(skipped.logs.length,2);
    assert.equal(skipped.logs[1].skip,true);
    await click('#undo');
    const undone = await take();
    assert.equal(undone.logs.length,1);
    const archive = await page.evaluate(() => JSON.stringify({format:'fitness-mobile',version:1,data:JSON.parse(localStorage.getItem(KEY))}));
    const expected = JSON.parse(archive).data;
    assert.equal(await page.evaluate(()=>restoreArchive('{}')),false);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY))),expected);
    assert.equal(await page.evaluate(raw=>restoreArchive(raw),archive),true);
    await page.locator('#archiveRestoreDialog').getByRole('button',{name:'取消',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY))),expected);
    await page.evaluate(raw=>restoreArchive(raw),archive);
    await Promise.all([page.waitForEvent('load'),page.locator('#archiveRestoreDialog').getByRole('button',{name:'确认恢复'}).click()]);
    assert.deepEqual(await take(),undone);
    assert.deepEqual(errors,[]);
    console.log(revision, 'timer, finish, reopen, skip, undo, invalid archive, cancel, restore');
    return [stopped, completed, skipped, undone];
  } finally {
    await context.close();
  }
}

async function exercisePlanner(browser, revision){
  const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'Asia/Shanghai'});
  try{
    const origin=`http://127.0.0.1:${server.address().port}`;
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const page=await context.newPage();page.setDefaultTimeout(5000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.clock.setFixedTime(fixed);
    await page.goto(`${origin}/${revision}/${encodeURIComponent(plannerFile)}`);
    const editor=page.locator('#editor');
    await editor.getByRole('button',{name:'循环',exact:true}).click();
    await editor.locator('.item').nth(1).getByRole('button',{name:'上移'}).click();
    await editor.locator('.item').first().getByRole('spinbutton',{name:'工作轮数'}).fill('3');
    await page.getByRole('button',{name:'保存排期',exact:true}).click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).plans[selected]);
    assert.equal(saved.mode,'循环');assert.equal(saved.items[0].sets,3);
    const rules=await page.evaluate(()=>({order:sequence(working),edges:transitions(working),rests:sequence(working).map((item,index,order)=>restBetween(working,item,order[index+1]))}));
    await page.reload();assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).plans[selected]),saved);
    if(!baseline){
      await editor.locator('.startload input[type=number]').first().fill('77.25');
      await page.getByRole('button',{name:'保存排期',exact:true}).click();
      await page.reload();
      assert.equal(await editor.locator('.startload input[type=number]').first().inputValue(),'77.25');
    }
    assert.deepEqual(errors,[]);console.log(revision,'planner edit, reorder, save, reopen, sequence and rests');
    return {saved,rules};
  }finally{await context.close()}
}

async function exerciseQuickfix(browser) {
  const context = await browser.newContext({viewport:{width:425,height:920},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const currentUrl = name => `${origin}/current/${name.split('/').map(encodeURIComponent).join('/')}`;
    await context.route('**/*', route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
    const pulldown = {name:'正手高位下拉',method:0,sets:3,warmupSets:1,unit:'器械配重',rig:'高位下拉机',kg:80};
    const squat = {name:'杠铃深蹲',method:0,sets:1,unit:'杠铃总重',kg:60};
    const plan = {name:'合成循环课',mode:'循环',items:[pulldown,squat,{...pulldown,method:1,sets:1,warmupSets:0,target:8}]};
    const history = {id:'synthetic-max',name:pulldown.name,method:0,unit:pulldown.unit,gymId:'gym-default',rig:pulldown.rig,rigId:JSON.stringify(['gym-default',pulldown.rig]),kg:100,reps:6,skip:false};
    const fixture = {
      initialized:true,actions:[],plans:{'2030-01-08':plan},templates:[],weights:[],
      sessions:{'2030-01-07':{plan,logs:[history,{...history,id:'synthetic-later',kg:80}],start:null,seconds:null}},
    };
    await context.addInitScript(data => {
      const key = 'training.phone.preview.v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(data));
    },fixture);

    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.clock.setFixedTime(fixed);
    await page.goto(currentUrl(filename));
    const feedback = page.locator('#setFeedback');
    const finish = async () => {
      if (await page.locator('#restBox').isVisible()) await page.getByRole('button',{name:'结束休息',exact:true}).click();
      await page.evaluate(() => rep.set(6));
      await page.locator('[onclick="finishSet(false)"]').click();
    };
    const skip = async () => {
      page.once('dialog', dialog => dialog.accept());
      await page.locator('[onclick="confirmSkip()"]').click();
    };
    assert.equal(await page.locator('#loadValue').textContent(),'62.5');
    assert.match(await page.locator('#prior').textContent(),/上次最大 100 kg → 建议 62\.5 kg/);
    assert.match(await page.locator('#quickLoads').textContent(),/填推荐热身62\.5 kg.*填上次重量80 kg/);
    assert.equal(await page.locator('meta[name="viewport"]').getAttribute('content'),'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no');
    await page.locator('#loadPick').click();
    await page.locator('#wheelLb').click();
    assert.equal(await page.locator('#exactLoad').inputValue(),'138');
    await page.locator('#wheelKg').click();
    await page.locator('[onclick="closeWheel(true)"]').click();
    await page.locator('#loadPick').press('ArrowDown');
    const savedWeight = await page.locator('#loadValue').textContent();
    assert.equal(savedWeight,'63');
    await page.reload();
    assert.equal(await page.locator('#loadValue').textContent(),savedWeight);
    console.log('current warmup: latest exercise-day maximum, kg/lb rounding, saved wheel draft survives reload');

    const popupPromise = page.waitForEvent('popup');
    await page.getByRole('button',{name:'动作目录',exact:true}).click();
    const manual = await popupPromise;
    manual.on('pageerror',error => errors.push(error.message));
    assert.equal(decodeURI(manual.url()),decodeURI(`${currentUrl(manualFile)}#move-004`));
    assert.match(await manual.locator('#move-004').textContent(),/正手高位下拉/);
    assert.equal(await manual.locator('li').count(),78);
    await manual.close();

    await finish();
    await finish();
    assert.equal(await page.locator('#name').textContent(),squat.name);
    assert.equal(await page.locator('#loadValue').textContent(),'20');
    assert.match(await page.locator('#barTotal').textContent(),/总重 = 60 kg（每侧 20×2 \+ 奥杆 20 kg）/);
    assert.equal(await feedback.isHidden(),true);
    await page.reload();
    assert.equal(await feedback.isHidden(),true);
    await finish();
    assert.equal(await page.locator('#name').textContent(),pulldown.name);
    assert.equal(await page.locator('#method').textContent(),'增肌');
    assert.equal(await feedback.isHidden(),true);
    await skip();
    assert.match(await feedback.textContent(),/正手高位下拉 · 可以尝试进阶/);
    await page.locator('#undo').click();
    assert.equal(await feedback.isHidden(),true);
    await skip();
    await feedback.getByRole('button',{name:'保持／关闭提醒',exact:true}).click();
    await page.reload();
    assert.equal(await feedback.isHidden(),true);
    await finish();
    assert.match(await feedback.textContent(),/正手高位下拉 · 可以尝试进阶/);
    await page.locator('#undo').click();
    assert.equal(await feedback.isHidden(),true);
    await finish();
    await finish();
    assert.equal(await page.locator('#done').isVisible(),true);
    assert.equal(await feedback.isHidden(),true);

    await page.evaluate(() => {
      const [warmup,firstWork,...remaining] = queue();
      const row = lesson.logs[1];
      lesson.logs = [row];
      lesson.runtimeQueue = [firstWork,warmup,...remaining.slice(2),...remaining.slice(0,2)];
      lesson.setFeedback = {kind:'increase',name:row.name,method:row.method,text:'旧存档提醒',row};
      delete lesson.setFeedbackByAction;
      write();
    });
    await page.reload();
    assert.match(await page.locator('#round').textContent(),/热身/);
    assert.equal(await feedback.isHidden(),true);
    await finish();
    assert.match(await feedback.textContent(),/旧存档提醒/);
    assert.deepEqual(errors,[]);
    console.log('current feedback: scoped by exercise and method, restores on return, dismissal persists, undo clears undone feedback, hidden at completion and warmup, legacy reminder migrates');
  } finally {
    await context.close();
  }
}

async function exerciseBatchOne(browser) {
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  try {
    const origin=`http://127.0.0.1:${server.address().port}`;
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const today='2030-01-08',yesterday='2030-01-07',tomorrow='2030-01-09';
    const squat={name:'杠铃深蹲',method:1,sets:1,warmupSets:1,unit:'杠铃总重',target:8,kg:45.3592,rawLoad:100,massUnit:'lb'};
    const fly={name:'反向蝴蝶机飞鸟',method:1,sets:2,warmupSets:0,unit:'器械配重',target:8,kg:null};
    const leg='坐姿腿屈伸',smith='史密斯深蹲',pulldown='正手高位下拉';
    const olderNote={id:'browser-old-note',day:'2029-12-15',movement:'',text:'跨月合成复盘',
      createdAt:'2029-12-15T00:00:00.000Z',updatedAt:'2029-12-15T00:00:00.000Z'};
    const plan={name:'合成窄屏课',mode:'传统组',focus:['臀腿','肩'],items:[fly]};
    const oldRow={id:'browser-squat-warmup',name:squat.name,method:1,unit:squat.unit,kg:squat.kg,rawLoad:100,massUnit:'lb',
      recordKind:'reps',warmup:true,skip:false,reps:8,seconds:4};
    const fixture={initialized:true,actions:[],weights:[],templates:[],plans:{[today]:plan},trainingNotes:[olderNote],
      sessions:{[yesterday]:{plan:{name:'合成旧课',mode:'传统组',items:[squat]},logs:[oldRow,{...oldRow,id:'browser-squat-work',warmup:false}],
        start:null,seconds:null,locked:true}}};
    await context.addInitScript(data=>{
      if(!localStorage.getItem('training.phone.preview.v1'))localStorage.setItem('training.phone.preview.v1',JSON.stringify(data));
    },fixture);
    const page=await context.newPage();
    page.setDefaultTimeout(5000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.clock.setFixedTime(fixed);
    await page.goto(`${origin}/current/${encodeURIComponent(filename)}`);
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
    const tab=name=>page.locator(`.tabs button[data-page="${name}"]`).click();
    const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)));
    const workout=page.locator('#work');
    const noteDialog=page.locator('#trainingNoteDialog');
    const tweak=page.locator('#tweak');
    const replace=async()=>{
      await button('调整剩余训练',workout).click();
      await tweak.getByLabel('筛选范围').selectOption('all');
    };
    const editRep=async()=>{
      await page.locator('#repPick').press('ArrowDown');
      await page.locator('#repPick').press('ArrowDown');
      assert.ok(await page.evaluate(()=>rep.val())>0);
    };
    await editRep();
    if(await page.locator('#delay').isHidden())await page.locator('#timerPhase').click();
    await page.locator('#delay').selectOption('0');
    await page.locator('#timer').click();
    const beforeNote=(await snapshot()).sessions[today];
    assert.equal(beforeNote.start,fixed.getTime());
    await button('记想法',workout).click();
    assert.equal(await noteDialog.getByLabel('记录范围').inputValue(),fly.name);
    await noteDialog.getByLabel('想法',{exact:true}).fill('合成动作想法');
    await page.clock.setFixedTime(new Date(fixed.getTime()+3400));
    await button('保存想法',noteDialog).click();
    await noteDialog.waitFor({state:'detached'});
    await page.waitForFunction(()=>FitnessSession.elapsed(lesson,Date.now())===3);
    const noted=await snapshot();
    assert.deepEqual(noted.sessions[today],beforeNote);
    assert.equal(noted.trainingNotes.at(-1).movement,fly.name);
    assert.equal(noted.trainingNotes.at(-1).text,'合成动作想法');
    await page.reload();
    assert.equal(await noteDialog.count(),0);
    assert.doesNotMatch(await workout.innerText(),/合成动作想法/);
    await tab('logs');
    const entry=page.locator(`[data-day="${today}"]`);
    await entry.locator(':scope > summary').click();
    assert.match(await entry.innerText(),/合成动作想法/);
    await button('编辑想法',entry).click();
    await noteDialog.getByLabel('想法',{exact:true}).fill('已编辑的动作想法');
    await button('保存想法',noteDialog).click();
    await button('新增想法',entry).click();
    assert.equal(await noteDialog.getByLabel('记录范围').inputValue(),'');
    await noteDialog.getByLabel('想法',{exact:true}).fill('待删除的通用想法');
    await button('保存想法',noteDialog).click();
    assert.equal((await snapshot()).trainingNotes.at(-1).movement,'');
    page.once('dialog',dialog=>dialog.accept());
    await button('删除想法',entry).last().click();
    assert.deepEqual((await snapshot()).trainingNotes.map(note=>note.text),[olderNote.text,'已编辑的动作想法']);
    await tab('gym');
    await page.locator('#timer').click();
    await replace();
    const recommended=tweak.locator('.moveGroup[data-group="true"]');
    const legs=recommended.locator('.moveArea').filter({has:page.locator('summary',{hasText:/^臀腿/})});
    await legs.locator(':scope > summary').click();
    const equipment=legs.locator('.moveEquipment').filter({has:page.locator('summary',{hasText:/^固定器械/})});
    await equipment.locator(':scope > summary').click();
    const candidate=equipment.locator('.choiceBox').filter({has:page.getByRole('button',{name:leg,exact:true})});
    await candidate.getByText('查看理由',{exact:true}).click();
    assert.match(await candidate.innerText(),/符合本课部位：臀腿/);
    await tweak.getByRole('searchbox',{name:'搜索动作'}).fill(leg);
    await button(leg,tweak).click();
    assert.equal(await button(leg,tweak).getAttribute('aria-pressed'),'true');
    assert.match(await tweak.getByRole('status').innerText(),/当前已选替换动作：坐姿腿屈伸/);
    for(const command of ['替换该动作全部剩余组','仅替换当前组','追加该动作（共 4 组）','移除该动作剩余组'])assert.equal(await button(command,tweak).count(),1);
    await button('替换该动作全部剩余组',tweak).click();
    assert.equal(await page.locator('#name').textContent(),leg);
    await replace();
    await button('撤销最近的临时调整',tweak).click();
    assert.equal(await page.locator('#name').textContent(),fly.name);
    await replace();
    await tweak.getByRole('searchbox',{name:'搜索动作'}).fill(leg);
    await button(leg,tweak).click();
    await button('替换该动作全部剩余组',tweak).click();
    await editRep();
    if(await page.locator('#timer').isHidden())await page.locator('#timerPhase').click();
    await page.locator('#timer').click();
    const beforeAppend=(await snapshot()).sessions[today];
    const pickMovement=async name=>{
      await tweak.getByRole('searchbox',{name:'搜索动作'}).fill(name);
      await button(name,tweak).click();
    };
    const overviewRow=name=>page.locator(`#overviewRows .ovrow[data-movement="${name}"]`);
    const undoAdjustment=()=>button('撤销',page.locator('#cardUndo')).click();
    await replace();
    await pickMovement(pulldown);
    const warmups=tweak.getByLabel('追加热身组数'),workingSets=tweak.getByLabel('追加工作组数');
    assert.equal(await warmups.inputValue(),'1');
    assert.equal(await workingSets.inputValue(),'3');
    await workingSets.fill('16');
    await button('追加该动作',tweak).click();
    assert.equal(await tweak.isVisible(),true);
    assert.deepEqual((await snapshot()).sessions[today],beforeAppend);
    await workingSets.fill('3');
    await button('追加该动作（共 4 组）',tweak).click();
    const appended=(await snapshot()).sessions[today];
    assert.deepEqual(appended.runtimeQueue.slice(0,2),beforeAppend.runtimeQueue);
    assert.deepEqual(appended.runtimeQueue.slice(2).map(slot=>[slot.name,slot.warmup,slot.round]),[
      [pulldown,true,1],[pulldown,false,2],[pulldown,false,3],[pulldown,false,4],
    ]);
    assert.equal(appended.start,beforeAppend.start);
    assert.deepEqual(appended.setDrafts,beforeAppend.setDrafts);
    assert.match(await overviewRow(pulldown).innerText(),/0\/4 组 · 热身 0\/1/);
    await button('移除',overviewRow(pulldown)).click();
    await undoAdjustment();
    assert.deepEqual((await snapshot()).sessions[today],appended);
    await button('移除',overviewRow(pulldown)).click();
    assert.equal(await overviewRow(pulldown).count(),0);
    assert.equal((await snapshot()).sessions[today].start,beforeAppend.start);
    await undoAdjustment();
    assert.deepEqual((await snapshot()).sessions[today].runtimeQueue,appended.runtimeQueue);
    await replace();
    page.once('dialog',dialog=>dialog.accept());
    await button('移除该动作剩余组',tweak).click();
    assert.equal(await page.locator('#name').textContent(),pulldown);
    assert.equal((await snapshot()).sessions[today].start,null);
    await undoAdjustment();
    assert.equal(await page.locator('#name').textContent(),leg);
    assert.deepEqual((await snapshot()).sessions[today].runtimeQueue,appended.runtimeQueue);
    await button('移除',overviewRow(pulldown)).click();
    await page.locator('[onclick="finishSet(false)"]').click();
    assert.equal(await page.locator('#restBox').isVisible(),true);
    const resting=(await snapshot()).sessions[today].rest;
    await button('记想法',workout).click();
    await noteDialog.getByLabel('记录范围').selectOption({label:'本次训练通用'});
    await noteDialog.getByLabel('想法',{exact:true}).fill('休息中想法');
    await button('保存想法',noteDialog).click();
    assert.deepEqual((await snapshot()).sessions[today].rest,resting);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('[onclick="confirmSkip()"]').click();
    assert.equal(await page.locator('#done').isVisible(),true);
    const overview=await page.locator('#overviewRows .ovrow').evaluateAll(rows=>rows.map(row=>row.dataset.movement));
    assert.deepEqual(overview,[leg]);
    assert.match(await page.locator('#overviewRows').textContent(),/1\/2 组.*不练 1/);
    await tab('calendar');
    const detail=page.locator('#calDetail');
    assert.deepEqual(await detail.locator('[data-movement]').evaluateAll(rows=>rows.map(row=>row.dataset.movement)),overview);
    assert.match(await detail.innerText(),/坐姿腿屈伸 .*2 组.*不练 1 组/);
    await button('另存为模板',detail).click();
    await detail.getByLabel('目标日期').fill(tomorrow);
    await button('复制到该日',detail).click();
    const copied=await snapshot();
    assert.deepEqual(copied.templates[0],copied.plans[tomorrow]);
    assert.deepEqual(copied.templates[0].items.map(item=>item.name),overview);
    assert.deepEqual(copied.sessions[today].plan,plan);
    await tab('gym');
    await button('加练一个动作',page.locator('#done')).click();
    await tweak.getByLabel('筛选范围').selectOption('all');
    await pickMovement('跑步机走／跑');
    assert.equal(await warmups.inputValue(),'0');
    await pickMovement('平板支撑');
    assert.equal(await warmups.inputValue(),'0');
    await pickMovement(pulldown);
    assert.equal(await warmups.inputValue(),'1');
    await button('追加该动作（共 4 组）',tweak).click();
    assert.equal(await page.locator('#name').textContent(),pulldown);
    assert.match(await page.locator('#round').textContent(),/热身 1 \/ 1/);
    const resumed=(await snapshot()).sessions[today];
    assert.deepEqual(resumed.logs,copied.sessions[today].logs);
    await tab('calendar');
    await page.locator('#calToday').click();
    assert.deepEqual(await detail.locator('[data-movement]').evaluateAll(rows=>rows.map(row=>row.dataset.movement)),[leg,pulldown]);
    await button('另存为模板',detail).click();
    assert.deepEqual((await snapshot()).templates.at(-1).items.map(item=>[item.name,item.sets,item.warmupSets]),[[leg,2,0],[pulldown,3,1]]);
    await tab('gym');
    await editRep();
    await page.locator('[onclick="finishSet(false)"]').click();
    assert.equal(await page.locator('#restBox').isVisible(),true);
    await button('结束余组',overviewRow(pulldown)).click();
    assert.equal(await page.locator('#done').isVisible(),true);
    const finished=(await snapshot()).sessions[today];
    assert.equal(finished.runtimeQueue.length,finished.logs.length);
    assert.equal(finished.rest,undefined);
    assert.equal(finished.logs.at(-1).restAfter.endedBy,'手动结束');
    await undoAdjustment();
    assert.equal(await page.locator('#name').textContent(),pulldown);
    assert.deepEqual((await snapshot()).sessions[today].runtimeQueue,resumed.runtimeQueue);
    assert.match(await overviewRow(pulldown).innerText(),/1\/4 组 · 热身 1\/1/);

    const beforeJump=(await snapshot()).sessions[today];
    await button('记想法',workout).click();
    await button('查看全部便签',noteDialog).click();
    const board=page.locator('#notesBoard'),notes=board.locator('#noteRows'),noteRows=notes.locator('.log');
    const movementFilter=board.getByLabel('按动作筛选'),noteSearch=board.getByRole('searchbox',{name:'搜索便签'});
    assert.equal(await board.isVisible(),true);
    assert.equal(await board.evaluate(element=>document.activeElement===element),true);
    assert.deepEqual((await snapshot()).sessions[today],beforeJump);
    assert.deepEqual(await noteRows.locator('time').allTextContents(),[today,today,olderNote.day]);
    await page.locator('#logMonth').fill('2029-12');
    assert.equal(await noteRows.count(),3);
    assert.equal(await page.locator('#historyRows [data-day]').count(),1);
    await movementFilter.selectOption({label:fly.name});
    assert.equal(await noteRows.count(),1);
    assert.match(await notes.innerText(),/已编辑的动作想法/);
    await movementFilter.selectOption({label:'本次训练通用'});
    assert.equal(await noteRows.count(),2);
    await noteSearch.fill('跨月');
    assert.equal(await noteRows.count(),1);
    assert.match(await notes.innerText(),/跨月合成复盘/);
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
    await button('复制全部（给 AI 分析）',board).click();
    await board.getByRole('status').filter({hasText:'已复制全部 3 条便签。'}).waitFor();
    const clipboard=await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(clipboard,/^日期 \| 动作 \| 内容\r?\n/);
    assert.ok(clipboard.includes(`${today} | ${fly.name} | 已编辑的动作想法`));
    assert.ok(clipboard.includes(`${today} | 本次训练通用 | 休息中想法`));
    assert.ok(clipboard.includes(`${olderNote.day} | 本次训练通用 | ${olderNote.text}`));
    await button('新增想法',board).click();
    await noteDialog.getByLabel('记录范围').selectOption(pulldown);
    await noteDialog.getByLabel('想法',{exact:true}).fill('R1 新便签');
    await button('保存想法',noteDialog).click();
    await noteDialog.waitFor({state:'detached'});
    const newNote=(await snapshot()).trainingNotes.at(-1);
    assert.equal(newNote.day,today);
    assert.equal(newNote.movement,pulldown);
    await movementFilter.selectOption({label:pulldown});
    assert.equal(await noteRows.count(),1);
    await button('编辑想法',noteRows).click();
    await noteDialog.getByLabel('想法',{exact:true}).fill('R1 已编辑便签');
    const editedAt=new Date(fixed.getTime()+5000).toISOString();
    await page.clock.setFixedTime(new Date(editedAt));
    await button('保存想法',noteDialog).click();
    await noteDialog.waitFor({state:'detached'});
    assert.match(await notes.innerText(),/R1 已编辑便签/);
    assert.deepEqual((await snapshot()).trainingNotes.at(-1),{...newNote,text:'R1 已编辑便签',updatedAt:editedAt});
    page.once('dialog',dialog=>dialog.accept());
    await button('删除想法',noteRows).click();
    assert.equal(await noteRows.count(),3);
    assert.match(await board.locator('h2').innerText(),/3 条/);
    assert.equal((await snapshot()).trainingNotes.some(note=>note.movement===pulldown),false);
    await page.locator('#logMonth').fill(today.slice(0,7));
    await tab('logs');
    await button('历史动作批量更正').click();
    const correction=page.locator('#movementCorrection');
    assert.equal(await correction.getByLabel('旧动作').inputValue(),squat.name);
    assert.equal(await correction.getByLabel('标准新动作').inputValue(),smith);
    assert.equal(await correction.getByLabel('目标负荷口径').inputValue(),'每侧挂片');
    assert.equal(await correction.getByRole('checkbox',{name:/历史课表/}).isChecked(),true);
    assert.equal(await correction.getByRole('checkbox',{name:/便签/}).isChecked(),false);
    assert.match(await correction.getByRole('status').innerText(),/将命中 1 天 \/ 2 组/);
    const migrated=fixture.sessions[yesterday].logs.map(row=>({...row,legacyUnit:row.unit,legacyTotalLoad:row.kg,
      legacyRawLoad:100,legacyMassUnit:'lb',unit:'每侧挂片',kg:12.75,rawLoad:12.75,massUnit:'kg',
      totalLoad:row.kg,barPreset:'奥杆',barKg:20}));
    page.once('dialog',dialog=>dialog.dismiss());
    await button('确认更正…',correction).click();
    assert.deepEqual((await snapshot()).sessions[yesterday].logs,migrated);
    page.once('dialog',dialog=>dialog.accept());
    await button('确认更正…',correction).click();
    await correction.waitFor({state:'detached'});
    const corrected=(await snapshot()).sessions[yesterday];
    assert.deepEqual(corrected.logs,migrated.map(row=>({...row,name:smith})));
    assert.equal(corrected.plan.items[0].name,smith);
    const historical=page.locator(`[data-day="${yesterday}"]`);
    await historical.locator(':scope > summary').click();
    assert.match(await historical.innerText(),/史密斯深蹲[\s\S]*热身[\s\S]*每侧挂片 12\.75 kg · 总重 45\.3592 kg/);
    assert.deepEqual(errors,[]);
    console.log('375px Chrome: replacement grouping/search/reasons/selection/undo, notes CRUD and no timer/rest/draft interruption, calendar + template + copy, correction preview/cancel/commit');
    console.log('375px Chrome R1: append full movement during/after session, remove pending/current/last movement and undo, calendar/template counts, cross-month notes navigation/filter/search/clipboard/CRUD');
  } finally {
    await context.close();
  }
}

async function exerciseBatchTwo(browser) {
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  try {
    const origin=`http://127.0.0.1:${server.address().port}`;
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const today='2030-01-08',yesterday='2030-01-07',tomorrow='2030-01-09';
    const squat='杠铃深蹲',chest='坐姿器械推胸',pull='正手高位下拉',smith='史密斯深蹲',fly='反向蝴蝶机飞鸟';
    const strength=(name,unit,sets=5)=>({name,unit,sets,warmupSets:1,method:1,target:8,kg:null});
    const working={...strength(smith,'机台总载荷',2),massUnit:'lb',rawLoad:100,kg:45.3592};
    const historyItems=[strength(squat,'杠铃总重'),strength(chest,'器械配重'),strength(pull,'器械配重',3),strength(fly,'器械配重',1)];
    const historyLogs=historyItems.flatMap((item,itemIndex)=>Array.from({length:itemIndex===3?1:item.sets},(_,setIndex)=>({
      id:`batch2-old-${itemIndex}-${setIndex}`,name:item.name,unit:item.unit,method:1,recordKind:'reps',
      round:Math.max(1,setIndex),warmup:setIndex===0&&itemIndex!==3,skip:itemIndex===3,kg:itemIndex===3?null:80,
      massUnit:'kg',rawLoad:itemIndex===3?null:80,reps:itemIndex===3?null:5,seconds:null,
      ...(itemIndex<3?{restAfter:{sec:180,actualSec:160,endedBy:'手动结束'}}:{}),
    })));
    const oldPlan={name:'合成 14 组记录',mode:'传统组',items:historyItems};
    const todayPlan={name:'合成更正课',mode:'传统组',items:[working]};
    const fixture={initialized:true,actions:[],weights:[],templates:[],plans:{[today]:todayPlan},
      sessions:{[yesterday]:{plan:oldPlan,logs:historyLogs,start:null,seconds:null,locked:true}}};
    await context.addInitScript(data=>{
      const key='training.phone.preview.v1';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
    },fixture);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.clock.setFixedTime(fixed);
    await page.goto(`${origin}/current/${encodeURIComponent(filename)}`);
    assert.equal(await page.evaluate(()=>window.innerWidth),375);
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
    const tab=name=>page.locator(`.tabs button[data-page="${name}"]`).click();
    const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)));
    const session=async()=>(await snapshot()).sessions[today];
    const openGym=()=>button('换健身房',page.locator('.gym-bar')).click();
    const gym=page.locator('#gymDialog'),correction=page.locator('#todaySetCorrection'),tweak=page.locator('#tweak'),edit=page.locator('#edit');
    const scopeFilter=dialog=>dialog.getByLabel('筛选范围');
    const capture=async(label,locator)=>{
      if(process.env.FITNESS_SCREENSHOT_DIR)await locator.screenshot({path:path.join(process.env.FITNESS_SCREENSHOT_DIR,`${label}.png`)});
    };
    const assertSpacing=async(dialog,inputLabel,buttonLabel)=>{
      const field=dialog.getByLabel(inputLabel,{exact:true});
      await field.focus();
      const [frame,input,save]=await Promise.all([dialog.boundingBox(),field.boundingBox(),button(buttonLabel,dialog).boundingBox()]);
      assert.ok(frame&&input&&save);
      assert.ok(frame.x>=12&&frame.x+frame.width<=363,JSON.stringify(frame));
      assert.ok(input.x-frame.x>=12&&frame.x+frame.width-input.x-input.width>=12,JSON.stringify({frame,input}));
      assert.ok(save.y-input.y-input.height>=10,JSON.stringify({input,save}));
      assert.ok(save.x-frame.x>=12&&frame.x+frame.width-save.x-save.width>=12,JSON.stringify({frame,save}));
      assert.equal(await dialog.evaluate(element=>element.scrollWidth<=element.clientWidth+1),true);
    };

    assert.deepEqual((await snapshot()).gyms[0].movements,[squat,chest,pull]);
    await tab('logs');
    const history=page.locator(`#historyRows [data-day="${yesterday}"]`);
    await history.locator(':scope > summary').click();
    const cards=history.locator('.log-card'),lines=cards.locator('.log-set-line');
    assert.deepEqual(await cards.locator('.log-card-head b').allTextContents(),[squat,chest,pull,fly]);
    assert.equal(await lines.count(),historyLogs.length);
    assert.match(await cards.first().innerText(),/增肌[\s\S]*共 5 组[\s\S]*热身[\s\S]*每侧挂片 30 kg · 总重 80 kg[\s\S]*5 次[\s\S]*实休 2分40秒 \/ 推荐 3分/);
    assert.match(await cards.last().innerText(),/跳过/);
    assert.equal(await history.locator('button.log-set-line').count(),historyLogs.filter(row=>!row.skip).length);
    assert.equal(await history.getByRole('button',{name:/撤回整场/}).count(),1);
    assert.equal(await history.getByRole('heading',{name:'训练想法',exact:true}).count(),1);
    assert.equal(await button('历史动作批量更正').isVisible(),true);
    const cardBounds=await cards.evaluateAll(elements=>elements.map(card=>{
      const rect=card.getBoundingClientRect(),title=card.querySelector('.log-card-head b').getBoundingClientRect();
      return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,titleWidth:title.width,titleHeight:title.height};
    }));
    assert.ok(cardBounds.every(rect=>rect.left>=8&&rect.right<=367&&rect.titleWidth>=90&&rect.titleHeight<=42),JSON.stringify(cardBounds));
    const stackedHeight=Math.round(cardBounds.at(-1).bottom-cardBounds[0].top);
    assert.ok(stackedHeight<=812,`stackedHeight=${stackedHeight}`);
    assert.equal(await lines.evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1&&row.getBoundingClientRect().height<=40)),true);
    await capture('batch2-375-history',history);

    await tab('gym');
    await openGym();
    await assertSpacing(gym,'新健身房名称','新建并切换');
    await capture('batch2-375-gym',gym);
    await gym.getByLabel('新健身房名称').fill('公司健身房');
    await button('新建并切换',gym).click();
    const created=await snapshot(),companyId=created.currentGymId;
    assert.notEqual(companyId,'gym-default');
    assert.deepEqual(created.gyms.at(-1).movements,[]);
    assert.match(await page.locator('.gym-bar').innerText(),/公司健身房[\s\S]*已收录 0 项动作/);
    await openGym();
    await gym.getByLabel('当前健身房名称').fill('公司二楼健身房');
    await button('保存名称',gym).click();
    assert.equal((await snapshot()).gyms.at(-1).name,'公司二楼健身房');
    await openGym();
    await gym.getByText('手动调整本健身房器械动作',{exact:true}).click();
    await gym.getByLabel('按部位').selectOption('胸');
    await gym.getByLabel('搜索器械动作').fill(chest);
    const checked=gym.getByRole('checkbox',{name:chest,exact:true});
    await checked.check();
    assert.deepEqual((await snapshot()).gyms.at(-1).movements,[chest]);
    await checked.uncheck();
    assert.deepEqual((await snapshot()).gyms.at(-1).movements,[]);
    await button('关闭',gym).click();

    await tab('calendar');
    await page.getByRole('button',{name:`${tomorrow} 空白`,exact:true}).click();
    await button('新建训练',page.locator('#calDetail')).click();
    assert.equal(await scopeFilter(edit).inputValue(),'current');
    assert.match(await edit.locator('.gym-scope').innerText(),/已确认空库/);
    const draftNames=()=>edit.locator('.item .pick-action').allTextContents();
    const seededDraft=await draftNames();
    assert.ok(seededDraft.length);
    await edit.locator('.pick-action').first().click();
    const picker=page.locator('#actionPickerDialog');
    assert.equal(await picker.locator('.picker-cards button').count(),0);
    await button('全部动作',picker).click();
    await picker.getByRole('searchbox').fill(smith);
    assert.ok(await picker.locator(`[data-movement="${smith}"]`).count());
    await button('关闭',picker).click();
    assert.deepEqual(await draftNames(),seededDraft);
    await scopeFilter(edit).selectOption('gym:gym-default');
    const recommendation='按所选健身房智能排课';
    let confirmMessage;
    page.once('dialog',async dialog=>{confirmMessage=dialog.message();await dialog.dismiss()});
    await button(recommendation,edit).click();
    assert.equal(confirmMessage,'用智能推荐替换当前草稿动作？');
    assert.deepEqual(await draftNames(),seededDraft);
    page.once('dialog',dialog=>dialog.accept());
    await button(recommendation,edit).click();
    const generated=await draftNames();
    assert.equal(generated.length,5);
    assert.deepEqual([...generated].sort(),['坐姿杠铃颈前推举',pull,chest,'杠铃前弓步','杠铃弯举'].sort());
    assert.equal(await edit.locator('.arrange button[aria-label="加入史密斯深蹲"]').count(),0);
    assert.equal((await snapshot()).plans[tomorrow],undefined);
    await capture('batch2-375-editor',edit);
    await button('保存排课',edit).click();
    assert.deepEqual((await snapshot()).plans[tomorrow].items.map(item=>item.name),generated);

    await tab('gym');
    await button('调整剩余训练').click();
    assert.match(await tweak.locator('.gym-scope').innerText(),/已确认空库/);
    page.once('dialog',dialog=>dialog.accept());
    await scopeFilter(tweak).selectOption('all');
    const search=tweak.getByRole('searchbox',{name:'搜索动作'});
    await search.fill(smith);
    assert.equal(await button(smith,tweak).isVisible(),true);
    await scopeFilter(tweak).selectOption('gym:gym-default');
    assert.equal(await button(smith,tweak).count(),0);
    await search.fill(pull);
    assert.equal(await button(pull,tweak).isVisible(),true);
    await scopeFilter(tweak).selectOption('all');
    await search.fill(smith);
    assert.equal(await button(smith,tweak).isVisible(),true);
    await capture('batch2-375-tweak',tweak);
    await button('取消',tweak).click();

    const selectReps=async()=>{
      await page.locator('#repPick').press('ArrowDown');
      await page.locator('#repPick').press('ArrowDown');
      assert.ok(await page.evaluate(()=>rep.val())>0);
    };
    await selectReps();
    await page.locator('[onclick="finishSet(false)"]').click();
    assert.deepEqual((await snapshot()).gyms.at(-1).movements,[smith]);
    await selectReps();
    const restBefore=await session(),rowId=restBefore.logs[0].id;
    assert.ok(restBefore.rest&&Object.keys(restBefore.setDrafts).length);
    const entry=page.locator(`.today-set-list [data-set-id="${rowId}"]`);
    await page.locator('.today-sets > summary').click();
    await entry.click();
    assert.match(await correction.innerText(),/史密斯深蹲 · 热身组[\s\S]*每侧挂片 · kg/);
    await assertSpacing(correction,'次数','保存更正');
    await capture('batch2-375-correction',correction);
    await correction.getByLabel('每侧挂片（kg）').fill('22.5');
    assert.match(await correction.innerText(),/史密斯杆 10 kg · 总重 55 kg/);
    await correction.getByLabel('次数',{exact:true}).fill('151');
    await button('保存更正',correction).click();
    assert.equal(await correction.isVisible(),true);
    assert.deepEqual(await session(),restBefore);
    await correction.getByLabel('次数',{exact:true}).fill('11');
    await button('保存更正',correction).click();
    const restAfter=await session();
    assert.deepEqual(restAfter,{...restBefore,logs:[{...restBefore.logs[0],rawLoad:22.5,kg:22.5,totalLoad:55,reps:11}]});
    assert.equal(await page.locator('#restBox').isVisible(),true);
    assert.match(await entry.innerText(),/每侧挂片 22\.5 kg · 总重 55 kg.*11 次/);
    await button('结束休息').click();
    if(await page.locator('#delay').isHidden())await page.locator('#timerPhase').click();
    await page.locator('#delay').selectOption('0');
    await page.locator('#timer').click();
    const timerBefore=await session();
    assert.equal(timerBefore.start,fixed.getTime());
    await entry.click();
    await page.clock.setFixedTime(new Date(fixed.getTime()+4200));
    await correction.getByLabel('次数',{exact:true}).fill('10');
    await button('保存更正',correction).click();
    const timerAfter=await session();
    assert.deepEqual(timerAfter,{...timerBefore,logs:[{...timerBefore.logs[0],reps:10}]});
    assert.equal(await page.evaluate(()=>elapsed()),4);
    await page.locator('#timer').click();
    await page.locator('[onclick="finishSet(false)"]').click();
    await button('结束休息').click();
    await selectReps();
    await page.locator('[onclick="finishSet(false)"]').click();
    assert.equal(await page.locator('#done').isVisible(),true);
    assert.equal(await page.locator('#overview').isVisible(),true);
    const pose=page.locator('#stretch img');
    await pose.evaluate(image=>image.decode());
    assert.ok(await pose.evaluate(image=>image.naturalWidth>0&&image.src.startsWith('data:image/svg+xml')));
    await entry.click();
    await correction.getByLabel('次数',{exact:true}).fill('9');
    await button('保存更正',correction).click();
    assert.equal((await session()).logs[0].id,rowId);
    assert.equal((await session()).logs[0].reps,9);
    assert.deepEqual((await snapshot()).gyms.at(-1).movements,[smith]);
    await openGym();
    await button('当前健身房',gym).click();
    assert.equal((await snapshot()).currentGymId,'gym-default');
    await openGym();
    await button('公司二楼健身房',gym).click();
    assert.equal((await snapshot()).currentGymId,companyId);
    await page.reload();
    assert.match(await page.locator('.gym-bar').innerText(),/公司二楼健身房[\s\S]*已收录 5 项动作/);
    assert.deepEqual(errors,[]);
    console.log('375px Chrome 第 2 批：记录堆叠与无行内表单、窄屏尺寸与焦点留白、休息/计时/完成后同 ID 更正、切馆与实练去重、范围筛选与智能排课确认/保存。');
  } finally {
    await context.close();
  }
}

async function exerciseVoice(browser) {
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  try {
    const origin=`http://127.0.0.1:${server.address().port}`;
    await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const plan={name:'核心稳定训练',mode:'传统组',focus:['核心'],items:[
        {name:'平板支撑',method:2,unit:'自重',sets:3,warmupSets:0,restSec:30}
      ]};
      localStorage.setItem('training.phone.preview.v1',JSON.stringify({
        initialized:true,actions:[],weights:[],templates:[],plans:{'2030-01-08':plan},sessions:{}
      }));
      window.sounds=[];
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...args){
        start.apply(this,args);
        sounds.push('beep');
      };
    });
    let now=fixed.getTime();
    await page.clock.setFixedTime(new Date(now));
    await page.goto(`${origin}/current/${encodeURIComponent(filename)}`);
    assert.equal(await page.evaluate(()=>innerWidth),375);
    const click=selector=>page.locator(selector).click();
    const advance=async milliseconds=>{
      now+=milliseconds;
      await page.clock.setFixedTime(new Date(now));
      await page.evaluate(()=>{tick();tick()});
    };
    const checkSounds=async expected=>{
      if(expected.length)await page.waitForFunction(count=>sounds.length>=count,expected.length);
      assert.deepEqual(await page.evaluate(()=>sounds.splice(0)),expected);
    };
    const capture=async name=>{
      await page.locator('#work').evaluate(work=>window.scrollTo(0,work.getBoundingClientRect().top+window.scrollY-16));
      const valid=await page.locator('#timerBox').evaluate(card=>{
        const box=card.getBoundingClientRect();
        return box.top>0&&box.bottom<innerHeight&&document.documentElement.scrollWidth===375&&
          [...card.querySelectorAll('label,input,select,button')].every(control=>{
            const rect=control.getBoundingClientRect();
            return rect.width>0&&rect.left>=box.left+10&&rect.right<=box.right-10&&control.scrollWidth<=control.clientWidth+1;
          });
      });
      assert.ok(valid,`375px timer layout ${name}`);
      if(process.env.FITNESS_VOICE_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.FITNESS_VOICE_SCREENSHOT_DIR,`${name}.png`)});
    };
    const delay=page.locator('#delay'),target=page.locator('#timerTarget');
    assert.equal(await page.evaluate(()=>state.voiceMode),'beep');
    await click('#voicePreview');
    await checkSounds(['beep']);
    await click('[data-voice="mute"]');
    assert.ok(await page.locator('#voicePreview').isDisabled());
    await click('#timer');
    await advance(1100);
    await click('#timer');
    await checkSounds([]);
    await click('[data-voice="beep"]');
    await page.reload();
    await target.fill('12');
    await target.blur();
    await delay.selectOption('15');
    await capture('01-timer-ready');
    for(const seconds of [15,10,5]){
      await delay.selectOption(String(seconds));
      await click('#timer');
      for(let left=seconds;left>0;left--){
        await checkSounds(['beep']);
        if(seconds===15&&left===8)await capture('02-timer-preparing');
        await advance(1000);
      }
      await checkSounds(['beep']);
      const duration=seconds===15?12:3;
      for(let count=1;count<=duration;count++){
        await advance(1000);
        await checkSounds(['beep']);
        if(count===7)await capture('03-timer-counting');
      }
      if(duration===3)await click('#timer');
      await advance(1500);
      await checkSounds([]);
      assert.deepEqual(await page.evaluate(()=>[lesson.start,lesson.seconds,rep.val()]),[null,duration,duration]);
    }
    await click('#timer');
    await checkSounds(['beep']);
    await click('#timer');
    await advance(6000);
    await checkSounds([]);
    assert.equal(await page.evaluate(()=>lesson.seconds),3);
    await target.fill('90');
    assert.equal(await target.inputValue(),'60');
    await target.blur();
    await delay.selectOption('0');
    await click('#timer');
    await checkSounds(['beep']);
    await advance(58000);
    await checkSounds(['beep']);
    await advance(2000);
    await checkSounds(['beep']);
    assert.deepEqual(await page.evaluate(()=>[lesson.start,lesson.seconds,rep.val()]),[null,60,60]);
    await click('[onclick="finishSet(false)"]');
    assert.equal(await page.evaluate(()=>remainingRest()),30);
    await click('[onclick="extendRest()"]');
    await advance(30000);
    await checkSounds([]);
    await advance(30000);
    await checkSounds(['beep']);
    await advance(1000);
    await checkSounds([]);
    await click('#timer');
    await advance(2000);
    await click('#timer');
    await checkSounds(['beep','beep']);
    await click('[onclick="finishSet(false)"]');
    await click('[onclick="endRest()"]');
    await advance(31000);
    await checkSounds([]);
    assert.equal(await page.evaluate(()=>state.voiceMode),'beep');
    await click('#voicePreview');
    await checkSounds(['beep']);
    assert.deepEqual(errors,[]);
    console.log(`375px Chrome ${browser.version()} 第 3 批：蜂鸣和静音、试听、5/10/15 秒倒数、取消、手停、目标与 60 秒封顶、静力回填、休息顺延与提前结束通过。`);
  } finally {
    await context.close();
  }
}

async function main() {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.FITNESS_BROWSER_PATH,headless:true});
    await exerciseVoice(browser);
    const current = await exercise(browser,'current');
    if (baseline) assert.deepEqual(current,await exercise(browser,'baseline'));
    const planner=await exercisePlanner(browser,'current');
    if(baseline)assert.deepEqual(planner,await exercisePlanner(browser,'baseline'));
    await exerciseQuickfix(browser);
    await exerciseBatchOne(browser);
    await exerciseBatchTwo(browser);
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
