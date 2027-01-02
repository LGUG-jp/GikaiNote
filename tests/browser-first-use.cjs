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
    await other.fill('.inline [name=note]', '別の部署');
    await click('line');
    await p.fill('.inline [name=note]', '報告済み');
    await submit('.inline');
    await count(0);
    await other.click('.inline button.primary');
    await other.waitForSelector('.error', { timeout: 4000 });
    assert.equal(await other.inputValue('.inline [name=note]'), '別の部署');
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
    await p.fill('.detail form[data-f=log] textarea', '協議しました');
    await submit('.detail form[data-f=log]');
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
    // 回帰1: 進捗要記入2件で絞り込み、1件目を詳細で記録した後に2件目へ進める
    await p.click('[data-a=clear]');
    for (const title of ['通学路', '公園']) {
      await p.locator('tbody [data-a=detail]').filter({ hasText: title }).click();
      await click('flag');
    }
    await count(2);
    await click('needed');
    assert.equal(await p.locator('tbody [data-case]').count(), 2);
    const orderedTitles = await p.locator('tbody .bare').allTextContents();
    await p.locator('tbody [data-a=detail]').first().click();
    assert.match(await p.innerText('.detail .top'), /1 \/ 2/);
    await p.fill('.detail form[data-f=log] textarea', '1件目の進捗');
    await submit('.detail form[data-f=log]');
    await p.locator('.detail p[role=status]').filter({ hasText: '記録しました' }).waitFor();
    assert.match(await p.innerText('.detail .top'), /1 \/ 2/);
    await p.locator('.detail [aria-label="次の案件"]').click();
    assert.match(await p.innerText('.detail .top'), /2 \/ 2/);
    assert.equal(await p.innerText('.detail h2'), orderedTitles[1]);
    await p.fill('.detail form[data-f=log] textarea', '2件目の進捗');
    await submit('.detail form[data-f=log]');
    await click('close');
    await count(0);
    await p.click('[data-a=clear]');

    // 回帰2: 未保存の進捗がある状態で完了を押すと確認が出て、元に戻すで下書きも復元される
    await p.locator('tbody [data-a=detail]').filter({ hasText: '公園' }).click();
    await p.fill('.detail form[data-f=log] textarea', '未保存の進捗メモ');
    await p.fill('.detail [name=due]', '2031-05-01');
    await p.locator('.detail [data-a=finish]').click();
    await p.locator('#ask .confirm').filter({ hasText: '未保存の進捗があります' }).waitFor();
    await p.click('#ask [data-a=cancel]');
    assert.equal(await p.inputValue('.detail form[data-f=log] textarea'), '未保存の進捗メモ');
    assert.equal(await p.inputValue('.detail [name=due]'), '2031-05-01');
    await p.locator('.detail [data-a=finish]').click();
    await p.click('#ask [data-a=finishYes]');
    await p.waitForSelector('body:not(.busy)');
    await p.locator('#toast [data-a=undo]').click();
    await p.waitForSelector('body:not(.busy)');
    await p.locator('tbody [data-a=detail]').filter({ hasText: '公園' }).click();
    assert.equal(await p.inputValue('.detail form[data-f=log] textarea'), '未保存の進捗メモ');
    assert.equal(await p.inputValue('.detail [name=due]'), '2031-05-01');
    await p.fill('.detail form[data-f=log] textarea', '');
    await p.fill('.detail [name=due]', '');
    await click('close');

    // 回帰3: サーバー登録後に応答だけ落ちた再送で二重登録されず、入力変更後は新規登録できる
    const beforeCount = await p.locator('tbody [data-case]').count();
    let dropOnce = true;
    await p.route('**/api.php', async (route) => {
      const body = route.request().postData() || '';
      if (dropOnce && body.includes('"op":"save"')) {
        dropOnce = false;
        await route.fetch();
        return route.abort('failed');
      }
      return route.continue();
    });
    await click('add');
    await p.fill('dialog [name=title]', '再送テスト案件');
    await submit('[data-f=save]');
    await p.waitForSelector('dialog .error');
    await p.click('dialog .subs summary');
    await p.fill('dialog .subs [type=search]', '道路');
    await submit('[data-f=save]');
    await p.locator('dialog .error').filter({ hasText: '保存済み' }).waitFor();
    await p.fill('dialog [name=title]', '再送テスト案件・別件');
    await submit('[data-f=save]');
    await p.unroute('**/api.php');
    await p.reload();
    await p.waitForSelector('tbody [data-case]');
    assert.equal(await p.locator('tbody [data-case]').count(), beforeCount + 2);
    assert.equal(await p.locator('tbody .bare').filter({ hasText: /^再送テスト案件$/ }).count(), 1);
    assert.equal(await p.locator('tbody .bare').filter({ hasText: /^再送テスト案件・別件$/ }).count(), 1);

    // 回帰4: 一覧の追記と詳細を往復したとき複数行の下書きと次回確認日が改行ごと一覧側へ同期・保存される
    const row = p.locator('tbody tr[data-case]').filter({ hasText: '公園' });
    await row.locator('[data-a=line]').click();
    await p.fill('.inline [name=note]', '調査中');
    await row.locator('[data-a=detail]').click();
    assert.equal(await p.inputValue('.detail form[data-f=log] textarea'), '調査中');
    const multiline = '対象の管理番号（各行1件）\n104\n205';
    await p.fill('.detail form[data-f=log] textarea', multiline);
    await p.fill('.detail [name=due]', '2031-06-15');
    await p.keyboard.press('Escape');
    assert.equal(await p.inputValue('.inline [name=note]'), multiline);
    assert.equal(await p.inputValue('.inline [name=due]'), '2031-06-15');
    await submit('.inline');
    await p.reload();
    await p.waitForSelector('tbody [data-case]');
    await p.locator('tbody [data-a=detail]').filter({ hasText: '公園' }).click();
    assert.equal(await p.locator('.detail .timeline .event p').first().textContent(), multiline + ' 次回確認日を2031-06-15に変更');
    assert.match(await p.innerText('.detail'), /2031\/06\/15/);
    await click('close');

    // 回帰5: Issue #25 自由メモの保存・保持・検索・「進捗要記入」非解除、「進捗・対応を記録」文言、タブ横配置
    assert.equal(await p.locator('.filters #needed').count(), 1);
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路' }).click();
    assert.match(await p.innerText('.detail form[data-f=log]'), /進捗・対応を記録/);
    await click('flag');
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路' }).click();
    await p.fill('.detail form[data-f=memo] [name=memo]', '共有フォルダ 2027/通学路');
    await p.click('.detail form[data-f=memo] button.soft');
    await p.locator('.detail p[role=status]').filter({ hasText: 'メモを保存しました' }).waitFor();
    await click('close');
    await p.reload();
    await p.waitForSelector('tbody [data-case]');
    await count(1);
    await p.fill('.find input', '共有フォルダ');
    assert.equal(await p.locator('tbody [data-case]').count(), 1);
    await p.locator('tbody [data-a=detail]').first().click();
    assert.equal(await p.inputValue('.detail form[data-f=memo] [name=memo]'), '共有フォルダ 2027/通学路');
    await click('flag');
    await p.click('[data-a=clear]');
    // 回帰6: 詳細でメモを下書きしたまま編集→件名変更保存しても下書きが引き継がれて保存される
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路' }).click();
    await p.fill('.detail form[data-f=memo] [name=memo]', '編集画面へ引き継ぐメモ');
    await p.locator('.detail [data-a=edit]').click();
    assert.equal(await p.inputValue('dialog form[data-f=save] [name=memo]'), '編集画面へ引き継ぐメモ');
    await p.fill('dialog form[data-f=save] [name=title]', '通学路（改）');
    await submit('dialog form[data-f=save]');
    assert.equal(await p.inputValue('.detail form[data-f=memo] [name=memo]'), '編集画面へ引き継ぐメモ');
    await click('close');
    await p.reload();
    await p.waitForSelector('tbody [data-case]');
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路（改）' }).click();
    assert.equal(await p.inputValue('.detail form[data-f=memo] [name=memo]'), '編集画面へ引き継ぐメモ');

    // 回帰7: メモ保存の応答待ち中は入力欄がreadOnlyになり追記分が消失しない
    let releaseMemo;
    const memoHeld = new Promise((resolve) => {
      releaseMemo = resolve;
    });
    let holdOnce = true;
    await p.route('**/api.php', async (route) => {
      const body = route.request().postData() || '';
      if (holdOnce && body.includes('"op":"memo"')) {
        holdOnce = false;
        const resp = await route.fetch();
        await memoHeld;
        return route.fulfill({ response: resp });
      }
      return route.continue();
    });
    await p.fill('.detail form[data-f=memo] [name=memo]', '応答待ち確認メモ');
    await p.click('.detail form[data-f=memo] button.soft');
    await p.waitForSelector('.detail form[data-f=memo] [name=memo][readonly]');
    await p.locator('.detail form[data-f=memo] [name=memo]').pressSequentially('・追記');
    assert.equal(await p.inputValue('.detail form[data-f=memo] [name=memo]'), '応答待ち確認メモ');
    releaseMemo();
    await p.locator('.detail p[role=status]').filter({ hasText: 'メモを保存しました' }).waitFor();
    await p.waitForSelector('.detail form[data-f=memo] [name=memo]:not([readonly])');
    assert.equal(await p.inputValue('.detail form[data-f=memo] [name=memo]'), '応答待ち確認メモ');
    await p.unroute('**/api.php');
    await click('close');

    // 回帰8: メモ注記なし・長文メモの「さらに表示／折りたたむ」・欄内スクロールなし・クリックで即編集
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路（改）' }).click();
    assert.ok(!(await p.innerText('.detail .memoBox')).includes('進捗・対応の経過とは別に常時表示されます'));
    const longMemo = Array.from({ length: 20 }, (_, i) => `折衝記録の補足メモ行${i + 1}：資料共有と確認事項`).join('\n');
    await p.fill('.detail form[data-f=memo] [name=memo]', longMemo);
    await p.click('.detail form[data-f=memo] button.soft');
    await p.locator('.detail p[role=status]').filter({ hasText: 'メモを保存しました' }).waitFor();
    const toggle = p.locator('.detail .memoToggle');
    await toggle.waitFor({ state: 'visible' });
    assert.equal(await toggle.innerText(), 'さらに表示');
    const collapsedH = await p.locator('.detail form[data-f=memo] [name=memo]').evaluate((el) => el.clientHeight);
    assert.ok(collapsedH <= 182);
    await toggle.click();
    assert.equal(await toggle.innerText(), '折りたたむ');
    const expanded = await p.locator('.detail form[data-f=memo] [name=memo]').evaluate((el) => ({
      client: el.clientHeight,
      scroll: el.scrollHeight,
    }));
    assert.ok(expanded.client > collapsedH);
    assert.ok(expanded.client >= expanded.scroll);
    await toggle.click();
    assert.equal(await toggle.innerText(), 'さらに表示');
    await p.locator('.detail form[data-f=memo] [name=memo]').click();
    assert.equal(await toggle.innerText(), '折りたたむ');
    await click('close');

    // 回帰9: サロゲートペア含む10,000字は切り捨てられず保存でき、10,001字は全文を欄に残してエラー表示
    await p.locator('tbody [data-a=detail]').filter({ hasText: '通学路（改）' }).click();
    await p.locator('.detail [data-a=edit]').click();
    const overText = 'あ'.repeat(10000) + '終';
    await p.fill('dialog form[data-f=save] [name=reply]', overText);
    await p.click('dialog form[data-f=save] button.primary');
    await p.locator('dialog form[data-f=save] .hint').filter({ hasText: '10,000文字以内' }).waitFor();
    assert.equal(await p.inputValue('dialog form[data-f=save] [name=reply]'), overText);
    const exact10k = 'あ'.repeat(9998) + '𠮷終';
    await p.fill('dialog form[data-f=save] [name=reply]', exact10k);
    await submit('dialog form[data-f=save]');
    assert.ok((await p.innerText('.detail details')).endsWith('𠮷終'));
    await click('close');

    // 回帰10: 詳細を開いたまま表示幅を狭めてもメモの高さと「さらに表示」が自動再計算される
    await p.setViewportSize({ width: 1366, height: 900 });
    await p.locator('tbody [data-a=detail]').filter({ hasText: '公園' }).click();
    const mediumMemo = '幅変化テスト用のメモ本文です。'.repeat(7);
    await p.fill('.detail form[data-f=memo] [name=memo]', mediumMemo);
    await p.click('.detail form[data-f=memo] button.soft');
    await p.locator('.detail p[role=status]').filter({ hasText: 'メモを保存しました' }).waitFor();
    assert.equal(await p.locator('.detail .memoToggle').isHidden(), true);
    await p.setViewportSize({ width: 320, height: 700 });
    await p.locator('.detail .memoToggle').waitFor({ state: 'visible' });
    assert.equal(await p.locator('.detail .memoToggle').innerText(), 'さらに表示');
    await p.locator('.detail .memoToggle').click();
    assert.equal(await p.locator('.detail .memoToggle').innerText(), '折りたたむ');
    await click('close');
    await p.setViewportSize({ width: 1440, height: 900 });

    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.setViewportSize({ width: 320, height: 700 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('Chromium OK');
  } catch (e) {
    console.error((await p.innerText('body')).slice(-600));
    throw e;
  } finally {
    await browser.close();
  }
};
