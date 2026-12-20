/* global URL */
import {
  apps,
  divisions,
  articles,
  policies,
  day,
  collections,
  values,
  roadmap,
  status,
  ramadan,
  benefits,
} from './content.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
// Stamp each stylesheet and script with a hash of its contents so browsers
// fetch the new file after a deploy instead of a cached copy.
const asset = (file) =>
  `/${file}?v=${createHash('sha256')
    .update(readFileSync(new URL('./public/' + file, import.meta.url)))
    .digest('hex')
    .slice(0, 10)}`;
const entries = Object.entries,
  keys = Object.keys;
const map = (a, f) => a.map(f).join('');
const pairs = (s) =>
  s.split('|').reduce((a, v, i) => {
    if (i % 2) a.at(-1).push(v);
    else a.push([v]);
    return a;
  }, []);
const mark = `<svg viewBox="-26 -26 52 52" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">${map(Array.from({ length: 8 }), (_, i) => `<path transform="rotate(${45 * i})" d="M0 -24 Q-1 -20 -6 -14 L0 0 L6 -14 Q1 -20 0 -24Z M-6 -14L-9.94 -9.94"/>`)}</svg>`;
const logo = `<a class="logo" href="/">${mark}NOOR</a>`;
const arrow = `<svg width="21" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>`;
const btn = (url, label, cls = '') => `<a href="${url}" class="btn ${cls}">${label} ${arrow}</a>`;
const tag = (t) => `<div class="tag">${t}</div>`;
const screenshotAlt = {
  home: 'NOOR Quran home and daily reading overview',
  quran: 'Quran reading and chapter selection',
  journey: 'Reading journey and goals',
  together: 'Together shared living room',
  play: 'Together activities',
  connect: 'Together connection screen',
};
const pic = (p, cls = '', eager = false) =>
  `<img class="${cls}" alt="${screenshotAlt[p] || ''}" src="/${p}.webp" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
const copy = (label, h, d = '', cta = '') => `${tag(label)}<h2>${h}</h2>${d ? `<p>${d}</p>` : ''}${cta}`;
const groups = {
  Explore: {
    ecosystem: 'Ecosystem',
    apps: 'Applications',
    learning: 'Learning',
    games: 'Games',
    originals: 'Originals',
    ramadan: 'Ramadan',
    plus: 'NOOR Plus',
  },
  Company: {
    about: 'About NOOR',
    'about#vision': 'Our Vision',
    careers: 'Careers',
    partnerships: 'Partnerships',
    journal: 'Journal',
    community: 'Community',
    '#closing': 'A note from NOOR',
  },
  Support: {
    help: 'Help Centre',
    faq: 'FAQs',
    support: 'Product Support',
    contact: 'Contact',
    deletion: 'Account and Data Deletion',
  },
  Trust: Object.fromEntries(
    entries(policies)
      .filter(([k]) => k !== 'deletion')
      .map(([k, [n]]) => [k, n]),
  ),
};
const links = (g) => map(entries(g), ([k, n]) => `<a href="/${k}">${n}</a>`);
const header = (
  path,
) => `<a class="skip" href="#main">Skip to content</a><header>${logo}<nav>${map(entries({ '': 'Home', ecosystem: 'Ecosystem', apps: 'Apps', learning: 'Learning', games: 'Games', originals: 'Originals', about: 'About' }), ([k, n]) => `<div><a ${path.split('/')[1] === k ? 'aria-current="page"' : ''} href="/${k}">${n}</a>${['ecosystem', 'apps'].includes(k) ? `<button data-menu="${k}" aria-label="Show ${n} menu" aria-expanded="false">⌄</button>` : ''}</div>`)}</nav><button class="explore" data-menu="all" aria-expanded="false">Explore NOOR ${arrow}</button><button class="mobile" aria-label="Menu" data-menu="all" aria-expanded="false"><i></i><i></i></button>
${map(['apps', 'ecosystem', 'all'], (k) => `<div hidden class="menu" id="menu-${k}">${k === 'all' ? map(entries(groups).slice(0, 3), ([n, g]) => `<div><b>${n}</b>${links(g)}</div>`) : `<div><b>${k === 'apps' ? 'Applications' : 'Divisions'}</b>${map(entries(k === 'apps' ? apps : divisions), ([id, [n]]) => `<a href="/${k === 'apps' ? 'apps/' : ''}${id}">${n}</a>`)}</div>`}<div class="menuPic">${pic(k === 'apps' ? 'faith' : 'night')}${btn(k === 'apps' ? '/apps' : '/plus', k === 'apps' ? 'All applications' : 'NOOR Plus')}</div></div>`)}</header>`;
export const topics = [
  'Newsletter',
  'Community',
  'Beta testing',
  'Feedback',
  'Creator collaboration',
  'Partnership',
  'Support',
  'Contact',
  'Data request',
  'Careers',
  'NOOR Plus',
  ...Object.values(apps).map((a) => a[0]),
];
const form = (topic = 'Newsletter', label = 'Subscribe', options = []) =>
  `<form method="post" action="/submit">${options.length ? `<select aria-label="Reason for contacting NOOR" name="topic">${map(options, (x) => `<option>${x}</option>`)}</select>` : `<input type="hidden" name="topic" value="${topic}">`}${options.length || ['Partnership', 'Support', 'Contact', 'Data request', 'Careers'].includes(topic) ? `<textarea name="message" aria-label="Message" placeholder="Your message" maxlength="3000" required></textarea>` : ''}<div><input aria-label="Email address" placeholder="Email address" type="email" name="email" autocomplete="email" required maxlength="254"><button>${label} ${arrow}</button></div><small role="status">${options.length ? '' : 'We’ll use your email for this request. '}<a href="/privacy">Privacy policy</a></small></form>`;
const footer = `<footer><div>${logo}<h3>نور · Illuminate Your Life.</h3>${form()}</div>${map(entries(groups), ([n, g]) => `<div><b>${n}</b>${links(g)}</div>`)}<section>© ${new Date().getFullYear()} NOOR <span>Created with purpose. Built for everyone.</span></section></footer>`;
const controls = (count) =>
  `<div class="controls"><button aria-label="Previous slide" data-step="-1">${arrow}</button><span aria-live="polite">01</span><i style="--count:${count}"></i>0${count}<button aria-label="Next slide" data-step="1">${arrow}</button></div>`;
const sun = `<svg class="sun" viewBox="-71 -56 142 62" fill="none" stroke="currentColor" aria-hidden="true"><g>${map(Array.from({ length: 45 }), (_, i) => `<path transform="rotate(${i * 4 - 88})" d="M0 -23V-${i % 2 ? 39 : 52}"/>`)}</g><path d="M-19 0a19 19 0 0 1 38 0M-69 0H69M-45 5H45" stroke-width="2"/></svg>`;
const mast = `<div class="mast"><div>${sun}<b>Faith. Life. Connected.</b></div><a href="/" aria-label="NOOR home">NOOR</a><div><small>Edition</small><strong>№ 01</strong><b>Illuminate Your Life.</b></div></div>
<div class="dateline"><time>First edition</time><b>${mark} A digital ecosystem for Muslim life ${mark}</b><a href="#intro">Scroll to unfold ↓</a></div>`;
// The home page is set as one edition: each section is a numbered page.
const sheets = [
  ['front', 'Front', '#073d32', 'A brighter world for every Muslim.', 'dawn'],
  ['faith', 'Faith', '#529787', 'More than an app. A way of life.', 'faith'],
  ['ecosystem', 'Ecosystem', '#cca456', 'Six worlds, one family of apps.', 'garden'],
  ['day', 'A day', '#98ad84', 'With you from Fajr to Isha.', 'hike'],
  ['apps', 'Applications', '#b76447', 'Seven apps go to press.', 'home'],
  ['culture', 'Culture', '#416066', 'Stories, games and lessons for the family.', 'desert'],
  ['ramadan', 'Ramadan', '#887343', 'The moon is sighted. The month begins.', 'night'],
  ['opinion', 'Opinion', '#529787', 'Everything we build begins with purpose.', 'dome'],
  ['letters', 'Letters', '#cca456', 'Write to the editors.', 'family'],
];
const pageOf = (k) => sheets.findIndex((s) => s[0] === k) + 1;
const sheet = (k, body, cls = '') => {
  const [, n, c] = sheets[pageOf(k) - 1];
  return `<section class="sheet ${cls}" id="p-${k}" data-page="${pageOf(k)}" data-name="${n}" style="--plate:${c}"><div class="slug-line" aria-hidden="true"><b>Out</b><i></i><span>⊕</span><i></i><b>Page ${pageOf(k)} · ${n}</b></div><div class="folio"><a href="/">NOOR</a><span>${n}</span><span><i></i>Page ${pageOf(k)}</span></div>${body}</section>`;
};
const kicker = (n, k, h = 'h2') =>
  `<div class="kicker" style="--plate:${sheets[pageOf(k) - 1][2]}"><${h}>${n}</${h}><span><i></i>Page ${pageOf(k)}</span></div>`;
const art3d = { star: 'The NOOR star, turning', moon: 'The new moon', sun: 'The sun crossing the sky' };
const cut = (art, caption, cls = '', link = '') =>
  `<figure class="cut ${cls}" data-art="${art}">${art3d[art] ? `<canvas role="img" aria-label="${art3d[art]}"></canvas>` : `${pic(art)}<canvas aria-hidden="true"></canvas>`}<figcaption>${caption}${link ? ` <a href="${link[0]}">${link[1]} ↗</a>` : ''}</figcaption></figure>`;
const index = `<aside class="index box"><b>Index</b>${map(sheets, ([k, n], i) => `<a href="#p-${k}"><span>${n}</span><i></i><b>${i + 1}</b></a>`)}</aside>`;
const hero = `<section class="front sheet" id="p-front" data-page="1" data-name="Front" style="--plate:#073d32">${mast}<div class="fold"><h1><span>A brighter world</span> <span>for <i>every</i> Muslim<span>.</span></span></h1></div>
<p class="deck">Faith, learning and family, set in one edition. Unfold to read.</p>
<div class="lead" id="intro">${cut('dawn', 'Dawn over the city. The day begins before the house wakes.', 'plate-cut', ['/ecosystem', 'Explore the ecosystem'])}<div><a class="strip" href="/apps">Applications ${arrow}</a><h2>Seven apps, one family.</h2><p data-set><b class="dl">EVERYWHERE, FAJR.</b> Read the Quran, build a daily habit with Lulu or plan a moment together. Meet the apps we’re building for Muslim life.</p>
<div class="directory">${map(entries(apps), ([k, [n]], i) => `<a href="/apps/${k}"><small>0${i + 1}</small> ${n} ${arrow}</a>`)}</div></div></div>
<div class="dispatch">${map(['learning', 'games'], (k) => {
  const [n, p, h] = divisions[k];
  return `<a href="/${k}"><div class="plate">${pic(p)}</div><b>${n} ${arrow}</b><h3>${h}</h3></a>`;
})}${index}</div></section>`;
const closing = `<section class="closing" id="closing"><div><small>A note from NOOR</small><p>We build for the moments between the things you do. A verse read before the house wakes. A question asked on the walk home. A story shared before sleep. May the time you spend here bring a little more light to the rest of your day.</p>${mark}</div></section><section class="receipt"><div><small>End of the first edition</small><h2>NOOR</h2><em>Illuminate Your Life.</em><div><a href="/">Read again ↑</a><a href="/community">Join the community ↗</a></div></div></section>`;
const press = `<dialog class="press" aria-label="Press view: the whole edition on the press"><div class="press-top"><div><b>Press view</b><small>Drag or scroll to run the press. Select the page in front to read it.</small></div><button aria-label="Close press view" autofocus>Close ×</button></div><div class="reel"><div class="drum">${map(sheets, ([k, n, c, h, p], i) => `<a href="/#p-${k}" style="--plate:${c};--i:${i}" tabindex="-1"><span class="mini-folio"><b>NOOR</b><span>${n}</span><span><i></i>Page ${i + 1}</span></span><strong>${h}</strong><span class="plate">${pic(p)}</span><span class="mini-cols"><i></i><i></i><i></i></span></a>`)}</div></div><div class="press-bar"><button aria-label="Previous page">↑</button><a class="press-read" href="/#p-front">Read page 1 · <b>Front</b></a><button aria-label="Next page">↓</button></div><nav class="press-apps" aria-label="Application index"><small>Applications</small>${map(entries(apps), ([k, [n]]) => `<a href="/apps/${k}">${n}</a>`)}</nav></dialog>`;
const desk = `<aside class="desk" aria-label="Reading controls"><a href="/">${mark} NOOR</a><button data-menu="all" aria-expanded="false">Contents ＋</button><span class="now" aria-live="polite"><b>Page 1</b> <span>Front</span></span><button class="meter" aria-label="Reading progress. Click to seek or press Enter to return to the top"><i></i><span>0%</span></button><span class="above">Above the fold</span><button id="press">Press view</button><button id="print">Print edition</button><button id="sound"><i>${'<b></b>'.repeat(5)}</i>Sound off</button><button id="motion">Motion on</button><button id="theme">☼ Day</button></aside>`;
const orbit = (standalone = false) =>
  `<section id="ecosystem" class="orbit pad dark"><div>${tag('The NOOR ecosystem')}<${standalone ? 'h1' : 'h2'}>One vision.<br><em>Endless possibilities.</em></${standalone ? 'h1' : 'h2'}><p>Six connected worlds for Muslim life. Choose a division to explore its purpose and discover what we’re building.</p>${btn('/apps', 'Discover all apps', 'outline')}</div><div class="wheel"><svg class="paths" viewBox="-100 -100 200 200" aria-hidden="true">${map(Array.from({ length: 6 }), (_, i) => `<path transform="rotate(${60 * i})" d="M0 -24 Q -12 -50 0 -81"/><circle r="1" fill="#ebcf97" style="--turn:${60 * i}deg;animation-delay:-${i * 1.5}s"/>`)}</svg><div class="core">${mark}NOOR</div>${map(entries(divisions), ([k, [n, p]], i) => `<a href="/${k}" style="--x:${Math.sin((i * Math.PI) / 3) * 42}%;--y:${-Math.cos((i * Math.PI) / 3) * 42}%">${pic(p)}${n}</a>`)}</div></section>`;
const phone = (k, i = 0) => {
  const [n, , t, , color, p, features] = apps[k],
    real = ['quran', 'together'].includes(k);
  return `<figure style="--tone:${color}"><div class="phone ${real ? 'real' : ''}">${real ? pic(k === 'quran' ? ['home', 'quran', 'journey'][i] : ['together', 'play', 'connect'][i]) : `${pic(p)}<div>${mark}<strong>${n}</strong><small>${i ? pairs(features)[i][0] : t}</small></div>`}</div><figcaption>${real ? 'Development screenshot' : 'Concept preview'}</figcaption></figure>`;
};
const showcase = `<section class="pad showcase">${copy('Featured applications', 'Meaningful experiences.<br><em>Beautifully crafted.</em>')}<div data-slider>${map(entries(apps), ([k, [n, , t, d, c]], i) => `<article data-slide ${i ? 'inert' : ''} style="--tone:${c}"><div>${copy(status(k), n, t, `<p>${d}</p>${btn('/apps/' + k, 'Explore ' + n)}`)}</div>${phone(k)}</article>`)}${controls(7)}</div></section>`;
const banner = (p, label, h, d = '', cta = '') =>
  `<section class="banner dark">${pic(p, 'back')}<div>${tag(label)}<h2>${h}</h2>${d ? `<p>${d}</p>` : ''}${cta}</div></section>`;
const head = (p, t, h, d = '', a = '') =>
  `<section class="chapter"><div><a href="/">NOOR</a>${tag(t)}<a href="/">Front page ↗</a></div><article><div><h1>${h}</h1>${d ? `<p>${d}</p>` : ''}${a}</div><div class="plate">${pic(p, '', true)}</div></article></section>`;
const list = (label, h, items, desc = '', cta = '') =>
  `<section class="split pad list"><div>${copy(label, h, desc, cta)}</div><div>${map(items, ([n, d], i) => `<details ${i ? '' : 'open'}><summary>${n}</summary><p>${d}</p></details>`)}</div></section>`;
const principles = list('Our values', 'Everything we build begins with purpose.', values);
const vision = `<section class="pad vision" id="vision">${copy('Our ambitions', 'We are building for generations.', 'Our hope is to support Muslims worldwide through the changing seasons of life. These are our ambitions, with room to grow as we learn from you.')}<div>${map(roadmap, ([n, d], i) => `<article><b>0${i + 1}</b><h3>${n}</h3><p>${d}</p></article>`)}</div></section>`;
const join = (
  topic = 'Community',
  title = 'A brighter future, together.',
  d = 'Join the NOOR community for product updates, invitations to beta programmes and opportunities to share feedback.',
  button = 'Join community',
  options = [],
) =>
  `<section id="${topic === 'Newsletter' ? 'newsletter' : topic === 'Get involved' ? 'feedback' : 'join'}" class="pad split join"><div>${copy(topic, title, d)}</div>${form(topic, button, options)}</section>`;

const lulu = `<section class="pad split" id="lulu"><div>${pic('lulu')}<iframe title="Interactive 3D Lulu garden" hidden></iframe></div><div>${copy('NOOR Companion · Interactive preview', 'Meet Lulu.', 'Visit a little garden inside the app. Turn Lulu around and see how she responds to a tap.')}<button class="btn">Meet Lulu in 3D</button><small role="status">Requires WebGL. The preview includes motion.</small></div></section>`;
const seasonal = [
  'night',
  'Ramadan with NOOR',
  'Your most meaningful Ramadan yet.',
  'Prepare for the month, plan a Quran challenge and create a family ritual that lasts beyond Eid.',
];
const plus = `<section class="pad split dark plus"><div>${copy('NOOR Plus · Future membership', 'One membership. A world of meaningful experiences.', 'A proposed way to unlock premium features across participating NOOR apps, learning, games and Originals.', btn('/plus', 'Explore NOOR Plus'))}</div><div class="stack">${phone('quran')}${phone('companion')}</div></section>`;
const story = (k, i) => {
  const [n, p, h, d] = divisions[k];
  return `<article class="box tile" style="--plate:${['#529787', '#cca456', '#98ad84', '#b76447', '#416066', '#887343'][i]}"><div class="kicker sm"><h3>NOOR ${n}</h3><span><i></i>No. 0${i + 1}</span></div>${cut(p, `Fig. ${i + 2}. ${n}.`)}<h4 class="hed"><a href="/${k}">${h}</a></h4><p data-set>${d}</p><a class="more" href="/${k}">Continued in ${n} ↗</a></article>`;
};
const faithSheet = sheet(
  'faith',
  `<div class="spread faith-spread"><article class="col">${kicker('Faith', 'faith')}<h3 class="hed">More than an app. <em>A way of life.</em></h3><p class="standfirst">NOOR is building a new generation of Islamic digital experiences designed around the everyday lives of Muslims.</p><p data-set><b class="dl">MAKKAH TO MANCHESTER.</b> From waking up for Fajr to reflecting before sleep, from learning something new to strengthening your relationships, NOOR is designed to accompany you throughout your journey.</p>${map(['Strengthen your faith', 'Never stop learning', 'Live with purpose', 'Enjoy meaningful moments'], (n, i) => `<a class="line" href="/${['faith', 'learning', 'life', 'games'][i]}">${n} ${arrow}</a>`)}</article>${cut('star', 'Fig. 1. The NOOR star: eight points, one light. Move your cursor to turn it.', 'star-cut')}<aside class="box phone-box"><b class="box-h">In development</b>${phone('quran')}<h4>${apps.quran[0]}</h4><p data-set>${apps.quran[2]} ${apps.quran[3]}</p><a class="more" href="/apps/quran">Read more ↗</a></aside></div>`,
);
const ecosystemSheet = sheet(
  'ecosystem',
  `${kicker('Ecosystem', 'ecosystem')}<div class="head-row"><h3 class="hed">One vision. <em>Endless possibilities.</em></h3><p class="standfirst">Six connected worlds for Muslim life. Choose a division to explore its purpose and discover what we’re building.</p></div><div class="tiles">${map(keys(divisions), story)}</div>`,
);
const daySheet = sheet(
  'day',
  `<div class="sky"><div class="sky-stage"><canvas class="sky-canvas" role="img" aria-label="The sun crosses the sky and the moon rises as you scroll"></canvas><div class="sky-copy box">${kicker('A day with NOOR', 'day')}<h3 class="hed">With you through every meaningful moment.</h3>${map(day, ([n, , d, k], i) => `<article class="hour" data-hour="${i}"><b class="dl">${n.toUpperCase()}.</b> ${d} <a href="/apps/${k}">${apps[k][0]} ↗</a></article>`)}</div><ol class="clock">${map(day, ([n], i) => `<li><button data-hour-go="${i}">${n}</button></li>`)}</ol></div></div>`,
  'day-sheet',
);
const appsSheet = sheet(
  'apps',
  `<div class="carousel"><div class="car-stage">${kicker('Applications', 'apps')}<div class="ring-wrap"><div class="ring">${map(entries(apps), ([k, [n, , t, , c, p]], i) => `<a class="card3d" href="/apps/${k}" style="--i:${i};--tone:${c}"><span class="plate">${pic({ quran: 'home', together: 'together' }[k] || p)}</span><span class="c-tag">${status(k)}</span><strong>${n}</strong><em>${t}</em></a>`)}</div></div><div class="car-caption"><small>No. <b>01</b> / 07</small><h3 class="hed">${apps.quran[0]}</h3><p>${apps.quran[2]}</p><a class="more" href="/apps/quran">Open the app page ↗</a></div></div></div>`,
  'apps-sheet',
);
const cultureSheet = sheet(
  'culture',
  `${kicker('Culture', 'culture')}<div class="columns3">${map(['originals', 'games', 'learning'], (k, i) => {
    const [n, p, h, d] = divisions[k];
    return `<article class="col ${i ? '' : 'wide'}"><b class="box-h">NOOR ${n}</b>${cut(p, `Concept artwork. NOOR ${n}.`)}<h4 class="hed">${h}</h4><p data-set${i ? '' : ' class="drop"'}>${d}</p>${btn('/' + k, (k === 'games' ? 'Explore' : 'Discover') + ' NOOR ' + n, 'outline')}</article>`;
  })}</div>`,
);
const ramadanSheet = sheet(
  'ramadan',
  `<div class="moon-spread">${cut('moon', 'Fig. 8. Scroll to wax the moon, from the first crescent to the full.', 'moon-cut')}<div>${kicker(seasonal[1], 'ramadan')}<h3 class="hed">${seasonal[2]}</h3><p class="standfirst">${seasonal[3]}</p><div class="cols">${map(ramadan, ([n, d]) => `<p data-set><b class="dl">${n.toUpperCase()}.</b> ${d}</p>`)}</div>${btn('/ramadan', 'Explore Ramadan with NOOR')}</div></div>`,
);
const opinionSheet = sheet(
  'opinion',
  `<div class="opinion"><article class="box notices">${kicker('Opinion', 'opinion')}<h3 class="hed">Everything we build begins with purpose.</h3><ol>${map(values, ([n, d]) => `<li data-set><b>${n}.</b> ${d}</li>`)}</ol></article><aside class="box forecast"><b class="box-h">Forecast · Our ambitions</b>${map(roadmap, ([n, d], i) => `<div><span>0${i + 1}</span><h4>${n}</h4><p>${d}</p></div>`)}</aside><aside class="box advert"><small>Advertisement</small><div>${mark}<h4>NOOR Plus</h4><p class="ad-big">One membership. A world of meaningful experiences.</p><p>A proposed way to unlock premium features across participating NOOR apps, learning, games and Originals.</p>${btn('/plus', 'Explore NOOR Plus')}</div><small>Future membership · No price or subscription yet</small></aside></div>`,
);
const lettersSheet = sheet(
  'letters',
  `${kicker('Letters to NOOR', 'letters')}<div class="letters"><div><h3 class="hed">A brighter future, <em>together.</em></h3><p data-set>Join the NOOR community for product updates, invitations to beta programmes and opportunities to share feedback. Every letter is read.</p></div>${form('Community', 'Join community')}</div>`,
);
const home =
  hero +
  faithSheet +
  ecosystemSheet +
  daySheet +
  appsSheet +
  cultureSheet +
  ramadanSheet +
  opinionSheet +
  lettersSheet +
  closing;
const card = (url, p, label, n, d = '') =>
  `<a class="card" href="${url}" data-category="${label}"><div>${pic(p)}</div>${tag(label)}<h3>${n} ${arrow}</h3>${d ? `<p>${d}</p>` : ''}</a>`;
const grid = (h, body, filters = []) =>
  `<section class="pad catalog"><h2>${h}</h2>${filters.length ? `<div class="filters"><input type="search" aria-label="Search" placeholder="Search…"><select aria-label="Category"><option value="">All categories</option>${map([...new Set(filters)], (x) => `<option>${x}</option>`)}</select></div>` : ''}<div class="grid">${body}</div><p hidden role="status">No matches. Try a different search or category.</p></section>`;
const products = (ids = keys(apps), title = 'Explore the apps') =>
  grid(
    title,
    map(ids, (k) => {
      const [n, , t, , , p] = apps[k];
      return card('/apps/' + k, k === 'quran' ? 'faith' : k === 'together' ? 'family' : p, status(k), n, t);
    }),
  );
const newsletter = join(
  'Newsletter',
  'Letters from NOOR',
  'Receive new journal pieces and product news by email.',
  'Subscribe',
);
const wait = (n) =>
  join(
    n,
    'Join the waitlist.',
    'Register your interest in ' + n + '. We’ll use this address for updates about this experience.',
    'Join waitlist',
  );
const support = btn('/contact', 'Contact us');
const questions = [
  [
    'Where can I download an app?',
    'The apps shown here are in development or at the concept stage. Visit an app page to register for updates.',
  ],
  [
    'What does a waitlist place mean?',
    'It records interest in one product. It does not reserve a release date, guarantee beta access or start a subscription.',
  ],
  [
    'Can I ask a religious question?',
    'Our support team cannot issue rulings. For personal guidance, consult a qualified scholar.',
  ],
  [
    'How can I update or remove my details?',
    'Use Account and Data Deletion in the footer and include the name of the list you joined.',
  ],
];
export const pages = {};
function page(
  path,
  title,
  body,
  desc = 'A connected digital ecosystem for Muslim life. Discover NOOR apps, learning, games and original stories.',
) {
  pages[path] =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} — NOOR</title><meta name="description" content="${desc}"><meta name="theme-color" content="#071e1a"><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="${asset('style.css')}"><script defer src="${asset('client.js')}"></script><link rel="stylesheet" href="${asset('edition.css')}"><link rel="stylesheet" href="${asset('paper.css')}"><script defer src="${asset('press3d.js')}"></script><script defer src="${asset('press.js')}"></script></head><body>${header(path)}<main id="main" class="section-${path.split('/')[1]} ${path.split('/')[2] ? 'detail' : ''} ${Object.hasOwn(policies, path.slice(1)) ? 'policy' : ''}">${body}</main>${footer}${desk}${press}</body></html>`;
}
export const icon = mark
  .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  .replace('currentColor', '#c8a66a');
