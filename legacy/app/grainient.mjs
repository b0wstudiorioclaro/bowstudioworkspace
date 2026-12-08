// Adaptação do Grainient fornecido para o frontend estático.
const STIRS = 24;
const SWIRLS = 4;
const STIR_LIFE = 1.3;
const SWIRL_LIFE = 2.6;
const INTRO_SECONDS = 1.6;
const angle = 61 * Math.PI / 180;
const direction = [Math.sin(angle), Math.cos(angle)];

const vertex = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform float uAspect, uTime, uExtent, uReveal;
uniform vec2 uDir;
uniform vec3 uBase, uAccent;
uniform int uStirCount, uSwirlCount;
uniform vec4 uStir[${STIRS}], uSwirl[${SWIRLS}];
uniform float uStirWeight[${STIRS}];
in vec2 vUv;
out vec4 outColor;

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 drift(vec2 p, float t) {
  vec2 w1 = vec2(
    noise(p * 0.85 + vec2(t * 0.11, t * 0.07)),
    noise(p * 0.85 + vec2(4.1, 1.7) - vec2(t * 0.08, t * 0.12))
  );
  vec2 w2 = vec2(
    noise(p * 1.55 + w1 * 1.8 + vec2(1.3, 7.1) + t * 0.05),
    noise(p * 1.55 + w1 * 1.8 + vec2(6.4, 2.2) - t * 0.06)
  );
  return (w1 - 0.5) * 1.1 + (w2 - 0.5) * 0.55;
}

float coord(vec2 p) {
  float settle = smoothstep(0.0, 1.0, uReveal);
  vec2 q = p + vec2(-uDir.y, uDir.x) * uTime * 0.45;
  vec2 warped = p + drift(q, uTime) * 2.0 * settle;
  return dot(warped, uDir) / uExtent + 0.5;
}

