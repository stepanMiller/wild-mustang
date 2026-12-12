import { expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { test } from './fixtures.js';
import { openGame, state } from './helpers.js';
import { BrowserTouches, observeRoute, touchAction, walkTrailPoint } from './natural-route.helpers.js';
import { TRAILS_LAYOUT as L } from '../src/adventures/trails-state.js';

test.skip(process.env.WILD_MUSTANG_TRAILS_ROUTE !== '1', 'Set WILD_MUSTANG_TRAILS_ROUTE=1 to ride Star Trails by touch');
test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Requires Chromium touch input');

test('Star Trails by touch: hoofprints, night flowers, jump, butterfly and reunion', async ({ page }, testInfo) => {
  test.setTimeout(1_200_000);
  const errors = [], checkpoints = [];
  const report = {
    browser: page.context().browser().version(), viewport: page.viewportSize(),
    input: 'Chromium CDP joystick and touchscreen taps', physicalIPad: false, errors, checkpoints,
  };
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const observe = () => expect.poll(() => state(page), { timeout: 45_000, intervals: [100, 250, 500] });
  const capture = async name => {
    const { trails, position, camera, audio, action, paused } = await state(page);
    checkpoints.push({ name, trails, position, camera, audio, action, paused });
    console.log(name, trails.elapsed.toFixed(1), 's, voices', audio.cueStarts);
    await page.screenshot({ path: testInfo.outputPath(name + '.png'), scale: 'css' });
    expect(audio.unavailable).toEqual([]);
    if (!paused) expect(audio.context).toBe('running');
  };
  const touches = await BrowserTouches.create(page);
  // Only observe the next destination. Every metre and action uses the live
  // joystick, public controls, ordinary physics and the regular frame clock.
  const ride = async (point, tolerance = 4) => {
    await expect.poll(async () => (await observeRoute(page)).target).toEqual(point);
    await walkTrailPoint(page, touches, point, { tolerance, maxDeflection: .44, controlInterval: 100 });
  };

  try {
    await openGame(page);
    expect(await page.evaluate(() => localStorage.getItem('veter-save'))).toBeNull();
    await page.locator('#btnTrailsStart').tap();
    await observe().toMatchObject({ phase: 'trails', trails: { stage: 'listen' } });
    const voice = (await state(page)).settings.voice;
    if (voice) await expect.poll(async () => (await state(page)).audio.cueStarts).toBeGreaterThan(0);
    await capture('01-listen');
    await touchAction(page, 'Прислушаться');
    for (const point of L.prints) await ride(point);
    await observe().toMatchObject({ trails: { stage: 'flowers' } });
    for (const [i, point] of L.flowers.entries()) {
      await ride(point);
      await observe().toMatchObject({ trails: { flowerIndex: i + 1 } });
      if (i === 0) await capture('02-bloom');
    }
    await ride(L.branch, 3.8);
    await observe().toMatchObject({ grounded: true, trails: { stage: 'branch' }, action: 'Сдвинуть ветку' });
    await capture('03-branch');
    // Use the second solution, complementary to pushing in the default test.
    await page.locator('#btnJump').tap();
    await observe().toMatchObject({ trails: { stage: 'butterfly', choice: 'jump' } });
    for (const [i, point] of L.stops.entries()) {
      await ride(point);
      await observe().toMatchObject({ trails: { guideIndex: i + 1 } });
      if (i === 0) await capture('04-butterfly');
    }
    await ride(L.home);
    await observe().toMatchObject({ trails: { stage: 'beacon', charge: 1 }, action: 'Позвать табун' });
    await capture('05-star');
    await touchAction(page, 'Позвать табун');
    await observe().toMatchObject({ trails: { stage: 'reunion' }, portrait: { weight: 1 } });
    await capture('06-family');
    await expect(page.locator('#trailsFinish')).toHaveClass(/on/, { timeout: 60_000 });
    await capture('07-finish');
    const end = checkpoints.at(-1);
    expect(end.paused).toBe(true);
    if (voice) expect(end.audio.cueStarts).toBeGreaterThan(checkpoints[0].audio.cueStarts);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')))).toMatchObject({
      activeAdventure: 'star-trails', completedChapters: [],
      adventures: { starTrails: { stage: 'complete', choice: 'jump', trackIndex: 3, flowerIndex: 3, guideIndex: 3 } },
    });
    await page.locator('#btnTrailsRoam').tap();
    await observe().toMatchObject({ paused: false, phase: 'trails', trails: { stage: 'complete' } });
    await expect(page.locator('#trailsFinish')).not.toHaveClass(/on/);
    expect(errors).toEqual([]);
  } finally {
    await touches.release();
    await writeFile(testInfo.outputPath('trails-route.json'), JSON.stringify(report, null, 2));
  }
});
