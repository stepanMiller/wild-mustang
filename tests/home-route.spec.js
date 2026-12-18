import { expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { test } from './fixtures.js';
import { CHAPTERS } from '../src/story/chapters.js';
import { openGame, state } from './helpers.js';
import { BrowserTouches, followVisibleTrail, observeRoute, touchAction, walkTrailPoint } from './natural-route.helpers.js';

test.skip(process.env.WILD_MUSTANG_HOME_ROUTE !== '1', 'Set WILD_MUSTANG_HOME_ROUTE=1 for the chapter 3 touch route');
test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'Requires Chromium touch input');

// Unlock the chapter picker once. No checkpoint or progress inside chapter 3.
test.use({
  storageState: async ({ baseURL }, use) => {
    const value = JSON.stringify({ version: 3, completedChapters: [1, 2], settings: { quality: 0 } });
    await use({ cookies: [], origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'veter-save', value }] }] });
  },
});

test('Ride home by touch from chapter 3 through the reunion and walk with the herd', async ({ page }, testInfo) => {
  test.setTimeout(1_200_000);
  const chapter = CHAPTERS[3];
  const report = {
    browser: page.context().browser().version(), viewport: page.viewportSize(), physicalIPad: false,
    input: 'Chromium touchscreen taps and joystick', initialCompleted: [1, 2],
    started: new Date().toISOString(), steps: [], errors: [],
  };
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
  page.on('response', response => {
    if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`);
  });
  const record = async (name, screenshot = false) => {
    const { current: s } = await observeRoute(page);
    const { phase, quest, questSteps, position, completedChapters, inputs, speed } = s;
    report.steps.push({ name, time: new Date().toISOString(), phase, quest, questSteps, position, completedChapters, inputs, speed });
    console.log(`${name} · ${phase} · ${quest} · ${position.x.toFixed(2)}, ${position.z.toFixed(2)}`);
    if (screenshot) await page.screenshot({ path: testInfo.outputPath(name + '.png'), scale: 'css' });
  };
  const touches = await BrowserTouches.create(page);
  try {
    await openGame(page, { loadTimeout: 120_000 });
    await page.locator('#btnChapters').tap();
    await page.locator('[data-chapter="3"]').tap();
    await expect.poll(() => state(page)).toMatchObject({
      chapter: 3, phase: 'quests', quest: 0, completedChapters: [1, 2], paused: false,
      position: { x: chapter.spawn[0], z: chapter.spawn[1] },
    });
    await record('start', true);
    await expect.poll(async () => (await state(page)).audio.context, { timeout: 45_000 }).toBe('running');
    // The last route point belongs to the automatic reunion sequence.
    for (const point of chapter.route.slice(1, -1)) {
      await followVisibleTrail(page, touches, point, { controlInterval: 100 });
      await record('trail-' + point.join('-'));
      for (const [index, quest] of chapter.quests.entries()) {
        if (quest.target[0] !== point[0] || quest.target[1] !== point[1]) continue;
        if (quest.kind === 'interact') {
          await expect.poll(async () => (await state(page)).quest).toBe(index);
          for (let step = 1; step <= (quest.steps || 1); step++) {
            await touchAction(page, quest.label);
            if (step < quest.steps) await expect.poll(async () => (await observeRoute(page)).current.questSteps).toBe(step);
            await record(quest.id + '-' + step);
          }
        }
        if (index < chapter.quests.length - 1) {
          await expect.poll(async () => (await state(page)).quest).toBe(index + 1);
        }
      }
    }
    await expect.poll(async () => (await state(page)).phase).toBe('cine');
    await expect(page.locator('#hud')).toHaveCSS('opacity', '0');
    await expect(page.locator('#cineText')).toHaveClass(/on/);
    await record('reunion', true);
    await expect.poll(async () => (await state(page)).phase, { timeout: 600_000 }).toBe('done');
    await expect(page.locator('#finish h2')).toHaveText('Мы дома');
    await expect(page.locator('#finish')).toHaveCSS('opacity', '1');
    expect((await state(page)).completedChapters).toEqual([1, 2, 3]);
    const family = await state(page);
    expect(family.companions.foal.z).toBeGreaterThan(family.companions.herd.find(h => h.role === 'parent').z);
    report.family = { companions: family.companions, camera: family.camera, render: family.render };
    await record('home', true);
    await page.locator('#btnEpilogue').tap();
    await expect.poll(() => state(page)).toMatchObject({ phase: 'epilogue', paused: false });
    await expect(page.locator('#hud')).toHaveCSS('opacity', '1');
    const home = (await state(page)).position;
    await record('epilogue-start');
    await walkTrailPoint(page, touches, [home.x - 3, home.z + 4], { tolerance: 1, controlInterval: 100 });
    await expect.poll(() => state(page)).toMatchObject({ phase: 'epilogue', inputs: { x: 0, y: 0, gallop: false } });
    await expect.poll(async () => (await state(page)).speed).toBeLessThan(.05);
    const end = await state(page);
    report.displacement = Math.hypot(end.position.x - home.x, end.position.z - home.z);
    expect(report.displacement).toBeGreaterThan(3);
    await record('epilogue-walk', true);
    const { context, cueStarts, effectStarts, unavailable } = end.audio;
    report.audio = { context, cueStarts, effectStarts, unavailable };
    expect(context).toBe('running');
    expect(cueStarts).toBeGreaterThan(0);
    expect(effectStarts).toBeGreaterThan(0);
    expect(unavailable).toEqual([]);
    await page.locator('#btnLog').tap();
    await expect(page.locator('#questList .quest.done')).toHaveCount(chapter.quests.length);
    await expect(page.locator('#questList .now')).toHaveCount(0);
    await page.locator('#btnCloseLog').tap();
    expect(report.errors).toEqual([]);
    report.passed = true;
  } finally {
    await touches.release().catch(() => {});
    report.ended = new Date().toISOString();
    await writeFile(testInfo.outputPath('route.json'), JSON.stringify(report, null, 2) + '\n');
  }
});
