/* global document, window, IntersectionObserver, requestAnimationFrame, FormData, fetch, matchMedia, scrollY, AudioContext */
const $ = (s, el = document) => el.querySelector(s);
const all = (s, el = document) => [...el.querySelectorAll(s)];
const on = (ev, fn) => window.addEventListener(ev, fn);
let menuButton;
function menu(next) {
  all('.menu').forEach((x) => (x.hidden = true));
  all('[data-menu]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  if (next && next !== menuButton) {
    $('#menu-' + next.dataset.menu).hidden = false;
    next.setAttribute('aria-expanded', 'true');
    menuButton = next;
    if (next.closest('.desk')) $('#menu-all a').focus({ preventScroll: true });
  } else menuButton = null;
}
on('click', (e) => menu(e.target.closest('[data-menu]')));
on('keydown', (e) => {
  if (e.key === 'Escape') {
    menuButton?.focus();
    menu();
  }
});
on('focusin', (e) => {
  if (!e.target.closest('header,.desk')) menu();
});
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
let paused = reduced.matches;
const motion = $('#motion');
function updateMotion() {
  document.documentElement.classList.toggle('paused', paused);
  if (motion) {
    motion.textContent = paused ? 'Motion off' : 'Motion on';
    motion.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
  }
}
if (motion)
  motion.onclick = () => {
    paused = !paused;
    updateMotion();
    if (!paused) measure();
    scroll();
  };
reduced.onchange = () => {
  paused = reduced.matches;
  updateMotion();
};
updateMotion();
all('[data-slider]').forEach((el) => {
  const slides = all('[data-slide]', el);
  let index = 0,
    start;
  function go(d) {
    index = (index + d + slides.length) % slides.length;
    slides.forEach((s, i) => (s.inert = i !== index));
    $('.controls span', el).textContent = '0' + (index + 1);
    el.style.setProperty('--index', index);
  }
  all('[data-step]', el).forEach((b) => (b.onclick = () => go(+b.dataset.step)));
  el.addEventListener('touchstart', (e) => (start = e.touches[0]), { passive: true });
  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0],
      dx = t.clientX - start.clientX;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(t.clientY - start.clientY) * 2) go(dx < 0 ? 1 : -1);
  });
});
function tilt(f) {
  f.onpointermove = (e) => {
    if (paused || e.pointerType !== 'mouse') return;
    const r = f.getBoundingClientRect();
    f.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 45 + 'deg');
    f.style.setProperty('--rx', ((e.clientY - r.top) / r.height - 0.5) * -25 + 'deg');
  };
  f.onpointerleave = () => {
    f.style.removeProperty('--ry');
    f.style.removeProperty('--rx');
  };
}
all('figure').forEach(tilt);
all('[data-demo]').forEach(
  (d) =>
    (d.ontoggle = () => {
      if (d.open) {
        $('.demos figure').replaceWith($('template', d).content.cloneNode(true));
        tilt($('.demos figure'));
      }
    }),
);
const observer = new IntersectionObserver((entries) =>
  entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) {
      if (!paused) target.classList.add('reveal');
      observer.unobserve(target);
    }
  }),
);
all('.pad>div:not(.wheel),.card,.vision article,.banner>div').forEach((el) => observer.observe(el));
const hero = $('.front');
const root = document.documentElement;
const theme = $('#theme');
function setNight(active) {
  root.classList.toggle('night', active);
  theme.textContent = active ? '☾ Night' : '☼ Day';
  theme.setAttribute('aria-pressed', active);
}
try {
  setNight(window.localStorage.getItem('edition') === 'night');
} catch {
  setNight(false);
}
theme.onclick = () => {
  const night = !root.classList.contains('night');
  setNight(night);
  try {
    window.localStorage.setItem('edition', night ? 'night' : 'day');
  } catch {
    /* Private browsing */
  }
};
$('#print').onclick = () => window.print();
const date = $('.dateline time');
if (date)
  date.textContent = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const clamp = (x) => Math.max(0, Math.min(1, x));
const end = $('.closing'),
  receipt = $('.receipt>div'),
  fold = $('.fold h1>span+span');
