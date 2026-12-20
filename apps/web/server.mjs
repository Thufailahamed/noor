/* global process, URL, Buffer, console */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { pages, topics, icon } from './site.mjs';
const data = process.env.NOOR_WEB_DATA || fileURLToPath(new URL('./data', import.meta.url));
mkdirSync(data, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(data + '/web.sqlite');
db.exec(`CREATE TABLE IF NOT EXISTS submissions (id INTEGER PRIMARY KEY,topic TEXT NOT NULL,email TEXT NOT NULL,message TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS registrations ON submissions(topic,email) WHERE message='';`);
const save = db.prepare('INSERT OR IGNORE INTO submissions(topic,email,message) VALUES(?,?,?)');
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  webp: 'image/webp',
  ttf: 'font/ttf',
  txt: 'text/plain',
};
const limits = new Map();
const server = createServer(async (req, res) => {
  function send(code, body = '', type = 'text/plain') {
    res.writeHead(code, {
      'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        req.url === '/lulu.html'
          ? "default-src 'self'; img-src 'self' data:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'"
          : "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    res.end(body);
  }
  try {
    const url = new URL(req.url, 'http://localhost'),
      path = url.pathname;
    if (req.method === 'POST' && path === '/submit') {
      if (
        req.headers['content-type'] !== 'application/json' ||
        (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
      )
        return send(403);
      const now = Date.now(),
        ip = req.socket.remoteAddress;
      for (const [key, v] of limits) if (now > v.until) limits.delete(key);
      if (!limits.has(ip)) limits.set(ip, { until: now + 60000, count: 0 });
      if (++limits.get(ip).count > 30) return send(429);
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        if ((size += chunk.length) > 16384) return send(413);
        chunks.push(chunk);
      }
      const { email, topic, message = '' } = JSON.parse(Buffer.concat(chunks).toString());
      if (
        !topics.includes(topic) ||
        typeof email !== 'string' ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+$/.test(email) ||
        typeof message !== 'string' ||
        message.length > 3000 ||
        (!message.trim() && topics.slice(3, 10).includes(topic))
      )
        return send(400);
      save.run(topic, email.toLowerCase(), message.trim());
      return send(201);
    }
    if (!['GET', 'HEAD'].includes(req.method)) return send(405);
    if (path === '/stage.js')
      return send(
        200,
        readFileSync(new URL('../companion/assets/lulu/stage.txt', import.meta.url)),
        'text/javascript',
      );
    if (path === '/mark.svg') return send(200, icon, 'image/svg+xml');
    if (/^\/(fonts\/)?[\w.-]+\.(html|js|css|ttf|webp|txt)$/.test(path)) {
      const body = readFileSync(new URL('./public' + path, import.meta.url));
      // Hashed URLs change with their contents, so they can be cached for good.
      res.setHeader(
        'Cache-Control',
        url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      );
      return send(200, body, types[path.split('.').pop()]);
    }
    send(pages[path] && path !== '/404' ? 200 : 404, pages[path] || pages['/404'], 'text/html');
  } catch (err) {
    send(err.code === 'ENOENT' ? 404 : err instanceof SyntaxError || err instanceof TypeError ? 400 : 500);
  }
});
server.listen(Number(process.env.PORT || 3030), process.env.HOST || '127.0.0.1', () =>
  console.log('NOOR web listening on port', server.address().port),
);
