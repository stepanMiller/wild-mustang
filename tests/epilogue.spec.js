import { expect } from '@playwright/test';
import { test } from './fixtures.js';
import { openGame, state } from './helpers.js';

test('Continuing a family walk leaves every story objective complete', async ({ page }, testInfo) => {
  const save = JSON.stringify({
    version: 3, completedChapters: [1, 2, 3], settings: { quality: 0, hints: true },
    checkpoint: {
      chapter: 3, x: 97, z: -94, quest: 5, trust: 100, apples: 0, taken: [true, true, true],
      phase: 'epilogue', alexFollows: true, foalFreed: true,
    },
  });
  await openGame(page, { save, loadTimeout: 120_000 });
  await page.locator('#btnContinue').click();
  await expect.poll(() => state(page)).toMatchObject({ phase: 'epilogue', completedChapters: [1, 2, 3] });
  await expect(page.locator('#trackTitle')).toHaveText('Мы дома');
  await expect(page.locator('#direction')).toBeHidden();
  await expect(page.locator('#hint')).not.toHaveClass(/on/);
  await page.screenshot({ path: testInfo.outputPath('resume.png'), scale: 'css' });
  await page.locator('#btnLog').click();
  await expect(page.locator('#log')).toHaveClass(/on/);
  await expect(page.locator('#questList .quest.done')).toHaveCount(6);
  await expect(page.locator('#questList .now')).toHaveCount(0);
  await page.locator('#btnCloseLog').click();
  await expect.poll(() => state(page)).toMatchObject({ phase: 'epilogue', paused: false });
});
