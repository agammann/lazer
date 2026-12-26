import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, cp } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import QRCode from 'qrcode';
import { webMcpArguments } from './webmcp-input.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const directory = join(root, 'work', 'browser-local');
await mkdir(directory, {recursive:true});
const output = await mkdtemp(join(directory, 'run-'));
const port = Number(process.env.LAZER_DEV_PORT || 53783);
const origin = `http://127.0.0.1:${port}`;
const key = 'lazer-derivatives-practice-v1';
const report = {startedAt:new Date().toISOString(), scope:'Actual portable framework server, ordinary browser practice and development sign-in, local D1 and native WebMCP. No hosted authentication or funded trading claim.', checks:[], layouts:[], pageErrors:[], consoleErrors:[], failedRequests:[]};
const log = [];
let child, browser;
const stateRoot=await mkdtemp(join(tmpdir(),'lazer-framework-'));
let stateDirectory=join(stateRoot,'database');
report.databaseDirectories={stateRoot};
function check(name) { report.checks.push(name); console.log('PASS '+name); }
async function start() {
  child = spawn(process.execPath, ['scripts/run-framework.mjs','dev','--host','127.0.0.1','--port',String(port)], {cwd:root,windowsHide:true,env:{...process.env,LAZER_LOCAL_STATE:stateDirectory,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',x=>log.push(x.toString())); child.stderr.on('data',x=>log.push(x.toString()));
  for(let i=0;i<120;i++) {
    if(child.exitCode!==null) throw Error('Local server exited before readiness.');
    try { const r=await fetch(origin,{signal:AbortSignal.timeout(1000)}); if(r.status===200)return; } catch {}
    await new Promise(r=>setTimeout(r,500));
  }
  throw Error('Local server did not become ready.');
}
async function stop() {
  if(!child || child.exitCode!==null)return;
  if(process.platform==='win32') {try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});}catch{}}
  else child.kill('SIGTERM');
  await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,5000))]);
  if(child.exitCode===null)child.kill('SIGKILL');
}
async function pageFor() {
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
  // Keep legacy market data offline for both the native tool and wallet checks.
  await context.route('**/api/market',route=>route.fulfill({json:{candles:[],fees:null,height:null,prices:null,errors:[]}}));
  const page=await context.newPage();
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('requestfailed',r=>report.failedRequests.push({path:new URL(r.url()).pathname,error:r.failure()?.errorText}));
  return page;
}
async function journal(page) {return page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),key);}
async function openJournal(page) {await page.getByRole('button',{name:'Journal',exact:true}).first().click();await page.getByRole('button',{name:'Export journal',exact:true}).waitFor();}
async function download(page,name,filename) {
  const waiting=page.waitForEvent('download'); await page.getByRole('button',{name,exact:true}).click();
  const file=await waiting;await file.saveAs(join(output,filename));return JSON.parse(await readFile(join(output,filename),'utf8'));
}
async function chooseBackup(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', {name:'Verify backup & restart'}).click();
  await (await chooser).setFiles(file);
}
async function confirmRestart(page, action, message, outcome = 'success') {
  const waiting = page.waitForEvent('dialog');
  const pending = action();
  const dialog = await waiting;
  assert.equal(dialog.type(), 'confirm');
  assert.match(dialog.message(), message);
  if (outcome === 'cancel') await dialog.dismiss(); else await dialog.accept();
  await pending;
  if (outcome === 'cancel') return;
  if (outcome === 'quota') {
    await page.getByRole('alert').filter({hasText:'storage is unavailable'}).waitFor();
    return;
  }
  // Accepting the dialog can finish before React renders the reset.
  await page.getByRole('status').filter({hasText:'A fresh practice session is ready.'}).waitFor();
  await page.locator('.lz-footer').getByText('1,000,000 sats', {exact:true}).waitFor();
  assert.deepEqual(await journal(page), {version:1, commands:[]});
}
async function verifyRestart(page, filename, outcome) {
  await confirmRestart(page, () => chooseBackup(page, join(output, filename)), /Backup verified.*restart/, outcome);
}
async function checkGuidedSampleReset() {
  const page = await pageFor();
  await page.goto(origin, {waitUntil:'networkidle'});
  await page.getByText('0 price steps', {exact:true}).waitFor();
  await page.getByRole('button', {name:'Try partial fill and +5% price step'}).click();
  await page.getByText('1 price step', {exact:true}).waitFor();
  await page.getByRole('button', {name:/Price \+5%/}).click();
  await page.setViewportSize({width:390,height:844});
  await page.getByText('2 price steps', {exact:true}).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),390);
  await page.context().close();
  const resetPage = await pageFor();
  await resetPage.goto(origin, {waitUntil:'networkidle'});
  await resetPage.getByRole('button', {name:'Try partial fill and +5% price step'}).click();
  const before = await journal(resetPage);
  assert.equal(before.commands.length, 3);
  const reset = resetPage.getByRole('button', {name:'Reset guided sample',exact:true});
  await reset.waitFor();
  resetPage.once('dialog', d => {assert.match(d.message(), /only the fictional guided sample/); return d.dismiss();});
  await reset.click(); assert.deepEqual(await journal(resetPage), before);
  resetPage.once('dialog', d => d.accept());
  await reset.click();
  await resetPage.getByRole('status').filter({hasText:'Fictional guided sample reset'}).waitFor();
  assert.deepEqual(await journal(resetPage), {version:1, commands:[]});
  await resetPage.getByRole('button', {name:'Run sample & open Journal'}).click();
  await reset.waitFor();
  await resetPage.getByRole('button', {name:/Price \+5%/}).click();
  await reset.waitFor({state:'detached'});
  assert.equal((await journal(resetPage)).commands.length, 3);
  await openJournal(resetPage);
  assert.equal(await resetPage.getByRole('button',{name:'Verify backup & restart'}).isEnabled(),true);
  await resetPage.context().close();
  check('Confirmed guided-sample reset is local and unavailable after custom editing');
}
async function checkRestartSafety() {
  const page = await pageFor();
  await page.setViewportSize({width:390, height:844});
  await page.goto(origin, {waitUntil:'networkidle'});
  await page.getByRole('button', {name:'Run sample & open Journal'}).click();
  const before = await journal(page);
  const exportButton = page.getByRole('button', {name:'Export journal'});
  const saved = await download(page, 'Export journal', 'before.json');
  assert.deepEqual(await journal(page), before);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

  // Chromium cancels the download after click() returns successfully.
  const session = await page.context().newCDPSession(page);
  const {targetInfo} = await session.send('Target.getTargetInfo');
  const cdp = await browser.newBrowserCDPSession();
  await cdp.send('Browser.setDownloadBehavior', {behavior:'deny', browserContextId:targetInfo.browserContextId, eventsEnabled:true});
  const failed = page.waitForEvent('download');
  await exportButton.click();
  assert.equal(await (await failed).failure(), 'canceled');
  assert.deepEqual(await journal(page), before);
  await cdp.detach();
  await page.evaluate(() => { HTMLAnchorElement.prototype.click = () => {}; });
  await exportButton.click();
  await page.getByRole('status').filter({hasText:'Download requested'}).waitFor();
  assert.deepEqual(await journal(page), before);
  await page.reload({waitUntil:'networkidle'});
  assert.deepEqual(await journal(page), before);
  await openJournal(page);
  check('Blocked and no-op downloads preserve the practice journal through reload');

  await chooseBackup(page, []);
  assert.deepEqual(await journal(page), before);
  await verifyRestart(page, 'before.json', 'cancel');
  assert.deepEqual(await journal(page), before);
  const mismatch = page.getByRole('alert').filter({hasText:'does not match'});
  const changed = JSON.stringify(saved).replace('60000', '61000');
  assert.notEqual(changed, JSON.stringify(saved));
  for (const body of [changed, '{bad', ' '.repeat(1_000_001)]) {
    await chooseBackup(page, {name:'backup.json', mimeType:'application/json', buffer:Buffer.from(body)});
    await mismatch.waitFor();
    assert.deepEqual(await journal(page), before);
    await page.getByRole('button', {name:'Dismiss'}).click();
  }
  check('Canceling selection or confirmation and invalid, oversized or same-size modified backups never reset');

  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function() {
      await new Promise(resolve => { window.finishRead = resolve; });
      return read.call(this);
    };
  });
  await chooseBackup(page, join(output, 'before.json'));
  await page.waitForFunction(() => !!window.finishRead);
  await page.getByRole('button', {name:/Price \+5%/}).click();
  const updated = await journal(page);
  assert.equal(updated.commands.length, 3);
  await page.evaluate(() => window.finishRead());
  await mismatch.waitFor();
  assert.deepEqual(await journal(page), updated);
  await page.reload({waitUntil:'networkidle'});
  await openJournal(page);
  await chooseBackup(page, join(output, 'before.json'));
  await mismatch.waitFor();
  assert.deepEqual(await journal(page), updated);
  check('A change during verification and a stale backup after reload preserve newer commands');
  await page.context().close();

  const retry = await pageFor();
  await retry.setViewportSize({width:390, height:844});
  await retry.goto(origin, {waitUntil:'networkidle'});
  await retry.getByRole('button', {name:'Run sample & open Journal'}).click();
  await retry.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('No space', 'QuotaExceededError'); };
  });
  await verifyRestart(retry, 'before.json', 'quota');
  assert.deepEqual(await journal(retry), before);
  await retry.reload({waitUntil:'networkidle'});
  await openJournal(retry);
  assert.deepEqual(await journal(retry), before);
  await verifyRestart(retry, 'before.json');
  await retry.reload({waitUntil:'networkidle'});
  assert.deepEqual(await journal(retry), {version:1, commands:[]});
  await retry.context().close();
  check('Quota failure retains the journal and a confirmed matching backup permits restart after reload');
}
async function checkLargeJournal() {
  const page = await pageFor();
  await page.goto(origin, {waitUntil:'networkidle'});
  await openJournal(page);
  const input = page.getByLabel('Import journal', {exact:true});
  const upload = text => input.setInputFiles({name:'practice.json', mimeType:'application/json', buffer:Buffer.from(text)});
  const replayed = page.getByRole('status').filter({hasText:'Replayed 1000 commands'});
  // Each pair fills above the scenario price and liquidates, producing 1,500 events.
  const commands = Array.from({length:1000}, (_, i) => ({
    action:'place', trader:i % 2 ? 'Bob' : 'Alice', side:i % 2 ? 'short' : 'long',
    price:100000, quantity:1, leverage:5
  }));
  const history = {version:1, commands};
  await upload(JSON.stringify(history));
  await replayed.waitFor();
  const saved = await download(page, 'Export journal', 'large.json');
  assert.deepEqual(saved.commands, commands);
  assert.deepEqual(saved.result.balances, {Alice:900000, Bob:1100000});
  const compact = await readFile(join(output,'large.json'), 'utf8');
  assert.ok(Buffer.byteLength(compact) <= 500_000);
  const legacy = JSON.stringify(saved, null, 2);
  assert.ok(Buffer.byteLength(legacy) > 500_000);
  assert.deepEqual(await journal(page), history);
  await verifyRestart(page, 'large.json', 'cancel');
  assert.deepEqual(await journal(page), history);
  await verifyRestart(page, 'large.json');
  assert.deepEqual(await journal(page), {version:1, commands:[]});
  await page.reload({waitUntil:'networkidle'});
  await openJournal(page);
  await upload(legacy);
  await replayed.waitFor();
  assert.deepEqual(await journal(page), history);
  await page.reload({waitUntil:'networkidle'});
  assert.match(await page.getByRole('status').innerText(), /Restored 1000 practice commands/);
  await openJournal(page);
  assert.deepEqual(await download(page, 'Export journal', 'legacy-restart.json'), saved);
  await verifyRestart(page, 'legacy-restart.json');
  assert.deepEqual(await journal(page), {version:1, commands:[]});
  await input.setInputFiles(join(output, 'large.json'));
  await replayed.waitFor();
  assert.deepEqual(await download(page, 'Export journal', 'replayed.json'), saved);
  check('1,000 commands survive legacy import, reload, restart and compact file replay');

  for (const [text, error] of [
    [' '.repeat(1_000_001), /1,000,000/],
    [JSON.stringify({version:1, commands:[], result:'é'.repeat(250_000)}), /500,000/],
    [JSON.stringify({version:1, commands:[...commands, commands[0]]}), /Invalid Lazer/],
    [JSON.stringify({version:1, commands:[{action:'mark', price:999}]}), /Price must/],
    ['{bad json', /JSON/i],
  ]) {
    await upload(text);
    await page.getByRole('alert').filter({hasText:error}).waitFor();
    assert.deepEqual(await journal(page), history);
    await page.getByRole('button',{name:'Dismiss'}).click();
  }
  check('Raw and compact byte limits, command count, invalid commands and malformed JSON preserve the session');

  // An imported command can carry extra data that leaves no room for the replay result.
  const padded = {version:1, commands:[{action:'mark', price:60000, note:''}]};
  padded.commands[0].note = 'x'.repeat(500_000 - Buffer.byteLength(JSON.stringify(padded)));
  const exact = JSON.stringify(padded);
  const replace = async accept => {
    const dialog = page.waitForEvent('dialog');
    const pending = upload(exact.padEnd(1_000_000));
    const prompt = await dialog;
    assert.match(prompt.message(), /Replace the current practice journal/);
    if (accept) await prompt.accept(); else await prompt.dismiss();
    await pending;
  };
  await replace(false);
  assert.deepEqual(await journal(page), history);
  await replace(true);
  await page.getByRole('status').filter({hasText:'Replayed 1 commands'}).waitFor();
  assert.deepEqual(await download(page, 'Export journal', 'exact.json'), padded);
  await page.getByRole('status').filter({hasText:'contains all commands'}).waitFor();
  assert.equal(await readFile(join(output,'exact.json'),'utf8'), exact);
  await page.getByRole('button',{name:/Price \+5%/}).click();
  await page.getByRole('alert').filter({hasText:/500,000/}).waitFor();
  assert.deepEqual(await journal(page), padded);
  await page.reload({waitUntil:'networkidle'});
  await openJournal(page);
  await chooseBackup(page, join(output, 'large.json'));
  await page.getByRole('alert').filter({hasText:/does not match/}).waitFor();
  await page.getByRole('button',{name:'Dismiss'}).click();
  await chooseBackup(page, {
    name:'modified.json', mimeType:'application/json', buffer:Buffer.from(exact.replace('60000','61000'))
  });
  await page.getByRole('alert').filter({hasText:/does not match/}).waitFor();
  await verifyRestart(page, 'exact.json', 'cancel');
  assert.deepEqual(await journal(page), padded);
  await verifyRestart(page, 'exact.json');
  await input.setInputFiles(join(output, 'exact.json'));
  await page.getByRole('status').filter({hasText:'Replayed 1 commands'}).waitFor();
  assert.deepEqual(await download(page, 'Export journal', 'again.json'), padded);
  assert.equal(await readFile(join(output,'again.json'),'utf8'), exact);
  check('Exact limits allow replayable commands-only backups, refuse growth and require a matching file plus confirmation');

  const oversized = exact.replace('xxxx', 'éxxx');
  await page.evaluate(([k,v]) => sessionStorage.setItem(k,v), [key,oversized]);
  await page.reload({waitUntil:'networkidle'});
  await page.locator('#journal-tab').click();
  await page.getByRole('alert').filter({hasText:'read-only'}).waitFor();
  assert.ok(await page.getByRole('button',{name:/Price \+5%/}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'Import & replay'}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'Verify backup & restart'}).isDisabled());
  await download(page, 'Download original for recovery', 'recovery.json');
  assert.equal(await readFile(join(output,'recovery.json'),'utf8'), oversized);
  assert.equal(await page.evaluate(k => sessionStorage.getItem(k),key), oversized);
  await page.context().close();
  check('Over-limit legacy storage remains read-only and recoverable byte for byte');
}

