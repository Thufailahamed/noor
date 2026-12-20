/* global window, console */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 760 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL('../dist/Lulu.html').href);
  const frame = page.frames()[1];
  await frame.waitForSelector('canvas');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: '/tmp/lulu-demo.png' });
  await page.getByRole('button', { name: 'Wave' }).click();
  await page.selectOption('#environment', 'oasis');
  await page.selectOption('#accessory', 'flower');
  await page.getByRole('button', { name: 'Rotate' }).click();
  await frame.evaluate(() => {
    window.events = [];
    window.ReactNativeWebView = { postMessage: (s) => window.events.push(s) };
  });
  await frame.locator('canvas').click({ position: { x: 381, y: 332 } });
  await page.waitForTimeout(750);
  console.log(await frame.evaluate(() => window.events), errors);
  await page.screenshot({ path: '/tmp/lulu-book.png' });
  assert.deepEqual(await frame.evaluate(() => window.events), ['journal']);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