const letters = [];
function typeset() {
  const text = $('p', end);
  text.setAttribute('aria-label', text.textContent);
  const words = text.textContent.split(' ');
  text.replaceChildren();
  for (const word of words) {
    const group = document.createElement('span');
    group.setAttribute('aria-hidden', 'true');
    for (const char of word) {
      const glyph = document.createElement('span');
      glyph.textContent = char;
      const x = Math.random() + Math.random() - 1;
      letters.push({ glyph, x, y: Math.random() * (1 - Math.abs(x)), spin: Math.random() * 540 - 270 });
      group.append(glyph);
    }
    text.append(group, ' ');
  }
}
if (end) typeset();
function measure() {
  if (!end) return;
  const sheet = end.firstElementChild;
  const middle = sheet.clientWidth / 2,
    floor = sheet.clientHeight - 10;
  for (const letter of letters) {
    const { glyph, x, y } = letter;
    letter.dx = middle * (1 + x * 0.52) - glyph.offsetLeft - glyph.offsetWidth / 2;
    letter.dy = floor - glyph.offsetTop - glyph.offsetHeight - y * floor * 0.23;
  }
  scroll();
}
document.fonts.ready.then(measure);
on('resize', measure);
// Bend the printed line around a cylinder as its top reaches the viewport.
// Each horizontal strip projects the distance between two points on the arc.
const strips = [];
const count = 28;
if (fold) {
  const surface = document.createElement('div');
  surface.className = 'curl';
  surface.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const strip = document.createElement('div');
    const ink = fold.cloneNode(true);
    ink.style.top = -100 * i + '%';
    strip.append(ink);
    surface.append(strip);
    strips.push(strip);
  }
  fold.parentElement.after(surface);
}
function curl() {
  const box = fold.getBoundingClientRect();
  if (strips.length) strips[0].parentElement.style.height = box.height + 'px';
  const radius = box.height * 0.8;
  const hinge = Math.max(0, radius - box.top);
  const active = hinge > 0 && box.bottom > 0;
  fold.closest('.fold').classList.toggle('bending', active);
  if (!active) return;
  const step = box.height / count;
  function project(y) {
    const angle = Math.min(Math.PI / 2, Math.max(0, hinge - y) / radius);
    return y >= hinge ? y : hinge - radius * Math.sin(angle);
  }
  strips.forEach((strip, i) => {
    const start = project(i * step);
    const scale = (project((i + 1) * step) - start) / step;
    strip.style.transform = 'translateY(' + start + 'px) scaleY(' + (scale ? scale + 0.045 : 0) + ')';
    strip.style.filter = 'brightness(' + (0.43 + 0.57 * scale) + ')';
  });
}
function paper() {
  const h = window.innerHeight;
  if (scrollY < hero.offsetHeight) curl();
  const bounds = end.getBoundingClientRect();
  if (bounds.top > h || bounds.bottom < -h) return;
  const t = clamp(-bounds.top / (bounds.height - end.firstElementChild.offsetHeight));
  letters.forEach(({ glyph, dx, dy, spin }, i) => {
    const f = clamp((t * 1.42 - 1 + i / letters.length) / 0.42);
    glyph.style.transform = f
      ? 'translate(' + dx * f + 'px,' + dy * f * f + 'px) rotate(' + spin * f + 'deg)'
      : '';
  });
  const lift = clamp(bounds.bottom / h);
  receipt.style.transform = 'rotateX(' + -lift * 75 + 'deg)';
}
const meter = $('.meter');
meter.onclick = (e) => {
  if (!e.detail) {
    window.scrollTo({ top: 0 });
    return;
  }
  const r = meter.getBoundingClientRect();
  window.scrollTo({ top: clamp((e.clientX - r.left) / r.width) * (root.scrollHeight - window.innerHeight) });
};
function scroll() {
  const read = Math.round(100 * clamp(scrollY / Math.max(1, root.scrollHeight - window.innerHeight)));
  meter.style.setProperty('--read', read + '%');
  $('span', meter).textContent = read + '%';
  if (!hero) return;
  if (!paused) paper();
}
let queued = false;
on('scroll', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    scroll();
  });
});
on('resize', scroll);
scroll();
{
  let audio;
  const b = $('#sound');
  b.onclick = async () => {
    if (!audio) {
      audio = new AudioContext();
      const gain = audio.createGain();
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(0.026, audio.currentTime + 2);
      gain.connect(audio.destination);
      for (const hz of [146.83, 220, 293.66, 294, 369.99, 440.3]) {
        const osc = audio.createOscillator();
        osc.frequency.value = hz;
        osc.connect(gain);
        osc.start();
      }
    }
    const enabled = b.classList.toggle('on');
    if (enabled) await audio.resume();
    else await audio.suspend();
    b.lastChild.textContent = enabled ? 'Sound on' : 'Sound off';
  };
}
all('.filters').forEach((el) => {
  const input = $('input', el),
    select = $('select', el);
  input.oninput = select.onchange = () => {
    const cards = all('.card', el.parentElement);
    cards.forEach(
      (c) =>
        (c.hidden = !!(
          (select.value && select.value !== c.dataset.category) ||
          !c.textContent.toLowerCase().includes(input.value.toLowerCase().trim())
        )),
    );
    $('[role=status]', el.parentElement).hidden = cards.some((c) => !c.hidden);
  };
});
all('form').forEach(
  (f) =>
    (f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = $('small', f),
        button = $('button', f);
      button.disabled = true;
      msg.textContent = 'Saving…';
      try {
        const res = await fetch('/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(f))),
        });
        if (!res.ok) throw Error();
        msg.textContent = $('textarea', f)
          ? 'Thank you. Your message has been recorded.'
          : 'Thank you. You’re on the list.';
        f.reset();
      } catch {
        msg.textContent = 'Could not save. Check your details and try again.';
      } finally {
        button.disabled = false;
      }
    }),
);
const demo = $('#lulu');
if (demo) {
  const frame = $('iframe', demo),
    toggle = $('button', demo);
  const status = $('small', demo);
  let active = false;
  function stop() {
    active = false;
    frame.hidden = true;
    frame.removeAttribute('src');
    toggle.textContent = 'Meet Lulu in 3D';
  }
  on('message', (event) => {
    if (event.source !== frame.contentWindow || event.origin !== window.location.origin || !active) return;
    if (event.data === 'lulu:ready') {
      frame.hidden = false;
      status.textContent = 'Drag to turn Lulu or tap to say hello.';
    } else if (event.data === 'lulu:failed') {
      stop();
      status.textContent = '3D preview unavailable. This device may not support WebGL.';
    }
  });
  toggle.onclick = () => {
    if (active) {
      stop();
      status.textContent = 'Preview stopped.';
      return;
    }
    active = true;
    frame.src = '/lulu.html';
    toggle.textContent = 'Stop preview';
    status.textContent = 'Preparing the 3D garden…';
  };
}
