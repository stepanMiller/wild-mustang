import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { test } from './fixtures.js';

// Keep the mixer isolated from 3D and the legacy music. MP3 requests still go
// through the normal static host under the GitHub Pages path.
test('The living score produces audio and each local line decodes after a gesture', async ({ page, baseURL }) => {
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (new URL(request.url()).origin !== new URL(baseURL).origin) external.push(request.url());
  });
  await page.route('**/audio-check.js', route => route.fulfill({
    path: fileURLToPath(new URL('../src/living/sound.js', import.meta.url)),
    contentType: 'text/javascript'
  }));
  await page.route('**/audio-check.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<meta name="viewport" content="width=device-width,initial-scale=1">
      <button>Начать</button>
      <script type="module">
        import { createLivingSound, CLIPS } from './audio-check.js';
        class MeasuredContext extends AudioContext {
          constructor() {
            super();
            window.ctx = this;
            window.meter = this.createAnalyser();
            meter.connect(super.destination);
          }
          get destination() { return window.meter; }
        }
        window.ids = Object.keys(CLIPS);
        window.sound = createLivingSound({AudioContextClass: MeasuredContext});
        document.querySelector('button').onclick = sound.start;
      </script>`
  }));
  await page.goto('audio-check.html');
  await page.getByRole('button').click();
  const audioState = () => page.evaluate(() => window.ctx?.state);
  await expect.poll(audioState).toBe('running');
  for (const mood of ['town', 'ride', 'mystery', 'race', 'storm', 'finale']) {
    await page.evaluate(theme => sound.update(theme), mood);
    await page.waitForTimeout(530);
    await expect.poll(() => page.evaluate(() => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    }), { message: mood }).toBeGreaterThan(.0001);
  }
  const started = await page.evaluate(async () => {
    const successful = [];
    for (const id of [...ids, 'train', 'wind', 'success']) {
      if (await sound.play(id)) successful.push(id);
    }
    return successful;
  });
  expect(started).toHaveLength(28);
  await page.evaluate(() => sound.pause());
  await expect.poll(audioState).toBe('suspended');
  await page.getByRole('button').click();
  await expect.poll(audioState).toBe('running');
  expect(await page.evaluate(() => [0,1,2,3,4].every(sound.tone))).toBe(true);
  await page.evaluate(() => sound.stop());
  await expect.poll(audioState).toBe('closed');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