async function checkJournalWrites() {
  const page = await pageFor();
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin,{waitUntil:'networkidle'});
  const mark = page.getByRole('button',{name:/Price \+5%/});
  const raw = () => page.evaluate(k => sessionStorage.getItem(k),key);
  const save = value => page.evaluate(([k,v]) => sessionStorage.setItem(k,v),[key,value]);
  const changed = page.getByRole('alert').filter({hasText:'journal changed'});
  const stored = JSON.stringify({version:1,commands:[{action:'mark',price:61000}]});
  await save(stored);
  await page.getByRole('button',{name:'Run sample & open Journal'}).click();
  await changed.waitFor();
  assert.equal(await raw(),stored);
  await page.getByRole('button',{name:'Dismiss'}).click();
  await mark.click();
  await changed.waitFor();
  assert.equal(await raw(),stored);
  check('Sample and price changes cannot overwrite a journal saved after startup');

  const blockRead = await page.addInitScript(k => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function(name) {
      if (name === k) throw new DOMException('Blocked','SecurityError');
      return read.call(this,name);
    };
    window.restoreRead = () => { Storage.prototype.getItem = read; };
  },key);
  await page.reload({waitUntil:'networkidle'});
  await page.getByRole('alert').filter({hasText:'storage is unavailable'}).waitFor();
  await page.evaluate(() => window.restoreRead());
  await openJournal(page);
  assert.ok(await mark.isDisabled());
  assert.equal(await page.locator('.lz-sample').count(),0);
  assert.equal(await page.getByRole('button',{name:'Discard unreadable journal'}).count(),0);
  assert.ok(await page.getByRole('button',{name:'Import & replay'}).isDisabled());
  assert.equal(await raw(),stored);
  await blockRead.dispose();
  await page.addInitScript(() => {
    const read = File.prototype.text;
    File.prototype.text = async function() {
      const text = await read.call(this);
      if (this.name === 'slow.json') await new Promise(resolve => { window.resumeImport = resolve; });
      return text;
    };
  });
  await page.reload({waitUntil:'networkidle'});
  await page.getByRole('status').filter({hasText:'Restored 1 practice commands'}).waitFor();
  check('Failed initial read never grants permission to discard or overwrite unseen data');

  await openJournal(page);
  const upload = (name,body) => page.getByLabel('Import journal',{exact:true}).setInputFiles({
    name, mimeType:'application/json', buffer:Buffer.from(body)
  });
  const startSlow = async () => {
    await upload('slow.json','{"version":1,"commands":[]}');
    await page.waitForFunction(() => !!window.resumeImport);
  };
  const finish = () => page.evaluate(() => { window.resumeImport(); delete window.resumeImport; });
  await startSlow();
  await mark.click();
  const newer = await raw();
  assert.equal(JSON.parse(newer).commands.length,2);
  await finish();
  await changed.waitFor();
  assert.equal(await raw(),newer);
  await page.getByRole('button',{name:'Dismiss'}).click();
  await startSlow();
  await save(stored);
  await finish();
  await changed.waitFor();
  assert.equal(await raw(),stored);
  await page.reload({waitUntil:'networkidle'});
  await openJournal(page);
  assert.equal(await raw(),stored);
  check('A late import cannot replace newer commands or an externally changed session');

  await startSlow();
  await upload('newer.json',stored);
  await page.getByRole('status').filter({hasText:'Replayed 1 commands'}).waitFor();
  await finish();
  assert.equal(await raw(),stored);
  assert.equal(await page.getByRole('alert').count(),0);
  await download(page,'Export journal','prior.json');
  await startSlow();
  await verifyRestart(page,'prior.json');
  await finish();
  await changed.waitFor();
  assert.deepEqual(await journal(page),{version:1,commands:[]});
  check('A newer replay or verified restart wins over an earlier pending import');

  await save('{bad journal');
  await page.reload({waitUntil:'networkidle'});
  await openJournal(page);
  assert.ok(await mark.isDisabled());
  assert.ok(await page.getByRole('button',{name:'Place practice long'}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'Import & replay'}).isDisabled());
  await page.evaluate(([k,v]) => {
    const confirm = window.confirm;
    window.confirm = message => {
      const accepted = confirm(message);
      sessionStorage.setItem(k,v);
      return accepted;
    };
  },[key,stored]);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button',{name:'Discard unreadable journal'}).click();
  await changed.waitFor();
  assert.equal(await raw(),stored);
  await page.context().close();
  check('Unreadable journals block ordinary writes and discard refuses a changed session');
}

