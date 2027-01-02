const { chromium } = require('playwright');
const assert = require('node:assert/strict');
module.exports = async (url) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e);
    console.error(e.message);
  });
  p.setDefaultTimeout(3500);
  const click = (a) =>
    p
      .locator('[data-a="' + a + '"]:visible')
      .first()
      .click();
  const count = (n) =>
    p
      .locator('#needed')
      .filter({ hasText: n + '件' })
      .waitFor();
  const submit = async (f) => {
    await p.click(f + ' button.primary');
    await p.waitForSelector('body:not(.busy)');
  };
  try {
    await p.goto(url);
    await count(1);
    for (const dept of ['教育課', '協力1課', '協力2課', '協力3課']) {
      await p.selectOption('[data-filter=dept]', { label: dept });
      assert.equal(await p.locator('tbody [data-case]').count(), dept === '協力3課' ? 0 : 1);
    }
    await p.selectOption('[data-filter=dept]', { label: '協力1課' });
    await click('needed');
    await p.click('[data-col=created]');
    await click('cards');
    assert.equal(await p.inputValue('.order'), 'created');
    await click('detail');
    assert.match(await p.innerText('.subnames'), /協力1課、協力2課/);
    await click('close');
    await click('progress');
    await p.fill('dialog [name=note]', '現地確認');
    await submit('dialog [data-f=log]');
    await count(0);
    await p.reload();
    await p.waitForSelector('.card');
    await click('list');
    await click('detail');
    await click('flag');
    await count(1);
    const other = await browser.newPage();
    await other.goto(url);
    await other.click('[data-a=line]', { timeout: 4000 });
    await other.fill('.inline input[name=note]', '別の部署');
    await click('line');
    await p.fill('.inline [name=note]', '報告済み');
    await submit('.inline');
    await count(0);
    await other.click('.inline button.primary');
    await other.waitForSelector('.error', { timeout: 4000 });
    assert.equal(await other.inputValue('.inline input[name=note]'), '別の部署');
    await other.reload();
    await other.waitForSelector('#needed');
    assert.match(await other.innerText('#needed'), /0件/);
    await click('settings');
    for (const [i, name] of [
      [1, '道路課'],
      [2, '佐藤 次郎'],
    ]) {
      await p.click('[data-a=setting][data-id="' + i + '"]');
      await p.fill('form [name=name]', name);
      if (i === 2) assert.equal(await p.inputValue('[name=abbr]'), '佐藤');
      await submit('[data-f=master]');
      await p.locator('.record').filter({ hasText: name }).waitFor();
    }
    await click('close');
    await click('add');
    await p.fill('dialog [name=title]', '公園');
    await click('newMeet');
    await p.fill('#ask [name=name]', '臨時会');
    await submit('#ask form');
    assert.equal(await p.inputValue('dialog [name=title]'), '公園');
    assert.equal(await p.innerText('dialog [name=meet] option:checked'), '臨時会');
    await p.selectOption('dialog [name=dept]', { label: '道路課' });
    await p.click('.subs summary');
    const subs = p.locator('[name=subs]:enabled');
    for (let i = 1; i <= 10; i++) await subs.nth(i - 1).check();
    assert.equal(await p.locator('[name=subs]:enabled:not(:checked)').count(), 0);
    await p.check('[name=needed]');
    await submit('[data-f=save]');
    await count(1);
    await p.locator('tbody [data-a=detail]').filter({ hasText: '公園' }).click();
    await p.fill('.detail textarea', '協議しました');
    await submit('.detail form');
    await count(0);
    await click('close');
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 1440, height: 900 });
    await click('cards');
    await p.fill('.quick [name=title]', '担当未定の案件');
    await submit('.quick form');
    await p.locator('.card').filter({ hasText: '担当未定の案件' }).waitFor();
    await p.reload();
    await p.waitForSelector('.card');
    assert.equal(await p.locator('.card').count(), 3);
    await click('list');
    await p.click('[data-col=created]');
    assert.deepEqual(await p.locator('tbody .bare').allTextContents(), ['通学路', '公園', '担当未定の案件']);
    await p.click('[data-col=created]');
    assert.equal(await p.locator('tbody .bare').first().innerText(), '担当未定の案件');
    await p.fill('.find input', '公園');
    assert.equal(await p.locator('tbody tr').count(), 1);
    await click('detail');
    await click('delete');
    await click('deleteYes');
    await p.click('[data-a=tab][data-id="2"]');
    await click('restore');
    await p.click('[data-a=tab][data-id="0"]');
    await p.waitForSelector('tbody [data-case]');
    assert.deepEqual(errors, []);
    console.log('Chromium OK');
  } catch (e) {
    console.error((await p.innerText('body')).slice(-600));
    throw e;
  } finally {
    await browser.close();
  }
};
