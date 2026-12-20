import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { totalMemory } from 'expo-device';
import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import type { Camera } from './camera';
import type { GlobeRendererProps } from './contract';
import type { RenderingPreferences } from '../types';
import { choose, Monitor, type Tier } from './quality';
import { createScene } from './scene';
import { loadMaps } from './assets';
import type { Cluster } from './layers';
export interface SurfaceProps extends GlobeRendererProps {
  viewport?: { width: number; height: number };
  control: Camera;
  prefs: RenderingPreferences;
  reduced: boolean;
  power: boolean;
  cap: Tier;
  update: (groups: Cluster[]) => void;
  downgrade: (tier: Tier) => void;
  debug?: { utc?: number; mesh?: Tier; stats: (s: string) => void };
  /** The globe's instant when it is not now (time exploration). `running` while time plays forward. */
  clock?: { now(): number; running: boolean };
}

/** How often the picture changes by itself: arcs and markers pulse; prayer lines only drift slowly. */
function motion(data: SurfaceProps['data']): 'fast' | 'slow' | 'none' {
  if (!data) return 'none';
  if (data.beacons?.length || data.duaArcs?.length || data.prayerBands?.length) return 'fast';
  return data.overlays?.some((o) => o.travelSeconds) ? 'slow' : 'none';
}
export default function Surface(props: SurfaceProps) {
  const current = useRef(props);
  current.current = props;
  const stop = useRef<() => void>(() => {});
  const transitionEnd = useRef(0);
  const wake = useRef<() => void>(() => {});
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    const timer = setTimeout(() => {
      if (!ready.current) current.current.onFail?.();
    }, 15000);

    return () => {
      live.current = false;
      clearTimeout(timer);
      stop.current();
    };
  }, []);
  const ready = useRef(false);
  useEffect(() => {
    transitionEnd.current = performance.now() + 850;
    wake.current();
  }, [props.theme, props.prefs, props.data, props.reduced, props.debug, props.clock]);
  // The host keeps this surface (and its textures) alive while the tab is out of view, so coming back is instant.
  // While inactive the loop stops completely; this starts it again.
  useEffect(() => {
    if (props.active) wake.current();
  }, [props.active]);
  async function init(gl: ExpoWebGLRenderingContext) {
    if (!live.current) return;
    stop.current();
    let dead = false,
      raf = 0,
      timer: ReturnType<typeof setTimeout> | undefined,
      scene: ReturnType<typeof createScene> | undefined;
    stop.current = () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      scene?.release();
      scene = undefined;
    };
    const start = performance.now(),
      p = current.current;
    const fail = (e: unknown) => {
      if (dead) return;
      if (__DEV__) console.warn('Wave GPU', String(e));
      stop.current();
      p.onFail?.(String(e));
    };
    try {
      const max = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
      if (max < 1024) throw Error('texture size');
      const tier = Math.min(p.cap, choose(p.quality, totalMemory, gl.drawingBufferWidth, max, p.power)) as Tier;
      const hd = max >= 8192 && !!totalMemory && totalMemory > 7e9 && p.quality === 'high';
      const { images, original } = await loadMaps(tier, hd);
      if (dead) return;
      const loaded = performance.now();
      scene = createScene(gl, images, tier, original);
      const monitor = new Monitor();
      let last = 0,
        info = 0,
        check = 0,
        first = 0,
        dirty = true;
      function request() {
        clearTimeout(timer);
        if (!dead && !raf) raf = requestAnimationFrame(frame);
      }
      wake.current = () => {
        dirty = true;
        request();
      };
      function frame() {
        raf = 0;
        if (dead || !scene) return;
        // Hidden or in the background: draw nothing and schedule nothing. The first frame still draws so the host
        // knows the surface works.
        if (!current.current.active && first) {
          clearTimeout(timer);
          return;
        }
        try {
          const now = performance.now(),
            ms = now - last;
          const { control: c, reduced, prefs, rotating, power, debug, update, clock } = current.current;
          const active = c.touching || !!c.target || Math.abs(c.vx) + Math.abs(c.vy) > 0.15;
          const moving = motion(current.current.data);
          // A finger on the Earth always gets 60 fps: the tier only changes texture and mesh detail. A prayer field
          // fading into the next one gets 30; the slow drift of prayer lines needs no more than 12.
          const fps = active ? 60 : power ? 2 : moving === 'fast' || scene.fading() || clock?.running ? 30 : moving === 'slow' ? 12 : tier === 0 ? 8 : 15;
          if (!dirty && ms < 1000 / fps - 2) {
            raf = requestAnimationFrame(frame);
            return;
          }
          c.step(Math.min(0.08, ms / 1000), reduced, rotating ? (prefs.rotationSpeed ?? 0.65) : 0);
          const groups = scene.draw({
            camera: c.view,
            prefs,
            theme: current.current.theme,
            size: p.size,
            viewport: p.viewport,
            utc: debug?.utc ?? clock?.now() ?? Date.now(),
            reduced,
            data: current.current.data,
            mesh: debug?.mesh,
          });
          if (now - check > 2000 || !first) {
            check = now;
            if (gl.isContextLost() || gl.getError()) throw Error('draw failed');
          }
          gl.endFrameEXP();
          if (!first) {
            first = performance.now() - start;
            ready.current = true;
            p.onReady?.();
          }
          // Every frame: the labels follow the Earth on the UI thread, without a React render.
          update(groups);
          if (now - info > 65 || dirty) {
            info = now;
            if (__DEV__ && debug)
              debug.stats(
                `${c.view.latitude.toFixed(2)}° ${c.view.longitude.toFixed(2)}° ×${c.view.zoom.toFixed(2)} · ${1024 << tier}px · ${(scene.textureBytes / 1048576).toFixed(1)} MiB mip estimate · ${scene.layers.count} points · ${(1000 / (monitor.avg || ms)).toFixed(1)} fps · avg ${monitor.avg.toFixed(1)} p95 ${monitor.p95.toFixed(1)} ms · assets ${Math.round(loaded - start)} first ${Math.round(first)} ms`,
              );
          }
          if (monitor.record(ms, active && ms < 1000) && p.quality === 'auto') {
            stop.current();
            p.downgrade(tier);
            return;
          }
          last = now;
          dirty = false;
          if (
            (reduced ||
              (!rotating && moving === 'none' && !clock?.running && (tier === 0 || prefs.cloudMotion === false || prefs.clouds === false))) &&
            !scene.fading() &&
            !active &&
            (reduced || now > transitionEnd.current)
          )
            timer = setTimeout(request, 15000);
          else if (!active && fps <= 15) timer = setTimeout(request, 1000 / fps - 12);
          else request();
        } catch (e) {
          fail(e);
        }
      }
      p.control.wake = () => {
        if (!raf) request();
      };
      request();
    } catch (e) {
      fail(e);
    }
  }
  return <GLView msaaSamples={0} style={StyleSheet.absoluteFill} onContextCreate={init} />;
}
