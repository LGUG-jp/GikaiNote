// 検証環境向けの再現用スクリプト。Linux/macOS、Node.js 20+。PHP組み込みサーバーを使用。
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer } from 'node:net';
if (process.platform === 'win32') throw Error('マルチワーカー計測にはLinux/macOSが必要です');
const folder = mkdtempSync(join(tmpdir(), 'gikai-load-')),
  cwd = fileURLToPath(new URL('../', import.meta.url)),
  php = process.env.PHP || 'php';
const password = randomBytes(16).toString('hex'),
  env = { ...process.env, GIKAI_DATA: folder };
let url, srv;
async function user(i) {
  let cookie = '',
    csrf = '';
  async function call(op, p = {}) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'X-Gikai': '1', 'X-CSRF': csrf, 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ op, ...p }),
    });
    const d = await response.json();
    assert.equal(response.status, 200, d.error || 'http error');
    csrf = d.csrf;
    const h = response.headers.get('set-cookie');
    if (h) cookie = h.split(';')[0];
    return d;
  }
  await call('session');
  await call('login', { login: 'user' + i, password });
  return call;
}
async function load() {
  execFileSync(php, ['tests/fixture.php'], { env: { ...env, TEST_SECRET: password }, cwd, stdio: 'inherit' });
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  url = `http://127.0.0.1:${port}/api.php`;
  srv = spawn(php, ['-S', '127.0.0.1:' + port, '-t', 'public'], {
    cwd,
    env: { ...env, PHP_CLI_SERVER_WORKERS: '7' },
    detached: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  srv.stderr.on('data', (d) => {
    if (/Warning|Fatal|Notice|Exception/.test(d)) console.error(String(d));
  });
  await sleep(450);
  const users = await Promise.all(Array.from({ length: 20 }, (_, i) => user(i + 1)));
  for (const [name, p, expected] of [
    ['list', { page: 'cases', cat: 'all' }, 10000],
    ['search', { page: 'cases', q: '開館時間延長' }, 1000],
    ['home', { page: 'home', cat: 'focus' }, 4667],
  ]) {
    const times = [];
    for (let i = 0; i < 5; i++)
      await Promise.all(
        users.map(async (call) => {
          const start = performance.now();
          const r = await call('view', p);
          times.push(performance.now() - start);
          assert.equal(r.total, expected);
          assert.equal(r.items.length, 40);
        }),
      );
    times.sort((a, b) => a - b);
    console.log(
      name,
      'n',
      times.length,
      'p50',
      Math.round(times[49]),
      'p95',
      Math.round(times[94]),
      'max',
      Math.round(times[99]),
      'ms',
    );
  }
}
try {
  await load();
} finally {
  if (srv) process.kill(-srv.pid, 'SIGTERM');
  await sleep(200);
  rmSync(folder, { recursive: true, force: true });
}
