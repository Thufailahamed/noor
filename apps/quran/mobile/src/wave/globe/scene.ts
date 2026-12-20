import type { GlobeTheme, RenderingPreferences } from '../types';
import type { GlobeCamera, GlobeData } from './contract';
import { sphere, vertex, fragment, spaceVertex, spaceFragment } from './earth';
import { fit, basis, dot, normal, type Vec } from './geo';
import { subsolar } from './sun';
import { Layers, rgb, dotVertex, dotFragment } from './layers';
import type { Tier } from './quality';

export interface Frame {
  camera: GlobeCamera;
  theme: GlobeTheme;
  prefs: RenderingPreferences;
  utc: number;
  reduced: boolean;
  size: number;
  data?: GlobeData;
  mesh?: Tier;
  viewport?: { width: number; height: number };
}
function material(t: GlobeTheme) {
  const night = t.id === 'night-gold',
    quiet = t.id === 'tahajjud-sky',
    ivory = t.id === 'silent-ivory';
  return [
    ...rgb(t.atmosphere.color),
    ...rgb(t.surfaceTint),
    ...rgb(night ? '#ffc35c' : quiet ? '#887faf' : ivory ? '#f4e4cd' : '#ffbf79'),
    t.light.exposure * (night ? 0.67 : quiet ? 0.72 : 1),
    ivory ? 1 : night ? 0.72 : 0.03,
    parseInt(t.surfaceTint.slice(7), 16) / 125,
    t.atmosphere.strength / 0.55,
  ];
}
export function createScene(gl: WebGL2RenderingContext, images: TexImageSource[], tier: Tier, hd = false) {
  const dispose: (() => void)[] = [];
  const enabled = new Set<number>();
  function release() {
    for (const i of enabled) gl.disableVertexAttribArray(i);
    enabled.clear();
    gl.useProgram(null);
    while (dispose.length) dispose.pop()!();
  }
  function buffer() {
    const b = gl.createBuffer()!;
    dispose.push(() => gl.deleteBuffer(b));
    return b;
  }
  function program(v: string, f: string) {
    const p = gl.createProgram()!;
    dispose.push(() => gl.deleteProgram(p));
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw Error(log ?? 'shader');
      }
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? 'link');
    const uniforms = new Map<string, WebGLUniformLocation | null>(),
      attrs = new Map<string, number>();
    const loc = (name: string) => {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(p, name));
      return uniforms.get(name)!;
    };
    return {
      use: () => gl.useProgram(p),
      float: (name: string, x: number) => gl.uniform1f(loc(name), x),
      vec: (name: string, x: number[]) => gl.uniform3f(loc(name), x[0]!, x[1]!, x[2]!),
      loc,
      attr(name: string, n: number, stride: number, start: number) {
        if (!attrs.has(name)) attrs.set(name, gl.getAttribLocation(p, name));
        const i = attrs.get(name)!;
        enabled.add(i);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, start * 4);
      },
    };
  }
  try {
    const sky = program(spaceVertex, spaceFragment),
      earth = program(vertex, fragment),
      marks = program(dotVertex, dotFragment);
    const quad = buffer(),
      dots = buffer(),
      mesh = new Map<number, { v: WebGLBuffer; i: WebGLBuffer; n: number }>();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    earth.use();
    if (tier === 0) gl.uniform1i(earth.loc('clouds'), 1);
    let textureBytes = 0;
    images.forEach((image, i) => {
      if (i === 2 && tier === 0) return;
      let t = gl.createTexture();
      dispose.push(() => gl.deleteTexture(t));
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      // Expo decodes all JPEGs to RGBA. Keep only the red channel of scalar maps.
      const w = 1024 << tier;
      let channels = 4;
      if (gl.getError()) throw Error('image decode');
      if (i && gl.R8) {
        const fbo = gl.createFramebuffer(),
          single = gl.createTexture();
        try {
          if (fbo && single) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
              gl.bindTexture(gl.TEXTURE_2D, single);
              gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.R8, 0, 0, w, w / 2, 0);
              if (gl.getError() === gl.NO_ERROR) {
                gl.deleteTexture(t);
                t = single;
                channels = 1;
              }
            }
          }
        } finally {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.deleteFramebuffer(fbo);
          if (single !== t) gl.deleteTexture(single);
          gl.bindTexture(gl.TEXTURE_2D, t);
        }
      }
      const pixels = i === 0 && hd ? 5400 * 2700 : (w * w) / 2;
      textureBytes += (pixels * channels * 4) / 3;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(earth.loc(['surface', 'lights', 'clouds'][i]!), i);
    });
    if (gl.getError()) throw Error('texture upload');
    // Two textures for the calculated prayer field: the newest and the one it fades from.
    const fields = [gl.createTexture()!, gl.createTexture()!];
    fields.forEach((t, i) => {
      dispose.push(() => gl.deleteTexture(t));
      gl.activeTexture(gl.TEXTURE3 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(earth.loc(i ? 'field1' : 'field0'), 3 + i);
    });
    let fieldVersion = -1,
      newest = 0,
      fadeStart = 0,
      fieldBytes = 0;
    const FADE_MS = 1100;
    const layers = new Layers();
    let previous: GlobeTheme | undefined,
      target: number[] = [];
    let values: number[] | undefined,
      last = 0,
      uploaded = -1;
    const matrix = new Float32Array(9);
    function draw({ camera, theme, prefs, utc, reduced, size, data, mesh: override, viewport }: Frame) {
      const axes = basis(camera),
        [r, u, eye] = axes,
        zoom = fit * camera.zoom;
      const width = viewport?.width ?? size,
        height = viewport?.height ?? size;
      const setZoom = (program: typeof earth) => gl.uniform2f(program.loc('zoom'), (zoom * size) / width, (zoom * size) / height);
      matrix.set([r[0], u[0], eye[0], r[1], u[1], eye[1], r[2], u[2], eye[2]]);
      const sun = normal(subsolar(utc));
      if (theme !== previous) {
        previous = theme;
        target = material(theme);
      }
      const to = target,
        k = reduced || utc === last ? 1 : 1 - Math.exp(-Math.min(85, Math.abs(utc - last)) / 190);
      last = utc;
      values = values?.map((v, i) => v + (to[i]! - v) * k) ?? to;
      const air = values.slice(0, 3) as Vec,
        strength = prefs.atmosphere ? values[12]! : 0;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (strength) {
        sky.use();
        setZoom(sky);
        sky.float('strength', strength);
        sky.vec('air', air);
        sky.vec(
          'light',
          axes.map((a) => dot(a, sun)),
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        sky.attr('point', 2, 2, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      const n = [80, 144, 224][override ?? Math.min(2, tier + Number(camera.zoom > 2))]!;
      if (!mesh.has(n)) {
        const { vertices, indices } = sphere(n),
          v = buffer(),
          i = buffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, v);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        mesh.set(n, { v, i, n: indices.length });
      }
      const m = mesh.get(n)!;
      earth.use();
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.v);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
      earth.attr('position', 3, 5, 0);
      earth.attr('tex', 2, 5, 3);
      gl.uniformMatrix3fv(earth.loc('camera'), false, matrix);
      setZoom(earth);
      earth.vec('sun', sun);
      earth.vec('eye', eye);
      earth.vec('air', air);
      earth.vec('tint', values.slice(3, 6));
      earth.vec('city', values.slice(6, 9));
      gl.uniform4f(earth.loc('grade'), values[9]!, values[10]!, values[11]!, 1);
      gl.uniform4f(
        earth.loc('options'),
        Number(prefs.cityLights !== false),
        Number(prefs.clouds !== false && tier !== 0),
        strength,
        tier,
      );
      earth.float('drift', reduced || prefs.cloudMotion === false ? 0 : (utc % 18000000) / 18000000);
      const field = data?.field;
      if (field && field.version !== fieldVersion && field.pixels.length === field.width * field.height * 4) {
        const first = fieldVersion < 0;
        newest = first ? 0 : 1 - newest;
        gl.activeTexture(gl.TEXTURE3 + newest);
        gl.bindTexture(gl.TEXTURE_2D, fields[newest]!);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field.width, field.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, field.pixels);
        if (first) {
          // Both start the same, so the first picture does not fade in from nothing.
          gl.activeTexture(gl.TEXTURE4);
          gl.bindTexture(gl.TEXTURE_2D, fields[1]!);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field.width, field.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, field.pixels);
        }
        fieldBytes = field.pixels.length * 2;
        fieldVersion = field.version;
        fadeStart = first || reduced ? -Infinity : performance.now();
      }
      const fade = Math.min(1, (performance.now() - fadeStart) / FADE_MS);
      gl.uniform3f(earth.loc('fieldMix'), newest === 1 ? fade : 1 - fade, field ? Math.max(0, Math.min(1, field.strength)) : 0, 0);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
      if (data) {
        const points = layers.build(data, utc, camera.zoom, reduced, theme, tier === 0);
        if (points.length) {
          marks.use();
          gl.enable(gl.BLEND);
          gl.bindBuffer(gl.ARRAY_BUFFER, dots);
          // Only send the points when they changed. Most frames are a camera move, which needs no new data.
          if (uploaded !== layers.version) {
            gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
            uploaded = layers.version;
          }
          marks.attr('position', 4, 9, 0);
          marks.attr('color', 4, 9, 4);
          marks.attr('ring', 1, 9, 8);
          gl.uniformMatrix3fv(marks.loc('camera'), false, matrix);
          setZoom(marks);
          marks.float('ratio', gl.drawingBufferWidth / width);
          gl.drawArrays(gl.POINTS, 0, layers.count);
        }
      }
      return layers.groups;
    }
    return {
      release,
      draw,
      layers,
      get textureBytes() {
        return textureBytes + fieldBytes;
      },
      /** True while one prayer field is fading into the next, so the loop keeps drawing. */
      fading: () => performance.now() - fadeStart < FADE_MS,
    };
  } catch (e) {
    release();
    throw e;
  }
}
