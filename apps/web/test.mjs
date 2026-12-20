import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pages, topics } from './site.mjs';
import { apps, divisions } from './content.mjs';
test('all destinations and references exist', () => {
  for (const [path, html] of Object.entries(pages)) {
    assert.equal(html.match(/<h1>/g)?.length, 1, path);
    assert.ok(!html.includes('undefined'), path);
    for (const [, target] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      const [url, id] = target.split('#');
      const to = url.split('?')[0];
      if (id) assert.ok(pages[to || path]?.includes('id="' + id + '"'), path + ' ' + target);
      if (to) assert.ok(pages[to] || to === '/mark.svg' || existsSync('public' + to), path + ' ' + target);
    }
    for (const [, topic] of html.matchAll(/name="topic" value="([^"]+)"/g))
      assert.ok(topics.includes(topic), topic);
  }
});
test('every division and app has its own route and apps have waitlists', () => {
  for (const id of Object.keys(divisions)) assert.ok(pages['/' + id]);
  for (const id of Object.keys(apps)) assert.match(pages['/apps/' + id], /Join the waitlist/);
});
test('edition controls and app reel are present on every page', () => {
  for (const [path, html] of Object.entries(pages)) {
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, path);
    for (const id of ['press', 'motion', 'theme', 'print', 'sound', 'menu-all'])
      assert.ok(ids.includes(id), path);
    const reel = html.match(/<div class="reel">(.+?)<\/dialog>/)?.[1];
    for (const slug of Object.keys(apps)) assert.ok(reel?.includes('href="/apps/' + slug + '"'), path);
  }
});
