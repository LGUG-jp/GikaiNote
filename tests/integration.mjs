// Node.js 20+, PHP 8.3+。一時ディレクトリ専用。既設のDBには接続しない。
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:net';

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
      headers: {
        'X-Gikai': '1',
        'X-CSRF': state.csrf,
        'Content-Type': 'application/json',
        cookie: state.cookie,
      },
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
try {
  run(main, 'bin/setup.php');
  await start(main);
  const a = client(),
    b = client();
  await a('session');
  await b('session');
  await client()('boot', {}, 419);
  let { catalog } = await a('boot');
  const add = async (kind, name) => {
    const r = await a('master', { catalog, id: 0, kind, name, abbr: '山太' });
    catalog = r.catalog;
    return r.id;
  };
  const meet = await add('meet', '定例会'),
    who = await add('who', '山田 太郎');
  const dept = await add('dept', '教育課'),
    subs = [];
  for (let i = 1; i <= 11; i++) subs.push(await add('dept', '協力' + i + '課'));
  const input = { id: 0, catalog, title: '通学路', meet, who, dept, needed: true, subs: subs.slice(0, 10) };
  for (const bad of [subs, [dept], [subs[0], subs[0]], [who]]) await a('save', { ...input, subs: bad }, 422);
  await a('save', { ...input, catalog: 1 }, 409);
  let { record: r } = await a('save', input);
  const initial = r;
  assert.deepEqual((await b('boot')).data, [initial]);
  const update = async (op, p = {}) =>
    (r = (await b(op, { catalog, id: r.id, version: r.version, ...p })).record);
  await update('log', { note: '　 ', due: '2030-01-01' });
  await a('log', { catalog, ...initial, note: '競合' }, 409);
  await a('log', { catalog, ...r, note: '　' }, 422);
  assert.equal((await a('boot')).data[0].needed, true);
  const beforeMemo = r;
  await update('memo', { memo: '共有資料:\\server\\doc' });
  assert.equal(r.memo, '共有資料:\\server\\doc');
  assert.equal(r.needed, true);
  await a('memo', { catalog, id: beforeMemo.id, version: beforeMemo.version, memo: '競合メモ' }, 409);
  await a('memo', { catalog, id: r.id, version: r.version, memo: r.memo }, 422);
  await a('memo', { catalog, id: r.id, version: r.version, memo: 'あ'.repeat(10001) }, 422);
  await update('memo', { memo: 'あ'.repeat(10000) });
  assert.equal(r.memo.length, 10000);
  await update('memo', { memo: '共有資料:\\server\\doc' });
  await update('log', { note: '確認中', due: r.due });
  assert.equal(r.needed, false);
  assert.equal(r.done, '');
  await update('flag');
  await update('finish');
  await update('deleteYes');
  await a('remove', { catalog, id: subs[0], kind: 'dept' }, 422);
  await update('restore');
  assert.ok(r.done && r.needed && !r.del);
  assert.deepEqual(r.subs, input.subs);
  await update('reopen');
  await update('deleteYes');
  await update('undo');
  assert.ok(!r.del && !r.done && r.needed);
  await update('save', { ...input, id: r.id, subs: subs.slice(0, 2) });
  assert.equal(r.created, initial.created);
  assert.equal(r.logs.length, r.version);
  run(main, 'bin/backup.php', backup);
  const file = join(backup, readdirSync(backup)[0]);
  run(restore, 'bin/restore.php', file);
  assert.notEqual(spawnSync(php, ['bin/restore.php', file], { env: env(restore), cwd: root }).status, 0);
  assert.equal(
    +run(restore, '-r', 'require "app/core.php"; $db=dbOpen();echo val("SELECT count(*) FROM events");'),
    r.version,
  );
  if (process.argv.includes('--browser')) {
    const { default: test } = await import('./browser-first-use.cjs');
    await test(new URL('.', url).href);
  }
  console.log(checks + ' API checks + backup/restore OK');
} finally {
  if (srv && srv.exitCode === null) {
    srv.kill();
    await new Promise((done) => srv.once('exit', done));
  }
  rmSync(folder, { recursive: true, force: true });
}
