// npm run build && node tests/living-offline.mjs [chromium|webkit] [path/to/dist]
// Runs the real production build, separate from the Playwright suite's instrumented webServer.
import { chromium, webkit, devices } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const engine = process.argv[2] || 'chromium';
const outDir = resolve(process.argv[3] || 'dist');
const release = JSON.parse(readFileSync(join(outDir, 'release.json'), 'utf8'));
const pack = JSON.parse(readFileSync(join(outDir, 'sw.js'), 'utf8').split('\n')[0].slice('const PACK = '.length, -1));
const expected = Object.keys(pack.files);
assert.ok(expected.includes('release.json') && expected.includes('assets/characters/horse.glb'));
assert.ok(!expected.some(file => file.endsWith('.map')));
const server = await preview({
  build: {outDir},
  preview:{host:'127.0.0.1', port:0, headers:{
    'Content-Security-Policy': "default-src 'self'; worker-src 'self'; connect-src 'self' blob: data:; media-src 'self' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'"
  }}
});
const base = 'http://127.0.0.1:' + server.httpServer.address().port + '/wild-mustang/';
let browser;
try {
  browser = await ({chromium, webkit})[engine].launch(engine === 'chromium' ? {
    executablePath: process.env.WILD_MUSTANG_CHROMIUM_EXECUTABLE, args:['--enable-unsafe-swiftshader']
  } : {});
  const context = await browser.newContext({...devices['iPad Pro 11 landscape'], viewport:{width:1194,height:834}});
  const page = await context.newPage();
  const errors = [], external = [];
  context.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(base)) external.push(request.url());
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', entry => {
    if (entry.type() === 'error') console.error(entry.text().slice(0, 300));
  });
  page.setDefaultTimeout(45000);
  await page.goto(base);
  await page.locator('#loading').waitFor({state:'detached'});
  const ready = async () => {
    await page.waitForFunction(() => ['ready','unavailable'].includes(document.querySelector('#settings .sub')?.dataset.offline));
    assert.equal(await page.locator('#settings .sub').getAttribute('data-offline'),'ready');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  };
  await ready();
  const cached = await page.evaluate(async name => {
    const keys = await (await caches.open(name)).keys();
    return keys.map(r => r.url.slice(location.href.length)).sort();
  }, 'wild-mustang:' + base + ':' + pack.revision);
  assert.deepEqual(cached, expected.sort());
  console.log(engine, release.version, 'installed',cached.length, 'files');
  assert.equal(await page.evaluate(() => typeof window.__WILD_MUSTANG_TEST__), 'undefined');
  // A local record is independent of all browser cache operations.
  await page.evaluate(() => localStorage.setItem('veter-save', JSON.stringify({
    version:3, checkpoint:{chapter:1,phase:'quests',quest:1,x:-2,z:-18,trust:40,apples:0,taken:[false,false,false]},
    completedChapters:[], adventures:{}, settings:{voice:false}
  })));
  const save = await page.evaluate(() => localStorage.getItem('veter-save'));

  // Stop the origin server itself for both engines. WebKit's Playwright network switch
  // rejects navigation before the service worker, so Chromium also gets the browser switch.
  await new Promise(resolve => server.httpServer.close(resolve));
  if (engine === 'chromium') await context.setOffline(true);
  await page.goto(base + 'index.html?offline-check=1');
  await page.locator('#loading').waitFor({state:'detached'});
  await ready();
  assert.equal(await page.evaluate(() => localStorage.getItem('veter-save')), save);
  // Neither this late scene nor its voices have been requested by the menu.
  const results = await page.evaluate(async () => {
    const version = (await (await fetch('./release.json?v=next')).json()).version;
    const full = await fetch('./assets/living/end-town.mp3');
    const size = (await full.arrayBuffer()).byteLength;
    const sound = await fetch('./assets/audio/voice/bell-lamp.mp3', {headers:{Range:'bytes=0-1'}});
    return {version, size, status:sound.status, bytes:(await sound.arrayBuffer()).byteLength};
  });
  assert.equal(results.version,release.version);
  assert.ok(results.size > 1000);
  assert.deepEqual([results.status, results.bytes],[206,2]);
  await page.locator('#btnLiving').tap();
  await page.locator('#lwAction').waitFor();
  const step=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('veter-living-v1')).index);
  assert.equal(await step(),0);
  if(await page.locator('#lwAction').getAttribute('data-action')==='guide') await page.locator('#lwAction').tap();
  await page.locator('#lwAction[data-action=ready]').waitFor();
  await page.locator('#lwAction').tap();
  await page.locator('#lwModal [data-lw=next]').waitFor();
  assert.match(await page.locator('#lwModal').innerText(),/алекс/i);
  await page.locator('#lwModal [data-lw=next]').tap();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('veter-living-v1')).index===1);
  const task = await page.locator('#lwMission strong').textContent();
  console.log(engine, 'first scene complete with Alex offline, next mission', task);
  assert.equal(await page.evaluate(() => localStorage.getItem('veter-save')), save);
  await page.reload();
  await ready();
  await page.locator('#loading').waitFor({state:'detached'});
  assert.equal(await step(),1);
  await page.locator('#btnLiving').tap();
  await page.locator('#lwAction').waitFor();
  assert.equal(await page.locator('#lwMission strong').textContent(), task);
  assert.equal(await page.evaluate(() => localStorage.getItem('veter-save')), save);
  await page.locator('#lw nav [data-lw=pause]').tap();
  await page.locator('[data-lw=leave]').tap();
  await page.locator('#btnContinue').tap();
  await page.locator('#hud.on:not(.living)').waitFor();
  assert.equal(await step(),1);
  console.log(engine,'legacy save resumed offline, new progress intact');
  assert.equal(await page.locator('#error.on').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(engine, 'offline opening, reload, version, late voice, audio range, save, CSP passed');
} finally {
  await browser?.close();
  if (server.httpServer.listening) await new Promise(resolve => server.httpServer.close(resolve));
}
