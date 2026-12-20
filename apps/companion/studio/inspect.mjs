/* global window,console */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 380, height: 348 }, deviceScaleFactor: 2 });
page.on('console', (m) => console.log(m.text().slice(0, 300)));
page.on('pageerror', (m) => console.log(m.message));
await page.goto(pathToFileURL('preview.html').href);
for (const [name, angle, accessory] of [
  ['front', -0.43, 'scarf'],
  ['side', 1.38, 'cap'],
  ['flower', 0, 'flower'],
]) {
  await page.evaluate((p) => window.configure(p), { angle, accessory, still: true });
  await page.waitForTimeout(450);
  await page.screenshot({ path: '/tmp/' + name + '.png' });
}
await browser.close();
