import { clamp, wrap, type Geo } from './geo';
import type { GlobeCamera } from './contract';
export class Camera {
  wake = () => {};
  view: GlobeCamera;
  target?: GlobeCamera;
  vx = 0;
  vy = 0;
  touching = false;
  idle = 0;
  constructor(public home: Geo) {
    this.view = { ...home, zoom: 1 };
  }
  focus(g: Geo, zoom = 1) {
    this.stop();
    this.target = { latitude: clamp(g.latitude, -90, 90), longitude: wrap(g.longitude), zoom: clamp(zoom, 1, 5) };
    this.wake();
  }
  stop() {
    this.target = undefined;
    this.vx = this.vy = this.idle = 0;
  }
  drag(dx: number, dy: number, ratio: number, size: number, dt: number) {
    const k = 125 / (size * this.view.zoom);
    this.view.zoom = clamp(this.view.zoom * ratio, 1, 5);
    this.move(-dx * k, dy * k);
    // Blend with the last few moves: one jittery touch sample no longer decides how hard the Earth is flung.
    this.vx = clamp(this.vx * 0.35 + ((-dx * k) / dt) * 0.65, -95, 95);
    this.vy = clamp(this.vy * 0.35 + ((dy * k) / dt) * 0.65, -80, 80);
  }
  move(dx: number, dy: number) {
    this.view.longitude = wrap(this.view.longitude + dx);
    this.view.latitude = clamp(this.view.latitude + dy, -90, 90);
  }
  step(dt: number, reduced: boolean, speed: number) {
    if (this.touching) return;
    if (reduced) {
      this.vx = this.vy = 0;
    }
    const v = this.view,
      t = this.target;
    if (t) {
      const k = reduced ? 1 : 1 - Math.exp(-8 * dt);
      this.move(wrap(t.longitude - v.longitude) * k, (t.latitude - v.latitude) * k);
      v.zoom += (t.zoom - v.zoom) * k;
      if (Math.abs(wrap(t.longitude - v.longitude)) + Math.abs(t.latitude - v.latitude) + Math.abs(t.zoom - v.zoom) < 0.001) {
        this.view = { ...t };
        this.target = undefined;
      }
    } else if (!reduced) {
      this.idle += dt;
      const decay = Math.exp(-4 * dt);
      this.move((this.vx * (1 - decay)) / 4 + speed * dt * clamp((this.idle - 5) / 3, 0, 1), (this.vy * (1 - decay)) / 4);
      this.vx *= decay;
      this.vy *= decay;
    }
  }
}
