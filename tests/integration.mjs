// Node.js 20+, PHP 8.3+。一時ディレクトリ専用。既設のDBには接続しない。
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:net';
import vm from 'node:vm';
const folder = mkdtempSync(join(tmpdir(), 'gikai-regression-')),
  root = fileURLToPath(new URL('../', import.meta.url)),
  php = process.env.PHP || 'php';
const main = join(folder, 'data'),
  restore = join(folder, 'restore'),
  backup = join(folder, 'backup');
mkdirSync(backup);
const env = (dir) => ({ ...process.env, GIKAI_DATA: dir, PHP_CLI_SERVER_WORKERS: '' });
const run = (dir, ...args) => execFileSync(php, args, { env: env(dir), cwd: root, encoding: 'utf8' });
const key = () => randomBytes(16).toString('hex');
let srv,
  url,
  checks = 0;
async function start(dir) {
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  url = `http://127.0.0.1:${port}/api.php`;
  const config = env(dir);
  delete config.PHP_CLI_SERVER_WORKERS;
  srv = spawn(php, ['-S', '127.0.0.1:' + port, '-t', 'public'], {
    cwd: root,
    env: config,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  srv.stderr.on('data', (data) => {
    if (/Warning|Fatal|Notice|Deprecated|Exception/.test(data)) console.error(String(data));
  });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url.slice(0, -7));
      return;
    } catch {
      await sleep(80);
    }
  }
  throw Error('PHPの起動に失敗しました。');
}
function client(shared = null) {
  const state = shared || { csrf: '', cookie: '' };
  const fn = async (op, data = {}, status = 200) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'X-Gikai': '1', 'X-CSRF': state.csrf, 'Content-Type': 'application/json', cookie: state.cookie },
      body: JSON.stringify({ token: key(), ...data, op }),
    });
    const v = await response.json();
    assert.equal(
      response.status,
      status,
      op + ' expected ' + status + ' actual ' + response.status + ' ' + (v.error || ''),
    );
    state.csrf = v.csrf ?? state.csrf;
    delete v.csrf;
    const raw = response.headers.get('set-cookie');
    if (raw) state.cookie = raw.split(';')[0];
    checks++;
    return v;
  };
  fn.state = state;
  return fn;
}
const secrets = {};
async function sign(id, pw) {
  const api = client();
  await api('session');
  const { user } = await api('login', { login: id, password: pw || secrets[id] });
  if (user.mustChange) {
    await api('boot').then((r) => assert.ok(!r.users));
    secrets[id] = key();
    await api('password', { current: pw, password: secrets[id] });
  }
  return api;
}
const ref = (c) => ({ id: c.id, version: c.version });
const detail = async (api, id) => (await api('detail', { id })).item;
const noPrivate = (v) =>
  assert.doesNotMatch(JSON.stringify(v), /部内機密|保管経路|決裁案原本|説明限定|非共有資料/);
