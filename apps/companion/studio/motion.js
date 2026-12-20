// One interruptible action over continuous breathing, eye and ear layers.
export const priority = { idle: 0, environment: 1, event: 2, guide: 3, voice: 4, touch: 5, critical: 6 };
export function controller(random = Math.random) {
  let action = { name: 'greeting', start: 0, end: 1.8, rank: 2, x: 0, y: 0 },
    next = 6,
    blink = 2,
    syllable = -1,
    width = 0;
  const pose = {};
  function play(name, t, source = 'touch', duration = 1.6, x = 0, y = 0) {
    if (action.end > t && action.rank > priority[source]) return false;
    action = { name, start: t, end: t + duration, rank: priority[source], x, y };
    next = t + duration + 2 + random() * 4;
    return true;
  }
  function word(t, text) {
    syllable = t;
    width = Math.min(0.32, 0.065 + text.length * 0.032);
  }
  function update(t, dt, options) {
    if (t > next && !options.still && !options.voice && options.phase !== 'night') {
      const pool = ['looking', 'stretching', 'curious', 'exploring', 'sitting', 'walking', 'relaxing', 'waving'];
      play(pool[Math.floor(random() * pool.length)], t, 'idle', 3.5, random() > 0.5 ? 1 : -1);
    }
    const active = !options.still && action.end > t && (!options.voice || action.rank > priority.voice);
    const name = active ? action.name : options.voice || (options.phase === 'night' ? 'sleeping' : 'idle');
    const is = (...keys) => +keys.includes(name);
    const { sin, cos, PI, max, min } = Math;
    const age = max(0, t - action.start);
    const x = active ? action.x : 0,
      y = active ? action.y : 0;
    const sleep = is('sleeping', 'relaxing'),
      sit = max(sleep, is('sitting'));
    const move = is('walking', 'running', 'exploring', 'returning'),
      run = is('running', 'returning');
    const step = age * (run ? 14 : 8),
      travel = move * sin(PI * min(1, age / (action.end - action.start))) ** 2;
    const nod = is('greeting', 'encouraging', 'learning', 'waking'),
      read = is('reading', 'inspecting'),
      stretch = is('stretching');
    const hop = is('celebrating', 'surprised', 'returning') * max(0, sin((age - 0.12) * 7.8)) * +(age < 1.3);
    if (t > blink + 0.18) blink = t + 2 + random() * 4;
    const close = max(sleep, 1 - Math.abs(t - blink - 0.09) / 0.09);
    const look = x * 0.39 + is('looking', 'thinking') * 0.27 * sin(age * 2) + 0.035 * sin(1.7 * t);
    const target = {
      lift: hop * 0.31 + travel * 0.047 * Math.abs(sin(step)),
      shift: travel * x * 0.41,
      bounce: 0.014 * sin(t * 2.35) - sit * 0.253 - 0.055 * stretch + 0.023 * nod * sin(6 * age),
      pitch: sleep * 0.23 + read * 0.34 + stretch * 0.31 + nod * 0.125 * sin(age * 6) + y * 0.19 + 0.025 * sin(t * 1.9),
      yaw: look,
      roll: 0.2 * is('curious', 'listening', 'thinking') - 0.13 * sleep + 0.04 * sin(t * 1.6),
      ear: 0.17 * is('surprised', 'listening', 'waking') + 0.09 * nod * cos(age * 6) - sleep * 0.16 - 0.16 * hop,
      brow: 0.049 * is('surprised', 'thinking', 'listening') + 0.018 * nod,
      lid: 1 - 0.95 * close + 0.09 * is('surprised'),
      sit,
      stretch,
      hop,
      eye: look * 0.052,
      breath: 1 + 0.017 * sin(t * 2.35),
      turn: travel * x * 0.89,
      jaw:
        0.05 + (is('talking') && t >= syllable && t - syllable < width ? 0.86 * sin(((t - syllable) * PI) / width) : 0),
      wave: is('waving') * (0.88 + 0.22 * sin(age * 9)),
      stride: travel * (run ? 0.62 : 0.4) * sin(step),
      wag: 0.12 * sin(3 * t) + nod * 0.41 * sin(t * 11),
    };
    for (const k in target) {
      const speed = options.still
        ? 9999
        : k === 'lid' || k === 'jaw'
          ? 45
          : k === 'stride'
            ? 23
            : k === 'lift'
              ? 18
              : 7;
      pose[k] = (pose[k] ?? target[k]) + (target[k] - (pose[k] ?? target[k])) * (1 - Math.exp(-dt * speed));
    }
    return { ...pose, name };
  }
  return { play, word, update };
}

export function applyPose(j, p, angle, t, preview) {
  const { sin } = Math;
  j.Lulu.position.set(p.shift, p.lift, 0);
  j.Lulu.rotation.y = angle + p.turn;
  j.Spine.position.y = 0.79 + p.bounce;
  j.Spine.scale.y = p.breath;
  j.Spine.rotation.x = 0.13 * p.stretch - 0.08 * p.hop;
  j.Tail.rotation.y = p.wag;
  j.Neck.rotation.set(p.pitch, p.yaw - (preview ? 0 : angle * 0.74) - p.turn * 0.45, p.roll, 'YXZ');
  j.Jaw.scale.y = p.jaw;
  j.Forelock.rotation.x = 0.025 * sin(t * 2.35 - 0.6) - p.lift * 0.36;
  for (const l of ['L', 'R']) {
    const s = l === 'L' ? -1 : 1;
    j['Ear' + l].rotation.z =
      s * (p.ear + 0.043 * sin(t * 3 + s) + 0.12 * Math.pow(Math.max(0, sin(t * 1.32 + s)), 30));
    j['Eye' + l].visible = p.lid > 0.19;
    j['Lid' + l].visible = p.lid <= 0.19;
    j['Eye' + l].scale.y = p.lid;
    j['Gaze' + l].position.x = p.eye;
    j['Brow' + l].position.y = 0.216 + p.brow;
    for (const front of [true, false]) {
      const leg = j[(front ? 'Front' : 'Hind') + l];
      leg.position.y = 0.66 - 0.25 * p.sit - 0.025 * p.stretch;
      leg.rotation.x =
        (front ? 1 : -1) * (p.stride * s - 0.93 * p.sit - 0.29 * p.stretch) +
        p.hop * 0.32 +
        (front && s === 1 ? -p.wave : 0);
    }
  }
}
