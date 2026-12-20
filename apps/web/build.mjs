import { pages, icon } from './site.mjs';
import { mkdirSync, cpSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/mark.svg', icon);
for (const [path, html] of Object.entries(pages)) {
  const dir = 'dist' + path;
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/index.html', html);
}
writeFileSync('dist/404.html', pages['/404']);
cpSync('../companion/assets/lulu/stage.txt', 'dist/stage.js');
