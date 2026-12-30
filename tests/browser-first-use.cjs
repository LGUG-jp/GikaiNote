// 空の台帳から実際の画面で登録する。PHP・Playwright・Chromium は開発環境のものを使う。
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createServer } = require('node:net');
const { setTimeout: sleep } = require('node:timers/promises');
const assert = require('node:assert/strict');

const root = join(__dirname, '..'), data = mkdtempSync(join(tmpdir(), 'gikai-first-'));
const env = { ...process.env, GIKAI_DATA: data }, php = env.PHP || 'php';
const desktop = { width: 1366, height: 640 }, mobile = { width: 390, height: 844 };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const errors = [];
let server, browser;

async function start() {
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const host = '127.0.0.1:' + listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  execFileSync(php, ['bin/setup.php'], { cwd: root, env, encoding: 'utf8' })
  server = spawn(php, ['-S', host, '-t', 'public'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch('http://' + host);
      return { base: 'http://' + host };
    } catch {
      await sleep(80);
    }
  }
  throw Error('PHPの起動に失敗しました。');
}

async function test(){
  const {base}=await start();
  browser=await chromium.launch({executablePath:env.CHROMIUM||undefined,args:['--no-sandbox']});
  const open=async viewport=>{
    const page=await browser.newPage({viewport,locale:'ja-JP'});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
    page.setDefaultTimeout(3000);
    await page.goto(base);
    await page.locator('.metric').first().waitFor();
    assert.equal(await page.locator('.metric:visible').count(),4);
    return page;
  };
  const p=await open(desktop);
  const field=name=>p.locator('#dialog [name='+name+']');
  const click=name=>button(dialog(p),name).click();
  try {
    await p.locator('.case-start [data-act=add]').click();
    await field('title').fill('図書館の開館時間');
    await click('会議を追加');
    await field('name').fill('一般質問');
    await field('termName').fill('12月定例会');
    await click('保存する');
    await field('title').waitFor();
    assert.equal(await field('title').inputValue(),'図書館の開館時間');
    await dialog(p).locator('summary').click();
    await click('課を追加');
    await field('name').fill('教育課');
    await click('保存する');
    await field('owner').fill('田中');
    await click('仮登録する');
    await p.locator('.draft-guide').waitFor();
    await p.locator('.draft-guide [data-act=voice]').click();
    await field('q').fill('延長を検討できますか');
    await click('議員を追加');
    assert.equal(await p.locator('#dialogTitle').textContent(),'議員を追加');
    assert.equal(await field('name').inputValue(),'');
    await field('name').fill('中村');
    await click('保存する');
    await field('q').waitFor();
    assert.equal(await field('q').inputValue(),'延長を検討できますか');
    assert.equal(await field('m').inputValue(),'1');
    await dialog(p).locator('[type=submit]').click();
    await p.waitForFunction(()=>current().events[0].m===1);
    await p.locator('[data-act=star]').first().click();
    await p.waitForFunction(()=>board.items[0]?.star);
    const q=await open(mobile);
    await q.locator('.caserow').first().click();
    await q.locator('.draft-guide').waitFor();
    assert.equal(await q.evaluate(()=>current().star),false);
    await p.locator('.detailfoot [data-act=update]').click();
    await field('type').selectOption('共有メモのみ');
    await field('memo').fill('未保存の入力');
    await q.locator('.detailfoot [data-act=update]').click();
    await q.locator('[name=type]').selectOption('共有メモのみ');
    await q.locator('[name=memo]').fill('変更確認');
    await q.locator('dialog [type=submit]').click();
    await q.getByText('変更確認',{exact:true}).waitFor();
    await dialog(p).locator('[type=submit]').click();
    await p.locator('#err a').waitFor();
    assert.equal(await field('memo').inputValue(),'未保存の入力');
    await p.reload();
    await p.getByText('変更確認',{exact:true}).waitFor();
    for(const key of ['requests','members','audit','saved','cases','home']){
      await p.locator('#sidebar .nav[data-v="'+key+'"]').first().click();
      await p.locator('.nav.active[data-v="'+key+'"]').waitFor();
    }
    await p.locator('#header [data-act=settings]').click();
    await click('議員を追加');
    assert.equal(await p.locator('#dialogTitle').textContent(),'議員を追加');
    assert.equal(await field('name').inputValue(),'');
    await click('保存する');
    assert.equal(await p.locator('#dialogTitle').textContent(),'議員を追加');
    assert.equal(await field('name').evaluate(el=>el.validity.valueMissing),true);
    await field('name').fill('佐藤');
    await click('保存する');
    await button(dialog(p),'佐藤').waitFor();
    await click('佐藤');
    assert.equal(await p.locator('#dialogTitle').textContent(),'議員を変更');
    assert.equal(await field('name').inputValue(),'佐藤');
    await click('キャンセル');
    await p.locator('#header [data-act=settings]').click();
    await click('会派を追加');
    assert.equal(await p.locator('#dialogTitle').textContent(),'会派を追加');
    assert.equal(await field('name').inputValue(),'');
    await click('保存する');
    assert.equal(await p.locator('#dialogTitle').textContent(),'会派を追加');
    assert.equal(await field('name').evaluate(el=>el.validity.valueMissing),true);
    await field('name').fill('新政会');
    await click('保存する');
    await button(dialog(p),'新政会').waitFor();
    assert.deepEqual(errors,[]);
    console.log('desktop and mobile OK');
  } catch(e) {
    for(const page of browser.contexts().flatMap(c=>c.pages())) console.log((await page.locator('body').innerText()).slice(-400));
    throw e;
  }
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await browser?.close(); server?.kill(); rmSync(data,{recursive:true,force:true});
});
