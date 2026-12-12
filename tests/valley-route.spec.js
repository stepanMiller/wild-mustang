import { expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { test } from './fixtures.js';
import { openGame, state } from './helpers.js';
import { BrowserTouches, observeRoute, touchAction, walkTrailPoint } from './natural-route.helpers.js';
import { VALLEY_LAYOUT } from '../src/adventures/valley-state.js';

// Opt in before allocating browser fixtures. The route runs at normal game speed.
test.skip(process.env.WILD_MUSTANG_VALLEY_ROUTE !== '1', 'Set WILD_MUSTANG_VALLEY_ROUTE=1 to ride the full valley route');
test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Requires Chromium touch input');

test('Valley Song: first launch, three arches, duet and reunion by touch with sound', async ({ page }, testInfo) => {
  test.setTimeout(1_200_000);
  const errors = [], checkpoints = [];
  const report = {
    browser: page.context().browser().version(), viewport: page.viewportSize(),
    input: 'Chromium CDP joystick and touchscreen taps', physicalIPad: false,
    started: new Date().toISOString(), audioFiles: [], errors, checkpoints,
  };
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    const file = new URL(response.url()).pathname.split('/assets/audio/')[1];
    if (response.ok() && file && !report.audioFiles.includes(file)) report.audioFiles.push(file);
  });
  const observe = () => expect.poll(() => state(page), { timeout: 45_000, intervals: [100, 200, 300] });
  const capture = async name => {
    const { valley, position, camera, audio, action, portrait, paused } = await state(page);
    checkpoints.push({ name, time: new Date().toISOString(), valley, position, camera, audio, action, portrait, paused });
    console.log(`${name} at ${valley.elapsed.toFixed(1)} s, voices ${audio.cueStarts}, accents ${audio.score.accentStarts}`);
    // Let the button or end panel finish its CSS fade before recording it.
    // Gameplay readiness itself is checked by touchAction and the stage checks.
    if (action || paused) await page.waitForTimeout(550);
    await page.screenshot({ path: testInfo.outputPath(name + '.png'), scale: 'css' });
    expect(audio.unavailable).toEqual([]);
    if (!paused) expect(audio.context).toBe('running');
  };
  const touches = await BrowserTouches.create(page);
  // Diagnostics only observe the next marked destination. Browser touch events
  // drive the joystick and action button throughout, including the final note.
  const ride = async (point, tolerance) => {
    expect((await observeRoute(page)).target).toEqual(point);
    await walkTrailPoint(page, touches, point, { tolerance, maxDeflection: .44, controlInterval: 100 });
  };
  try {
    await openGame(page);
    report.deviceScaleFactor = await page.evaluate(() => devicePixelRatio);
    expect(await page.evaluate(() => localStorage.getItem('veter-save'))).toBeNull();
    await page.locator('#btnValleyStart').tap();
    await observe().toMatchObject({
      phase: 'valley', activeAdventure: 'valley-song', valley: { stage: 'echo' },
      settings: { voice: true }, audio: { context: 'running', score: { music: 'trail', evening: true } },
    });
    await expect.poll(async () => (await state(page)).audio.cueStarts).toBeGreaterThan(0);
    await capture('01-call');
    await touchAction(page, 'Позвать');
    await ride(VALLEY_LAYOUT.foal, 5);
    await observe().toMatchObject({ valley: { stage: 'trust', calm: 1 }, portrait: { weight: 1 } });
    await capture('02-friend');
    await touchAction(page, 'Идём со мной');

    for (const [i, bell] of VALLEY_LAYOUT.bells.entries()) {
      const before = (await state(page)).audio.score.accentStarts;
      await ride(bell, 3.8);
      await observe().toMatchObject({
        valley: { stage: 'bells', bellIndex: i + 1, pending: false },
        audio: { score: { music: 'ride', lastAccent: 'echo' } },
      });
      expect((await state(page)).audio.score.accentStarts).toBeGreaterThanOrEqual(before + 2);
      await capture(`0${i + 3}-arch`);
    }
    await ride(VALLEY_LAYOUT.home, 5);
    for (let i = 0; i < 3; i++) {
      await observe().toMatchObject({
        valley: { stage: 'song', noteIndex: i, listening: true },
        audio: { score: { scene: 'song', lastAccent: 'echo' } },
      });
      await capture(`0${i + 6}-note`);
      const before = (await state(page)).audio.score.accentStarts;
      await touchAction(page, 'Ответить');
      await observe().toMatchObject({ valley: { noteIndex: i + 1 } });
      await expect.poll(async () => (await state(page)).audio.score.accentStarts).toBeGreaterThan(before);
    }
    await observe().toMatchObject({
      valley: { stage: 'reunion' }, portrait: { weight: 1 },
      audio: { score: { scene: 'reunion', lastAccent: 'finale' } },
    });
    await capture('09-reunion');
    await expect(page.locator('#valleyFinish')).toHaveClass(/on/, { timeout: 60_000 });
    await capture('10-finish');
    // A paused frame can retain the camera position but reset its aim to
    // Veter, obscuring the family behind the completion panel.
    const family = checkpoints.at(-2).portrait, finish = checkpoints.at(-1);
    expect(finish.valley.stage).toBe('complete');
    expect(Math.hypot(finish.camera.look.x - family.x, finish.camera.look.z - family.z),
      'Keep the mother and foal in view on the finish screen').toBeLessThan(2);
    expect(report.audioFiles).toEqual(expect.arrayContaining([
      'voice/valley-intro.mp3', 'voice/valley-song.mp3', 'voice/valley-finale.mp3',
      'score/foal.mp3', 'score/bell.mp3', 'score/echo.mp3', 'score/herd.mp3', 'score/finale.mp3',
    ]));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')));
    expect(saved).toMatchObject({
      activeAdventure: 'valley-song', completedChapters: [],
      adventures: { valleySong: { stage: 'complete', bellIndex: 3, noteIndex: 3 } },
    });
    expect(errors).toEqual([]);
  } finally {
    await touches.release();
    await writeFile(testInfo.outputPath('valley-route.json'), JSON.stringify(report, null, 2));
  }
});
