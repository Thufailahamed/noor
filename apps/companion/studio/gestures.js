/* global innerWidth,innerHeight,performance,setTimeout,clearTimeout */
export function gestures(canvas, options, react) {
  const points = new Map();
  let down,
    hold,
    tap,
    span,
    base,
    last = -1;
  const distance = () => {
    const [a, b] = [...points.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  const now = () => performance.now() / 1000;
  const fire = (name, x, y) => {
    if (now() - last < 0.25) return;
    last = now();
    react(name, x, y);
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
    clearTimeout(hold);
    if (points.size === 2) {
      down = null;
      span = distance() || 1;
      base = options.zoom;
      return;
    }
    down = { x: e.clientX, y: e.clientY, time: now(), angle: options.angle };
    hold = setTimeout(() => {
      if (down && !down.moved) {
        fire('stretching', 0, 0);
        down = null;
      }
    }, 560);
  };
  canvas.onpointermove = (e) => {
    if (!points.has(e.pointerId)) return;
    points.set(e.pointerId, e);
    if (points.size === 2) {
      options.zoom = Math.max(0.78, Math.min(1.32, (base * distance()) / span));
      return;
    }
    if (!down) return;
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) < 7 && !down.moved) return;
    down.moved = true;
    if (options.preview) options.angle = down.angle + dx * 0.018;
    else if (now() - down.time > 0.21) fire('relaxing', dx / innerWidth, 0);
  };
  canvas.onpointercancel = (e) => {
    points.delete(e.pointerId);
    down = null;
    clearTimeout(hold);
  };
  canvas.onpointerup = (e) => {
    points.delete(e.pointerId);
    clearTimeout(hold);
    if (!down) return;
    const { x, y, moved, time } = down;
    down = null;
    const sx = (x / innerWidth) * 2 - 1,
      sy = (y / innerHeight) * 2 - 1;
    if (moved) {
      if (!options.preview) fire(now() - time < 0.33 ? 'running' : 'relaxing', Math.sign(e.clientX - x), 0);
    } else if (tap) {
      clearTimeout(tap);
      tap = null;
      fire('celebrating', sx, sy);
    } else
      tap = setTimeout(() => {
        tap = null;
        fire(
          options.journal && sx > 0.44 && sy > 0.46
            ? 'journal'
            : sx > 0.74 && Math.abs(sy) < 0.32
              ? 'lantern'
              : sx < -0.64 && sy > 0.24
                ? 'flowers'
                : Math.abs(sx) > 0.76
                  ? 'walking'
                  : 'curious',
          sx,
          sy,
        );
      }, 240);
  };
}
