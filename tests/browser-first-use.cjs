// 空の台帳から実際の画面で登録する。PHP・Playwright・Chromium は開発環境のものを使う。
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomBytes } = require('node:crypto');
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
  const initial = execFileSync(php, ['bin/setup.php'], { cwd: root, env, encoding: 'utf8' })
    .match(/初回パスワード\s+([a-f0-9]+)/)[1];
  server = spawn(php, ['-S', host, '-t', 'public'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch('http://' + host);
      return { base: 'http://' + host, initial };
    } catch {
      await sleep(80);
    }
  }
  throw Error('PHPの起動に失敗しました。');
}

async function login(base, id, initial) {
  const page = await browser.newPage({ viewport: desktop, locale: 'ja-JP' });
  page.setDefaultTimeout(6000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill(id);
  await page.locator('[name=password]').fill(initial);
  await button(page, 'ログイン').click();
  const password = randomBytes(16).toString('hex');
  await page.locator('[name=current]').fill(initial);
  await page.locator('[name=password]').fill(password);
  await page.locator('[name=confirm]').fill(password);
  await button(page, '変更してはじめる').click();
  await page.locator('body:not(.locked)').waitFor();
  return page;
}

async function test() {
  const { base, initial } = await start();
  browser = await chromium.launch({ executablePath: env.CHROMIUM || undefined, args: ['--no-sandbox'] });
  const admin = await login(base, 'admin', initial);
  const next = admin.locator('.setuprow[aria-current="step"] button');
  const setup = async (action, name) => {
    await next.filter({ hasText: action }).click();
    assert.equal(await dialog(admin).locator('[name=name]').inputValue(), '');
    await dialog(admin).locator('[name=name]').fill(name);
    await button(dialog(admin), '保存する').click();
    await dialog(admin).waitFor({ state: 'hidden' });
  };
  async function newAccount(id, role, dept = '') {
    await button(admin, '利用者を追加').click();
    await dialog(admin).locator('[name=login]').fill(id);
    await dialog(admin).locator('[name=name]').fill('試験' + role);
    await dialog(admin).locator('[name=role]').selectOption(role);
    if (role === '取りまとめ') await dialog(admin).locator('.depts').check();
    if (dept) await dialog(admin).locator('[name=dept]').selectOption({ label: dept });
    await button(dialog(admin), '保存する').click();
    const pw = await dialog(admin).locator('.pw').textContent();
    await button(dialog(admin), '控えました').click();
    return login(base, id, pw);
  }

  assert.equal(await next.count(), 1);
  await setup('課を追加', '図書課');
  await next.filter({ hasText: '利用者を追加' }).waitFor();
  const page = await newAccount('lead', '管理職');
  const list = page.locator('.listbody');
  assert.match(await list.textContent(), /管理者.*会議/);
  assert.equal(await page.locator('[data-act=add]').count(), 0);
  const waiting = await newAccount('waiting', '担当者');
  await setup('会期を追加', '12月定例会');
  await setup('会議を追加', '一般質問');
  await setup('議員を追加', '試験 太郎');
  await admin.locator('.setupintro [data-act=logout]').waitFor();
  assert.equal(await next.count(), 0);
  // 会議追加後、更新ボタンを経ずに検索した場合も、入力中の検索欄を残してメニューを更新する。
  await waiting.locator('#search').fill('図書館');
  await waiting.locator('.listhead .chip').waitFor();
  assert.ok(await waiting.locator('#sidebar [data-act=add]').isVisible());
  assert.ok(await waiting.locator('#search').evaluate((input) => document.activeElement === input));
  await waiting.close();
  const planner = await newAccount('plan', '取りまとめ');
  assert.equal(await planner.locator('[data-act=add]').count(), 0);
  await button(planner, '使い方').click();
  assert.doesNotMatch(await dialog(planner).textContent(), /案件を登録|進捗を記録/);
  console.log('PASS 管理者の初期設定、会議未登録、取りまとめの案内');

  await list.locator('[data-act=reload]').click();
  await list.locator('[data-act=add]').waitFor();
  assert.equal(await page.locator('.detail').count(), 0);
  await button(page, '会期の点検').click();
  await page.getByRole('heading', { name: '会期の点検' }).waitFor();
  assert.equal(await page.locator('#session option:checked').textContent(), '12月定例会');
  await button(page, '登録状況を更新').click();
  await dialog(page).getByText(/12月定例会/).waitFor();
  await button(dialog(page), 'キャンセル').click();
  await button(page, 'ホーム').click();
  await button(page, '要確認の条件を見る').click();
  await dialog(page).getByText(/7日以内/).waitFor();
  await page.keyboard.press('Escape');
  await list.locator('[data-act=add]').click();
  assert.equal(await dialog(page).locator('[name=m]').inputValue(), '0');
  const title = '図書館の開館時間の延長に伴う影響と予算について'.repeat(6);
  await dialog(page).locator('[name=title]').fill(title);
  await button(dialog(page), '仮登録する').click();
  const guide = page.locator('.draft-guide');
  await button(guide, '発言・答弁を記録').waitFor();
  await page.setViewportSize(mobile);
  const toast = await page.locator('#toast').boundingBox();
  const foot = await page.locator('.detailfoot').boundingBox();
  assert.ok(toast && toast.y + toast.height <= foot.y, '通知が操作ボタンと重なる');
  assert.ok(foot.y + foot.height <= mobile.height, '長い件名で操作ボタンが画面外に出る');
  await button(page, '件名の全文').click();
  assert.equal(await dialog(page).locator('p').textContent(), title);
  await page.keyboard.press('Escape');
  await button(page.locator('.detailfoot'), '進捗を記録').click();
  assert.deepEqual(await dialog(page).locator('[name=status] option').allTextContents(), ['仮登録']);
  await button(dialog(page), 'キャンセル').click();
  await planner.reload();
  await planner.locator('.dhead').waitFor();
  assert.equal(await planner.locator('.draft-guide, [data-act=update], [data-act=voice]').count(), 0);
  await page.setViewportSize(desktop);
  await button(page, 'ホーム').click();
  await button(page, '詳細を広げる').click();
  await button(page, '要確認の条件を見る').click();
  await page.keyboard.press('Escape');
  await page.locator('.metric[data-v=late]').click();
  await button(list, '要確認の案件に戻る').waitFor();
  assert.ok(await button(page, '並べ替え').isVisible());
  await button(list, '要確認の案件に戻る').click();
  await button(page, '絞り込み').click();
  await dialog(page).locator('[name=status]').selectOption('終結');
  await dialog(page).locator('[name=cat]').selectOption('focus');
  assert.equal(await dialog(page).locator('[name=status]').inputValue(), '');
  await dialog(page).locator('[name=status]').selectOption('終結');
  assert.equal(await dialog(page).locator('[name=cat]').inputValue(), 'all');
  await dialog(page).locator('[name=session]').selectOption({ label: '12月定例会' });
  await button(dialog(page), '適用する').click();
  await button(page, 'すべての案件の指定を解除').click();
  await button(guide, '発言・答弁を記録').waitFor();
  assert.deepEqual(await page.locator('.listhead .chip').allTextContents(), ['12月定例会']);
  await button(page, '12月定例会の指定を解除').click();
  await page.locator('.listhead .chip').waitFor({ state: 'detached' });
  console.log('PASS 詳細拡大時のヘルプ、終結条件の解除と会期の保持');

  // 検索結果が届くまでは、目の前の案件を編集できる。遅れて届いた0件の結果も破棄する。
  const search = page.locator('#search');
  let release;
  const hold = new Promise((resolve) => { release = resolve; });
  await page.route('**/api.php', async (route) => {
    if (route.request().postDataJSON().q === '該当なし') await hold;
    await route.continue();
  });
  const isSearch = (r) => r.url().endsWith('api.php') && r.postDataJSON().q === '該当なし';
  const pending = page.waitForRequest(isSearch);
  await search.fill('該当なし');
  await pending;
  const response = page.waitForResponse((r) => isSearch(r.request()));
  await button(guide, '発言・答弁を記録').click();
  release();
  await (await response).finished();
  await page.unroute('**/api.php');
  await button(dialog(page), 'キャンセル').click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.locator('.dhead h2').textContent(), title);
  await search.fill('一 二 三 四 五 六 七 八 九 十 十一');
  await page.locator('#toast').filter({ hasText: '検索語は10個以内にしてください。' }).waitFor();
  assert.equal(await page.locator('#sidebar .nav[aria-current=page]').textContent(), 'ホーム');
  await button(guide, '発言・答弁を記録').click();
  await button(dialog(page), 'キャンセル').click();
  console.log('PASS 検索中の操作と検索エラー後の案件選択');
  await page.setViewportSize(mobile);
  await list.locator('.caserow').click();
  await button(guide, '発言・答弁を記録').click();
  await dialog(page).locator('[name=m]').selectOption({ label: '試験 太郎' });
  await dialog(page).locator('[name=q]').fill('開館時間の延長は可能か');
  await button(dialog(page), '保存する').click();
  await guide.getByText(/進捗を記録/).waitFor();
  assert.equal(await page.locator('.detail article').count(), 1, '最初の発言を補完する');
  await button(page.locator('.detailfoot'), '進捗を記録').click();
  assert.equal(await dialog(page).locator('[name=status]').inputValue(), '対応中');
  await dialog(page).locator('[name=note]').fill('費用を調査中');
  await button(dialog(page), '記録する').click();
  await page.locator('.dhead').getByText('対応中', { exact: true }).waitFor();
  assert.equal(await guide.count(), 0);
  await page.setViewportSize(desktop);
  console.log('PASS 仮登録、既存の発言欄への記録、対応中への変更、狭い画面での通知');

  await button(page, 'ホーム').click();
  await button(list, '未終結の案件を見る').click();
  await list.locator('.caserow').waitFor();
  await page.locator('.metric[data-v=late]').click();
  await button(list, '要確認の案件に戻る').click();
  await button(list, '未終結の案件を見る').waitFor();
  // Chromiumで日本語変換を確定。確定後に別のキーを押さなくても検索されること。
  await page.locator('#search').focus();
  const input = await page.context().newCDPSession(page);
  await input.send('Input.imeSetComposition', { text: 'としょかん', selectionStart: 5, selectionEnd: 5 });
  await input.send('Input.insertText', { text: '図書館' });
  await page.locator('.listhead .chip').getByText('図書館', { exact: true }).waitFor();
  await list.locator('.caserow').waitFor();
  await input.detach();
  await page.locator('#search').fill('該当なし');
  await button(list, '検索語をクリア').waitFor();
  assert.equal(await page.locator('.detail').count(), 0);
  assert.equal(await page.locator('#sidebar .nav[aria-current=page]').textContent(), '案件一覧');
  await button(list, '検索語をクリア').click();
  await list.locator('.caserow').waitFor();
  await button(page, '絞り込み').click();
  await dialog(page).locator('[name=cat]').selectOption('late');
  await button(dialog(page), '適用する').click();
  await button(list, '絞り込みを解除').click();
  await list.locator('.caserow').waitFor();
  console.log('PASS ホーム集計の切替、日本語入力の確定、検索と絞り込みの解除');

  // 最後の1件をブックマークから外しても、操作した案件の詳細は自分で戻るまで維持する。
  await button(page, 'ブックマークに追加').click();
  await button(page, 'ブックマークを解除').waitFor();
  await button(page, 'ブックマーク').click();
  await page.getByRole('heading', { name: 'ブックマーク', exact: true }).waitFor();
  await button(page, 'ブックマークを解除').click();
  await page.locator('.retained').waitFor();
  assert.equal(await page.locator('.dhead h2').textContent(), title);
  await button(page.locator('.retained'), '一覧に戻る').click();
  await page.locator('.detail').waitFor({ state: 'detached' });
  await button(list, '案件一覧を見る').click();
  await list.locator('.caserow').waitFor();

  await button(admin, '課を追加').click();
  await dialog(admin).locator('[name=name]').fill('財政課');
  await button(dialog(admin), '保存する').click();
  await button(admin, '所属課を確認').waitFor();
  const receiver = await newAccount('staff', '担当者', '財政課');
  await page.reload();
  await button(list, '未終結の案件を見る').click();
  await button(page, '他課に依頼').click();
  await dialog(page).locator('[name=job]').fill('経費の試算をお願いします');
  await button(dialog(page), '依頼を登録').click();
  await dialog(page).waitFor({ state: 'hidden' });
  await receiver.reload();
  await button(receiver.locator('.listbody'), '依頼・回答を見る').click();
  await button(receiver, '引き受ける').waitFor();
  await receiver.locator('[data-act=jumpTask]').click();
  await receiver.locator('.dhead').waitFor();
  assert.equal(await receiver.locator('.draft-guide, [data-act=update], [data-act=voice]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS 一覧0件時の詳細保持、協力課のホームから依頼への移動');
}

test().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await browser?.close();
  server?.kill();
  rmSync(data, { recursive: true, force: true });
});
