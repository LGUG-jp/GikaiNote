// Optional Playwright smoke test, using local PHP/SQLite with disposable fixture.
// Run via node tests/browser-readiness.cjs (requires Playwright and Chromium).
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {randomBytes}=require('node:crypto');
const {createServer}=require('node:net');
const assert=require('node:assert/strict');
const root=join(__dirname,'..'), data=mkdtempSync(join(tmpdir(),'gikai-browser-')), php=process.env.PHP||'php';
const env={...process.env,GIKAI_DATA:data};
let server,browser;
(async()=>{
 const listener=createServer();
 await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const port=listener.address().port; await new Promise(r=>listener.close(r));
 const base='http://127.0.0.1:'+port;
 const initial=execFileSync(php,['bin/setup.php'],{cwd:root,env,encoding:'utf8'}).match(/初回パスワード\s+([a-f0-9]+)/)[1];
 server=spawn(php,['-S','127.0.0.1:'+port,'-t','public'],{cwd:root,env,stdio:'ignore'});
 for(let i=0;i<50;i++){try{await fetch(base);break}catch{await new Promise(r=>setTimeout(r,80))}}
 function client(){let csrf='',cookie='';return async(op,p={})=>{
 const res=await fetch(base+'/api.php',{method:'POST',headers:{'X-Gikai':'1','X-CSRF':csrf,'Content-Type':'application/json',cookie},body:JSON.stringify({op,token:randomBytes(16).toString('hex'),...p})});
 const r=await res.json();assert.equal(res.status,200,JSON.stringify(r));csrf=r.csrf;const c=res.headers.get('set-cookie');if(c)cookie=c.split(';')[0];return r;
 }}
 const admin=client();await admin('session');await admin('login',{login:'admin',password:initial});
 const pw=randomBytes(16).toString('hex');await admin('password',{current:initial,password:pw});
 const d=(await admin('department',{name:'図書課'})).id, empty=(await admin('department',{name:'新設課'})).id;
 const ready=(await admin('department',{name:'受入課'})).id;
 await admin('user',{login:'ready',name:'受入担当者',role:'担当者',dept:ready});
 const solo=(await admin('department',{name:'単独課'})).id;
 await admin('user',{login:'solo',name:'単独管理職',role:'管理職',dept:solo});
 const lead=await admin('user',{login:'lead',name:'試験管理職',role:'管理職',dept:d});
 const staff=await admin('user',{login:'staff',name:'試験担当者',role:'担当者',dept:d});
 const user=client();await user('session');const {today}=await user('login',{login:'lead',password:lead.password});
 const workerPw=randomBytes(16).toString('hex');await user('password',{current:lead.password,password:workerPw});
 const term=(await admin('term',{name:'テスト会期',due:today,depts:[d]})).id;
 const meet=(await admin('meeting',{term,name:'一般質問',held:today})).id;
 await user('create',{title:'図書館の試験案件',meet,m:0,uid:staff.id});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 async function login(page,id,password){await page.goto(base);await page.locator('[name=login]').fill(id);await page.locator('[name=password]').fill(password);await page.getByRole('button',{name:'ログイン',exact:true}).click();await page.locator('body:not(.locked)').waitFor();}
 await login(page,'lead',workerPw);
 for(const height of [768,661,660,640]){
 await page.setViewportSize({width:1366,height});
 const metrics=page.locator('.metric');
 assert.equal(await metrics.count(),4);
 assert.deepEqual(await metrics.locator('.num').allTextContents(),['1','0','0','0']);
 for(let i=0;i<4;i++){const b=metrics.nth(i);assert.ok(await b.isVisible(),height+' metric '+i+' hidden');const rect=await b.boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<=height);if(await b.getAttribute('aria-pressed')==='true'){await b.click();await page.waitForFunction(i=>document.querySelectorAll('.metric')[i]?.getAttribute('aria-pressed')==='false',i);}await b.click();await page.waitForFunction(i=>document.querySelectorAll('.metric')[i]?.getAttribute('aria-pressed')==='true',i);}
 await page.locator('.metric[data-v=open]').click();
 await page.locator('.caserow').first().waitFor();
 assert.ok(await page.locator('.detail').isVisible());
 }
 await page.setViewportSize({width:390,height:844});await page.locator('.caserow').first().click();await page.locator('body.inside').waitFor();assert.ok(await page.locator('.detail').isVisible());assert.equal(await page.locator('.listpanel').isVisible(),false);
 await page.locator('.detailreturn').click();
 await page.locator('.listpanel').waitFor();
 assert.equal(await page.locator('.detail').isVisible(),false);
 await page.locator('.caserow').first().click();
 await page.locator('body.inside').waitFor();
 console.log('PASS #13 1366×768/661/660/640, 390×844');
 await page.setViewportSize({width:1366,height:640});await page.getByRole('button',{name:'他課に依頼'}).click();
 const deptSelect=page.locator('[name=dept]');
 await deptSelect.selectOption(String(ready));
 assert.equal(await page.locator('#receiverHelp').isVisible(),false);
 assert.equal(await deptSelect.getAttribute('aria-describedby'),null);
 await deptSelect.selectOption(String(empty));
 await page.locator('#receiverHelp').waitFor();
 assert.match(await page.locator('#receiverHelp').textContent(),/利用者の登録/);
 assert.equal(await deptSelect.getAttribute('aria-describedby'),'receiverHelp');
 await page.locator('[name=job]').fill('試験依頼');await page.getByRole('button',{name:'依頼を登録'}).click();await page.locator('#err').filter({hasText:'利用者の登録'}).waitFor();assert.match(await page.locator('#err').textContent(),/利用者の登録/);
 await deptSelect.selectOption(String(ready));
 assert.equal(await page.locator('#receiverHelp').isVisible(),false);
 assert.equal(await deptSelect.getAttribute('aria-describedby'),null);
 assert.equal(await page.locator('#err').textContent(),'');
 await page.getByRole('button',{name:'キャンセル'}).click();
 const adm=await browser.newPage({viewport:{width:1366,height:768}});await login(adm,'admin',pw);await adm.getByRole('button',{name:'所属課・利用者'}).click();
 const emptyRow=adm.locator('tr').filter({hasText:'新設課'});
 await emptyRow.getByText('受け手未登録',{exact:true}).waitFor();await emptyRow.getByText('管理職不在',{exact:true}).waitFor();
 const row=adm.locator('tr').filter({hasText:'試験管理職'});await row.getByRole('button',{name:'編集'}).click();
 await adm.locator('[name=role]').selectOption('担当者');await adm.locator('#readinessWarning').waitFor();assert.match(await adm.locator('#readinessWarning').textContent(),/後任の管理職/);
 await adm.locator('[name=role]').selectOption('管理職');assert.equal(await adm.locator('#readinessWarning').isVisible(),false);
 await adm.locator('[name=active]').uncheck();await adm.locator('#readinessWarning').waitFor();
 await adm.getByRole('button',{name:'保存する'}).click();await adm.locator('dialog').waitFor({state:'hidden'});await adm.locator('tr').filter({hasText:'図書課'}).filter({hasText:'管理職不在'}).waitFor();
 // 最後の管理職かつ受け手を停止すると二つの警告が出る。通常の3.5秒を超えて読めること。
 const soloRow=adm.locator('tr').filter({hasText:'単独管理職'});
 await soloRow.getByRole('button',{name:'編集'}).click();
 await adm.locator('[name=active]').uncheck();
 await adm.getByRole('button',{name:'保存する'}).click();
 const warning=adm.locator('#toast').filter({hasText:'単独課'});
 await warning.waitFor({state:'visible'});
 assert.match(await warning.textContent(),/後任の管理職/);
 assert.match(await warning.textContent(),/依頼を受ける職員/);
 await adm.waitForTimeout(4000);
 assert.ok(await warning.isVisible(),'long staffing warning disappeared after 4 seconds');
 await warning.waitFor({state:'hidden',timeout:12000});
 // 通常保存のトーストは従来通り短時間で閉じる。
 await adm.getByRole('button',{name:'課を追加'}).click();
 await adm.locator('[name=name]').fill('通常保存課');
 await adm.getByRole('button',{name:'保存する'}).click();
 const ordinary=adm.locator('#toast').filter({hasText:'設定を保存しました'});
 await ordinary.waitFor({state:'visible'});
 await ordinary.waitFor({state:'hidden',timeout:5000});
 console.log('PASS #14 request/admin browser flows, ARIA warning toggle and toast duration');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill();rmSync(data,{recursive:true,force:true});});
