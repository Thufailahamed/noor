/* global console, document, window, innerWidth, innerHeight, devicePixelRatio, requestAnimationFrame, performance, atob */
import { journal } from './objects.js';
import { controller, applyPose } from './motion.js';
import { gestures } from './gestures.js';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import model from '../assets/lulu/lulu.glb';
import places from '../assets/lulu/places.jpg';
import garden from '../assets/lulu/garden.jpg';
const post = (s) => window.ReactNativeWebView?.postMessage(s);
const options = { phase: 'day', color: '#fff6e6', accessory: 'scarf', angle: -0.43, zoom: 1, low: false, still: false };
const motion = controller();
const clock = () => performance.now() / 1000;
window.configure = (p) => {
  if (p.preview !== undefined && !!options.preview !== p.preview) options.angle = p.preview ? -0.24 : -0.43;
  Object.assign(options, p);
};
window.react = (name) => motion.play(name, clock(), 'event', 2, 1);
window.word = (text) => motion.word(clock(), text);
async function start() {
  document.body.style.cssText =
    'margin:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;background:#efdba2';
  const bg = document.createElement('div');
  bg.style.cssText = 'position:absolute;inset:0;background:center/100% 100% url("' + garden + '")';
  document.body.append(bg);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  document.body.append(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', () => post('failed'));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  camera.position.set(0, 2.8, 10);
  camera.lookAt(0, 1.19, 0);
  const light = (x, y, z, color, intensity) => {
    const lamp = new T.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  };
  scene.add(new T.HemisphereLight(0xfff8ef, 0xffd8b9, 1.55));
  light(-4, 5, 3, 0xfff2dc, 2.05);
  light(2, 3, -4, 0xffe3a4, 3.1);
  light(3, 1, 3, 0xd9efff, 0.65);
  const { scene: rig } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(atob(model.split(',')[1]), (c) => c.charCodeAt(0)).buffer, '');
  const j = {};
  scene.add(rig);
  rig.traverse((o) => {
    j[o.name] = o;
    if (o.material?.name === 'Glint') o.material.emissive.set(0xffffff);
  });
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const ctx = shadowCanvas.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#352207cc');
  g.addColorStop(0.55, '#33210e77');
  g.addColorStop(1, '#35220700');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.2, 2.7),
    new T.MeshBasicMaterial({ transparent: true, map: new T.CanvasTexture(shadowCanvas), depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  rig.add(shadow);
  const book = journal();
  let open = false;
  scene.add(book.root);
  const glow = document.createElement('div');
  glow.style.cssText =
    'position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 95% 49%,#ffcf71bb,transparent 18%);opacity:0;transition:opacity .4s';
  document.body.append(glow);
  const motes = Array.from({ length: 18 }, (_, i) => {
    const dot = document.createElement('div');
    dot.style.cssText =
      'position:absolute;pointer-events:none;width:4px;height:4px;border-radius:50%;background:#ffface;box-shadow:0 0 6px #ffdc7a;left:' +
      ((i * 73) % 100) +
      '%;top:' +
      ((i * 43) % 100) +
      '%';
    document.body.append(dot);
    return dot;
  });
  gestures(renderer.domElement, options, (event, x, y) => {
    if (event === 'journal') open = !open;
    if (event === 'lantern') glow.style.opacity = glow.style.opacity === '1' ? '0' : '1';
    motion.play(
      { journal: 'reading', flowers: 'inspecting', lantern: 'surprised' }[event] || event,
      clock(),
      'touch',
      1.85,
      x,
      y,
    );
    post(event);
  });
  const fleece = j.Fleece.material;
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = Math.random() * 255;
  const grain = new T.DataTexture(pixels, 128, 128, T.RedFormat);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.needsUpdate = true;
  // Object-space grain keeps the wool texture fixed to moving locks.
  fleece.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 weave;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n weave=position;');
    shader.fragmentShader =
      'uniform sampler2D grain; varying vec3 weave;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*=0.92+0.12*texture2D(grain,weave.xy+weave.z*.65).r;',
      );
  };
  let count = 0,
    started = 0;
  let last = 0,
    frames = 0,
    sample = 0,
    adaptive = false,
    prev = '';
  function draw(ms) {
    requestAnimationFrame(draw);
    if (options.paused) {
      count = 0;
      started = 0;
      frames = 0;
      sample = 0;
      return;
    }
    if (ms - last < (options.low || adaptive ? 32 : 15)) return;
    const dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    if (!options.still && !options.low && !adaptive) {
      if (!sample) sample = ms;
      if (++frames === 90) {
        adaptive = ms - sample > 2500;
        frames = 0;
        sample = ms;
      }
    }
    const key = JSON.stringify([options, open, innerWidth, innerHeight, adaptive]);
    if (prev === key && options.still) return;
    if (prev !== key) {
      const filter = {
        day: '',
        night: 'brightness(.73) saturate(.82)',
        dawn: 'sepia(.32)',
        dusk: 'sepia(.5) brightness(.8)',
      };
      const tile = { oasis: 'left top', mountain: 'right top', seaside: 'left bottom', festival: 'right bottom' }[
        options.environment
      ];
      bg.style.backgroundImage = 'url("' + (tile ? places : garden) + '")';
      bg.style.backgroundSize = tile ? '201% 201%' : '100% 100%';
      bg.style.backgroundPosition = tile || 'center';
      bg.style.filter = filter[options.phase];
      bg.style.backgroundColor = { night: '#777dd2', dusk: '#ff996a', dawn: '#ffddb8' }[options.phase] || 'white';
      bg.style.backgroundBlendMode = 'multiply';
      renderer.domElement.style.filter = options.phase === 'night' ? 'brightness(.88)' : '';
      for (const dot of motes) dot.hidden = adaptive || options.low || options.still || options.particles === false;

      prev = key;
      renderer.setPixelRatio(options.low || adaptive ? 1 : Math.min(2, devicePixelRatio));
      renderer.setSize(innerWidth, innerHeight, false);
      const h = Math.max(3.06, (2.89 * innerHeight) / innerWidth) / options.zoom;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.left = (-h * innerWidth) / innerHeight / 2;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      for (const name of ['Scarf', 'Flower', 'Cap']) j[name].visible = options.accessory === name.toLowerCase();
      fleece.color.set(options.color);
    }
    const t = options.still ? 0 : ms / 1000;
    book.root.visible = !!options.journal;
    book.root.position.set(camera.right * 0.72, 0.145, 1.08);
    book.hinge.rotation.z += ((open ? 2.18 : 0) - book.hinge.rotation.z) * (options.still ? 1 : 1 - Math.exp(-dt * 8));
    const pose = motion.update(t, dt, options);
    applyPose(j, pose, options.angle, t, options.preview);
    shadow.position.y = -pose.lift;
    shadow.material.opacity = 1 - pose.lift;
    if (!options.low && !adaptive && !options.still && options.particles !== false)
      motes.forEach((dot, i) => {
        dot.style.transform =
          'translate(' + Math.sin(i + t * 0.7) * 8 + 'px,' + Math.cos(t * 0.63 + i * 7) * 17 + 'px)';
        dot.style.opacity = 0.38 + 0.36 * Math.sin(t * 1.6 + i * 11);
      });
    renderer.render(scene, camera);
    if (options.stats && !options.still) {
      if (!started) started = ms;
      if (ms - started >= 2000) {
        post('fps:' + Math.round((count * 1000) / (ms - started)));
        count = 0;
        started = ms;
      }
      count++;
    } else {
      started = 0;
      count = 0;
    }
  }
  draw(performance.now());
  post('ready');
}
start().catch((e) => {
  console.error(e);
  post('failed');
});