async function scenarios() {
  const pw = run(main, 'bin/setup.php').match(/初回パスワード\s+([a-f0-9]+)/)[1];
  await start(main);
  const admin = await sign('admin', pw);
  await admin('view', { page: 'home' }, 403);
  const { today } = await admin('boot');
  const next = new Date(Date.parse(today) + 86400000 * 4).toISOString().slice(0, 10);
  const prev = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const d = (await admin('department', { name: '生涯学習課' })).id,
    fin = (await admin('department', { name: '財政課' })).id,
    other = (await admin('department', { name: '企画課' })).id;
  const staff = {};
  async function createUser(login, role, dept) {
    const r = await admin('user', { login, name: login + ' 職員', role, dept, depts: [d] });
    staff[login] = r.id;
    return sign(login, r.password);
  }
  const host = await createUser('owner', '管理職', d),
    member = await createUser('writer', '担当者', d);
  const finance = await createUser('finance', '管理職', fin),
    arranger = await createUser('plan', '取りまとめ'),
    outside = await createUser('other', '管理職', other);
  const m = (await admin('member', { name: '佐藤 明子', party: 1 })).id;
  const party = (await admin('party', { name: '市民の会' })).id;
  const term = (await admin('term', { name: '12月定例会', due: next, depts: [d, fin, other] })).id;
  const meet = (await admin('meeting', { term, held: today, name: '一般質問' })).id;
  const committee = (await admin('meeting', { term, held: prev, name: '文教委員会' })).id;
  const initial = { title: '市立図書館の開館時間', meet, m, token: key() };
  const saved = await host('create', initial);
  const id = saved.id;
  await host('create', initial, 409);
  let c = await detail(host, id);
  assert.equal(c.next, '答弁と担当を確認');
  assert.equal(c.nd, new Date(Date.parse(today) + 86400000 * 3).toISOString().slice(0, 10));
  await outside('detail', { id }, 404);
  await admin('detail', { id }, 404);
  await arranger('detail', { id });
  const secret = '部内機密';
  const speech = {
    meet,
    m,
    party: 1,
    kind: '質問',
    q: '開館時間を延長できませんか',
    a: '調査と報告を行います',
    promises: [
      { type: '調査', due: prev },
      { type: '報告', due: next },
    ],
    explain: '要説明',
    exDate: next,
    source: '保管経路',
    draftText: '決裁案原本',
  };
  const first = await host('speech', { ...ref(c), index: 0, ...speech });
  await host('update', { ...ref(c), type: '課内メモのみ', memo: '古い値' }, 409);
  await member('finish', first, 403);
  const move = {
    type: '進捗あり',
    note: '調査中です',
    nd: today,
    next: '経費を試算する',
    status: '対応中',
    memo: secret,
  };
  await host('update', { ...first, ...move, status: '保留' }, 422);
  await host('update', { ...first, ...move });
  c = await detail(host, id);
  const home = await host('view', { page: 'home', cat: 'focus' });
  assert.equal(home.total, 1);
  assert.equal(home.counts.late, 1);
  assert.equal(home.counts.today, 1);
  assert.equal((await host('view', { page: 'cases', cat: 'soon' })).total, 1);
  const sub = await host('create', {
    sourceId: id,
    sourceVersion: c.version,
    index: 0,
    title: '同じ発言の別論点',
  });
  assert.equal((await detail(host, sub.id)).events[0].sid, c.events[0].sid);
  await host('cancel', { ...sub, target: '', reason: '試験用の取消' });
  const mark = (await host('view', { page: 'audit', session: term })).checks[0];
  await host('termCheck', { term, version: mark.version, value: '登録済' });
  await admin('member', { id: m, version: 1, name: '佐藤 明子', party });
  await host('speech', {
    ...ref(c),
    kind: '要望',
    meet: committee,
    m,
    party,
    q: '利用者に周知してほしい',
    explain: '不要',
    why: '個別説明は不要',
  });
  assert.equal((await host('view', { page: 'audit', session: term })).checks[0].value, '未確認');
  assert.equal(
    (await host('view', { page: 'cases', filters: { member: m, party: 1, meet: '文教委員会' } })).total,
    0,
  );
  assert.equal(
    (await host('view', { page: 'cases', filters: { member: m, party, meet: '文教委員会' } })).total,
    1,
  );
  c = await detail(host, id);
  assert.equal(c.events[0].partyName, '無所属');
  const a = await host('request', { ...ref(c), dept: fin, job: '費用試算', due: next });
  const b = await host('request', { ...a, dept: other, job: '非共有資料', due: next });
  for (const api of [arranger, finance]) {
    noPrivate(await detail(api, id));
    await api('history', { id }, 403);
    await api('changes', { id, version: 3 }, 403);
    const r = await api('view', { page: 'cases', q: secret });
    assert.equal(r.total, 0);
    noPrivate(await api('view', { page: 'cases' }));
    await api('update', { ...b, ...move }, 403);
  }
  assert.equal((await finance('view', { page: 'requests', req: 'in' })).items[0].seq, 0);
  await finance('task', { ...b, index: 1, step: 'take' }, 403);
  const accepted = await finance('task', { ...b, index: 0, step: 'take' });
  const replied = await finance('task', { ...accepted, index: 0, step: 'reply', msg: '年間120万円' });
  const checked = await host('task', { ...replied, index: 0, step: 'check' });
  assert.equal((await detail(host, id)).tasks[1].state, '未引受');
  const done = await host('task', { ...checked, index: 1, step: 'cancel', msg: '不要になったため' });
  await outside('detail', { id }, 404);
  const finish = { decision: '調査終了', reason: '費用対効果を確認', result: '検討終了', closed: today };
  const reason = await host('finish', { ...done, ...finish }, 422);
  assert.match(reason.error, /議員への説明/);
  const record = {
    ...speech,
    index: 0,
    promises: speech.promises.map((p) => ({ ...p, fulfilled: true, proof: '結果報告済み', doneOn: today })),
    explain: '説明済',
    recipient: '佐藤議員',
    exDate: today,
    exNote: '説明限定',
  };
  await host('speech', { ...done, ...record, recipient: '' }, 422);
  const ok = await host('speech', { ...done, ...record });
  const reviewed = await host('review', ok);
  const before = await detail(host, id);
  await host('handoff', { rows: [reviewed], uid: staff.writer, why: '定期異動' });
  c = await detail(host, id);
  assert.equal(c.uid, staff.writer);
  assert.equal(c.nd, before.nd);
  assert.equal(c.checked, '');
  assert.equal(c.last, before.last);
  noPrivate(await host('print', { rows: [{ ...ref(c), index: 0 }] }));
  const closed = await host('finish', { ...ref(c), ...finish });
  assert.equal((await host('view', { page: 'home', cat: 'focus' })).total, 0);
  assert.equal((await host('view', { page: 'members', member: m, groupView: 'member' })).total, 2);
  const reopened = await host('reopen', { ...closed, why: '追加確認', nd: next, next: '確認する' });
  const offer = await host('offer', { ...reopened, dest: other, why: '所管変更' });
  assert.equal((await detail(host, id)).did, d);
  noPrivate(await detail(outside, id));
  await outside('accept', offer);
  await host('detail', { id }, 404);
  await arranger('detail', { id }, 404);
  const latest = await detail(outside, id);
  assert.equal(latest.did, other);
  assert.equal(latest.memo, '');
  assert.equal(latest.events[0].source, '');
  const redacted = await outside('changes', { id, version: 3 });
  assert.ok(!JSON.stringify(redacted).includes(secret));
  assert.equal((await outside('view', { page: 'cases', q: secret })).total, 0);
  const hist = await outside('history', { id });
  assert.match(JSON.stringify(hist), /owner 職員/);
  assert.ok(!JSON.stringify(hist).includes(secret));
  // 30日前の進捗を再現し、誤記訂正と実際の履行を区別する。
  const draft = await host('create', { title: '図書館の利用状況', meet, m });
  const promises = [
    { type: '調査', fulfilled: true, proof: '調査票一式', doneOn: prev },
    { type: '報告', detail: '開間時間の報告' },
  ];
  const base = { ...speech, index: 0, explain: '不要', why: '会議で説明', promises };
  const recorded = await host('speech', { ...draft, ...base });
  const active = await host('update', { ...recorded, ...move, nd: next });
  const old = new Date(Date.parse(today) - 30 * 86400000).toISOString().slice(0, 10);
  run(main, '-r', `require "app/core.php"; $db = dbOpen();
    sql("UPDATE cases SET last=?, body=json_set(body, '$.last', ?) WHERE id=?", [$argv[1], $argv[1], (int)$argv[2]]);`,
    old, String(active.id));
  const stale = async () => (await host('view', { page: 'home', cat: 'stale' })).total;
  assert.equal(await stale(), 1);
  promises[0].proof = '調査票一式（訂正）';
  promises[1].detail = '開館時間の報告';
  const corrected = await host('speech', { ...active, ...base, whyEdit: '誤記訂正' });
  assert.equal((await detail(host, active.id)).last, old);
  assert.equal(await stale(), 1);
  assert.match((await host('history', { id: active.id })).history[0].text, /誤記訂正/);
  Object.assign(promises[1], { fulfilled: true, proof: '報告書', doneOn: today });
  await host('speech', { ...corrected, ...base });
  assert.equal((await detail(host, active.id)).last, today);
  assert.equal(await stale(), 0);
  // 対象課が一課だけの会期。引受前は旧課、引受後は新旧両課を点検する。
  const limited = (await admin('term', { name: '特別会期', due: next, depts: [d] })).id;
  const meeting = (await admin('meeting', { term: limited, held: today, name: '本会議' })).id;
  const checksFor = async (api) => (await api('view', { page: 'audit', session: limited })).checks;
  const createLimited = (api) => api('create', { meet: meeting, m, title: '所管替えの確認' });
  const source = await createLimited(host);
  await host('termCheck', { term: limited, value: '登録済', version: (await checksFor(host))[0].version });
  const offered = await host('offer', { ...source, dest: fin, why: '業務移管' });
  assert.deepEqual(await checksFor(finance), []);
  const incoming = await finance('view', { page: 'requests', req: 'in' });
  assert.deepEqual(incoming.transfers.map((x) => x.id), [source.id]);
  await finance('accept', offered);
  const counts = (rows) => rows.map((x) => [x.dept, x.amount, x.value]);
  assert.deepEqual(counts(await checksFor(host)), [[d, 0, '未確認']]);
  const received = await checksFor(finance);
  assert.deepEqual(counts(received), [[fin, 1, '未確認']]);
  assert.deepEqual(counts(await checksFor(arranger)), [[d, 0, '未確認']]);
  await finance('termCheck', { term: limited, value: '登録済', version: received[0].version });
  await createLimited(outside);
  assert.deepEqual(counts(await checksFor(outside)), [[other, 1, '未確認']]);
  const extra = await host('create', { meet, m, title: '別会期の発言' });
  await host('speech', { ...extra, ...speech, meet: meeting });
  assert.deepEqual(counts(await checksFor(host)), [[d, 1, '未確認']]);
  const past = (await detail(finance, id)).tasks[0];
  assert.equal(past.sender, d);
  assert.equal(past.state, '確認済');
  await outside('request', { ...ref(latest), dept: fin, job: '再試算', due: next });
  assert.deepEqual((await detail(finance, id)).tasks.map((t) => t.sender), [d, other]);
  // 旧版の欠落を一時DBだけに再現し、確認済みの課を上書きしないことを検証。
  run(main, '-r', `require "app/core.php"; $db = dbOpen();
    sql("DELETE FROM checks WHERE term=? AND dept=?", [$argv[1], $argv[2]]);`, String(limited), String(other));
  for (const args of [['--aply'], ['--apply', 'extra']]) {
    const result = spawnSync(php, ['bin/reconcile-checks.php', ...args], {
      cwd: root, env: env(main), encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /使い方.*--apply/);
    assert.equal(result.stdout, '');
  }
  assert.match(run(main, 'bin/reconcile-checks.php'), /1件/);
  assert.deepEqual(await checksFor(outside), []);
  assert.match(run(main, 'bin/reconcile-checks.php', '--apply'), /1件/);
  assert.match(run(main, 'bin/reconcile-checks.php', '--apply'), /0件/);
  assert.deepEqual(counts(await checksFor(outside)), [[other, 1, '未確認']]);
  assert.deepEqual(counts(await checksFor(finance)), [[fin, 1, '登録済']]);
  // 一覧・ブックマークでは自課への依頼と共有情報だけを対象にする (#4)。
  const tenDays = new Date(Date.parse(today) + 86400000 * 10).toISOString().slice(0, 10);
  const searchMember = (await admin('member', { name: '架空議員B', party })).id;
  let searchCase = await host('create', { title: '一覧回帰専用案件', meet, m, nd: tenDays });
  searchCase = await host('speech', { ...searchCase, index: 0, meet, m, party: 1,
    kind: '質問', q: '発言Aのみ', a: '実答弁Aのみ', explain: '不要', why: '限定理由甲',
    source: '保管限定甲', minutes: '会議録限定甲', draftText: '答弁案限定甲',
    promises: [{type: '調査', fulfilled: true, proof: '履行根拠甲', doneOn: today}] });
  searchCase = await host('speech', { ...searchCase, meet: committee, m: searchMember, party,
    kind: '質問', q: '発言Bのみ', a: '実答弁Bのみ', explain: '説明済', recipient: '架空議員B',
    exDate: today, exNote: '説明要旨乙' });
  searchCase = await host('update', { ...searchCase, type: '進捗あり', status: '対応中', note: '回帰テスト',
    nd: tenDays, next: '確認する', memo: '案件限定丙' });
  searchCase = await host('request', { ...searchCase, dept: fin, job: '自課への依頼', due: next });
  searchCase = await host('request', { ...searchCase, dept: other, job: '他課限定依頼', due: today });
  await finance('star', { ...searchCase, on: true });
  const query = async (api, opts = {}) => api('view', { page: 'cases', q: '一覧回帰専用案件', ...opts });
  for (const page of ['cases', 'saved']) {
    for (const cat of ['all', 'open', 'waiting', 'soon']) {
      assert.equal((await query(finance, { page, cat })).total, 1, page + ':' + cat);
    }
    assert.equal((await query(finance, { page, cat: 'late' })).total, 0);
  }
  assert.equal((await query(finance, {page: 'home', cat: 'open'})).total, 0);
  // 期限超過を再現するため架空DBの検索列・本文を同時に更新する。
  run(main, '-r', `require "app/core.php"; $db = dbOpen();
    sql("UPDATE requests SET due=? WHERE cid=? AND seq=1", [$argv[1], (int)$argv[2]]);
    sql("UPDATE cases SET body=json_set(body, '$.tasks[1].due', ?), late_at=?,near=? WHERE id=?", [$argv[1],$argv[1],$argv[1], (int)$argv[2]]);
    sql("UPDATE deadlines SET due=? WHERE cid=? AND due=?",[ $argv[1], (int)$argv[2], $argv[3]]);`, prev, String(searchCase.id), today);
  assert.equal((await query(host, {cat:'late'})).total, 1);
  assert.equal((await query(arranger, {cat:'late'})).total, 1);
  assert.equal((await query(finance,{cat:'late'})).total, 0);
  assert.equal((await query(outside,{cat:'late'})).total, 1);
  let taken = await finance('task', { ...searchCase, index: 0, step: 'take' });
  let answered = await finance('task', { ...taken, index: 0, step: 'reply', msg: '回答済み' });
  assert.equal((await query(finance, {cat:'waiting'})).total, 0);
  assert.equal((await query(finance, {cat:'soon'})).total, 0);
  assert.equal((await query(finance, {cat:'arrived'})).total, 1);
  assert.equal((await query(finance, {page:'saved', cat:'waiting'})).savedCount, 1);
  assert.equal((await query(host, {cat:'waiting'})).total, 1);
  assert.equal((await query(outside, {cat:'waiting'})).total, 1);
  assert.equal((await query(finance, {filters:{co:other}})).total, 0);
  assert.equal((await query(finance, {q:'他課限定依頼'})).total, 0);
  // 同じ発言の各条件を照合する。既存の案件本文を直接利用できること (#8)。
  for (const q of ['答弁案限定甲','保管限定甲','会議録限定甲','限定理由甲','履行根拠甲','実答弁Aのみ','答弁案限定甲 履行根拠甲']) {
    assert.equal((await query(host, {q,filters:{member:m,party:1,meet:'一般質問'}})).total, 1, q);
    assert.equal((await query(host, {q,filters:{member:searchMember}})).total, 0, q);
    assert.equal((await query(host, {q,filters:{party}})).total, 0, q);
    assert.equal((await query(host, {q,filters:{meet:'文教委員会'}})).total, 0, q);
  }
  assert.equal((await query(host, {q:'説明要旨乙',filters:{member:searchMember}})).total, 1);
  assert.equal((await query(host, {q:'答弁案限定甲 説明要旨乙'})).total, 0);
  for (const memberId of [m,searchMember]) {
    assert.equal((await query(host,{filters:{member:memberId},q:'一覧回帰専用案件 案件限定丙'})).total, 1);
  }
  assert.equal((await query(host,{page:'members',member:searchMember,q:'答弁案限定甲'})).total, 0);
  for (const api of [finance,arranger,outside]) {
    for (const q of ['答弁案限定甲','会議録限定甲','案件限定丙','説明要旨乙','履行根拠甲']) {
      assert.equal((await query(api,{q})).total, 0);
    }
    assert.doesNotMatch(JSON.stringify(await api('print',{rows:[{...answered,index:0},{...answered,index:1}]})), /限定甲|要旨乙|限定丙|根拠甲/);
  }
  // 他課の期限が早くても協力課での順序を変えない。
  let orderA = await host('create',{title:'共有順序試験 A',meet,m,nd:tenDays});
  orderA = await host('request',{...orderA,dept:fin,job:'自課',due:tenDays});
  orderA = await host('request',{...orderA,dept:other,job:'他課',due:today});
  let orderB = await host('create',{title:'共有順序試験 B',meet,m,nd:tenDays});
  orderB = await host('request',{...orderB,dept:fin,job:'自課',due:next});
  const ordered = {page:'cases',q:'共有順序試験',sort:'near'};
  assert.deepEqual((await host('view',ordered)).items.map(x=>x.id),[orderA.id,orderB.id]);
  assert.deepEqual((await finance('view',ordered)).items.map(x=>x.id),[orderB.id,orderA.id]);
  // 40件・41件境界で現在のページにいないことと条件外を区別する (#12)。
  const firstPage = await host('create',{title:'ページ境界試験 先頭',meet,m,nd:today});
  for(let i=1;i<40;i++) await host('create',{title:'ページ境界試験 '+i,meet,m,nd:next});
  const paging = {page:'cases',q:'ページ境界試験',sort:'near',selected:firstPage.id};
  assert.equal((await host('view',paging)).total,40);
  assert.equal((await host('view',paging)).items[0].id,firstPage.id);
  await host('create',{title:'ページ境界試験 40',meet,m,nd:next});
  const pageUpdated = await host('update',{...firstPage,type:'変化なし',status:'仮登録',why:'日程変更',nd:tenDays,next:'確認する'});
  const retained = await host('view',paging);
  assert.equal(retained.total,41);
  assert.equal(retained.selected.id,pageUpdated.id);
  assert.equal(retained.selectedMatches,true);
  assert.equal((await host('view',{...paging,offset:40})).items[0].id,pageUpdated.id);
  const excluded = await host('view',{...paging,cat:'today'});
  assert.equal(excluded.total,0);
  assert.equal(excluded.selected.id,pageUpdated.id);
  assert.equal(excluded.selectedMatches,false);
  const unauthorized = await finance('view',paging);
  assert.equal(unauthorized.selected,undefined);
  assert.equal(unauthorized.selectedMatches,undefined);
  // 過去実施日の進捗追記で最新の現状・印刷用現状を上書きしない (#2)。
  let retroCase = await host('create', { title: '過去追記試験', meet, m, nd: next });
  retroCase = await host('speech', { ...retroCase, index: 0, meet, m, party: 1, kind: '質問', q: '開館時間について', a: '検討します', explain: '不要', why: '一般質問' });
  retroCase = await host('update', { ...retroCase, type: '進捗あり', status: '対応中', note: '延長実施を決定', nd: tenDays, next: '周知を準備', performed: today });
  retroCase = await host('update', { ...retroCase, type: '進捗あり', note: '延長実施について協議中', performed: prev });
  const afterRetro = await detail(host, retroCase.id);
  assert.equal(afterRetro.summary, '延長実施を決定');
  assert.equal(afterRetro.status, '対応中');
  assert.equal(afterRetro.next, '周知を準備');
  assert.equal(afterRetro.nd, tenDays);
  assert.equal(afterRetro.last, today);
  const retroPrint = await host('print', { rows: [{ ...retroCase, index: 0 }] });
  assert.equal(retroPrint.records[0].c.summary, '延長実施を決定');
  const retroHist = (await host('history', { id: retroCase.id })).history;
  assert.equal(retroHist[0].title, '過去の経緯を追記');
  assert.equal(retroHist[0].date, prev);
  assert.equal(retroHist[0].at.slice(0, 10), today);
  assert.equal(retroHist[0].text, '延長実施について協議中');
  // 同日中の続報は通常どおり反映、過去日でも明示指定時は現在情報を更新。
  retroCase = await host('update', { ...retroCase, type: '進捗あり', status: '対応中', note: '延長実施の詳細を公表', nd: tenDays, next: '掲示を完了', performed: today });
  assert.equal((await detail(host, retroCase.id)).summary, '延長実施の詳細を公表');
  retroCase = await host('update', { ...retroCase, type: '進捗あり', status: '対応中', note: '明示的な過去日反映', nd: tenDays, next: '再確認する', performed: prev, updateCurrent: true });
  const afterExplicit = await detail(host, retroCase.id);
  assert.equal(afterExplicit.summary, '明示的な過去日反映');
  assert.equal(afterExplicit.next, '再確認する');
  assert.equal(afterExplicit.last, today);
  // 共有セッションの非延長確認と2タブでの作業維持・無通信失効 (#6)。
  const tabA = await sign('owner');
  const tabB = client({ ...tabA.state });
  const s1 = await tabA('session');
  assert.equal(s1.signedIn, true);
  assert.ok(s1.remaining > 0 && s1.remaining <= 1800);
  await sleep(1100);
  const s2 = await tabA('session');
  assert.equal(s2.signedIn, true);
  assert.ok(s2.remaining <= s1.remaining);
  await tabB('star', { ...retroCase, on: true });
  const s3 = await tabA('session');
  assert.equal(s3.signedIn, true);
  assert.ok(s3.remaining >= s2.remaining);
  const sid = tabA.state.cookie.split('=')[1];
  const sessFile = join(main, 'sessions', 'sess_' + sid);
  const rawSess = readFileSync(sessFile, 'utf8');
  writeFileSync(sessFile, rawSess.replace(/last\|i:\d+;/, 'last|i:' + (Math.floor(Date.now() / 1000) - 1805) + ';'));
  const expired = await tabA('session');
  assert.equal(expired.signedIn, false);
  assert.equal(expired.remaining, 0);
  await tabB('boot', {}, 419);
  const longTab = await sign('owner');
  const longSid = longTab.state.cookie.split('=')[1];
  const longFile = join(main, 'sessions', 'sess_' + longSid);
  writeFileSync(longFile, readFileSync(longFile, 'utf8').replace(/since\|i:\d+;/, 'since|i:' + (Math.floor(Date.now() / 1000) - 28805) + ';'));
  const maxExpired = await longTab('session');
  assert.equal(maxExpired.signedIn, false);
  assert.equal(maxExpired.remaining, 0);
  // #14: 新設課は準備できるが、受け手なしの依頼と再依頼は成立しない。
  const readinessCase = await host('create', { title: '担当設定の検証', meet, m: 0 });
  const fresh = (await admin('department', { name: '新設課' })).id;
  const readDept = async (api) => (await api('boot')).departments.find((r) => r.id === fresh);
  assert.equal((await readDept(host)).canReceive, false);
  assert.equal((await readDept(admin)).hasManager, false);
  assert.equal((await readDept(host)).hasManager, undefined);
  assert.equal((await readDept(arranger)).canReceive, undefined);
  const rejected = await host('request', { ...ref(readinessCase), dept: fresh, job: '受け手なし', due: next }, 422);
  assert.match(rejected.error, /利用者.*登録/);
  assert.equal((await detail(host, readinessCase.id)).version, readinessCase.version);
  const freshStaff = await createUser('freshstaff', '担当者', fresh);
  assert.equal((await readDept(host)).canReceive, true);
  assert.equal((await readDept(admin)).hasManager, false);
  const freshLead = await createUser('freshlead', '管理職', fresh);
  assert.equal((await readDept(admin)).hasManager, true);
  const successor = await createUser('successor', '管理職', fresh);
  const secondLead = (await admin('admin')).users.find((x) => x.login === 'successor');
  const allowed = await admin('user', { ...secondLead, active: false });
  assert.equal(allowed.warning, undefined);
  await successor('boot', {}, 401);
  const pendingTransfer = await host('offer', { ...ref(readinessCase), dest: fresh, why: '設定点検' });
  const lead = (await admin('admin')).users.find((x) => x.id === staff.freshlead);
  const resigned = await admin('user', { ...lead, role: '担当者', active: true });
  assert.match(resigned.warning, /後任の管理職/);
  assert.equal((await readDept(admin)).hasManager, false);
  assert.equal((await readDept(host)).canReceive, true);
  await freshLead('boot', {}, 401);
  const withdraw = await host('decline', { ...pendingTransfer, why: '設定点検終了' });
  const sent = await host('request', { ...withdraw, dept: fresh, job: '担当者のみでも受引可能', due: next });
  const returned = await freshStaff('task', { ...sent, index: 0, step: 'return', msg: '依頼を再確認' });
  for (const login of ['freshstaff', 'freshlead']) {
    const rec = (await admin('admin')).users.find((x) => x.login === login);
    await admin('user', { ...rec, active: false });
  }
  assert.equal((await readDept(host)).canReceive, false);
  const emergency = await createUser('emergency', '管理職', fresh);
  const emergencyRec = (await admin('admin')).users.find((x) => x.login === 'emergency');
  const stopped = await admin('user', { ...emergencyRec, active: false });
  assert.match(stopped.warning, /後任の管理職/);
  assert.match(stopped.warning, /依頼を受ける職員/);
  await emergency('boot', {}, 401);
  await host('task', { ...returned, index: 0, step: 'again', job: '再確認', msg: '再依頼', due: next }, 422);
  await host('task', { ...returned, index: 0, step: 'cancel', msg: '受け手なし' });
  await host('cancel', { ...ref(await detail(host, readinessCase.id)), target: '', reason: '設定試験終了' });

  const logs = await admin('admin');
  noPrivate(logs.audit);
  const invalidate = logs.users.find((x) => x.login === 'writer');
  await admin('user', { ...invalidate, active: false });
  await member('boot', {}, 401);
  await finance('logout');
  await finance('boot', {}, 401);
  const beforeBackup = await detail(outside, id);
  const beforeHistory = await outside('history', { id });
  run(main, 'bin/backup.php', backup);
  const backupFile = join(backup, readdirSync(backup)[0]);
  // 必須テーブル・初期行・版が欠けたバックアップと空ファイルは復元・検査で拒否する (#9)。
  const brokenCases = [
    ['missing-handled', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("DROP TABLE handled");', f)],
    ['missing-catalog', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("DELETE FROM catalog");', f)],
    ['wrong-version', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA user_version=2");', f)],
    [
      'missing-checks-pk',
      (f) =>
        run(
          main,
          '-r',
          '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA foreign_keys=OFF;CREATE TABLE checks_bak(term INTEGER REFERENCES terms,dept INTEGER REFERENCES departments,value TEXT NOT NULL DEFAULT \'未確認\',at TEXT,by TEXT,version INTEGER NOT NULL DEFAULT 1);INSERT INTO checks_bak SELECT * FROM checks;DROP TABLE checks;ALTER TABLE checks_bak RENAME TO checks;");',
          f,
        ),
    ],
    [
      'missing-history-unique',
      (f) =>
        run(
          main,
          '-r',
          '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA foreign_keys=OFF;CREATE TABLE history_bak(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES cases,version INTEGER,at TEXT,performed TEXT,uid INTEGER REFERENCES users,department TEXT,author TEXT,title TEXT,description TEXT,changed TEXT,snapshot TEXT);INSERT INTO history_bak SELECT * FROM history;DROP TABLE history;ALTER TABLE history_bak RENAME TO history;");',
          f,
        ),
    ],
    [
      'missing-checks-fk',
      (f) =>
        run(
          main,
          '-r',
          '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA foreign_keys=OFF;CREATE TABLE checks_bak(term INTEGER,dept INTEGER,value TEXT NOT NULL DEFAULT \'未確認\',at TEXT,by TEXT,version INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(term,dept));INSERT INTO checks_bak SELECT * FROM checks;DROP TABLE checks;ALTER TABLE checks_bak RENAME TO checks;");',
          f,
        ),
    ],
    [
      'wrong-fk-target-col',
      (f) =>
        run(
          main,
          '-r',
          '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA foreign_keys=OFF;DROP TABLE checks;CREATE TABLE checks(term INTEGER REFERENCES terms(id),dept INTEGER REFERENCES departments(name),value TEXT NOT NULL DEFAULT \'未確認\',at TEXT,by TEXT,version INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(term,dept));");',
          f,
        ),
    ],
    ['empty-file', (f) => writeFileSync(f, '')],
  ];
  for (const [label, corrupt] of brokenCases) {
    const src = join(folder, 'bad-' + label + '.sqlite3');
    const dst = join(folder, 'dst-' + label);
    copyFileSync(backupFile, src);
    corrupt(src);
    const res = spawnSync(php, ['bin/restore.php', src], { env: env(dst), cwd: root, encoding: 'utf8' });
    assert.notEqual(res.status, 0, label + ' restore should fail');
    assert.equal(existsSync(join(dst, 'gikai.sqlite3')), false, label + ' should not write db');
    const chkDir = join(folder, 'chk-' + label);
    mkdirSync(chkDir);
    copyFileSync(src, join(chkDir, 'gikai.sqlite3'));
    const verify = run(chkDir, '-r', 'require "app/core.php"; try { echo verifyDatabase(dbOpen(), false) ? "OK" : "NG"; } catch (Throwable) { echo "NG"; }');
    assert.equal(verify, 'NG', label + ' verifyDatabase should return false');
  }
  run(restore, 'bin/restore.php', backupFile);
  assert.equal(run(restore, '-r', 'require "app/core.php"; echo verifyDatabase(dbOpen(), false) ? "OK" : "NG";'), 'OK');
  const overwrite = spawnSync(php, ['bin/restore.php', backupFile], { env: env(restore), cwd: root, encoding: 'utf8' });
  assert.notEqual(overwrite.status, 0);
  srv.kill();
  await start(restore);
  const restored = await sign('other');
  assert.deepEqual(await detail(restored, id), beforeBackup);
  assert.deepEqual(await restored('history', { id }), beforeHistory);
  const restoredNew = await restored('create', { title: '復元後の新規登録試験', meet, m, nd: next });
  await restored('update', { ...restoredNew, type: '変化なし', status: '仮登録', why: '確認待ち', nd: tenDays, next: '担当確認' });
  assert.equal((await restored('history', { id: restoredNew.id })).history.length, 2);
  await (
    await sign('owner')
  )('detail', { id }, 404);
  // 無操作タイマーの古い確認通信失敗が最新の正常操作を潰さないこと (#6)。
  {
    const coreSrc = readFileSync(join(root, 'public/core.js'), 'utf8');
    const apiMatch = coreSrc.match(/async function api\([\s\S]*?\n\}\nfunction scheduleIdle\([\s\S]*?\n\}/);
    assert.ok(apiMatch, 'api/scheduleIdle functions not found');
    const timers = new Map();
    let tid = 0;
    let gates = 0;
    let rejectStale;
    let mode = 'stale-reject';
    const ctx = {
      csrf: 'tok',
      idle: null,
      idleGen: 0,
      clearTimeout: (id) => timers.delete(id),
      setTimeout: (fn, ms) => {
        const id = ++tid;
        timers.set(id, { fn, ms });
        return id;
      },
      gate: () => {
        gates++;
        ctx.idleGen++;
        timers.clear();
      },
      fetch: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        if (body.op === 'session') {
          if (mode === 'stale-reject') {
            return new Promise((_res, rej) => {
              rejectStale = rej;
            });
          }
          if (mode === 'transient-fail') throw new TypeError('Failed to fetch');
          if (mode === 'auth-fail') {
            return { ok: false, status: 419, json: async () => ({ error: 'expired' }) };
          }
        }
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      },
    };
    vm.createContext(ctx);
    vm.runInContext(apiMatch[0], ctx);
    ctx.scheduleIdle(1000);
    const first = [...timers.values()][0].fn();
    await ctx.api('star', { id: 1 });
    assert.equal(timers.size, 1);
    assert.equal([...timers.values()][0].ms, 1800000);
    rejectStale(new TypeError('network glitch'));
    await first;
    assert.equal(gates, 0, 'stale session error must not call gate');
    assert.equal(timers.size, 1, 'latest idle timer must remain');
    assert.equal([...timers.values()][0].ms, 1800000);
    // 有効世代での一時通信障害はログアウトせず60秒後に再確認。
    mode = 'transient-fail';
    await [...timers.values()][0].fn();
    assert.equal(gates, 0, 'transient session error must not call gate');
    assert.equal(timers.size, 1);
    assert.equal([...timers.values()][0].ms, 60000);
    // 419等の確定失効ではログイン画面へ戻す。
    mode = 'auth-fail';
    await [...timers.values()][0].fn();
    assert.equal(gates, 1, '419 session error must call gate');
    assert.equal(timers.size, 0);
    checks += 4;
  }
  console.log('PASS', checks, 'HTTP checks, workflow, permissions, concurrency and restore');
}
try {
  await scenarios();
} finally {
  if (srv) srv.kill();
  rmSync(folder, { recursive: true, force: true });
}
