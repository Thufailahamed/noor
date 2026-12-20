import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const branding = join(root, 'assets', 'branding');
const mobileImages = join(root, 'apps', 'mobile', 'assets', 'images');
const websitePublic = join(root, 'apps', 'website', 'public');
const adminPublic = join(root, 'apps', 'admin', 'public');

for (const dir of [mobileImages, websitePublic, adminPublic]) mkdirSync(dir, { recursive: true });

async function render(svgPath, outPath, size) {
  const svg = readFileSync(svgPath);
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(outPath);
  console.log('generated', outPath.replace(root + '/', ''));
}

await render(join(branding, 'app-icon.svg'), join(mobileImages, 'icon.png'), 1024);
await render(join(branding, 'app-icon.svg'), join(branding, 'logo-mark.png'), 512);
await render(join(branding, 'app-icon.svg'), join(websitePublic, 'icon.png'), 512);
await render(join(branding, 'app-icon.svg'), join(websitePublic, 'apple-icon.png'), 180);
await render(join(branding, 'app-icon.svg'), join(adminPublic, 'icon.png'), 256);
await render(join(branding, 'splash-mark.svg'), join(mobileImages, 'splash-icon.png'), 1024);
await render(join(branding, 'splash-mark.svg'), join(mobileImages, 'adaptive-icon.png'), 1024);

// Wide wordmark (not square): render at native aspect ratio.
const wordmark = readFileSync(join(branding, 'wordmark.svg'));
await sharp(wordmark, { density: 200 }).png().toFile(join(branding, 'wordmark.png'));
await sharp(wordmark, { density: 200 }).png().toFile(join(websitePublic, 'wordmark.png'));
const wordmarkLight = readFileSync(join(branding, 'wordmark-light.svg'));
await sharp(wordmarkLight, { density: 200 }).png().toFile(join(branding, 'wordmark-light.png'));
for (const name of ['logo-mark', 'logo-mark-light', 'logo-mark-dark', 'logo-mark-mono']) {
  const svg = readFileSync(join(branding, `${name}.svg`));
  await sharp(svg, { density: 300 }).resize(512, 512).png().toFile(join(branding, `${name}.png`));
}
console.log('generated wordmark and logo variations');
