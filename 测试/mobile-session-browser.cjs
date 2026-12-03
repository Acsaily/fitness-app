const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const filename = '手机端训练.html';
const baselineRef = process.argv[2];
const baseline = baselineRef && execFileSync('git', ['show', `${baselineRef}:${filename}`], { cwd:root });
const fixed = new Date('2030-01-08T08:00:00+08:00');
const server = http.createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const [, revision, name] = pathname.split('/');
    if (!name || name.startsWith('.') || name.includes('\\')) throw Error('Invalid asset name');
    const bytes = revision === 'baseline' && name === filename ? baseline : fs.readFileSync(path.join(root, name));
    response.setHeader('Content-Type', name.endsWith('.js') ? 'application/javascript; charset=utf-8' : 'text/html; charset=utf-8');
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

    await click('#repPick');
    await page.locator('#reps').focus();
    for(let step=0;step<8;step++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(90);}
    const quantity=await page.evaluate(()=>rep.val());
    assert.ok(quantity>0);
    await click('[onclick="closeWheel(true)"]');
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

async function main() {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.FITNESS_BROWSER_PATH,headless:true});
    const current = await exercise(browser,'current');
    if (baseline) assert.deepEqual(current,await exercise(browser,'baseline'));
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
