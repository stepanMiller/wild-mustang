import { expect } from '@playwright/test';
import { test } from './fixtures.js';
import { action, openGame, state, teleport } from './helpers.js';
import { createValleySave, VALLEY_LAYOUT } from '../src/adventures/valley-state.js';
import { TRAILS_LAYOUT as L, TRAILS_TASKS } from '../src/adventures/trails-state.js';

// Jump between destinations in this regression, but let the game move the foal,
// award objectives, write checkpoints and run the entire closing scene itself.
test('Star Trails: five missions, reload during the flowers, save isolation and replay', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const observe = (timeout = 30_000) => expect.poll(() => state(page), { timeout, intervals: [100, 250, 500] });
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')));
  const visit = async (point, approach = point) => {
    await expect.poll(() => page.evaluate(() => window.__WILD_MUSTANG_TEST__.target())).toEqual(point);
    await teleport(page, ...approach);
  };

  await openGame(page);
  await page.locator('#btnTrailsStart').click();
  await observe().toMatchObject({
    activeAdventure: 'star-trails', phase: 'trails', trailsVisible: true, valleyVisible: false,
    trails: { stage: 'listen' }, action: 'Прислушаться',
  });
  await action(page, 'Прислушаться');
  for (const [i, point] of L.prints.entries()) {
    await visit(point);
    await observe().toMatchObject({ trails: { trackIndex: i + 1 } });
  }
  await observe().toMatchObject({ trails: { stage: 'flowers', flowerIndex: 0 } });
  await visit(L.flowers[0]);
  await observe().toMatchObject({ trails: { flowerIndex: 1 } });
  await page.locator('#btnLog').click();
  await expect(page.locator('#questList .quest')).toHaveCount(5);
  await expect(page.locator('#questList .quest.done')).toHaveCount(1);
  await expect(page.locator('#questList .quest.now')).toContainText(TRAILS_TASKS[1][0]);
  await page.locator('#btnCloseLog').click();
  await page.locator('#btnPause').click();
  const saved = await save();
  expect(saved).toMatchObject({
    activeAdventure: 'star-trails', completedChapters: [], checkpoint: null,
    adventures: { starTrails: { stage: 'flowers', flowerIndex: 1 } },
  });

  // No fixture is seeded. Continue must read the actual paused game.
  await page.reload();
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 20_000 });
  await page.locator('#btnContinue').click();
  const { x, z } = saved.adventures.starTrails.player;
  await observe().toMatchObject({
    phase: 'trails', paused: false, position: { x, z }, trails: { stage: 'flowers', flowerIndex: 1 },
  });

  // Change worlds and return via the chapter selector. Neither adventure
  // should take the other's checkpoint or leave its own cast in view.
  await page.locator('#btnPause').click();
  await page.locator('#btnToMenu').click();
  await page.locator('#btnValleyStart').click();
  await observe().toMatchObject({ phase: 'valley', valleyVisible: true, trailsVisible: false });
  await action(page, 'Позвать');
  await observe().toMatchObject({ valley: { stage: 'trust' } });
  await page.locator('#btnPause').click();
  await page.locator('#btnToMenu').click();
  const song = (await save()).adventures.valleySong;
  await page.locator('#btnChapters').click();
  await page.locator('#btnTrails').click();
  await observe().toMatchObject({
    phase: 'trails', trailsVisible: true, valleyVisible: false, trails: { stage: 'flowers', flowerIndex: 1 },
  });
  await visit(L.flowers[1]);
  await observe().toMatchObject({ trails: { flowerIndex: 2 } });
  await visit(L.flowers[2]);
  await observe().toMatchObject({ trails: { stage: 'branch', flowerIndex: 3 } });
  // Stop just short of the physical bough, inside its interaction radius.
  await visit(L.branch, [L.branch[0] - 1, L.branch[1] - 3]);
  await action(page, 'Сдвинуть ветку');
  await observe().toMatchObject({ trails: { stage: 'butterfly', choice: 'push' } });
  for (const [i, point] of L.stops.entries()) {
    await visit(point);
    await observe().toMatchObject({ trails: { guideIndex: i + 1 } });
  }
  await observe().toMatchObject({ trails: { stage: 'beacon', charge: 0 } });
  await visit(L.home);
  await observe(90_000).toMatchObject({ trails: { charge: 1 }, action: 'Позвать табун' });
  await action(page, 'Позвать табун');
  await observe().toMatchObject({ trails: { stage: 'reunion' } });
  await expect(page.locator('#trailsFinish')).toHaveClass(/on/, { timeout: 60_000 });
  await observe().toMatchObject({ paused: true, trails: { stage: 'complete' }, audio: { unavailable: [] } });
  const complete = await save();
  expect(complete.adventures.starTrails).toMatchObject({ stage: 'complete', choice: 'push' });
  expect(complete.adventures.valleySong).toEqual(song);
  expect(complete.completedChapters).toEqual([]);
  expect(complete.checkpoint).toBeNull();

  await page.locator('#btnTrailsAgain').click();
  await expect(page.locator('#trailsFinish')).not.toHaveClass(/on/);
  await observe().toMatchObject({
    phase: 'trails', paused: false,
    trails: { stage: 'listen', trackIndex: 0, flowerIndex: 0, guideIndex: 0, choice: null, charge: 0 },
  });
  expect((await save()).adventures.valleySong).toEqual(song);
  expect(errors).toEqual([]);
});