vec3 encodeLab(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  vec3 rgb = clamp(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ), 0.0, 1.0);
  return mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  for (int i = 0; i < uStirCount; i++) {
    vec2 d = p - uStir[i].xy;
    p -= uStir[i].zw * uStirWeight[i] * exp(-dot(d, d) / 0.045);
  }
  for (int i = 0; i < uSwirlCount; i++) {
    vec2 d = p - uSwirl[i].xy;
    float a = uSwirl[i].z * exp(-dot(d, d) / (uSwirl[i].w * uSwirl[i].w));
    p = uSwirl[i].xy + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  }
  float raw = coord(p);
  float edge = max(0.53 * 0.5, fwidth(raw) * 0.75);
  float shaped = smoothstep(0.5 - edge, 0.5 + edge, clamp(raw, 0.0, 1.0));
  vec3 lab = mix(uBase, uAccent, shaped);
  vec2 grad = vec2(coord(p + vec2(0.004, 0.0)) - raw, coord(p + vec2(0.0, 0.004)) - raw) / 0.004;
  vec2 slope = grad * sin(3.14159265 * clamp(raw, 0.0, 1.0)) * 0.26 * 4.0;
  vec3 normal = normalize(vec3(-slope, 1.0));
  vec3 light = normalize(vec3(-uDir.y, uDir.x, 1.2));
  float diffuse = dot(normal, light) - light.z;
  lab = uBase + (lab - uBase) * (1.0 + (diffuse * 0.35 + max(diffuse, 0.0) * diffuse * 0.6) * 0.26);
  lab = mix(uBase, lab, smoothstep(0.0, 1.0, uReveal * 1.5 - length(vUv - 0.5) * 0.6));
  lab.x = (lab.x - 0.55) * 1.03 + 0.55;
  outColor = vec4(encodeLab(lab), 1.0);
}`;

function toLab(hex) {
  const [r, g, b] = hex.trim().slice(1).match(/../g).map(byte => {
    const v = Number.parseInt(byte, 16) / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [
    .2104542553 * l + .793617785 * m - .0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .808675766 * s
  ];
}

function createProgram(gl) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    if (shader) {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

export function mountGrainient(surface, signal) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = createProgram(gl);
  if (!program) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
  gl.useProgram(program);
  const names = ['uAspect', 'uTime', 'uExtent', 'uReveal', 'uDir', 'uBase', 'uAccent', 'uStirCount', 'uSwirlCount', 'uStir', 'uSwirl', 'uStirWeight'];
  const u = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  gl.uniform2f(u.uDir, ...direction);

  const trails = [];
  const swirls = [];
  const trailValues = new Float32Array(STIRS * 4);
  const trailWeights = new Float32Array(STIRS);
  const swirlValues = new Float32Array(SWIRLS * 4);
  const pointer = { inside: false, x: 0, y: 0, sx: 0, sy: 0, vx: 0 };
  let theme = null, aspect = 1, time = 0, reveal = 0, last = 0, frame = 0, visible = true;

  function updateStirs(dt) {
    const follow = 1 - Math.exp(-dt / .06);
    const dx = (pointer.x - pointer.sx) * follow;
    const dy = (pointer.y - pointer.sy) * follow;
    pointer.sx += dx;
    pointer.sy += dy;
    const vx = dx * aspect / dt;
    const vy = dy / dt;
    const speed = Math.hypot(vx, vy);
    pointer.vx = vx;
    trails.forEach(sample => { if (sample.done) sample.age += dt; });
    let head = trails[0];
    if (pointer.inside && speed > .02) {
      if (!head || head.done) {
        head = { age: 0, grow: 0, done: false };
        trails.unshift(head);
        if (trails.length > STIRS) trails.pop();
      }
      const cap = Math.min(1, 2.2 / speed);
      Object.assign(head, { x: (pointer.sx - .5) * aspect, y: pointer.sy - .5, vx: vx * cap, vy: vy * cap });
      head.grow = Math.min(1, head.grow + dt / .06);
      head.done = head.grow === 1;
    } else if (head) head.done = true;
    while (trails.at(-1)?.age > STIR_LIFE) trails.pop();
    swirls.forEach(swirl => { swirl.age += dt; });
    while (swirls.at(-1)?.age > SWIRL_LIFE) swirls.pop();
  }

  function draw() {
    if (theme !== surface.dataset.theme) {
      theme = surface.dataset.theme;
      const style = getComputedStyle(surface);
      gl.uniform3fv(u.uBase, toLab(style.getPropertyValue('--grainient-base')));
      gl.uniform3fv(u.uAccent, toLab(style.getPropertyValue('--grainient-color')));
    }
    trails.forEach(({ x, y, vx, vy, age, grow }, i) => {
      trailValues.set([x, y, vx, vy], i * 4);
      trailWeights[i] = (1 - age / STIR_LIFE) ** 2 * grow * .95 * .05;
    });
    swirls.forEach(({ x, y, direction, age }, i) => {
      const strength = Math.min(1, age / .18) * (1 - age / SWIRL_LIFE) ** 2;
      swirlValues.set([x, y, direction * 2.4 * strength, .16 + .1 * Math.min(1, age / .5)], i * 4);
    });
    gl.uniform1i(u.uStirCount, trails.length);
    gl.uniform1i(u.uSwirlCount, swirls.length);
    if (trails.length) {
      gl.uniform4fv(u.uStir, trailValues, 0, trails.length * 4);
      gl.uniform1fv(u.uStirWeight, trailWeights, 0, trails.length);
    }
    if (swirls.length) gl.uniform4fv(u.uSwirl, swirlValues, 0, swirls.length * 4);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uReveal, reveal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = surface;
    if (!width || !height) return;
    const ratio = Math.min(.65, 780 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    aspect = width / height;
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uExtent, aspect * direction[0] + direction[1]);
    draw();
    surface.dataset.rendering = 'webgl';
  }

  function animate(now) {
    if (!last || now - last >= 32) {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
      last = now;
      time += dt * .16;
      reveal = Math.min(1, reveal + dt / INTRO_SECONDS);
      updateStirs(dt);
      draw();
    }
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !document.hidden) frame = requestAnimationFrame(animate);
  }

  function move(event) {
    const rect = surface.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width;
    pointer.y = 1 - (event.clientY - rect.top) / rect.height;
    if (!pointer.inside) { pointer.sx = pointer.x; pointer.sy = pointer.y; }
    pointer.inside = true;
  }

  function swirl(event) {
    if (event.button !== 0 || event.target.closest('.login-card, .sidebar, .topbar, dialog, button, a, input, select, textarea, label')) return;
    move(event);
    swirls.unshift({ x: (pointer.x - .5) * aspect, y: pointer.y - .5, age: 0, direction: pointer.vx < 0 ? 1 : -1 });
    if (swirls.length > SWIRLS) swirls.pop();
  }

  const listeners = new AbortController();
  const options = { passive: true, signal: listeners.signal };
  const resizeObserver = new ResizeObserver(resize);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  function dispose() {
    listeners.abort();
    cancelAnimationFrame(frame);
    intersection.disconnect();
    resizeObserver.disconnect();
    delete surface.dataset.rendering;
    canvas.remove();
    gl.deleteProgram(program);
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  document.addEventListener('pointermove', move, options);
  document.addEventListener('pointerdown', swirl, options);
  document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; }, options);
  document.addEventListener('visibilitychange', sync, options);
  canvas.addEventListener('webglcontextlost', dispose, options);
  signal.addEventListener('abort', dispose, options);
  surface.append(canvas);
  resizeObserver.observe(surface);
  intersection.observe(surface);
  resize();
  sync();
}