page('/', 'Illuminate Your Life', home);
page(
  '/ecosystem',
  'Ecosystem',
  orbit(true) +
    grid(
      'Six worlds to explore',
      map(entries(divisions), ([k, [n, p, h, d]]) => card('/' + k, p, 'NOOR ' + n, h, d)),
    ),
);
page(
  '/apps',
  'Applications',
  head(
    'faith',
    'The app collection',
    'Faith. Life. Connected.',
    'Explore the apps taking shape at NOOR. In development means we’re building it. Future concepts are ideas we’re exploring. No public downloads or coming-soon dates have been confirmed.',
    btn('#directory', 'Browse applications'),
  ) +
    `<div id="directory">${products()}</div>` +
    showcase,
);
for (const [k, [n, division, t, d, c, p, f]] of entries(apps)) {
  const ai =
    division === 'intelligence'
      ? ' AI-generated information is not a substitute for qualified scholarly guidance.'
      : '';
  page(
    '/apps/' + k,
    n,
    `<section class="product dark split pad" style="--tone:${c}">${pic(k === 'quran' ? 'faith' : k === 'together' ? 'family' : k === 'companion' ? 'place' : p, 'back', true)}<div>${tag(status(k))}<h1>${mark}${n}</h1><h3>${t}</h3><p>${d}${ai}</p>${btn('#join', 'Join the waitlist')}</div>${phone(k)}</section>${k === 'companion' ? lulu : ''}<section class="pad split demos">${phone(k)}<div>${copy('Experience preview', 'Inside ' + n)}${map(pairs(f), ([a, b], i) => `<details ${i ? '' : 'open'} name="demo" data-demo="${i}"><summary>${a}</summary><p>${b}</p><template>${phone(k, i)}</template></details>`)}</div></section>` +
      list('Common questions', 'Before you join', [
        [
          `Is ${n} available?`,
          status(k) === 'In development'
            ? 'We are developing this app. Public downloads and a launch date have yet to be confirmed.'
            : 'This is an early concept. The preview explores a possible design, and a release is not confirmed.',
        ],
        [
          'What will it cost?',
          'Pricing and the split between free and premium features have not been announced.',
        ],
        questions[1],
      ]) +
      products(
        keys(apps)
          .filter((x) => x !== k)
          .sort((a, b) => Number(apps[b][1] === division) - Number(apps[a][1] === division))
          .slice(0, 3),
        'Related experiences',
      ) +
      wait(n),
    t,
  );
}
for (const [k, [n, p, h, d]] of entries(divisions)) {
  let body = head(
    p,
    'NOOR ' + n + (k === 'originals' || k === 'games' ? ' · Concept artwork' : ''),
    h,
    d,
    btn('#collection', 'Explore ' + n),
  );
  const ids = keys(apps).filter((x) => apps[x][1] === k);
  body += '<div id="collection">' + (ids.length ? products(ids, 'NOOR ' + n) : '') + '</div>';
  const items = collections[k];
  if (items) {
    const label =
      k === 'learning'
        ? 'Planned learning paths'
        : k === 'games'
          ? 'Future game concepts'
          : 'Series & film concepts';
    const note =
      k === 'learning'
        ? 'Our aim is to identify sources, seek qualified scholarly review where appropriate and respect legitimate differences of opinion.'
        : 'These are creative proposals with concept artwork. Production and release are unconfirmed.';
    if (k === 'originals')
      body += `<section class="pad cinema">${tag('Featured collection · Concept artwork')}<h2>Journeys through time</h2><div>${map(
        [0, 6, 5],
        (i) => {
          const [a, b, img] = items[i];
          return card('/originals/' + i, img, b, a);
        },
      )}</div></section>`;
    body +=
      `<div class="notice">${note}</div>` +
      grid(
        label,
        map(items, ([a, b, img], i) => card('/' + k + '/' + i, img, b, a)),
        items.map((x) => x[1]),
      );
    items.forEach(([a, b, img, text], i) =>
      page(
        '/' + k + '/' + i,
        a,
        head(
          img,
          'NOOR ' + n + ' · ' + b + ' · ' + (k === 'learning' ? 'Planned' : 'Concept artwork'),
          a,
          text,
          btn('/' + k, 'All ' + n),
        ) +
          `<div class="notice">${note}</div>` +
          grid(
            'Keep exploring',
            map([1, 2, 3], (j) => {
              const index = (i + j) % items.length,
                [title, cat, image] = items[index];
              return card('/' + k + '/' + index, image, cat, title);
            }),
          ) +
          newsletter,
        text,
      ),
    );
  } else
    body +=
      k === 'intelligence'
        ? list(
            'Responsible innovation',
            'Guidance and limits',
            pairs(policies.ai[1]),
            '',
            btn('/ai', 'AI Principles'),
          )
        : k === 'faith'
          ? banner(...seasonal, btn('/ramadan', 'Explore Ramadan'))
          : banner(
              'hike',
              'NOOR Journal',
              'A walk between tasks',
              articles[1][3],
              btn('/journal/1', 'Read the story'),
            );
  page('/' + k, 'NOOR ' + n, body + join(), d);
}
page(
  '/plus',
  'NOOR Plus',
  head(
    'dome',
    'NOOR Plus · Future membership',
    'More meaning in every moment.',
    'One planned membership for participating NOOR experiences. Essential religious resources should remain accessible to everyone.',
    btn('#join', 'Join the waitlist'),
  ) +
    plus.replace(btn('/plus', 'Explore NOOR Plus'), '') +
    list(
      'Under consideration',
      'Potential benefits',
      benefits,
      'The final features and participating products are still open.',
    ) +
    list('Questions', 'About membership', [
      [
        'Can I subscribe today?',
        'NOOR Plus is a future offering. There is no active subscription or confirmed price.',
      ],
      [
        'Will I need Plus to practise my faith?',
        'No. The focus is added convenience, personalization and extra content. A membership has no bearing on spiritual worth.',
      ],
      questions[1],
    ]) +
    wait('NOOR Plus'),
);
page(
  '/ramadan',
  'Ramadan',
  head(...seasonal, btn('#plan', 'Plan your month')) +
    `<div id="plan">${list('A seasonal guide', 'From preparation to Eid', ramadan)}</div>` +
    banner(
      'night',
      'NOOR Originals · Concept',
      'Under one sky',
      collections.originals[5][3],
      btn('/originals/5', 'Explore the concept'),
    ) +
    products(['quran', 'fit', 'companion']),
);
page(
  '/about',
  'About',
  head(
    'hike',
    'About NOOR',
    'A simple belief. A bigger vision.',
    'We believe the digital world can be more meaningful.',
    btn('#vision', 'Our vision'),
  ) +
    `<section class="pad split"><div>${copy('Our story', 'Technology with purpose.', 'In a world where technology increasingly competes for our attention, we wanted to create something different. A digital ecosystem that respects our time, strengthens our values and helps us grow.')}</div><div><h3>A message from the founder</h3><p>NOOR was born from the belief that Muslims deserve beautiful, innovative and trustworthy digital experiences that reflect their faith and aspirations.</p><p>We are building more than applications. We are building a connected universe of experiences that support faith, learning, relationships, wellbeing and personal development.</p><p>Our journey is just beginning.</p></div></section>` +
    principles +
    vision +
    list(
      'Our mission',
      'Make everyday growth accessible.',
      [
        [
          'Product philosophy',
          'Start with a moment that matters, design for a clear ending and give people control over their attention.',
        ],
        ['Authentic content', pairs(policies.content[1])[0][1]],
        ['Responsible innovation', pairs(policies.ai[1])[0][1]],
        values[3],
        values[4],
      ],
      'Our vision is to earn the trust of Muslims worldwide by bringing spiritual growth, learning and meaningful connections into everyday life.',
      btn('/careers', 'Join our journey'),
    ) +
    join(),
);
const storyCard = (i) =>
  card('/journal/' + i, articles[i][2], articles[i][1], articles[i][0], articles[i][3]);
