/* global window,console */
import assert from 'node:assert/strict';
import { controller } from './motion.js';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const c = controller(() => 0.2);
assert.equal(c.play('walking', 2, 'idle'), true);
assert.equal(c.play('reading', 2.2, 'guide'), true);
assert.equal(c.play('celebrating', 2.3, 'touch'), true);
assert.equal(c.play('thinking', 2.4, 'voice'), false);
assert.equal(c.play('sleeping', 2.5, 'critical'), true);
assert.equal(c.play('celebrating', 2.6, 'touch'), false);
assert.equal(c.update(2.7, 0.1, {}).name, 'sleeping');
c.word(5, 'hello');
assert.ok(c.update(5.1, 0.2, { voice: 'talking' }).jaw > 0.6);
assert.ok(c.update(5.6, 0.2, { voice: 'talking' }).jaw < 0.1);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 340 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.events = [];
    window.ReactNativeWebView = { postMessage: (s) => window.events.push(s) };
  });
  await page.goto(pathToFileURL('preview.html').href);
  await page.waitForFunction(() => window.events.includes('ready'));
  await page.mouse.click(183, 175);
  await page.waitForTimeout(620);
  await page.mouse.dblclick(190, 150);
  await page.waitForTimeout(450);
  await page.mouse.click(355, 170);
  await page.waitForTimeout(620);
  await page.mouse.click(22, 280);
  await page.waitForTimeout(620);
  await page.mouse.move(180, 151);
  await page.mouse.down();
  await page.waitForTimeout(680);
  await page.mouse.up();
  const events = await page.evaluate(() => window.events);
  console.log(events);
  assert.deepEqual(events, ['ready', 'curious', 'celebrating', 'lantern', 'flowers', 'stretching']);
  await page.evaluate(() => window.configure({ preview: true, accessory: 'cap', low: true, environment: 'mountain' }));
  await page.mouse.move(120, 180);
  await page.mouse.down();
  await page.mouse.move(270, 180, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(550);
  await page.screenshot({ path: '/tmp/lulu-rotate.png' });
  await page.evaluate(() =>
    window.configure({ angle: -0.42, preview: false, phase: 'night', accessory: 'flower', environment: 'garden' }),
  );
  await page.waitForTimeout(1900);
  await page.screenshot({ path: '/tmp/lulu-night.png' });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
