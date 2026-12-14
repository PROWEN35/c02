'use strict';
// Live WebGL backgrounds. Each scene is a fragment shader that defines `vec3 scene(vec2 fc)`;
// a shared wrapper adds vignette, film grain and the fade used for cinematic transitions.

const SCENES = [
  {
    name: 'Aurora',
    accent: '#8f7bff',
    swatch: ['#2a1a6b', '#7b5cff', '#3fd0d8'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y + m * 0.03;
  vec3 col = vec3(0.0, 0.0, 0.012);
  vec3 purple = vec3(0.52, 0.30, 1.00);
  vec3 blue = vec3(0.24, 0.46, 1.00);
  vec3 teal = vec3(0.20, 0.90, 0.85);
  for (float i = 0.0; i < 4.0; i += 1.0) {
    float x = p.x;
    float base = -0.30 + 0.50 * x * x + 0.05 * i;
    float wave = 0.08 * sin(x * 2.2 + t * (0.16 + 0.04 * i) + i * 1.9)
               + 0.14 * (fbm(vec2(x * 1.2 - t * 0.04, i * 3.7 + t * 0.02)) - 0.5);
    float d = p.y - (base + wave);
    float th = 0.11 + 0.05 * sin(t * 0.3 + i + x * 2.5);
    float band = exp(-d * d / (th * th));
    float rays = 0.55 + 0.45 * noise(vec2(x * 16.0 + i * 7.0, t * 0.5));
    vec3 c = mix(purple, blue, 0.5 + 0.5 * sin(x * 1.3 + t * 0.10 + i));
    c = mix(c, teal, smoothstep(0.3, 1.0, sin(x * 0.9 - t * 0.07 + i * 2.0)));
    col += c * band * rays * (0.62 - 0.1 * i);
  }
  return col;
}`,
  },
  {
    name: 'Nebula',
    accent: '#c07bff',
    swatch: ['#12051f', '#7a2a9c', '#3a8ee0'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y + m * 0.04;
  vec2 q = vec2(fbm(p * 1.6 + t * 0.02), fbm(p * 1.6 + vec2(5.2, 1.3) - t * 0.015));
  vec2 w = vec2(fbm(p * 1.6 + 3.0 * q + vec2(1.7, 9.2) + t * 0.01), fbm(p * 1.6 + 3.0 * q + vec2(8.3, 2.8)));
  float f = fbm(p * 1.8 + 2.5 * w);
  vec3 col = mix(vec3(0.03, 0.0, 0.07), vec3(0.62, 0.16, 0.82), smoothstep(0.25, 0.75, f));
  col = mix(col, vec3(0.15, 0.55, 1.0), smoothstep(0.4, 0.9, w.x) * 0.85);
  col = mix(col, vec3(1.0, 0.6, 0.8), smoothstep(0.62, 0.9, f) * 0.6);
  col *= 0.55 + 2.2 * f * f;
  float s = hash(floor(fc / 2.0));
  col += step(0.9975, s) * (0.5 + 0.5 * sin(t * 2.5 + s * 80.0)) * vec3(0.9, 0.9, 1.0);
  return col;
}`,
  },
  {
    name: 'Synthwave',
    accent: '#ff4fb3',
    swatch: ['#1a0326', '#ff3d9a', '#ffcf5c'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y;
  p.x += m.x * 0.03;
  float hz = -0.06;
  vec3 col = mix(vec3(0.36, 0.04, 0.36), vec3(0.03, 0.0, 0.08), smoothstep(hz, 0.6, p.y));
  float s = hash(floor(fc / 2.0));
  col += step(0.9985, s) * smoothstep(hz + 0.1, hz + 0.4, p.y) * (0.5 + 0.5 * sin(t * 2.0 + s * 50.0));
  vec2 sp = p - vec2(0.0, hz + 0.21);
  float sd = length(sp);
  vec3 sunCol = mix(vec3(1.0, 0.15, 0.55), vec3(1.0, 0.85, 0.30), smoothstep(-0.25, 0.25, sp.y));
  float stripe = step(0.0, sp.y) + step(0.32 + sp.y * 1.2, fract(sp.y * 14.0 - t * 0.35)) * step(sp.y, 0.0);
  float sun = (1.0 - smoothstep(0.245, 0.25, sd)) * clamp(stripe, 0.0, 1.0) * step(hz, p.y);
  col = mix(col, sunCol, sun);
  col += vec3(1.0, 0.25, 0.6) * 0.35 * exp(-sd * 5.0) * step(hz, p.y);
  if (p.y < hz) {
    float depth = hz - p.y;
    float z = 0.25 / depth;
    vec2 g = vec2(p.x * z, z + t * 1.4);
    vec2 f = abs(fract(g) - 0.5);
    float px = 2.0 / r.y;
    float lx = 1.0 - smoothstep(0.0, px * z * 1.6, 0.5 - f.x);
    float ly = 1.0 - smoothstep(0.0, px * 4.0 * z * z * 1.6, 0.5 - f.y);
    float grid = max(lx, ly) * smoothstep(0.0, 0.05, depth);
    col = vec3(0.04, 0.0, 0.08) + vec3(1.0, 0.2, 0.8) * grid * exp(-z * 0.07);
  }
  col += vec3(1.0, 0.3, 0.7) * 0.28 * exp(-abs(p.y - hz) * 22.0);
  return col;
}`,
  },
  {
    name: 'Hyperspace',
    accent: '#7aa2ff',
    swatch: ['#02030a', '#4a63ff', '#c7a0ff'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y - m * 0.08;
  float a = atan(p.y, p.x);
  float rad = length(p);
  vec3 col = vec3(0.0);
  for (float i = 0.0; i < 3.0; i += 1.0) {
    float n = 90.0 + 40.0 * i;
    float aa = a / 6.2831853 * n + i * 0.37;
    float cell = floor(aa);
    float h = hash(vec2(cell, i * 13.1));
    float off = abs(fract(aa) - 0.5);
    float z = fract(h * 7.13 + t * (0.12 + 0.22 * h));
    float pos = z * z * 1.7;
    float len = 0.015 + z * z * 0.45;
    float seg = smoothstep(pos - len, pos, rad) * step(rad, pos);
    float width = 1.0 - smoothstep(0.0, 0.12 + 0.1 * z, off);
    col += seg * width * mix(vec3(0.5, 0.62, 1.0), vec3(0.85, 0.55, 1.0), h) * (0.3 + 1.6 * z);
  }
  col += vec3(0.35, 0.25, 0.8) * 0.35 * exp(-rad * 3.5);
  return col;
}`,
  },
  {
    name: 'Silk',
    accent: '#b39bff',
    swatch: ['#07060f', '#6d4cd6', '#3aa6e8'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = fc / r.y * 1.4 + m * 0.05;
  for (float i = 1.0; i < 6.0; i += 1.0) {
    p.x += 0.32 / i * sin(i * 2.4 * p.y + t * 0.22 + i);
    p.y += 0.32 / i * cos(i * 1.7 * p.x + t * 0.18 + i * 2.0);
  }
  float s = 0.5 + 0.5 * sin(p.x * 2.0 + p.y);
  vec3 col = mix(vec3(0.015, 0.012, 0.035), vec3(0.42, 0.28, 0.92), pow(s, 3.0));
  col += vec3(0.20, 0.62, 0.95) * pow(0.5 + 0.5 * sin(p.y * 3.0 - t * 0.1), 10.0) * 0.45;
  col += vec3(1.0) * pow(s, 18.0) * 0.25;
  return col;
}`,
  },
  {
    name: 'Lava',
    accent: '#ff6a8d',
    swatch: ['#0b0310', '#ff3f6c', '#7d4bff'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y;
  float f = 0.0;
  for (float i = 0.0; i < 7.0; i += 1.0) {
    vec2 c = vec2(sin(t * 0.21 * (1.0 + i * 0.13) + i * 2.1) * 0.72, cos(t * 0.17 * (1.0 + i * 0.11) + i * 1.3) * 0.38);
    float rr = 0.10 + 0.035 * sin(i * 3.3 + t * 0.3);
    f += rr * rr / dot(p - c, p - c);
  }
  vec2 mc = m * vec2(0.85, 0.45);
  f += 0.006 / dot(p - mc, p - mc);
  float edge = smoothstep(0.9, 1.15, f);
  vec3 c = mix(vec3(0.48, 0.28, 1.0), vec3(1.0, 0.28, 0.45), clamp(p.y + 0.5, 0.0, 1.0));
  vec3 col = vec3(0.02, 0.01, 0.035) + c * edge * (0.55 + 0.45 * smoothstep(1.0, 3.0, f));
  col += c * 0.3 * smoothstep(0.25, 1.0, f) * (1.0 - edge);
  return col;
}`,
  },
  {
    name: 'Waves',
    accent: '#6aa8ff',
    swatch: ['#020410', '#3f7dff', '#f05bd2'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y;
  vec3 col = vec3(0.004, 0.005, 0.02);
  for (float i = 0.0; i < 10.0; i += 1.0) {
    float k = i / 9.0;
    float y = (k - 0.5) * 0.35
            + 0.18 * sin(p.x * (1.5 + k) + t * (0.35 + 0.1 * k) + i) * sin(t * 0.13 + i * 0.7)
            + m.y * 0.06 * (k - 0.5);
    float d = abs(p.y - y);
    vec3 c = mix(vec3(0.25, 0.55, 1.0), vec3(0.95, 0.35, 0.85), k);
    col += c * 0.0022 / (d + 0.002) * (0.55 + 0.45 * sin(p.x * 3.0 + t + i));
  }
  return col * 0.85;
}`,
  },
  {
    name: 'Fireflies',
    accent: '#ffc46b',
    swatch: ['#05040c', '#ffb347', '#8a6cff'],
    frag: `
vec3 scene(vec2 fc) {
  vec2 p = (fc - 0.5 * r) / r.y;
  vec3 col = mix(vec3(0.008, 0.008, 0.025), vec3(0.04, 0.02, 0.08), fc.y / r.y);
  for (float i = 0.0; i < 36.0; i += 1.0) {
    float h = hash(vec2(i, 7.1));
    float h2 = hash(vec2(i, 3.3));
    vec2 c = vec2((h - 0.5) * 1.9, mod(h2 + t * (0.01 + 0.03 * h), 1.2) - 0.6);
    c.x += 0.05 * sin(t * 0.5 + i);
    c += m * 0.05 * (0.4 + h);
    float size = 0.012 + 0.055 * h * h;
    float d = length(p - c);
    float disk = 1.0 - smoothstep(size * 0.75, size, d);
    float glow = exp(-d / size * 1.5) * 0.5;
    vec3 tint = mix(vec3(1.0, 0.75, 0.35), vec3(0.55, 0.42, 1.0), h2);
    col += tint * (disk * 0.3 + glow * 0.3) * (0.6 + 0.4 * sin(t * (1.0 + h * 2.0) + i));
  }
  return col;
}`,
  },
  {
    name: 'Code Rain',
    accent: '#4fe3c8',
    swatch: ['#010607', '#1fae95', '#8e7bff'],
    frag: `
vec3 scene(vec2 fc) {
  float rows = 46.0;
  float cs = r.y / rows;
  vec2 g = floor(fc / cs);
  vec2 f = fract(fc / cs);
  float ch = hash(vec2(g.x, 1.7));
  float len = 8.0 + ch * 18.0;
  float head = mod(t * (3.5 + ch * 8.0) + ch * 100.0, rows + len);
  float dist = head - (rows - g.y);
  float trail = (dist >= 0.0 && dist < len) ? 1.0 - dist / len : 0.0;
  vec2 sub = floor(f * vec2(3.0, 5.0));
  float tick = floor(t * (2.0 + ch * 4.0) + hash(g) * 10.0);
  float glyph = step(0.45, hash(g * 1.3 + sub * 0.31 + tick * 0.17));
  glyph *= step(0.15, f.x) * step(f.x, 0.85) * step(0.1, f.y) * step(f.y, 0.9);
  vec3 c = mix(vec3(0.2, 0.9, 0.8), vec3(0.6, 0.5, 1.0), ch);
  float lead = (dist >= 0.0 && dist < 1.0) ? 1.0 : 0.0;
  return vec3(0.0, 0.015, 0.02) + c * glyph * trail * 0.85 + vec3(0.85, 1.0, 1.0) * glyph * lead * 0.8;
}`,
  },
];

const HEADER = `
precision highp float;
uniform vec2 r;
uniform float t;
uniform vec2 m;
uniform float fade;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = rot * p * 2.02; a *= 0.5; }
  return v;
}`;

const FOOTER = `
void main() {
  vec3 col = scene(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / r;
  float vig = 1.0 - smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.1, 1.3)));
  col *= mix(0.45, 1.0, vig);
  col += (hash(gl_FragCoord.xy + fract(t * 7.0) * 113.0) - 0.5) * 0.04;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * fade, 1.0);
}`;

const VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';

window.C02Scenes = (() => {
  const canvas = document.getElementById('bg');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const listeners = [];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stored = Number(localStorage.getItem('c02-scene'));
  let index = Number.isInteger(stored) && stored >= 0 && stored < SCENES.length ? stored : 0;
  let auto = localStorage.getItem('c02-auto') === '1';
  let autoTimer;

  const api = {
    list: SCENES,
    get index() { return index; },
    get auto() { return auto; },
    set,
    next: () => set((index + 1) % SCENES.length),
    prev: () => set((index - 1 + SCENES.length) % SCENES.length),
    setAuto,
    setPaused,
    onChange: (fn) => listeners.push(fn),
  };

  function announce() {
    document.documentElement.style.setProperty('--accent', SCENES[index].accent);
    listeners.forEach((fn) => fn(index));
  }

  // Minimal mode stops drawing entirely: no frames are scheduled while paused.
  let paused = document.documentElement.classList.contains('minimal');
  let rafId = 0;
  function setPaused(on) {
    paused = on;
    if (!paused && !rafId && gl) {
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  if (!gl) {
    document.body.classList.add('no-webgl');
    api.set = (i) => { index = i; announce(); };
    queueMicrotask(announce);
    return api;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const programs = new Map();
  function program(i) {
    if (programs.has(i)) return programs.get(i);
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${SCENES[i].name}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, HEADER + SCENES[i].frag + FOOTER));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    const entry = { p, r: gl.getUniformLocation(p, 'r'), t: gl.getUniformLocation(p, 't'), m: gl.getUniformLocation(p, 'm'), fade: gl.getUniformLocation(p, 'fade') };
    programs.set(i, entry);
    return entry;
  }

  // Render below native resolution: these are soft, full-screen effects.
  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 1.5) * 0.6;
    canvas.width = Math.max(1, Math.round(innerWidth * scale));
    canvas.height = Math.max(1, Math.round(innerHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  addEventListener('resize', resize);
  resize();

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -((e.clientY / innerHeight) * 2 - 1);
  });

  // Fade to black, swap the shader, fade back in.
  let fade = 0;
  let fadeTarget = 1;
  let pending = null;
  function set(i) {
    if (i === index && !pending) return;
    pending = i;
    fadeTarget = 0;
    localStorage.setItem('c02-scene', String(i));
  }

  function setAuto(on) {
    auto = on;
    localStorage.setItem('c02-auto', on ? '1' : '0');
    clearInterval(autoTimer);
    if (on) autoTimer = setInterval(() => api.next(), 25000);
    listeners.forEach((fn) => fn(index));
  }

  let last = performance.now();
  let time = Math.random() * 100;
  function frame(now) {
    if (paused) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden || document.body.classList.contains('browsing')) return;

    time += dt * (reduceMotion ? 0.25 : 1);
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 3);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 3);

    const speed = fadeTarget === 0 ? 3.5 : 1.4;
    fade += (fadeTarget - fade) * Math.min(1, dt * speed * 2);
    if (fadeTarget === 0 && fade < 0.02 && pending !== null) {
      index = pending;
      pending = null;
      fadeTarget = 1;
      announce();
    }

    let prog;
    try {
      prog = program(index);
    } catch (err) {
      console.error(err);
      index = 0;
      return;
    }
    gl.useProgram(prog.p);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(prog.r, canvas.width, canvas.height);
    gl.uniform1f(prog.t, time);
    gl.uniform2f(prog.m, mouse.sx, mouse.sy);
    gl.uniform1f(prog.fade, fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (!paused) rafId = requestAnimationFrame(frame);

  queueMicrotask(() => {
    announce();
    if (auto) setAuto(true);
  });
  return api;
})();
