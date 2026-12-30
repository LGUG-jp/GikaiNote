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
try {
  run(main,'bin/setup.php');
  await start(main);
  const a=client(), b=client();
  await a('session'); await b('session');
  await client()('boot',{},419);
  const {today,users}=await a('boot');
  assert.equal(users,undefined);
  await a('login',{},422);
  const {id:meet}=await a('meeting',{name:'本会議',held:today,term:0,termName:'定例会',due:today});
  const input={title:'図書館',meet,m:0,token:key()};
  let r=await a('create',input);
  await a('create',input,409);
  assert.equal((await b('view',{page:'home',cat:'focus'})).total,1);
  const {id:dept}=await b('department',{name:'教育課'});
  const {id:other}=await b('department',{name:'財政課'});
  await b('member',{name:'',party:1},422);
  await b('member',{name:'未確認',party:1},422);
  await b('party',{name:''},422);
  const {id:m}=await b('member',{name:'山田',party:1});
  const old=r;
  r=await b('rename',{...r,title:'図書館',dept,owner:'田中'});
  await a('update',{...old,type:'共有メモのみ',memo:'stale'},409);
  assert.equal((await a('view',{page:'home',scope:other})).counts.open,0);
  assert.equal((await a('view',{page:'cases',q:'田中'})).total,1);
  assert.equal((await b('view',{page:'saved',stars:[r.id]})).total,1);
  r=await b('speech',{...r,index:0,kind:'質問',q:'開館延長は？',a:'調査します',meet,m,explain:'不要',why:'説明済',promises:[]});
  r=await a('update',{...r,type:'進捗あり',status:'対応中',next:'確認',nd:today,note:'確認中',memo:'共有'});
  r=await a('request',{...r,dept:other,job:'費用試算',due:today});
  assert.equal((await b('view',{page:'requests',requestDept:other})).pending,1);
  await a('finish',r,422);
  for(const step of ['take','reply','check']) r=await (step==='check'?a:b)('task',{...r,index:0,step,msg:'試算済み'});
  const check=(await b('view',{page:'audit',session:1})).checks[0];
  await b('termCheck',{...check,value:'登録済'});
  r=await b('finish',{...r,decision:'実施',reason:'確認済',result:'実施済',closed:today});
  r=await a('reopen',{...r,next:'再確認',nd:today,why:'追加'});
  r=await a('offer',{...r,dest:other,why:'変更'});
  // 所管替え提案中: 出発課(教育課)の「出した依頼」には過去の他課依頼と所管替えの両方が表示される。
  const beforeAcceptOut=await a('view',{page:'requests',req:'out',requestDept:dept});
  assert.equal(beforeAcceptOut.total,1);
  assert.equal(beforeAcceptOut.transfers.length,1);
  const beforeAcceptIn=await b('view',{page:'requests',req:'in',requestDept:other});
  assert.equal(beforeAcceptIn.total,1);
  assert.equal(beforeAcceptIn.transfers.length,1);
  r=await b('accept',r);
  // 所管替え後も、出した依頼は現在の主担当課(財政課)ではなく依頼時点の依頼元(教育課)に表示される。
  const afterAcceptSender=await a('view',{page:'requests',req:'out',requestDept:dept});
  assert.equal(afterAcceptSender.total,1);
  assert.equal(afterAcceptSender.items[0].tasks[0].sender,dept);
  assert.equal(afterAcceptSender.transfers.length,0);
  const afterAcceptNewOwner=await b('view',{page:'requests',req:'out',requestDept:other});
  assert.equal(afterAcceptNewOwner.total,0);
  assert.equal(afterAcceptNewOwner.transfers.length,0);
  // 新主担当課(財政課)から別課へ所管替え提案しても、所管替えの出発課と過去の他課依頼の依頼元は区別される。
  r=await b('offer',{...r,dest:dept,why:'再確認のため'});
  const reOfferOtherOut=await b('view',{page:'requests',req:'out',requestDept:other});
  assert.equal(reOfferOtherOut.total,0);
  assert.equal(reOfferOtherOut.transfers.length,1);
  const reOfferDeptOut=await a('view',{page:'requests',req:'out',requestDept:dept});
  assert.equal(reOfferDeptOut.total,1);
  assert.equal(reOfferDeptOut.transfers.length,0);
  r=await a('decline',{...r,why:'現行所管のまま継続'});
  assert.equal((await a('detail',r)).item.memo,'共有');
  r=await b('cancel',{...r,reason:'誤登録'});
  assert.equal((await b('trash')).items.length,1);
  assert.equal((await b('view',{page:'home'})).total,0);
  r=await a('restore',r);
  assert.equal((await b('view',{page:'home'})).total,1);
  const log=await b('history',r);
  assert.ok(log.history.every(h=>!h.author));
  await b('changes',r);
  await a('print',{rows:[{...r,index:0}]});
  const host = a, id = r.id;
  const day = n => new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
  const next=day(1), tenDays=day(10), prev=day(-1);
  const detail = async (api,id) => (await api('detail',{id})).item;
  const version=(await a('boot')).catalog;
  await a('department',{id:other,version,name:'新財政課'});
  await b('department',{id:other,version,name:'古い名称'},409);
  assert.equal((await detail(b,id)).dept,'新財政課');
  const beforeBackup = await detail(a,id), beforeHistory = await a('history',{id});
  const {id:second}=await a('member',{name:'鈴木',party:1});
  const speech={meet,kind:'質問',explain:'不要',why:'会議内で説明済み'};
  const draft=await a('create',{title:'複数発言',meet,m});
  const one=await b('speech',{...draft,...speech,index:0,m,q:'質問甲',draftText:'答弁案甲'});
  await a('speech',{...one,...speech,index:1,m:second,q:'質問乙',draftText:'答弁案乙'});
  for(const member of [m,second]){
    const result=await b('view',{page:'cases',filters:{member},q:'答弁案甲'});
    assert.equal(result.total,member===m?1:0);
  }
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

  run(main,'bin/backup.php',backup);
  const backupFile=join(backup,readdirSync(backup)[0]);
  // 必須テーブル・初期行・版が欠けたバックアップと空ファイルは復元・検査で拒否する (#9)。
  const brokenCases = [
    ['missing-handled', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("DROP TABLE handled");', f)],
    ['missing-catalog', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("DELETE FROM catalog");', f)],
    ['wrong-version', (f) => run(main, '-r', '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA user_version=1");', f)],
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
          '$db=new PDO("sqlite:".$argv[1]);$db->exec("PRAGMA foreign_keys=OFF;CREATE TABLE history_bak(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES cases,version INTEGER,at TEXT,performed TEXT,department TEXT,author TEXT,title TEXT,description TEXT,changed TEXT,snapshot TEXT);INSERT INTO history_bak SELECT * FROM history;DROP TABLE history;ALTER TABLE history_bak RENAME TO history;");',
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
  const restored = client(); await restored('session');
  assert.deepEqual(await detail(restored, id), beforeBackup);
  assert.deepEqual(await restored('history', { id }), beforeHistory);
  const restoredNew = await restored('create', { title: '復元後の新規登録試験', meet, m, nd: next });
  await restored('update', { ...restoredNew, type: '変化なし', status: '仮登録', why: '確認待ち', nd: tenDays, next: '担当確認' });
  assert.equal((await restored('history', { id: restoredNew.id })).history.length, 2);
  // 旧形式で保持していた私的な本文・索引・履歴を含めた退避コピーを模擬する。
  const legacy=join(folder,'legacy.sqlite3'), migrated=join(folder,'migrated');
  mkdirSync(migrated);
  copyFileSync(backupFile,legacy);
  run(main,'-r', `
    $db=new PDO("sqlite:".$argv[1]);
    $db->exec("PRAGMA user_version=1;
      PRAGMA foreign_keys=OFF;
      UPDATE cases SET dept=1,body=json_set(body,'$.did',1) WHERE dept=0;
      DELETE FROM departments WHERE id=0;
      CREATE TABLE users(id INTEGER,hash TEXT);
      INSERT INTO users VALUES(1,'old-password-hash');
      UPDATE history SET description='旧限定履歴',snapshot='旧限定版';
      UPDATE checks SET by='旧限定氏名';
      UPDATE cases SET private_text='旧限定索引',body=json_set(body,'$.memo','旧限定メモ',
        '$.tasks[0].job','旧限定依頼','$.events[0].draftText','旧限定案','$.events[0].source','旧限定資料') WHERE id=1;");
  `,legacy);
  const original=readFileSync(legacy);
  run(migrated,'bin/migrate.php','--approved',legacy);
  assert.deepEqual(readFileSync(legacy),original);
  const dbText=readFileSync(join(migrated,'gikai.sqlite3')).toString();
  assert.doesNotMatch(dbText,/旧限定|old-password-hash/);
  srv.kill();
  await start(migrated);
  const shared=client();
  await shared('session');
  assert.equal((await shared('view',{page:'cases',q:'旧限定'})).total,0);
  assert.equal((await shared('suggest',{title:'旧限定'})).results.length,0);
  const converted=await detail(shared,id);
  assert.equal(converted.owner,beforeBackup.owner);
  assert.equal(converted.tasks[0].due,beforeBackup.tasks[0].due);
  assert.equal(converted.tasks[0].job,'');
  assert.equal(converted.events[0].sid,beforeBackup.events[0].sid);
  assert.doesNotMatch(JSON.stringify(await shared('history',{id})),/旧限定/);
  console.log(checks,'HTTP checks passed');
} finally {
  srv?.kill();
  rmSync(folder,{recursive:true,force:true});
}
