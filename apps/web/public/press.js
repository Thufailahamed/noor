/* global document, window, requestAnimationFrame, IntersectionObserver, MutationObserver, getComputedStyle, performance, scrollY, innerHeight, Path2D, setTimeout */
// NOOR edition effects: halftone plates, 3D halftone objects, typesetting,
// page entrances, the day sky, the application drum and the press view.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const all = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const still = () => root.classList.contains('paused');
  const night = () => root.classList.contains('night');
  const TAU = Math.PI * 2;
  const vh = () => innerHeight;
  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const hex = (c) => {
    const m = c.trim().replace('#', '');
    const f = m.length === 3 ? m.replace(/./g, '$&$&') : m;
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0);
  };
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  let ink, gold, paper;
  function palette() {
    const cs = getComputedStyle(document.body);
    ink = hex(cs.getPropertyValue('--ink') || '#073d32');
    gold = hex(cs.getPropertyValue('--brass') || '#b68b48');
    paper = hex(cs.getPropertyValue('--paper') || '#f5f2e9');
  }
  palette();

  /* ---------- Halftone plates ---------- */
  // Each plate is sampled once into a grid of ink and gold values, then
  // printed as dots. Dots ink in from a corner, drift with scroll and swell
  // under the cursor like a loupe.
  const cuts = [];
  class Cut {
    constructor(fig) {
      this.fig = fig;
      this.art = fig.dataset.art;
      this.canvas = $('canvas', fig);
      this.ctx = this.canvas.getContext('2d');
      this.img = $('img', fig);
      this.t0 = 0;
      this.visible = false;
      this.pointer = null;
      this.turn = { x: 0, y: 0 };
      this.solid = !this.img;
      fig.addEventListener('pointermove', (e) => {
        const r = this.canvas.getBoundingClientRect();
        this.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
        this.turn = { x: (this.pointer.x / r.width - 0.5) * 2, y: (this.pointer.y / r.height - 0.5) * 2 };
        this.dirty = true;
      });
      fig.addEventListener('pointerleave', () => {
        this.pointer = null;
        this.dirty = true;
      });
      if (this.img) {
        this.img.loading = 'eager';
        const go = () => {
          this.loaded = true;
          this.measure();
          fig.classList.add('live');
        };
        if (this.img.complete && this.img.naturalWidth) go();
        else this.img.addEventListener('load', go, { once: true });
      } else {
        this.loaded = true;
        fig.classList.add('live');
        this.measure();
      }
    }
    measure() {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = r.width;
      this.h = r.height;
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
      this.dpr = dpr;
      this.cell = clamp(r.width / (this.solid ? 78 : 84), 5.5, 10);
      this.cols = Math.ceil(r.width / this.cell) + 1;
      this.rows = Math.ceil(r.height / this.cell) + 1;
      if (this.img) this.sample();
      this.dirty = true;
    }
    sample() {
      const extra = Math.ceil(this.rows * 0.18);
      const W = this.cols,
        H = this.rows + extra;
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const c = off.getContext('2d', { willReadFrequently: true });
      const iw = this.img.naturalWidth,
        ih = this.img.naturalHeight;
      const scale = Math.max(W / iw, H / ih);
      const sw = W / scale,
        sh = H / scale;
      c.drawImage(this.img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, W, H);
      let data;
      try {
        data = c.getImageData(0, 0, W, H).data;
      } catch {
        return;
      }
      this.extra = extra;
      this.lum = new Float32Array(W * H);
      this.warm = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) {
        const r = data[i * 4] / 255,
          g = data[i * 4 + 1] / 255,
          b = data[i * 4 + 2] / 255;
        const l = 0.3 * r + 0.59 * g + 0.11 * b;
        // Push contrast so the dots read like a press plate.
        this.lum[i] = clamp((l - 0.5) * 1.35 + 0.5);
        this.warm[i] = clamp((r - b) * 2.2) * clamp(l * 1.6);
      }
    }
    progress() {
      const r = this.fig.getBoundingClientRect();
      return clamp((vh() - r.top) / (vh() + r.height));
    }
    field(now) {
      // Returns a function (x, y) => [ink, gold] for 3D objects.
      if (this.art === 'star') return this.star(now);
      if (this.art === 'moon') return this.moon();
      return null;
    }
    star(now) {
      const W = this.cols,
        H = this.rows;
      if (!this.off) {
        this.off = document.createElement('canvas');
        this.offc = this.off.getContext('2d', { willReadFrequently: true });
      }
      if (this.off.width !== W || this.off.height !== H) {
        this.off.width = W;
        this.off.height = H;
      }
      const c = this.offc;
      c.clearRect(0, 0, W, H);
      const spin = still() ? 0.6 : now / 2600 + this.progress() * 3.2;
      const yaw = spin + this.turn.x * 0.6;
      const pitch = 0.42 + this.turn.y * 0.35 + Math.sin(now / 3100) * (still() ? 0 : 0.08);
      const s = Math.min(W, H) * 0.42;
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const rot = ([x, y, z]) => {
        const x1 = x * cy + z * sy,
          z1 = -x * sy + z * cy;
        const y1 = y * cp - z1 * sp,
          z2 = y * sp + z1 * cp;
        return [x1, y1, z2];
      };
      const proj = ([x, y, z]) => {
        const k = 4.2 / (4.2 - z);
        return [W / 2 + x * s * k, H / 2 + y * s * k, z];
      };
      const light = [-0.45, -0.55, 0.7];
      const ln = Math.hypot(...light);
      const faces = [];
      const ring = (R, r, z) =>
        Array.from({ length: 16 }, (_, i) => {
          const a = (i * Math.PI) / 8 - Math.PI / 2;
          const d = i % 2 ? r : R;
          return [Math.cos(a) * d, Math.sin(a) * d, z];
        });
      const prism = (R, r, z0, z1) => {
        const top = ring(R, r, z1),
          bot = ring(R, r, z0);
        faces.push(top, [...bot].reverse());
        for (let i = 0; i < 16; i++) {
          const j = (i + 1) % 16;
          faces.push([bot[i], bot[j], top[j], top[i]]);
        }
      };
      prism(1, 0.56, -0.16, 0.16);
      prism(0.56, 0.32, 0.16, 0.3);
      prism(0.56, 0.32, -0.3, -0.16);
      const drawn = [];
      for (const f of faces) {
        const p = f.map(rot);
        const u = p[1].map((v, i) => v - p[0][i]),
          v = p[2].map((x, i) => x - p[0][i]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const nl = Math.hypot(...n) || 1;
        n = n.map((x) => x / nl);
        if (n[2] <= 0.001) continue;
        const diff = Math.max(0, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / ln);
        const spec = Math.pow(Math.max(0, n[2] * 0.6 + diff * 0.4), 18);
        const z = p.reduce((a, q) => a + q[2], 0) / p.length;
        drawn.push({ pts: p.map(proj), shade: clamp(0.12 + diff * 0.8 + spec * 0.5), z });
      }
      drawn.sort((a, b) => a.z - b.z);
      for (const d of drawn) {
        const g = Math.round(d.shade * 255);
        c.fillStyle = `rgb(${g},${g},${g})`;
        c.beginPath();
        d.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
        c.fill();
      }
      const data = c.getImageData(0, 0, W, H).data;
      const inv = night();
      return (x, y) => {
        const i = (y * W + x) * 4;
        const cov = data[i + 3] / 255;
        if (!cov) {
          // A faint printed ring behind the star.
          const d = Math.hypot(x - W / 2, y - H / 2) / (Math.min(W, H) * 0.47);
          return [d > 0.96 && d < 1.0 ? 0.25 : hash(x, y) < 0.012 ? 0.2 : 0, 0];
        }
        const sh = data[i] / 255;
        return [cov * (inv ? 0.12 + 0.7 * sh : 0.16 + 0.78 * (1 - sh)), cov * Math.pow(sh, 1.7)];
      };
    }
    moon() {
      const W = this.cols,
        H = this.rows;
      const p = still() ? 0.55 : this.progress();
      const phase = 0.35 + p * 2.75; // light swings from behind to in front
      const L = [Math.sin(phase), -0.15, -Math.cos(phase)];
      const R = Math.min(W, H) * 0.4;
      const inv = night();
      return (x, y) => {
        const u = (x - W / 2) / R,
          v = (y - H / 2) / R;
        const d2 = u * u + v * v;
        if (d2 > 1) {
          const d = Math.sqrt(d2);
          const glow = Math.exp(-(d - 1) * 6) * 0.35 * clamp(-L[2] + 0.2);
          return [hash(x, y) < 0.02 ? 0.25 : 0, glow];
        }
        const z = Math.sqrt(1 - d2);
        const lit = Math.max(0, u * L[0] + v * L[1] + z * L[2]);
        const crater = (hash(Math.round(u * 6), Math.round(v * 6)) - 0.5) * 0.22;
        const sh = clamp(Math.pow(lit, 0.7) + crater * lit);
        const dark = 0.12 + crater * 0.2;
        return [inv ? 0.08 + sh * 0.8 : sh > 0.04 ? 0.1 + (1 - sh) * 0.35 : 0.55 + dark, Math.pow(sh, 1.4) * 0.95];
      };
    }
    draw(now) {
      if (!this.loaded || !this.cols) return;
      const { ctx, cols, rows, cell, dpr } = this;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      const k = still() ? 1 : clamp((now - this.t0) / 1500);
      const field = this.field(now);
      if (!field && !this.lum) return;
      const inv = night();
      const shift = this.lum ? Math.round((still() ? 0.5 : this.progress()) * this.extra) : 0;
      const pt = this.pointer,
        loupe = Math.max(this.w, this.h) * 0.16;
      const inkR = new Float32Array(cols * rows),
        goldR = new Float32Array(cols * rows);
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          let a, b;
          if (field) [a, b] = field(x, y);
          else {
            const i = Math.min(y + shift, rows + this.extra - 1) * cols + x;
            const l = this.lum[i] ?? 1;
            a = inv ? l * 0.92 : 1 - l;
            b = (this.warm[i] ?? 0) * 0.85;
          }
          const delay = (x / cols) * 0.35 + (y / rows) * 0.45;
          const local = clamp((k - delay * 0.6) / 0.4);
          let grow = local < 1 ? 1 - Math.pow(1 - local, 3) + Math.sin(local * Math.PI) * 0.25 : 1;
          if (pt) {
            const dx = x * cell - pt.x,
              dy = y * cell - pt.y;
            grow *= 1 + 0.75 * Math.exp(-(dx * dx + dy * dy) / (loupe * loupe));
          }
          inkR[y * cols + x] = cell * 0.56 * Math.sqrt(clamp(a)) * grow;
          goldR[y * cols + x] = cell * 0.42 * Math.sqrt(clamp(b)) * grow;
        }
      const pass = (radii, color, ox) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let y = 0; y < rows; y++)
          for (let x = 0; x < cols; x++) {
            const r = radii[y * cols + x];
            if (r < 0.3) continue;
            const cx = x * cell + (y % 2 ? cell / 2 : 0) + ox,
              cy = y * cell + ox;
            ctx.moveTo(cx + r, cy);
            ctx.arc(cx, cy, r, 0, TAU);
          }
        ctx.fill();
      };
      pass(inkR, mix(ink, ink, 0), 0);
      ctx.globalCompositeOperation = inv ? 'screen' : 'multiply';
      pass(goldR, mix(gold, [233, 196, 106], 0.35), cell * 0.33);
      ctx.globalCompositeOperation = 'source-over';
      this.dirty = false;
    }
  }
  const watch = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) => {
        const cut = target.cut;
        cut.visible = isIntersecting;
        if (isIntersecting && !cut.t0) cut.t0 = performance.now();
        cut.dirty = true;
      }),
    { rootMargin: '80px' },
  );
  all('[data-art]').forEach((fig) => {
    const cut = new Cut(fig);
    fig.cut = cut;
    cuts.push(cut);
    watch.observe(fig);
  });

  /* ---------- The day sky ---------- */
  const sky = $('.sky');
  const skyCanvas = sky && $('.sky-canvas', sky);
  const skyCtx = skyCanvas?.getContext('2d');
  const hours = sky ? all('.hour', sky) : [];
  const clockButtons = sky ? all('[data-hour-go]', sky) : [];
  let skyT = 0,
    skyHour = -1,
    skyVisible = false;
  function skyProgress() {
    const r = sky.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - vh()));
  }
  clockButtons.forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.hourGo;
        const top = sky.getBoundingClientRect().top + scrollY;
        window.scrollTo({ top: top + (sky.offsetHeight - vh()) * ((i + 0.5) / 4) });
      }),
  );
  function drawSky(now) {
    const r = skyCanvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (skyCanvas.width !== Math.round(r.width * dpr)) {
      skyCanvas.width = Math.round(r.width * dpr);
      skyCanvas.height = Math.round(r.height * dpr);
    }
    const t = still() ? 0.3 : skyT;
    const ctx = skyCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    const cell = clamp(r.width / 120, 7, 12);
    const cols = Math.ceil(r.width / cell) + 1,
      rows = Math.ceil(r.height / cell) + 1;
    const dark = smooth(0.5, 0.82, t);
    const dawn = Math.max(smooth(0.0, 0.08, t) * (1 - smooth(0.08, 0.28, t)), smooth(0.4, 0.55, t) * (1 - smooth(0.6, 0.75, t)));
    sky.style.setProperty('--sky', mix(paper, night() ? [5, 22, 18] : [8, 40, 33], dark));
    sky.style.setProperty('--sky-ink', mix(ink, night() ? ink : paper, dark));
    const aspect = r.width / r.height;
    const horizon = 0.8;
    // Sun crosses during the day, the moon rises at night.
    const sa = Math.PI * (0.04 + 0.92 * clamp(t / 0.66));
    const sun = { x: 0.5 - 0.42 * Math.cos(sa), y: horizon - 0.62 * Math.sin(sa), r: 0.1 };
    const ma = Math.PI * (0.04 + 0.6 * clamp((t - 0.62) / 0.38));
    const moon = { x: 0.5 - 0.42 * Math.cos(ma), y: horizon - 0.6 * Math.sin(ma), r: 0.07 };
    const showMoon = smooth(0.6, 0.72, t);
    const time = still() ? 0 : now / 1000;
    const inkCol = mix(ink, night() ? ink : paper, dark);
    const goldCol = mix(gold, [240, 205, 120], 0.4);
    const inkPath = new Path2D(),
      goldPath = new Path2D();
    for (let y = 0; y < rows; y++) {
      const ny = y / rows;
      for (let x = 0; x < cols; x++) {
        const ox = y % 2 ? cell / 2 : 0;
        const nx = (x * cell + ox) / r.width;
        let a,
          b = 0;
        const ground =
          horizon - 0.025 * Math.sin(nx * 7.3 + 0.6) - 0.018 * Math.sin(nx * 19 + 2) - 0.012;
        // City silhouette: a dome and a minaret.
        const dx = (nx - 0.3) * aspect,
          dy = ny - (ground - 0.035);
        const dome = dx * dx + (dy * 1.15) ** 2 < 0.0085 && ny < ground;
        const minaret = Math.abs(nx - 0.385) * aspect < 0.011 && ny > ground - 0.23 && ny < ground;
        const cap = Math.hypot((nx - 0.385) * aspect, ny - (ground - 0.235)) < 0.017;
        if (ny >= ground || dome || minaret || cap) {
          a = 0.62 + 0.18 * hash(x, y);
          // Lit windows after sunset.
          if (dark > 0.4 && (dome || minaret) && hash(x * 3, y) < 0.08) b = dark;
        } else {
          a = dawn * 0.2 * smooth(0.35, horizon, ny) + 0.025 * smooth(0.55, horizon, ny);
          const sd = Math.hypot((nx - sun.x) * aspect, ny - sun.y);
          if (sd < sun.r) {
            b = 0.95;
            a = 0;
          } else {
            const ringy = 0.5 + 0.5 * Math.sin(sd * 90 - time * 2.6);
            b = Math.exp(-(sd - sun.r) * 9) * 0.75 * (0.55 + 0.45 * ringy) * (1 - dark * 0.8);
          }
          if (showMoon) {
            const mu = ((nx - moon.x) * aspect) / moon.r,
              mv = (ny - moon.y) / moon.r;
            const d2 = mu * mu + mv * mv;
            if (d2 < 1) {
              const z = Math.sqrt(1 - d2);
              const lit = Math.max(0, mu * 0.92 + z * 0.15 - mv * 0.2);
              a = showMoon * (lit > 0.05 ? 0.15 : 0.04);
              b = showMoon * clamp(lit * 1.4);
            }
          }
          if (dark > 0.2 && hash(x, y) < 0.03 && ny < ground - 0.05)
            b = Math.max(b, dark * (0.35 + 0.35 * Math.sin(time * 2 + x * y)));
        }
        const cx = x * cell + ox,
          cy = y * cell;
        const ra = cell * 0.55 * Math.sqrt(clamp(a)),
          rb = cell * 0.5 * Math.sqrt(clamp(b));
        if (ra > 0.35) {
          inkPath.moveTo(cx + ra, cy);
          inkPath.arc(cx, cy, ra, 0, TAU);
        }
        if (rb > 0.35) {
          goldPath.moveTo(cx + rb + cell * 0.3, cy + cell * 0.3);
          goldPath.arc(cx + cell * 0.3, cy + cell * 0.3, rb, 0, TAU);
        }
      }
    }
    ctx.fillStyle = inkCol;
    ctx.fill(inkPath);
    ctx.fillStyle = goldCol;
    ctx.fill(goldPath);
  }
  if (sky)
    new IntersectionObserver(([e]) => {
      skyVisible = e.isIntersecting;
    }).observe(sky);

  /* ---------- Application drum ---------- */
  const carousel = $('.carousel');
  const ring = carousel && $('.ring', carousel);
  const cards = ring ? all('.card3d', ring) : [];
  const caption = carousel && $('.car-caption', carousel);
  let carIndex = -1;
  function spinRing() {
    if (!ring) return;
    if (still()) {
      ring.style.transform = '';
      cards.forEach((c) => (c.style.transform = c.style.opacity = ''));
      return;
    }
    const r = carousel.getBoundingClientRect();
    const t = clamp(-r.top / Math.max(1, r.height - vh()));
    const n = cards.length,
      step = 360 / n;
    const w = cards[0].offsetWidth;
    const R = (w / 2 / Math.tan(Math.PI / n)) * 1.3;
    const angle = -t * (n - 1) * step;
    ring.style.transform = `translateZ(${-R}px) rotateX(-7deg) rotateY(${angle}deg)`;
    cards.forEach((c, i) => {
      const rel = ((i * step + angle) * Math.PI) / 180;
      const face = Math.cos(rel);
      c.style.transform = `rotateY(${i * step}deg) translateZ(${R}px)`;
      c.style.setProperty('--face', face.toFixed(3));
    });
    const idx = Math.round(t * (n - 1));
    if (idx !== carIndex) {
      carIndex = idx;
      const card = cards[idx];
      $('b', caption).textContent = String(idx + 1).padStart(2, '0');
      $('h3', caption).textContent = $('strong', card).textContent;
      $('p', caption).textContent = $('em', card).textContent;
      $('a', caption).href = card.getAttribute('href');
      caption.classList.remove('flip');
      void caption.offsetWidth;
      caption.classList.add('flip');
      cards.forEach((c, i) => c.classList.toggle('front', i === idx));
    }
  }

  /* ---------- Typesetting, page entrances, folio ---------- */
  const setting = all('[data-set]');
  setting.forEach((el) => el.style.setProperty('--p', still() ? 1 : 0));
  const sheets = all('.sheet');
  const now = $('.desk .now');
  const above = $('.desk .above');
  const lead = $('.lead');
  if (!sheets.length && now) {
    $('b', now).textContent = document.title.split(' — ')[0];
    $('span', now).textContent = '';
    above?.remove();
  }
  let current = -1;
  function frame() {
    const h = vh();
    for (const el of setting) {
      if (el.dataset.done) continue;
      const r = el.getBoundingClientRect();
      if (r.top > h) continue;
      const p = still() ? 1 : clamp((h * 0.94 - r.top) / (h * 0.42 + r.height * 0.4));
      el.style.setProperty('--p', p.toFixed(3));
      if (p >= 1) el.dataset.done = '1';
    }
    let active = 0;
    sheets.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      if (r.top < h * 0.45) active = i;
      if (i === 0) return;
      const e = still() ? 1 : clamp((h - r.top) / (h * 0.75));
      s.style.transform =
        e < 1 ? `perspective(1800px) rotateX(${((1 - e) * 11).toFixed(2)}deg) translateY(${((1 - e) * 70).toFixed(1)}px)` : '';
      s.style.setProperty('--enter', e.toFixed(3));
    });
    if (sheets.length && active !== current) {
      current = active;
      $('b', now).textContent = 'Page ' + sheets[active].dataset.page;
      $('span', now).textContent = sheets[active].dataset.name;
      root.style.setProperty('--plate-now', sheets[active].style.getPropertyValue('--plate'));
    }
    if (above && lead) above.textContent = lead.getBoundingClientRect().top > h * 0.55 ? 'Above the fold' : 'Below the fold';
    if (sky) {
      skyT = skyProgress();
      const hour = Math.min(3, Math.floor(skyT * 4));
      if (hour !== skyHour) {
        skyHour = hour;
        hours.forEach((x, i) => x.classList.toggle('on', still() || i === hour));
        clockButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === hour));
      }
      sky.style.setProperty('--t', skyT.toFixed(3));
    }
    spinRing();
    for (const c of cuts) if (c.visible && c.lum) c.dirty = true;
  }
  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      frame();
    });
  };
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', () => {
    cuts.forEach((c) => c.measure());
    request();
  });
  // Animation loop for anything visible that moves on its own.
  function tick(t) {
    for (const c of cuts) {
      if (!c.visible) continue;
      const animating = !still() && (c.solid || t - c.t0 < 1600 || c.pointer);
      if (animating || c.dirty) c.draw(t);
    }
    if (sky && skyVisible) drawSky(t);
    if (pressOpen) runPress();
    runningPress(t);
    requestAnimationFrame(tick);
  }
  new MutationObserver(() => {
    palette();
    setting.forEach((el) => {
      if (still()) el.style.setProperty('--p', 1);
    });
    cuts.forEach((c) => (c.dirty = true));
    carIndex = -1;
    request();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });

  /* ---------- Hijri date on the dateline ---------- */
  const date = $('.dateline time');
  if (date)
    try {
      const hijri = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
      const tag = document.createElement('span');
      tag.className = 'hijri';
      tag.textContent = ' · ' + hijri;
      requestAnimationFrame(() => date.after(tag));
    } catch {
      /* Calendar unavailable */
    }

  /* ---------- Press view ---------- */
  const press = $('.press');
  const drum = press && $('.drum', press);
  const faces = drum ? all('a', drum) : [];
  const read = press && $('.press-read', press);
  const [closeButton, prevButton, nextButton] = press ? all('button', press) : [];
  let pressOpen = false,
    angle = 0,
    vel = 0,
    dragging = null,
    radius = 0,
    front = -1;
  const step = 360 / (faces.length || 1);
  const NoorPress = window.NoorPress;
  const lens = (canvas) => {
    const dof = document.createElement('div');
    dof.className = 'rp-dof';
    canvas.after(dof);
    return dof;
  };
  let viewGL = null,
    viewDof = null,
    viewCanvas = null;
  function layoutPress() {
    if (!viewCanvas && NoorPress && drum) {
      viewCanvas = document.createElement('canvas');
      viewCanvas.className = 'rp-gl';
      viewCanvas.setAttribute('aria-hidden', 'true');
      drum.before(viewCanvas);
      viewGL = NoorPress.create(viewCanvas, faces);
      if (viewGL) {
        viewDof = lens(viewCanvas);
        press.classList.add('gl');
      } else viewCanvas.remove();
    }
    const H = faces[0].offsetHeight;
    radius = H / 2 / Math.tan(Math.PI / faces.length) + 6;
    faces.forEach((f, i) => (f.style.transform = `rotateX(${-i * step}deg) translateZ(${radius}px)`));
  }
  function runPress() {
    if (!dragging) {
      angle += vel;
      vel *= 0.93;
      if (Math.abs(vel) < 0.08) {
        const snap = Math.round(angle / step) * step;
        angle += (snap - angle) * 0.14;
        vel = 0;
      }
    }
    if (viewGL) {
      const focus = viewGL.draw({
        pos: angle / step,
        blur: still() ? 0 : Math.min(0.03, Math.abs(vel / step) * 0.05),
        time: performance.now(),
      });
      if (focus) {
        viewDof.style.setProperty('--fx', (focus[0] * 100).toFixed(1) + '%');
        viewDof.style.setProperty('--fy', (focus[1] * 100).toFixed(1) + '%');
      }
    } else drum.style.transform = `translateZ(${-radius}px) rotateX(${angle}deg)`;
    const blur = still() ? 0 : Math.min(7, Math.abs(vel) * 0.9);
    if (!viewGL) faces.forEach((f, i) => {
      const rel = ((i * step - angle) * Math.PI) / 180;
      const light = 0.25 + 0.75 * Math.max(0, Math.cos(rel));
      f.style.filter = `blur(${blur.toFixed(2)}px) brightness(${light.toFixed(3)})`;
    });
    const idx = (((Math.round(angle / step) % faces.length) + faces.length) % faces.length) | 0;
    if (idx !== front) {
      front = idx;
      const f = faces[idx];
      read.href = f.getAttribute('href');
      read.innerHTML = `Read page ${idx + 1} · <b>${$('.mini-folio span', f).textContent}</b>`;
      faces.forEach((x, i) => x.classList.toggle('front', i === idx));
    }
  }
  function openPress() {
    press.showModal();
    pressOpen = true;
    layoutPress();
    angle = Math.max(0, current) * step;
    vel = still() ? 0 : -step * 0.12;
    angle += step * 1.5;
  }
  if (press) {
    $('#press').onclick = openPress;
    closeButton.onclick = () => press.close();
    press.addEventListener('close', () => (pressOpen = false));
    prevButton.onclick = () => (vel = -step * 0.075);
    nextButton.onclick = () => (vel = step * 0.075);
    press.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        vel += e.deltaY * 0.012;
      },
      { passive: false },
    );
    const stage = $('.reel', press);
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.press-bar, .press-apps')) return;
      dragging = { y: e.clientY, moved: 0 };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = dragging.y - e.clientY;
      dragging.y = e.clientY;
      dragging.moved += Math.abs(dy);
      const d = dy * 0.25;
      angle += d;
      vel = d;
    });
    stage.addEventListener('pointerup', () => {
      setTimeout(() => (dragging = null));
    });
    faces.forEach((f, i) =>
      f.addEventListener('click', (e) => {
        if (dragging?.moved > 6 || i !== front) {
          e.preventDefault();
          if (i !== front && !(dragging?.moved > 6)) {
            let diff = i * step - angle;
            diff = ((((diff + 180) % 360) + 360) % 360) - 180;
            vel = diff * 0.07;
          }
          return;
        }
        press.close();
      }),
    );
    read.addEventListener('click', () => press.close());
    stage.addEventListener('click', (e) => {
      if (!viewGL || e.target !== viewCanvas || dragging?.moved > 6) return;
      read.click();
      window.location.href = read.href;
    });
    press.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowLeft'].includes(e.key)) vel = -step * 0.075;
      else if (['ArrowDown', 'ArrowRight'].includes(e.key)) vel = step * 0.075;
      else return;
      e.preventDefault();
    });
  }

  /* ---------- Running the press: scroll speed ---------- */
  // Scroll slowly and you read the page. Scroll fast and the camera pulls
  // back from the paper, the ink smears and the colours slip out of
  // register. Scroll faster still and you see the whole edition running
  // over the press roller.
  const paperRoll = $('main');
  const desk = $('.desk .above');
  let lastY = scrollY,
    lastT = performance.now(),
    lastScroll = 0,
    speed = 0,
    level = 0;
  window.addEventListener(
    'scroll',
    () => {
      const t = performance.now();
      const dt = Math.max(8, t - lastT);
      speed = Math.max(speed * 0.55, Math.abs(scrollY - lastY) / dt);
      lastY = scrollY;
      lastT = t;
      lastScroll = t;
    },
    { passive: true },
  );
  const run = document.createElement('div');
  run.className = 'runpress';
  run.setAttribute('aria-hidden', 'true');
  const smear = document.createElement('div');
  smear.className = 'smear';
  smear.setAttribute('aria-hidden', 'true');
  document.body.append(smear, run);
  let runGL = null,
    runDof = null,
    running = false;
  function layoutRun() {
    if (runGL !== null || !NoorPress || !faces.length) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'rp-gl';
    run.append(canvas);
    runGL = NoorPress.create(canvas, faces) || false;
    if (runGL) runDof = lens(canvas);
  }
  // Typeset the pages for the press while the reader is still reading.
  if (NoorPress && faces.length) setTimeout(() => NoorPress.typeset(faces), 2500);
  function runningPress(now) {
    if (still() || pressOpen) {
      speed = 0;
      level = 0;
    }
    if (now - lastScroll > 90) speed *= 0.86;
    const target = clamp((speed - 1.6) / 6);
    level += (target - level) * (target > level ? 0.22 : 0.07);
    if (level < 0.012) {
      level = 0;
      if (running) {
        running = false;
        root.classList.remove('running');
        paperRoll.style.transform = '';
        run.style.opacity = '0';
        root.style.setProperty('--slip', 0);
        if (desk && lead) desk.textContent = lead.getBoundingClientRect().top > vh() * 0.55 ? 'Above the fold' : 'Below the fold';
      }
      return;
    }
    if (!running) {
      running = true;
      root.classList.add('running');
      layoutRun();
    }
    const pull = smooth(0, 0.55, level),
      deep = smooth(0.55, 0.78, level);
    paperRoll.style.transformOrigin = `50% ${scrollY + vh() / 2 - paperRoll.offsetTop}px`;
    paperRoll.style.transform = `perspective(1400px) translateZ(${(-pull * 340).toFixed(1)}px) rotateX(${(pull * 5).toFixed(2)}deg)`;
    root.style.setProperty('--smear', (pull * 3.5 + deep * 4).toFixed(2) + 'px');
    root.style.setProperty('--slip', pull.toFixed(3));
    run.style.opacity = deep.toFixed(3);
    if (deep > 0.01 && runGL) {
      const focus = runGL.draw({
        pos: scrollY / 1100,
        blur: Math.min(0.03, (speed * 16) / 1100 / runGL.pages) * 0.8,
        time: now,
        push: deep * 0.5,
      });
      if (focus) {
        runDof.style.setProperty('--fx', (focus[0] * 100).toFixed(1) + '%');
        runDof.style.setProperty('--fy', (focus[1] * 100).toFixed(1) + '%');
      }
    }
    if (desk) desk.textContent = 'On the press';
  }

  frame();
  requestAnimationFrame(tick);
  document.fonts?.ready.then(() => {
    cuts.forEach((c) => c.measure());
    request();
  });
})();
