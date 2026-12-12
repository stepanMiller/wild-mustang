import { test } from './fixtures.js';
import { expect } from '@playwright/test';
import { openGame, state, teleport, action, startChapterOne } from './helpers.js';

// The separate valley-route spec rides from start to finish using real touch.
// Keep this default regression focused on the fresh start and save boundaries.
test('The musical adventure unlocks immediately and keeps its own save across a reload and chapter one',async({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await openGame(page);
  await page.locator('#btnValleyStart').click();
  const poll=()=>expect.poll(()=>state(page),{timeout:30_000});
  await poll().toMatchObject({phase:'valley',valley:{stage:'echo'},valleyVisible:true,
    audio:{score:{scene:'echo',music:'trail',evening:true}}});
  await action(page,'Позвать');
  await teleport(page,45.6,69.6);
  await poll().toMatchObject({valley:{stage:'trust'},portrait:{weight:1},action:'Идём со мной'});
  await action(page,'Идём со мной');
  await poll().toMatchObject({valley:{stage:'bells'},audio:{score:{scene:'bells',music:'ride'}}});
  await page.locator('#btnPause').click();
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('veter-save')));
  expect(await save()).toMatchObject({activeAdventure:'valley-song',checkpoint:null,completedChapters:[],
    adventures:{valleySong:{stage:'bells',bellIndex:0}}});
  await page.reload();
  await expect(page.locator('#loading')).toHaveCount(0,{timeout:20_000});
  await page.locator('#btnContinue').click();
  await poll().toMatchObject({phase:'valley',paused:false,valley:{stage:'bells',bellIndex:0}});
  await page.locator('#btnPause').click();
  await page.locator('#btnToMenu').click();
  await startChapterOne(page);
  await poll().toMatchObject({phase:'tutorial',activeAdventure:null,valleyVisible:false,audio:{unavailable:[]}});
  expect(await save()).toMatchObject({checkpoint:{chapter:1},adventures:{valleySong:{stage:'bells'}}});
  expect(errors).toEqual([]);
});