try {
  for(const file of ['0000_abnormal_dragon_lord.sql','0001_overconfident_doctor_doom.sql'])execFileSync(process.execPath,['--import','./scripts/sites-env.mjs','node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to',stateDirectory,'--file','drizzle/'+file],{cwd:root,windowsHide:true,stdio:'pipe'});
  await start();
  browser=await chromium.launch({headless:true,args:['--enable-features=WebMCP'],...(process.env.LAZER_BROWSER_CHANNEL?{channel:process.env.LAZER_BROWSER_CHANNEL}:{})});
  report.browser=browser.version();
  await checkLargeJournal();
  await checkGuidedSampleReset();
  await checkRestartSafety();
  await checkJournalWrites();
  const sample=await pageFor();
  await sample.goto(origin,{waitUntil:'networkidle'});
  const runSample=sample.getByRole('button',{name:'Run sample & open Journal'});
  await runSample.press('Enter');
  await sample.locator('.lz-tabs button[aria-pressed=true]').filter({hasText:'Journal'}).waitFor();
  const fill=sample.locator('.lz-journal li:first-child:focus-visible');
  await fill.waitFor({timeout:3000});
  assert.equal(await fill.getAttribute('tabindex'),'-1');
  assert.match(await fill.innerText(),/Alice long \/ Bob short: 100 contracts at \$60000/);
  assert.match(await sample.locator('.lz-footer').innerText(),/83,334 sats/);
  const filled=await journal(sample);
  assert.deepEqual(filled.commands.map(c=>[c.trader,c.side]),[['Alice','long'],['Bob','short']]);
  await sample.reload({waitUntil:'networkidle'});
  assert.equal(await runSample.count(),0);
  assert.deepEqual(await journal(sample),filled);
  await openJournal(sample);
  await sample.locator('#journal-tab:focus').waitFor();
  await sample.context().close();
  check('Sample matches Alice and Bob, focuses the Journal entry and preserves the fill on reload');
  const page=await pageFor();await page.goto(origin,{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Place practice long',exact:true}).click();
  const trader=page.getByRole('combobox',{name:'Active trader',exact:true});
  await trader.selectOption('Bob');
  await page.getByRole('button',{name:'Short',exact:true}).click();
  await page.getByRole('button',{name:'Place practice short',exact:true}).click();
  await page.getByRole('button',{name:/Price \+5%/}).click();
  const marked=await journal(page);
  assert.match(await page.locator('.lz-table-wrap').innerText(),/-7,936/);
  await page.reload({waitUntil:'networkidle'});
  assert.equal(await trader.inputValue(),'Bob');
  assert.match(await page.locator('.lz-table-wrap').innerText(),/-7,936/);
  assert.deepEqual(await journal(page),marked);
  check('Reload preserves Bob’s active practice view and negative P&L');
  await page.getByRole('button',{name:'Settle both sides',exact:true}).click();
  assert.match(await page.locator('.lz-footer').innerText(),/992,064 sats/);
  await trader.selectOption('Alice');
  assert.match(await page.locator('.lz-footer').innerText(),/1,007,936 sats/);
  assert.equal((await journal(page)).commands.length,4);check('Ordinary solo browser matches and settles exact conserved practice balances');
  await page.reload({waitUntil:'networkidle'});assert.match(await page.getByRole('status').innerText(),/Restored 4 practice commands/);
  assert.equal(await trader.inputValue(),'Alice');
  await openJournal(page);const saved=await download(page,'Export journal','journal.json');
  const other=await pageFor();await other.goto(origin,{waitUntil:'networkidle'});await openJournal(other);
  await other.getByLabel('Import journal', {exact:true}).setInputFiles({name:'journal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...saved,result:{balances:{Alice:999999999}}}))});
  await other.getByRole('status').filter({hasText:'Replayed 4 commands'}).waitFor();assert.match(await other.locator('.lz-footer').innerText(),/1,007,936 sats/);
  const before=await journal(other);
  await other.getByLabel('Import journal', {exact:true}).setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":2,"commands":[]}')});
  await other.getByRole('alert').waitFor();assert.deepEqual(await journal(other),before);
  check('Export/replay recalculates balances and invalid import preserves the current journal');
  const restarted=await download(other,'Export journal','restart-journal.json');assert.deepEqual(restarted.commands,saved.commands);
  assert.deepEqual(await journal(other),before);
  await verifyRestart(other,'restart-journal.json');
  assert.match(await other.locator('.lz-footer').innerText(),/1,000,000 sats/);assert.equal((await journal(other)).commands.length,0);
  check('A separate verified and confirmed restart clears practice');
  await other.getByRole('button',{name:'Trade',exact:true}).click();
  await other.getByRole('button',{name:'Place practice long',exact:true}).focus();await other.keyboard.press('Enter');
  await other.getByRole('group',{name:'Account views'}).getByRole('button',{name:'Orders',exact:true}).click();
  await other.getByRole('button',{name:'Cancel',exact:true}).focus();await other.keyboard.press('Enter');
  assert.equal((await journal(other)).commands.length,2);check('Keyboard order submission and cancellation release reserved margin');
  for(const width of [1440,768,741,390,320]) {await page.setViewportSize({width,height:950});const geometry=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));assert.equal(geometry.scrollWidth,width);
    assert.ok(await page.locator('.lz-market').evaluate(panel=>panel.scrollWidth<=panel.clientWidth), 'Market details must fit the panel at '+width+'px');
    report.layouts.push(geometry);await page.screenshot({path:join(output,`solo-${width}.png`),fullPage:true});}
  check('Solo layouts fit desktop, tablet and phone viewports');
  const corrupt=await pageFor();await corrupt.addInitScript(k=>sessionStorage.setItem(k,'{bad journal'),key);await corrupt.goto(origin,{waitUntil:'networkidle'});
  assert.match(await corrupt.getByRole('alert').innerText(),/could not be restored/);assert.match(await corrupt.locator('.lz-footer').innerText(),/1,000,000 sats/);
  assert.equal(await corrupt.locator('.lz-sample').count(),0);
  await openJournal(corrupt);
  const discard = () => corrupt.getByRole('button',{name:'Discard unreadable journal'}).click();
  await confirmRestart(corrupt, discard, /Discard the unreadable/, 'cancel');
  assert.equal(await corrupt.evaluate(k=>sessionStorage.getItem(k),key),'{bad journal');
  await confirmRestart(corrupt, discard, /Discard the unreadable/);
  assert.equal((await journal(corrupt)).commands.length,0);
  check('Corrupt stored journal offers an explicit fresh-session recovery');
  const blocked=await pageFor();await blocked.goto(origin,{waitUntil:'networkidle'});
  await blocked.evaluate(()=>{window.originalStorageWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('Storage test quota','QuotaExceededError');};});
  await blocked.getByRole('button',{name:'Place practice long',exact:true}).click();
  report.storageFailureMessage=await blocked.getByRole('alert').innerText();
  assert.match(report.storageFailureMessage,/Browser storage is unavailable/);
  assert.match(await blocked.locator('.lz-footer').innerText(),/1,000,000 sats/);assert.equal(await journal(blocked),null);
  await blocked.evaluate(()=>Storage.prototype.setItem=window.originalStorageWrite);
  await blocked.getByRole('button',{name:'Place practice long',exact:true}).click();assert.equal((await journal(blocked)).commands.length,1);
  check('Failed storage write preserves balances and a retry works after storage recovery');
  for(const finished of [page,other,corrupt,blocked])await finished.context().close();
  await browser.close();
  browser=await chromium.launch({headless:true,args:['--enable-features=WebMCP'],...(process.env.LAZER_BROWSER_CHANNEL?{channel:process.env.LAZER_BROWSER_CHANNEL}:{})});
  const legacy=await pageFor();const exchange=legacy.waitForResponse(r=>new URL(r.url()).pathname==='/api/exchange'&&r.request().method()==='GET');
  await legacy.goto(origin+'/legacy',{waitUntil:'domcontentloaded'});const response=await exchange;assert.equal(response.status(),200);const expected=await response.json();assert.equal(expected.authenticated,false);
  await legacy.waitForFunction(async()=>typeof document.modelContext?.getTools==='function'&&(await document.modelContext.getTools()).some(t=>t.name==='read_lazer'));
  const beforeNativeErrors=report.consoleErrors.length;
  report.nativeBrowser=browser.version();
  const validInput=webMcpArguments(report.nativeBrowser,{}), invalidInput=webMcpArguments(report.nativeBrowser,{unexpected:true});
  report.nativeInputEncoding=typeof validInput==='string'?'json-string':'object';
  const native=await legacy.evaluate(async({validInput,invalidInput})=>{const tools=await document.modelContext.getTools();const tool=tools.find(t=>t.name==='read_lazer');const result=await document.modelContext.executeTool(tool,validInput);let rejected=false;try{await document.modelContext.executeTool(tool,invalidInput);}catch{rejected=true;}return {result,rejected,count:tools.filter(t=>t.name==='read_lazer').length};},{validInput,invalidInput});
  let payload=typeof native.result==='string'?JSON.parse(native.result):native.result;if(payload?.content)payload=JSON.parse(payload.content.find(t=>t.type==='text').text);
  assert.equal(native.count,1);assert.equal(native.rejected,true);assert.equal(payload.network,'testnet4');assert.equal(payload.usdIsSimulated,true);assert.deepEqual(payload.state,expected);
  const nativeErrors=report.consoleErrors.slice(beforeNativeErrors);
  assert.ok(nativeErrors.every(m=>m==='WebMCP tool execution failed: Uncaught Error: Expected an empty object.'));
  report.expectedArgumentRejectionConsole=nativeErrors;
  check('Actual native WebMCP registration/invocation matches anonymous exchange GET and rejects extra arguments');
  const walletPage=await pageFor(), accounts=['Alice','Bob'].map(person=>({id:person,person,address:'tb1q-ui-fixture-'+person.toLowerCase(),availableSats:50000,reservedSats:0,availableUSD:100000000000}));
  let releaseQuote, quoteStarted;
  const quotePending=new Promise(resolve=>{quoteStarted=resolve;});
  await walletPage.route('**/api/exchange',async route=>{
    if(route.request().method()==='POST') {assert.equal(route.request().postDataJSON().action,'quote');quoteStarted();await new Promise(resolve=>{releaseQuote=resolve;});await route.fulfill({json:{fee:100}});}
    else await route.fulfill({json:{...expected,authenticated:true,accounts}});
  });
  await walletPage.goto(origin+'/legacy');
  const walletOpener=walletPage.locator('.account-card').filter({hasText:'Alice'}).getByRole('button',{name:'Deposit / Withdraw',exact:true});
  await walletOpener.click();
  const walletDialog=walletPage.getByRole('dialog');
  await walletDialog.getByRole('tab',{name:'Deposit',exact:true}).focus();
  await walletPage.keyboard.press('ArrowRight');
  await walletDialog.getByRole('tab',{name:'Withdraw',exact:true,selected:true}).waitFor();
  await walletPage.keyboard.press('ArrowLeft');
  await walletDialog.getByRole('tab',{name:'Deposit',exact:true,selected:true}).waitFor();
  await walletPage.keyboard.press('Escape');
  await walletDialog.waitFor({state:'hidden'});
  check('Synthetic wallet dialog switches tabs by keyboard and closes on Escape');
  for(const person of ['Alice','Bob']) {
    await walletPage.locator('.account-card').filter({hasText:person}).getByRole('button',{name:'Deposit / Withdraw',exact:true}).click();
    const code=QRCode.create('bitcoin:'+accounts.find(a=>a.person===person).address+'?label=Lazer%20Testnet%204'), image=walletPage.getByAltText('Testnet deposit address QR',{exact:true});
    await image.waitFor();
    const pixels=await image.evaluate(async(img,size)=>{await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=img.naturalWidth;const context=canvas.getContext('2d');context.drawImage(img,0,0);const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;return Array.from({length:size*size},(_,i)=>{const x=Math.floor((i%size+2.5)*canvas.width/(size+4)),y=Math.floor((Math.floor(i/size)+2.5)*canvas.height/(size+4));return pixels[(y*canvas.width+x)*4]<128?1:0;});},code.modules.size);
    assert.deepEqual(pixels,Array.from(code.modules.data));
    await walletPage.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
  }
  await walletPage.locator('.account-card').filter({hasText:'Alice'}).getByRole('button',{name:'Deposit / Withdraw',exact:true}).click();
  await walletPage.getByRole('tab',{name:'Withdraw',exact:true}).click();await walletPage.getByLabel('Bitcoin Core receiving address',{exact:true}).fill('tb1q-ui-destination');
  await walletPage.getByRole('button',{name:'Review withdrawal',exact:true}).click();await quotePending;
  await walletPage.getByLabel('Amount in satoshis',{exact:true}).fill('2000');await walletPage.getByLabel('Amount in satoshis',{exact:true}).fill('1000');releaseQuote();
  await walletPage.getByRole('button',{name:'Review withdrawal',exact:true}).waitFor({state:'visible'});
  await walletPage.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(button=>button.textContent==='Review withdrawal'&&!button.disabled));
  assert.equal(await walletPage.getByRole('button',{name:'Confirm and send test Bitcoin',exact:true}).count(),0);
  await walletPage.screenshot({path:join(output,'legacy-quote-input-change.png'),fullPage:false});
  check('Legacy QR follows the selected account; a late quote cannot survive changed-and-restored inputs (isolated UI responses)');
  await walletPage.context().close();
  await legacy.goto(origin+'/market');await legacy.getByRole('heading',{name:'Trade a test scenario together.',exact:true}).waitFor();
  assert.ok(!(await legacy.evaluate(async()=>(await document.modelContext.getTools()).map(t=>t.name))).includes('read_lazer'));
  check('Native legacy tool disappears after navigation');
  await legacy.getByRole('link',{name:'Sign in with ChatGPT',exact:true}).click();
  await legacy.getByRole('button',{name:'Open my room',exact:true}).waitFor();
  const create=legacy.waitForResponse(r=>new URL(r.url()).pathname==='/api/derivatives'&&r.request().method()==='POST');await legacy.getByRole('button',{name:'Open my room',exact:true}).click();
  const created=await create;assert.equal(created.status(),200);const room=(await created.json()).room;
  await legacy.reload();await legacy.getByRole('button',{name:'Export snapshot',exact:true}).waitFor();
  assert.equal((await legacy.evaluate(async()=>fetch('/api/derivatives').then(r=>r.json()))).room.id,room.id);
  await browser.close();await stop();await start();
  browser=await chromium.launch({headless:true,args:['--enable-features=WebMCP'],...(process.env.LAZER_BROWSER_CHANNEL?{channel:process.env.LAZER_BROWSER_CHANNEL}:{})});
  const resumed=await pageFor();await resumed.goto(origin+'/market');await resumed.getByRole('link',{name:'Sign in with ChatGPT',exact:true}).click();
  await resumed.getByRole('button',{name:'Export snapshot',exact:true}).waitFor();
  assert.equal((await resumed.evaluate(async()=>fetch('/api/derivatives').then(r=>r.json()))).room.id,room.id);
  check('Documented portable development sign-in creates a persistent room that survives framework restart');
  await browser.close();await stop();await cp(stateDirectory,join(stateRoot,'database-backup'),{recursive:true,errorOnExist:true});
  stateDirectory=join(stateRoot,'restored-database');await cp(join(stateRoot,'database-backup'),stateDirectory,{recursive:true,errorOnExist:true});
  await start();browser=await chromium.launch({headless:true,args:['--enable-features=WebMCP'],...(process.env.LAZER_BROWSER_CHANNEL?{channel:process.env.LAZER_BROWSER_CHANNEL}:{})});
  const restored=await pageFor();await restored.goto(origin+'/market');await restored.getByRole('link',{name:'Sign in with ChatGPT',exact:true}).click();
  await restored.getByRole('button',{name:'Export snapshot',exact:true}).waitFor();
  assert.deepEqual((await restored.evaluate(async()=>fetch('/api/derivatives').then(r=>r.json()))).room,room);
  check('Stopped local database backup restores exact room state in a separate directory');
  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.failedRequests,[]);
  assert.ok(report.consoleErrors.every(m=>/status of 401/.test(m)||report.expectedArgumentRejectionConsole.includes(m)),JSON.stringify(report.consoleErrors));
  check('No browser runtime failures or unexpected transport/console errors');report.passed=true;
} catch(error) {report.passed=false;report.error={name:error.name,message:error.message,stack:error.stack};process.exitCode=1;console.error(error.message);}
finally {await browser?.close();await stop();report.finishedAt=new Date().toISOString();await writeFile(join(output,'server.log'),log.join(''));await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');await writeFile(join(directory,'latest-run.txt'),output+'\n');console.log('Evidence: '+output);}
