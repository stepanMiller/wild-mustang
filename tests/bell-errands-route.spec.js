import { expect } from '@playwright/test';
import { test } from './fixtures.js';
import { openGame, pointer, state } from './helpers.js';
import { walkTrailPoint } from './natural-route.helpers.js';
import { createBellSave, validateBellSave, BELL_LAYOUT as L } from '../src/adventures/bell-state.js';
import { ERRAND_PATHS } from '../src/adventures/bell-errands.js';

function fordFinish() {
  const pose = ([x,z], heading=0) => ({x,z,heading});
  const state = {
    ...createBellSave(), stage:'complete', route:'ford', step:0, wait:1, waiting:false,
    elapsed:104, stageTime:2, playTime:104, lantern:true, completedRoutes:['ford'], trust:100,
    player:pose(L.home,Math.PI), foal:pose(L.child,Math.PI), herd:L.family.map(point=>pose(point)),
  };
  // A legacy completed v3 save has no errands. Its progress must survive.
  delete state.errands;
  expect(validateBellSave(state)).toBeTruthy();
  return JSON.stringify({version:3,checkpoint:null,completedChapters:[],activeAdventure:'bell-ford',
    adventures:{bellFord:state},settings:{voice:true}});
}
function joystick(page) {
  const contacts = new Set();
  const drag = (type, id, x, y) => pointer(page, '#joyBase', type, id, x, y);
  return {
    contacts,
    async down(id, x, y) { contacts.add(id); await drag('pointerdown', id, x, y); },
    async move(id, x, y) { await drag('pointermove', id, x, y); },
    async up(id) { contacts.delete(id); await drag('pointerup', id, 0, 0); },
    async release() { for (const id of contacts) await this.up(id); },
  };
}
test('Three optional rides from a previously completed ford save, resume and finish', async (
  {page:initial, context, hasTouch, browserName}, testInfo,
) => {
  test.skip(!hasTouch || browserName!=='webkit' || process.env.WILD_MUSTANG_BELL_ROUTE!=='1', 'Use WILD_MUSTANG_BELL_ROUTE=1 on WebKit iPad');
  test.setTimeout(780000);
  expect(hasTouch).toBeTruthy();
  let page=initial;
  const errors=[], done=[], seen=new Set();
  const record = p => {
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    p.on('request', r => {
      const url=new URL(r.url());
      if (/^https?:$/.test(url.protocol) && url.origin!==new URL(testInfo.project.use.baseURL).origin) errors.push(url.origin);
    });
  };
  const get = () => state(page);
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')));
  const press = selector => page.locator(selector).tap({ timeout: 20_000 });
  const choice = id => '#bellChoices [data-choice="'+id+'"]';
  const assertState = async(active=null,step=0) => {
    await expect.poll(async()=> (await get()).bell,{timeout:15000}).toMatchObject({
      stage:'complete',route:'ford',trust:100,lantern:true,completedRoutes:['ford'],errands:{active,step,done}
    });
    console.log('State verified', {active,step,done});
  };
  const screenshot = name => page.screenshot({path:testInfo.outputPath(name+'.png'),scale:'css'});
  const ride = async(point, tolerance=2) => {
    const touches=joystick(page);
    try {
      console.log('Riding to',point);
      await walkTrailPoint(page,touches,point,{tolerance,maxDeflection:.68,controlInterval:90,timeout:90000});
    } finally { await touches.release(); }
  };
  const reopen = async(active=null,step=0) => {
    await press('#btnPause');
    const saved=(await save()).adventures.bellFord;
    expect(saved.errands).toEqual({active,step,done});
    await page.close();
    page=await context.newPage();
    record(page);
    await openGame(page);
    await press('#btnContinue');
    await assertState(active,step);
    await expect.poll(async()=> (await get()).position).toMatchObject({x:saved.player.x,z:saved.player.z});
  };
  record(page);
  await openGame(page,{save:fordFinish()});
  await press('#btnContinue');
  await assertState();
  for (let count=0;count<3;count++) {
    await expect.poll(async()=> (await get()).speed).toBeLessThan(.2);
    await expect(page.locator('#bellChoices [data-choice]').first()).toBeVisible();
    await screenshot('offer-'+(count+1));
    const options=await page.locator('#bellChoices [data-choice]').evaluateAll(nodes=>nodes.map(n=>n.dataset.choice));
    console.log('Offers',options);
    const id=options.find(key=>Object.hasOwn(ERRAND_PATHS,key)&&!seen.has(key));
    expect(id).toBeTruthy();
    if (!count) expect(id).toBe('track');
    seen.add(id);
    const path=ERRAND_PATHS[id];
    await press(choice(id));
    await assertState(id);
    await screenshot('ride-'+id);
    for (const [i,point] of path.entries()) {
      await expect.poll(()=>page.evaluate(()=>window.__WILD_MUSTANG_TEST__.target())).toEqual(point);
      await ride(point, i===path.length-1?1.5:2.2);
      if(i!==path.length-1) {
        await assertState(id,i+1);
        if (!i) {
          await screenshot('waypoint-'+id);
          if (!count) await reopen(id,i+1);
        }
      } else {
        done.push(id);
        await assertState();
        expect((await save()).adventures.bellFord.errands.done).toEqual(done);
      }
    }
  }
  expect(done.slice().sort()).toEqual(['ray','shop','track']);
  await reopen();
  await screenshot('all-done');
  expect(errors).toEqual([]);
  expect((await get()).audio.unavailable).toEqual([]);
  await expect(page.locator('#bellChoices [data-choice=shop],#bellChoices [data-choice=ray],#bellChoices [data-choice=track]')).toHaveCount(0);
});