page(
  '/journal',
  'Journal',
  head(
    'dawn',
    'NOOR Journal · Featured essay',
    articles[0][0],
    articles[0][3],
    btn('/journal/0', 'Read the essay'),
  ) +
    grid(
      'The journal',
      map(articles, (_, i) => storyCard(i)),
      articles.map((a) => a[1]),
    ) +
    newsletter,
);
articles.forEach(([n, b, p, d, ...paras], i) =>
  page(
    '/journal/' + i,
    n,
    head(p, b, n, d) +
      `<article class="essay">${map(paras, (x) => `<p>${x}</p>`)}${btn('/journal', 'Back to journal')}</article>` +
      grid(
        'Read next',
        map([1, 2, 3], (j) => storyCard((i + j) % articles.length)),
      ) +
      newsletter,
    d,
  ),
);
page(
  '/community',
  'Community',
  head(
    'family',
    'NOOR Community',
    'A brighter future, together.',
    'Help shape the apps, share an idea or register for early access opportunities.',
    btn('#join', 'Join the community'),
  ) +
    join() +
    list(
      'Community challenge',
      'Seven days of noticing',
      [
        ['Each morning', 'Choose one person or place to pay closer attention to today.'],
        [
          'Each evening',
          'Write one sentence about what surprised you. Keep it private or share it with family.',
        ],
        ['After a week', 'Look back together. Which small act of care might you repeat?'],
      ],
      'Take part at home, in any language, starting on a day that suits you.',
      btn('/guidelines', 'Community guidelines'),
    ) +
    join(
      'Get involved',
      'What would you like to see?',
      'Suggest a product, volunteer for future beta tests or share a creative proposal.',
      'Send',
      ['Feedback', 'Beta testing', 'Creator collaboration'],
    ) +
    newsletter,
);
page(
  '/careers',
  'Careers',
  head(
    'hike',
    'Careers',
    'Build with purpose.',
    'We hope to bring designers, engineers, educators and storytellers together around one shared responsibility to Muslim families.',
  ) +
    list(
      'Future opportunities',
      'Where you could contribute',
      [
        ['Product design and engineering', 'Shape accessible interfaces and reliable tools across devices.'],
        ['AI and Islamic education', 'Work on sourcing, review and responsible learning experiences.'],
        ['Animation, film and games', 'Develop original stories and playful worlds for families.'],
        ['Marketing and community', 'Listen to local needs and introduce new experiences across cultures.'],
      ],
      'There are no open roles listed. You can introduce yourself for future consideration.',
    ) +
    join(
      'Careers',
      'Introduce yourself.',
      'Share the area that interests you and a short description of your work.',
      'Send introduction',
    ),
);
page(
  '/partnerships',
  'Partnerships',
  head(
    'books',
    'Partnerships',
    'What could we create together?',
    'We welcome Islamic scholars, schools, researchers, mosques and Muslim organizations, along with independent creators, media teams, designers and developers.',
  ) +
    join(
      'Partnership',
      'Start a conversation.',
      'Tell us about your organization, who you hope to reach and the project you have in mind.',
      'Send enquiry',
    ),
);
page(
  '/help',
  'Help Centre',
  head(
    'books',
    'Help Centre',
    'How can we help?',
    'Find a quick answer or send a request to NOOR.',
    btn('/support', 'Product support'),
  ) +
    grid(
      'Find help',
      map(
        entries({
          faq: 'Frequently asked questions',
          contact: 'Contact NOOR',
          deletion: 'Account and Data Deletion',
        }),
        ([k, n], i) => card('/' + k, ['faith', 'family', 'dome'][i], 'Support', n),
      ),
    ) +
    list('Common questions', 'Quick answers', questions),
);
page(
  '/faq',
  'Frequently Asked Questions',
  head('dome', 'Help Centre', 'Frequently asked questions', '', support) +
    list('Support', 'Using NOOR', questions),
);
for (const [k, n] of [
  ['support', 'Product Support'],
  ['contact', 'Contact'],
])
  page(
    '/' + k,
    n,
    head(
      'dawn',
      'Help Centre',
      n,
      'Please leave out passwords, payment details and private reflections.',
      btn('/help', 'Visit Help Centre'),
    ) +
      join(
        k === 'support' ? 'Support' : 'Contact',
        'Send a message.',
        k === 'support'
          ? 'Include the product, device and what you expected to happen.'
          : 'For corrections, include the page and the source you would like us to review.',
        'Send message',
      ),
  );
for (const [k, [n, s]] of entries(policies))
  page(
    '/' + k,
    n,
    head(
      'dome',
      'Trust & responsibility · Draft for review',
      n,
      'Proposed website policy. Business details and procedures require review before publication.',
    ) +
      `<article class="essay">${map(pairs(s), ([a, b]) => `<h3>${a}</h3><p>${b}</p>`)}${k === 'deletion' ? '' : support}</article>` +
      (k === 'deletion'
        ? join(
            'Data request',
            'Request a change.',
            'Include the relevant list or app name.',
            'Submit request',
          )
        : ''),
  );
page(
  '/404',
  'Page not found',
  head('night', '404', 'This page could not be found.', '', btn('/', 'Return home')),
);
