import { PanResponder, type GestureResponderEvent } from 'react-native';
import type { Camera } from './camera';
import { pick, type Geo } from './geo';
function read(e: GestureResponderEvent) {
  const [a, b] = e.nativeEvent.touches;
  const x = a?.pageX ?? 0,
    y = a?.pageY ?? 0;
  return { x, y, d: b ? Math.hypot(x - b.pageX, y - b.pageY) : 0, t: Date.now() };
}
export function gestures(
  c: Camera,
  size: number,
  reduced: boolean,
  lock: (v: boolean) => void,
  select: (p: Geo, x: number, y: number) => void,
  offsetX = 0,
  offsetY = 0,
) {
  let prev: ReturnType<typeof read>,
    distance = 0,
    tap = 0,
    x = 0,
    y = 0;
  let timer: ReturnType<typeof setTimeout>;
  function end() {
    lock(false);
    c.touching = false;
    if (reduced || Date.now() - prev.t > 100) c.stop();
    c.wake();
  }
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => {
      prev = read(e);
      x = e.nativeEvent.locationX - offsetX;
      y = e.nativeEvent.locationY - offsetY;
      distance = prev.d ? Infinity : 0;
      c.stop();
      c.touching = true;
      lock(true);
      c.wake();
    },
    onPanResponderMove: (e) => {
      const v = read(e),
        dx = v.x - prev.x,
        dy = v.y - prev.y;
      distance += Math.hypot(dx, dy) + Math.abs(v.d - prev.d);
      if (v.d && prev.d) c.drag(0, 0, v.d / prev.d, size, 0.02);
      else if (!v.d && !prev.d) c.drag(dx, dy, 1, size, Math.max(0.012, (v.t - prev.t) / 1000));
      prev = v;
      c.wake();
    },
    onPanResponderRelease: () => {
      end();
      if (distance > 9) return;
      const p = pick(x, y, size, c.view);
      if (!p) return;
      clearTimeout(timer);
      if (Date.now() - tap < 290) {
        c.focus(p, c.view.zoom > 3 ? 1 : c.view.zoom * 2);
        tap = 0;
      } else {
        tap = Date.now();
        timer = setTimeout(() => select(p, x, y), 295);
      }
    },
    onPanResponderTerminate: end,
  });
  return {
    handlers: responder.panHandlers,
    dispose: () => {
      clearTimeout(timer);
      if (c.touching) end();
    },
  };
}