// A player updating from the previous release can arrive at Star Trails
// straight from the last note. The old v3 save has no starTrails field.
test('The previous Valley Song ending leads to Star Trails without replacing the main journey', async ({ page }) => {
  const song = createValleySave();
  Object.assign(song, {
    stage: 'song', elapsed: 81, stageTime: 9, bellIndex: 3, calm: 1, noteIndex: 2, listening: true,
    player: { x: VALLEY_LAYOUT.home[0], z: VALLEY_LAYOUT.home[1], heading: Math.PI },
    foal: { x: 20.8, z: -58.6, heading: -.95 },
  });
  const checkpoint = {
    chapter: 2, x: -72, z: -64, phase: 'quests', quest: 0, apples: 0, taken: [true, true, true],
    trust: 80, alexFollows: true, foalFreed: true, playTime: 24,
  };
  await openGame(page, { save: JSON.stringify({
    version: 3, activeAdventure: 'valley-song', adventures: { valleySong: song },
    checkpoint, completedChapters: [1], settings: { voice: false },
  }) });
  await page.locator('#btnContinue').click();
  await action(page, 'Ответить');
  await expect(page.locator('#valleyFinish')).toHaveClass(/on/, { timeout: 60_000 });
  await page.locator('#btnValleyTrails').click();
  await expect(page.locator('#valleyFinish')).not.toHaveClass(/on/);
  await expect.poll(() => state(page)).toMatchObject({
    activeAdventure: 'star-trails', trailsVisible: true, valleyVisible: false, paused: false,
    trails: { stage: 'listen' }, valley: { stage: 'complete' }, settings: { voice: false },
  });
  await action(page, 'Прислушаться');
  await expect.poll(async () => (await state(page)).trails.stage).toBe('tracks');
  await page.locator('#btnPause').click();
  await page.locator('#btnToMenu').click();
  await page.locator('#btnPlay').click();
  await expect.poll(() => state(page)).toMatchObject({
    chapter: 2, phase: 'quests', completedChapters: [1], activeAdventure: null,
    trailsVisible: false, valleyVisible: false, position: { x: checkpoint.x, z: checkpoint.z },
    audio: { cueStarts: 0 },
  });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')))).toMatchObject({
    adventures: { valleySong: { stage: 'complete' }, starTrails: { stage: 'tracks' } },
  });
});
