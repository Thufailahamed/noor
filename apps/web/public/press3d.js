/* global document, window, Image */
// The NOOR press, drawn with WebGL: a continuous web of printed pages runs up
// from below, over a steel roller and away to a second roller in the dark.
// Each page is typeset into a canvas texture from the edition itself. The
// shader smears the ink along the direction of travel and slips the colour
// plates out of register as the press speeds up.
(() => {
  const PAGE_W = 640,
    PAGE_H = 832;
  const $ = (s, el = document) => el.querySelector(s);

  /* ---------- Typesetting the pages into one long texture ---------- */
  function wrap(ctx, text, width) {
    const words = text.split(/\s+/),
      lines = [];
    let line = '';
    for (const w of words) {
      const next = line ? line + ' ' + w : w;
      if (ctx.measureText(next).width > width && line) {
        lines.push(line);
        line = w;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }
  function dots(ctx) {
    const p = document.createElement('canvas');
    p.width = p.height = 4;
    const c = p.getContext('2d');
    c.fillStyle = '#000';
    c.beginPath();
    c.arc(2, 2, 1.05, 0, Math.PI * 2);
    c.fill();
    return ctx.createPattern(p, 'repeat');
  }
  function drawPage(ctx, face, img, top, n, total) {
    const W = PAGE_W,
      H = PAGE_H,
      m = 30,
      ink = '#17261f';
    const plate = face.style.getPropertyValue('--plate') || '#073d32';
    const name = $('.mini-folio span', face)?.textContent || '';
    const head = $('strong', face)?.textContent || '';
    const id = (face.getAttribute('href') || '').split('#')[1];
    const source = id && document.getElementById(id);
    const copy = source
      ? [...source.querySelectorAll('p, li, .hour')].map((p) => p.textContent.trim()).join(' ')
      : '';
    ctx.save();
    ctx.translate(0, top);
    // Newsprint with a little fibre.
    ctx.fillStyle = '#f3eee1';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = `rgba(60,50,30,${Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1);
    }
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    // Folio.
    ctx.font = '500 34px Noor, Georgia, serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('NOOR', m, m + 30);
    ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(name.toUpperCase(), W / 2, m + 24);
    ctx.textAlign = 'right';
    ctx.fillText('PAGE ' + (n + 1), W - m, m + 24);
    ctx.fillStyle = plate;
    ctx.fillRect(W - m - 98, m + 13, 34, 13);
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m, m + 42);
    ctx.lineTo(W - m, m + 42);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m, m + 47);
    ctx.lineTo(W - m, m + 47);
    ctx.stroke();
    // Headline.
    ctx.font = '500 58px Noor, Georgia, serif';
    let y = m + 112;
    for (const line of wrap(ctx, head, W - 2 * m).slice(0, 2)) {
      ctx.fillText(line, m, y);
      y += 56;
    }
    // Plate.
    const ph = 280,
      py = y - 26;
    if (img?.naturalWidth) {
      const s = Math.max((W - 2 * m) / img.naturalWidth, ph / img.naturalHeight);
      const sw = (W - 2 * m) / s,
        sh = ph / s;
      ctx.filter = 'grayscale(1) contrast(1.25) sepia(0.35)';
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, m, py, W - 2 * m, ph);
      ctx.filter = 'none';
      ctx.globalAlpha = 0.33;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = dots(ctx);
      ctx.fillRect(m, py, W - 2 * m, ph);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.strokeRect(m + 0.5, py + 0.5, W - 2 * m - 1, ph - 1);
    ctx.fillStyle = ink;
    ctx.font = 'italic 12px Georgia';
    ctx.fillText('Fig. ' + (n + 1) + '. ' + name + '. From the NOOR edition.', m, py + ph + 18);
    // Three columns of text, with a bold dateline.
    const cols = 3,
      gap = 18,
      cw = (W - 2 * m - gap * (cols - 1)) / cols;
    ctx.font = '13px Georgia';
    const text = copy || 'Faith, learning and family, set in one edition. '.repeat(30);
    const lines = wrap(ctx, text, cw);
    const ty = py + ph + 44,
      lh = 17,
      per = Math.floor((H - m - 26 - ty) / lh);
    for (let c = 0; c < cols; c++) {
      if (c) {
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.moveTo(m + c * (cw + gap) - gap / 2, ty - 12);
        ctx.lineTo(m + c * (cw + gap) - gap / 2, ty + per * lh - 10);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      for (let r = 0; r < per; r++) {
        const line = lines[c * per + r];
        if (!line) break;
        ctx.fillText(line, m + c * (cw + gap), ty + r * lh);
      }
    }
    // Foot of the page and the cut between pages.
    ctx.font = 'bold 10px Arial';
    ctx.fillText('NOOR · ' + (n + 1) + ' / ' + total, m, H - 16);
    ctx.setLineDash([3, 5]);
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, H - 1);
    ctx.lineTo(W, H - 1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  let textureCanvas;
  function typeset(faces) {
    if (textureCanvas) return textureCanvas;
    textureCanvas = (async () => {
      const imgs = faces.map((f) => {
        const i = new Image();
        i.src = $('img', f)?.getAttribute('src') || '';
        return i;
      });
      await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
      await document.fonts?.ready;
      const c = document.createElement('canvas');
      c.width = PAGE_W;
      c.height = PAGE_H * faces.length;
      const ctx = c.getContext('2d');
      faces.forEach((f, i) => drawPage(ctx, f, imgs[i], i * PAGE_H, i, faces.length));
      return c;
    })();
    return textureCanvas;
  }

  /* ---------- Geometry ---------- */
  const R = 0.46, // roller radius
    WEB = 1.6, // width of the paper web
    D = 4.2, // distance to the second roller
    RISE = 3.4; // paper visible below each roller
  const PAGE = (WEB * PAGE_H) / PAGE_W;
  // The path of the paper: up the front of roller one, over it, across to
  // roller two, over that and down the back.
  function path(s) {
    const q = (Math.PI * R) / 2;
    if (s < RISE) return [[0, s - RISE, R], [0, 0, 1]];
    s -= RISE;
    if (s < q) {
      const a = s / R;
      return [[0, R * Math.sin(a), R * Math.cos(a)], [0, Math.sin(a), Math.cos(a)]];
    }
    s -= q;
    if (s < D) return [[0, R, -s], [0, 1, 0]];
    s -= D;
    if (s < q) {
      const a = Math.PI / 2 + s / R;
      return [[0, R * Math.sin(a), -D + R * Math.cos(a)], [0, Math.sin(a), Math.cos(a)]];
    }
    s -= q;
    return [[0, -s, -D - R], [0, 0, -1]];
  }
  const LENGTH = RISE * 2 + Math.PI * R + D;
  function web() {
    const out = [],
      rows = 220;
    for (let i = 0; i <= rows; i++) {
      const s = (i / rows) * LENGTH;
      const [p, n] = path(s);
      for (const side of [-1, 1]) out.push(side * WEB * 0.5, p[1], p[2], ...n, (side + 1) / 2, s);
    }
    return out;
  }
  function cylinder(cx, cy, cz, r, len) {
    const out = [],
      seg = 64;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2,
        y = Math.sin(a),
        z = Math.cos(a);
      for (const side of [-1, 1]) out.push(cx + side * len * 0.5, cy + y * r, cz + z * r, 0, y, z, i / seg, 0);
    }
    return out;
  }
  function caps(cy, cz, r, len) {
    const out = [],
      seg = 48;
    for (const side of [-1, 1])
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          b = ((i + 1) / seg) * Math.PI * 2;
        const x = (side * len) / 2;
        out.push(x, cy, cz, side, 0, 0, 0.5, 0);
        out.push(x, cy + Math.sin(a) * r, cz + Math.cos(a) * r, side, 0, 0, 0.5, 0);
        out.push(x, cy + Math.sin(b) * r, cz + Math.cos(b) * r, side, 0, 0, 0.5, 0);
      }
    return out;
  }
  function box(x0, x1, y0, y1, z0, z1) {
    const out = [];
    const quad = (a, b, c, d, n) => [a, b, c, a, c, d].forEach((p) => out.push(...p, ...n, 0, 0));
    const P = (x, y, z) => [x, y, z];
    quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0, 1]);
    quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [0, 0, -1]);
    quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [-1, 0, 0]);
    quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), [1, 0, 0]);
    quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 1, 0]);
    return out;
  }

  /* ---------- Matrices ---------- */
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2),
      nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, t) {
    const sub = (a, b) => a.map((v, i) => v - b[i]);
    const norm = (a) => {
      const l = Math.hypot(...a);
      return a.map((v) => v / l);
    };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(sub(e, t)),
      x = norm(cross([0, 1, 0], z)),
      y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mul(a, b) {
    const o = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  }
  function project(m, p) {
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(x / w + 1) / 2, (1 - y / w) / 2];
  }

  /* ---------- Shaders ---------- */
  const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec2 aT;uniform mat4 uM;varying vec3 vN;varying vec2 vT;varying vec3 vW;
void main(){vN=aN;vT=aT;vW=aP;gl_Position=uM*vec4(aP,1.0);}`;
  const FS = `precision highp float;
uniform sampler2D uTex;uniform float uOff,uBlur,uMode,uTotal,uSpin;uniform vec3 uEye,uFog;
varying vec3 vN;varying vec2 vT;varying vec3 vW;
vec3 ink(float y){return texture2D(uTex,vec2(vT.x,fract(y))).rgb;}
void main(){
  vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
  vec3 V=normalize(uEye-vW);vec3 L=normalize(vec3(-0.55,0.95,0.7));
  float d=max(dot(N,L),0.0);vec3 col;
  if(uMode<0.5){
    float y=uOff-vT.y/uTotal;vec3 acc=vec3(0.0);float mis=uBlur*0.45;
    for(int i=0;i<11;i++){float k=(float(i)-5.0)/5.0*uBlur;
      acc+=vec3(ink(y+k+mis).r,ink(y+k).g,ink(y+k-mis*0.7).b);}
    col=acc/11.0;
    if(!gl_FrontFacing)col=vec3(0.78,0.75,0.68)*(0.82+0.18*ink(y).g);
    float sheen=pow(max(dot(reflect(-L,N),V),0.0),18.0)*0.16;
    col=col*(0.32+0.78*d)+sheen;
    col*=0.9+0.1*smoothstep(0.8,0.55,abs(vT.x-0.5));
  }else if(uMode<1.5){
    vec3 Rf=reflect(-V,N);
    float sky=smoothstep(-0.1,0.9,Rf.y);
    float spec=pow(max(dot(reflect(-L,N),V),0.0),60.0);
    float brushed=0.5+0.5*sin(vT.x*900.0+uSpin);
    col=vec3(0.05,0.06,0.06)+vec3(0.28)*d+vec3(0.55)*sky*sky+vec3(1.0)*spec;
    col*=0.92+0.08*brushed;
  }else{
    col=vec3(0.035,0.045,0.042)*(0.6+0.8*d)+vec3(0.25)*pow(max(dot(reflect(-L,N),V),0.0),30.0);
  }
  float depth=length(uEye-vW);
  col=mix(col,uFog,smoothstep(5.5,15.0,depth));
  gl_FragColor=vec4(col,1.0);
}`;

  function create(canvas, faces) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const loc = (n) => gl.getUniformLocation(prog, n);
    const U = {};
    for (const n of ['uM', 'uTex', 'uOff', 'uBlur', 'uMode', 'uTotal', 'uEye', 'uFog', 'uSpin']) U[n] = loc(n);
    const attrs = ['aP', 'aN', 'aT'].map((n) => gl.getAttribLocation(prog, n));
    const mesh = (data, prim, mode) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return { buf, count: data.length / 8, prim, mode };
    };
    const meshes = [
      mesh(web(), gl.TRIANGLE_STRIP, 0),
      mesh(cylinder(0, 0, 0, R * 0.985, WEB + 0.5), gl.TRIANGLE_STRIP, 1),
      mesh(cylinder(0, 0, -D, R * 0.985, WEB + 0.5), gl.TRIANGLE_STRIP, 1),
      mesh(cylinder(0, -2.6, 0.72, 0.18, WEB + 0.4), gl.TRIANGLE_STRIP, 1),
      mesh(caps(0, 0, R * 0.985, WEB + 0.5), gl.TRIANGLES, 2),
      mesh(caps(0, -D, R * 0.985, WEB + 0.5), gl.TRIANGLES, 2),
      mesh(caps(-2.6, 0.72, 0.18, WEB + 0.4), gl.TRIANGLES, 2),
      mesh(box(WEB / 2 + 0.25, WEB / 2 + 0.36, -3.2, 0.95, -D - 1.1, 0.85), gl.TRIANGLES, 2),
      mesh(box(-WEB / 2 - 0.36, -WEB / 2 - 0.25, -3.2, 0.95, -D - 1.1, -0.9), gl.TRIANGLES, 2),
    ];
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([243, 238, 225, 255]));
    let ready = false;
    typeset(faces).then((c) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      ready = true;
    });
    gl.enable(gl.DEPTH_TEST);
    const pages = faces.length;
    const total = PAGE * pages;
    // Where the reader's eye rests: just below roller one, on the rising web.
    const focusS = RISE - 0.95;
    return {
      pages,
      get ready() {
        return ready;
      },
      // pos is measured in pages: pos = 2 puts page 3 in front of the reader.
      draw({ pos, blur = 0, time = 0, push = 0 }) {
        const dpr = Math.min(1.75, window.devicePixelRatio || 1);
        const w = Math.round(canvas.clientWidth * dpr),
          h = Math.round(canvas.clientHeight * dpr);
        if (!w || !h) return null;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.clearColor(0.012, 0.03, 0.026, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const aspect = w / h;
        const drift = Math.sin(time * 0.00021) * 0.12;
        const back = aspect < 1 ? 1.9 : 0;
        const eye = [-3.7 + drift - back * 0.3, 1.55 + drift * 0.4, 3.1 - push * 1.2 + back];
        const target = [0.35, -0.95, -1.1];
        const view = mul(perspective(aspect < 1 ? 0.95 : 0.66, aspect, 0.1, 40), lookAt(eye, target));
        gl.uniformMatrix4fv(U.uM, false, view);
        gl.uniform3fv(U.uEye, eye);
        gl.uniform3fv(U.uFog, [0.012, 0.03, 0.026]);
        gl.uniform1f(U.uTotal, total);
        gl.uniform1f(U.uOff, (pos + 0.5) / pages + focusS / total);
        gl.uniform1f(U.uBlur, Math.min(0.03, blur));
        gl.uniform1f(U.uSpin, (pos * PAGE) / R);
        for (const m of meshes) {
          gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
          attrs.forEach((a, i) => {
            if (a < 0) return;
            gl.enableVertexAttribArray(a);
            gl.vertexAttribPointer(a, i < 2 ? 3 : 2, gl.FLOAT, false, 32, i * 12);
          });
          gl.uniform1f(U.uMode, m.mode);
          gl.drawArrays(m.prim, 0, m.count);
        }
        // Screen position of the focus point, for the depth of field mask.
        return project(view, path(focusS)[0]);
      },
    };
  }
  window.NoorPress = { create, typeset, PAGE_H, PAGE_W };
})();
