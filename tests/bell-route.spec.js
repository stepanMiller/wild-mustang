import { expect } from '@playwright/test';
import { test } from './fixtures.js';
import { openGame, pointer, state } from './helpers.js';
import { BrowserTouches, touchAction, walkTrailPoint } from './natural-route.helpers.js';

const readSave = page => page.evaluate(() => JSON.parse(localStorage.getItem('veter-save')));
const observe = page => expect.poll(() => state(page), { timeout: 45_000, intervals: [120, 250, 500] });
const answer = id => `#bellChoices button[data-choice="${id}"]`;
const muted = { voice: false, music: 0, sfx: 0 };

test('Bell Ford: mute, postpone, resume and keep the original story save', async ({ page, hasTouch }) => {
  const press = async selector => hasTouch ? page.locator(selector).tap() : page.locator(selector).click();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openGame(page);
  await press('#btnPlay');
  await observe(page).toMatchObject({ phase: 'tutorial' });
  await press('#btnPause');
  const { checkpoint } = await readSave(page);
  expect(checkpoint).toMatchObject({ chapter: 1, phase: 'tutorial' });
  await press('#btnToMenu');
  await press('#btnSettings1');
  await press('#tgVoice');
  for (const id of ['#volMusic', '#volSfx']) await page.locator(id).press('Home');
  await press('#btnCloseSettings');
  await press('#btnBellStart');
  await observe(page).toMatchObject({
    phase: 'bell', activeAdventure: 'bell-ford',
    audio: { settings: muted }, bell: { stage: 'greet', lantern: false },
  });
  for (const id of ['yes', 'later']) {
    const button = page.locator(answer(id));
    await expect(button).toBeVisible();
    const rect = await button.boundingBox();
    expect(Math.min(rect.height, rect.width)).toBeGreaterThanOrEqual(44);
  }
  await press(answer('later'));
  await observe(page).toMatchObject({ bell: { stage: 'later' } });
  await press('#btnPause');
  await observe(page).toMatchObject({ paused: true });
  expect(await readSave(page)).toMatchObject({
    version: 3, checkpoint, settings: muted,
    adventures: { bellFord: { stage: 'later', lantern: false, completedRoutes: [] } },
  });
  await page.reload();
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 25_000 });
  await press('#btnContinue');
  await observe(page).toMatchObject({
    phase: 'bell', paused: false, bell: { stage: 'later' }, audio: { settings: muted, cueStarts: 0 },
  });
  await expect(page.locator('#btnAct')).toHaveClass(/on/);
  await press('#btnAct');
  await press(answer('yes'));
  await observe(page).toMatchObject({ bell: { stage: 'reeds' }, audio: { cueStarts: 0 } });
  await expect(page.locator('#direction')).toBeVisible();
  await press('#btnPause');
  await press('#btnToMenu');
  await press('#btnPlay');
  await observe(page).toMatchObject({ phase: 'tutorial', activeAdventure: null });
  expect((await readSave(page)).adventures.bellFord.stage).toBe('reeds');
  expect(errors).toEqual([]);
});

