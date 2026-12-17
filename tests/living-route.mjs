// npm run build && node tests/living-route.mjs [webkit|chromium] [0..4095] [--fast]
// The optional faster clock is injected locally. Keep the production binary untouched.
import {preview} from 'vite';
import {webkit,chromium,devices} from 'playwright';
import {steps} from '../src/living/book.js';
import {restore,task} from '../src/living/state.js';
import {solvePuzzle} from './living-solve.mjs';
import assert from 'node:assert/strict';
const [engine='webkit',mask='0',speed]=process.argv.slice(2);
const bits=Number(mask);
assert.ok(Number.isInteger(bits)&&bits>=0&&bits<4096);
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const url='http://127.0.0.1:'+server.httpServer.address().port+'/wild-mustang/';
let browser;
try{
  browser=await ({webkit,chromium})[engine].launch(engine==='chromium'?{
    executablePath:process.env.WILD_MUSTANG_CHROMIUM_EXECUTABLE,args:['--enable-unsafe-swiftshader']
  }:{});
  const page=await browser.newPage({...devices['iPad Pro 11 landscape'],deviceScaleFactor:1,
    viewport:{width:1194,height:834}, serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))errors.push('External request '+r.url());});
  if(speed==='--fast'){
    // The game still runs all the original fixed-size (<= 50 ms) movement and collision substeps.
    await page.route('**/assets/game-*.js',async route=>{
      const response=await route.fetch(),code=await response.text();
      const tick=/Math\.min\((\w+)\.getDelta\(\),\.4\)/;
      assert.match(code,tick);
      await route.fulfill({response,body:code.replace(tick,'($1.getDelta(),2)')});
    });
  }
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('veter-living-v1')));
  const tap=sel=>page.locator(sel).tap({timeout:30000});
  await page.goto(url);
  await page.locator('#loading').waitFor({state:'detached'});
  await tap('#btnLiving');
  await page.locator('#lwAction').waitFor();
  let choice=0;
  for(let i=0;i<steps.length;i++){
    const s=await save(),t=task(s);
    assert.equal(s.index,i);
    console.log(i+1,t.title,t.kind);
    const action=page.locator('#lwAction');
    if(await action.getAttribute('data-action')==='guide')await tap('#lwAction');
    if(t.kind==='jump'){
      await page.locator('#lwAction[data-action=wait]').waitFor({timeout:90000});
      await tap('#btnJump');
    }
    await page.locator('#lwAction[data-action=ready]').waitFor({timeout:90000});
    await tap('#lwAction');
    await tap(t.kind==='choice'?'[data-lw=pick'+((bits>>choice++)&1)+']':'[data-lw=next]');
    if(['bridge','tracks','song','wire','cargo'].includes(t.kind))await solvePuzzle(page,t.kind,i);
    await page.waitForFunction(i=>JSON.parse(localStorage.getItem('veter-living-v1')).index===i+1,i);
  }
  const done=await save();
  assert.equal(choice,12);assert.equal(done.index,70);assert.ok(done.ending);
  assert.equal(restore(done).ending,done.ending);
  await tap('[data-lw=roam]');
  assert.equal(await page.locator('#lwMission strong').textContent(),'Свободная прогулка');
  assert.deepEqual(errors,[]);
  console.log('Complete',engine,bits,done.ending);
}finally{
  await browser?.close();
  server.httpServer.close();
}
