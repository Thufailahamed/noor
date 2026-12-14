(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  // Nav background once the page scrolls.
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Split headings into words that rise in.
  $$('[data-split]').forEach((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((word, i) => {
      const w = document.createElement('span');
      w.className = 'w';
      const inner = document.createElement('span');
      inner.textContent = word;
      inner.style.setProperty('--i', i);
      w.appendChild(inner);
      el.appendChild(w);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
  });

  // Reveal on scroll.
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    },
    { threshold: 0.18, rootMargin: '0px 0px -40px 0px' },
  );
  $$('.reveal, [data-split], .card').forEach((el) => io.observe(el));
  // The hero is in view at load: show it straight away.
  requestAnimationFrame(() => $$('.hero [data-split], .hero .reveal').forEach((el) => el.classList.add('in')));

  // Count-up numbers.
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const to = Number(el.dataset.count);
      const start = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - start) / 1400);
        el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      reduced ? (el.textContent = String(to)) : requestAnimationFrame(tick);
      counter.unobserve(el);
    });
  });
  $$('[data-count]').forEach((el) => counter.observe(el));

  // Typewriter in the AI card.
  const typing = $('.typing-text');
  if (typing) {
    const text = typing.dataset.type;
    const t = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      t.disconnect();
      if (reduced) { typing.textContent = text; return; }
      let i = 0;
      const step = () => {
        typing.textContent = text.slice(0, ++i);
        if (i < text.length) setTimeout(step, 28 + Math.random() * 40);
      };
      setTimeout(step, 500);
    });
    t.observe(typing);
  }

  // Compass ticks and a gentle settle.
  const ticks = $('.compass .ticks');
  if (ticks) {
    const ns = 'http://www.w3.org/2000/svg';
    for (let a = 0; a < 360; a += 10) {
      const l = document.createElementNS(ns, 'line');
      const long = a % 90 === 0;
      const r1 = long ? 72 : 78;
      const rad = (a * Math.PI) / 180;
      l.setAttribute('x1', String(100 + r1 * Math.sin(rad)));
      l.setAttribute('y1', String(100 - r1 * Math.cos(rad)));
      l.setAttribute('x2', String(100 + 86 * Math.sin(rad)));
      l.setAttribute('y2', String(100 - 86 * Math.cos(rad)));
      l.setAttribute('stroke-width', long ? '2.5' : '1.2');
      ticks.appendChild(l);
    }
    const needle = $('.compass .needle');
    const card = needle.closest('.card');
    if (!reduced) {
      let wobble = 0;
      const c = new IntersectionObserver((entries) => {
        if (!entries[0].isIntersecting) return;
        c.disconnect();
        const seq = [-40, 60, 5, 28, 15, 19];
        const run = () => {
          needle.style.transform = `rotate(${seq[wobble]}deg)`;
          if (++wobble < seq.length) setTimeout(run, 520);
        };
        run();
      });
      c.observe(card);
    }
  }

  // Sticky phone story: swap screens with the step in view.
  const steps = $$('.step');
  const shots = $$('.phone-story .shot');
  const dots = $$('.story-dots i');
  if (steps.length && shots.length) {
    const s = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const n = Number(e.target.dataset.step);
          steps.forEach((el) => el.classList.toggle('active', el === e.target));
          shots.forEach((img) => img.classList.toggle('is-active', Number(img.dataset.shot) === n));
          dots.forEach((d, i) => d.classList.toggle('on', i === n));
        });
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    steps.forEach((el) => s.observe(el));
    steps[0].classList.add('active');
  }

  if (reduced) return;
  const fine = window.matchMedia('(pointer: fine)').matches;

  // Hero phones follow the pointer a little.
  const stage = $('#stage');
  if (stage && fine) {
    let raf = 0;
    window.addEventListener('pointermove', (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        stage.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 6}deg)`;
      });
    });
    stage.style.transition = 'transform .8s cubic-bezier(.2,.7,.1,1)';
    stage.style.transformStyle = 'preserve-3d';
  }

  // Hero parallax on scroll.
  const heroCopy = $('.hero-copy');
  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      if (y > window.innerHeight) return;
      if (stage) stage.style.translate = `0 ${y * 0.12}px`;
      if (heroCopy) { heroCopy.style.translate = `0 ${y * 0.22}px`; heroCopy.style.opacity = String(1 - y / (window.innerHeight * 0.9)); }
    },
    { passive: true },
  );

  // Cards: tilt and a light that follows the pointer.
  if (fine) {
    $$('.tilt').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', `${x * 100}%`);
        card.style.setProperty('--my', `${y * 100}%`);
        card.style.transform = `perspective(1000px) rotateX(${(0.5 - y) * 5}deg) rotateY(${(x - 0.5) * 6}deg) translateY(-4px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  // Starfield with slow drift and soft twinkle.
  const canvas = $('#stars');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, stars = [], visible = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 9000);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.3 + 0.2,
        p: Math.random() * Math.PI * 2, s: Math.random() * 0.015 + 0.004, v: Math.random() * 0.12 + 0.02,
        gold: Math.random() < 0.25,
      }));
    };
    resize();
    window.addEventListener('resize', resize);
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) requestAnimationFrame(draw); }).observe(canvas);
    function draw() {
      if (!visible) return;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.p += s.s; s.y -= s.v;
        if (s.y < -4) { s.y = h + 4; s.x = Math.random() * w; }
        const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.p));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.gold ? `rgba(232,207,156,${a})` : `rgba(243,236,223,${a * 0.7})`;
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }
  }
})();