// Chromium exposes browser-level touch drags. On WebKit the public Playwright
// API exposes native taps only. Use touch PointerEvents there for the joystick,
// exactly as in camera-touch.spec.js, and native taps for every button.
async function joystick(page, browserName) {
  if (browserName === 'chromium') return BrowserTouches.create(page);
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

test('Bell Ford by touch: leave Ray, ride both paths, close the tab, replay and keep one lantern', async (
  { page: firstPage, context, hasTouch, browserName }, testInfo,
) => {
  test.skip(!hasTouch || process.env.WILD_MUSTANG_BELL_ROUTE !== '1', 'Set WILD_MUSTANG_BELL_ROUTE=1 for the complete tablet route');
  test.setTimeout(1_200_000);
  let page = firstPage, touches;
  const errors = [];
  const observeErrors = () => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    page.on('request', r => {
      const url = new URL(r.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== new URL(testInfo.project.use.baseURL).origin) errors.push(url.origin);
    });
  };
  const tap = selector => page.locator(selector).tap({ timeout: 35_000 });
  const screenshot = name => page.screenshot({ path: testInfo.outputPath(name + '.png'), scale: 'css' });
  const ride = async (point, tolerance = 2.7) => {
    // On slow software-rendered Chromium, long CDP round trips otherwise let
    // auto-follow rotate the view while the joystick is held sideways. Look
    // along the next leg first with an ordinary drag on the right of the scene.
    if (browserName === 'chromium') {
      await expect.poll(async () => (await state(page)).speed, { timeout: 20_000 }).toBeLessThan(.5);
      const { position, camera, settings } = await state(page);
      const heading = Math.atan2(point[0] - position.x, point[1] - position.z);
      const diff = heading - camera.yaw - Math.PI;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(turn) > .08) {
        const { width, height } = page.viewportSize();
        const x = width * (turn > 0 ? .48 : .68), y = height * .48;
        const destination = Math.max(8, Math.min(width - 8, x + turn / (.0055 * settings.camSens)));
        await touches.down(2, x, y);
        await touches.move(2, destination, y);
        await touches.up(2);
      }
    }
    await walkTrailPoint(page, touches, point, { tolerance, maxDeflection: .68, controlInterval: 90 });
  };
  const stage = async (stage, props = {}) => {
    await observe(page).toMatchObject({ phase: 'bell', bell: { stage, ...props } });
    console.log(browserName, stage, props);
  };
  const reopen = async () => {
    await touches.release();
    await page.close();
    page = await context.newPage();
    observeErrors();
    await openGame(page);
    touches = await joystick(page, browserName);
    await tap('#btnContinue');
  };
  try {
    observeErrors();
    const { width, height } = page.viewportSize();
    expect(width).toBeGreaterThan(height);
    await openGame(page);
    touches = await joystick(page, browserName);
    await tap('#btnBellStart');
    await stage('greet', { lantern: false });
    const L = await page.evaluate(() => window.__WILD_MUSTANG_TEST__.objects().bell.layout);
    await screenshot('01-ray');
    await tap(answer('later'));
    await stage('later');
    await ride([-4, -23]);
    await expect(page.locator('#btnAct')).not.toHaveClass(/on/);
    await ride([-6, -36]);
    await touchAction(page, 'Поговорить с Рэем');
    await stage('greet');
    for (const route of ['ford', 'bank']) {
      const ford = route === 'ford';
      const waypoints = ford ? L.water : L.bank;
      const completedRoutes = ford ? ['ford'] : ['ford', 'bank'];
      await tap(answer('yes'));
      await stage('reeds');
      await ride(L.reeds);
      await stage('choose');
      await expect.poll(async () => (await state(page)).speed).toBeLessThan(.2);
      await expect(page.locator('#hud')).toHaveClass(/is-shot/);
      await page.waitForTimeout(1_300); // Let the side view of both horses settle.
      await screenshot(route + '-choice');
      await tap(answer(route));
      await stage('escort', { route });
      if (ford) {
        // Ride away from the river. The foal must wait until the player returns.
        await ride([-4, -26]);
        await stage('escort', { step: 0, waiting: true });
        const { foal } = (await state(page)).bell;
        await ride([foal.x, foal.z], 3.5);
        await stage('escort', { step: 0, waiting: false });
      }
      for (const [i, point] of waypoints.entries()) {
        await ride(point, ford && !i ? 1.7 : 2.7);
        if (i === waypoints.length - 1) break;
        await stage('escort', { step: i + 1 });
        if (ford && !i) {
          await screenshot('water-stop');
          await tap('#btnPause');
          await observe(page).toMatchObject({ paused: true });
          const { player } = (await readSave(page)).adventures.bellFord;
          await reopen();
          await observe(page).toMatchObject({
            paused: false, position: { x: player.x, z: player.z },
            bell: { stage: 'escort', route, step: 1, lantern: false },
          });
        }
      }
      await stage('guide');
      await screenshot(route + '-fog');
      const back = [...waypoints.slice(0, -1).reverse(), L.reeds];
      for (const [i, point] of back.entries()) {
        await ride(point);
        if (i !== back.length - 1) await stage('guide', { step: i + 1 });
      }
      await stage('return');
      await ride(L.home);
      await expect(page.locator('#bellFinish')).toHaveClass(/on/, { timeout: 90_000 });
      await observe(page).toMatchObject({
        paused: true, audio: { unavailable: [] },
        bell: { stage: 'complete', route, lantern: true, completedRoutes },
      });
      await screenshot(route + '-finish');
      expect(await readSave(page)).toMatchObject({
        checkpoint: null, completedChapters: [],
        adventures: { bellFord: { stage: 'complete', route, lantern: true, completedRoutes } },
      });
      if (ford) {
        await tap('#btnBellAgain');
        await stage('greet', { route: null, lantern: true, completedRoutes });
      } else {
        await reopen();
        await observe(page).toMatchObject({
          paused: false, bell: { stage: 'complete', route, lantern: true, completedRoutes },
        });
        await expect(page.locator('#bellFinish')).not.toHaveClass(/on/);
        await screenshot('lantern-after-reload');
      }
    }
    expect(errors).toEqual([]);
  } finally {
    if (!page.isClosed()) await touches?.release();
  }
});
