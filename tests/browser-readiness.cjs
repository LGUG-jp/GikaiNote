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
 execFileSync(php,['bin/setup.php'],{cwd:root,env});
 server=spawn(php,['-S','127.0.0.1:'+port,'-t','public'],{cwd:root,env,stdio:'ignore'});
 for(let i=0;i<50;i++){try{await fetch(base);break}catch{await new Promise(r=>setTimeout(r,80))}}
 function client(){let csrf='',cookie='';return async(op,p={})=>{
 const res=await fetch(base+'/api.php',{method:'POST',headers:{'X-Gikai':'1','X-CSRF':csrf,'Content-Type':'application/json',cookie},body:JSON.stringify({op,token:randomBytes(16).toString('hex'),...p})});
 const r=await res.json();assert.equal(res.status,200,JSON.stringify(r));csrf=r.csrf;const c=res.headers.get('set-cookie');if(c)cookie=c.split(';')[0];return r;
 }}
 const user=client();await user('session');const {today}=await user('boot');
 const d=(await user('department',{name:'図書課'})).id, empty=(await user('department',{name:'新設課'})).id;
 const term=(await user('term',{name:'テスト会期',due:today,depts:[d]})).id;
 const meet=(await user('meeting',{term,name:'一般質問',held:today})).id;
 await user('create',{title:'図書館の試験案件',meet,m:0,dept:d});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 page.setDefaultTimeout(5000);await page.goto(base);await page.locator('body:not(.locked)').waitFor();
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
 await deptSelect.selectOption(String(empty));
 await page.locator('[name=job]').fill('試験依頼');
 await page.getByRole('button',{name:'依頼を登録'}).click();
 await page.getByText('試験依頼',{exact:true}).waitFor();
 await page.locator('#sidebar .nav[data-v=requests]').click();
 await page.locator('#requestDept').selectOption(String(empty));
 await page.getByRole('button',{name:'引き受ける',exact:true}).click();
 await page.locator('dialog [type=submit]').click();
 await page.getByRole('button',{name:'回答を記録',exact:true}).click();
 await page.locator('dialog [name=msg]').fill('確認済み');
 await page.locator('dialog [type=submit]').click();
 await page.getByRole('button',{name:'回答を確認',exact:true}).waitFor();
 console.log('PASS #21 依頼・回答');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill();rmSync(data,{recursive:true,force:true});});
