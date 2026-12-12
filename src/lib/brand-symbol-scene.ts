import * as THREE from 'three';
import { BRAND_SYMBOL_POINTS } from '@/lib/brand-symbol-points';

/**
 * Símbolo BØW em 3D, igual ao hero do site: preto polido, diagonal de 45°, girando de lado em loop e flutuando,
 * com sombra de contato. Mouse em cima: desacelera; clique = pulo; arrastar = gira na mão.
 * Com movimento reduzido fica parado (ainda dá para arrastar). Lança erro sem WebGL, para o componente usar a imagem estática.
 */
export function mountBrandSymbol(host: HTMLElement, signal: AbortSignal) {
  const TILT_Z = 45, TILT_X = 10, SPIN = 0.55;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'block size-full touch-pan-y';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  host.appendChild(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.z = 14;

  // Estúdio claro: gera os reflexos no preto polido.
  const studio = document.createElement('canvas'); studio.width = 1024; studio.height = 512;
  const g = studio.getContext('2d')!;
  const gradient = g.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#f2f4f8'); gradient.addColorStop(0.55, '#9a9fa8'); gradient.addColorStop(1, '#2a2b2e');
  g.fillStyle = gradient; g.fillRect(0, 0, 1024, 512);
  ([[60, 30, 90, 400, '#fff'], [300, 0, 30, 512, '#fff'], [470, 60, 240, 50, '#fff'], [780, 20, 120, 430, '#fff'], [140, 250, 200, 14, '#111'], [620, 300, 260, 24, '#111'], [940, 120, 40, 300, '#111']] as const)
    .forEach(([x, y, w, h, color]) => { g.fillStyle = color; g.fillRect(x, y, w, h); });
  const studioTexture = new THREE.CanvasTexture(studio);
  studioTexture.mapping = THREE.EquirectangularReflectionMapping;
  studioTexture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromEquirectangular(studioTexture).texture;
  scene.environment = environment;
  studioTexture.dispose(); pmrem.dispose();
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-4, 6, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(6, -2, -5); scene.add(rim);

  // Símbolo extrudado a partir do contorno do SVG oficial.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  BRAND_SYMBOL_POINTS.forEach(shape => shape.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, K = 4.2 / (x1 - x0);
  const shapes = BRAND_SYMBOL_POINTS.map(points => {
    const shape = new THREE.Shape();
    points.forEach(([x, y], index) => { const X = (x - cx) * K, Y = -(y - cy) * K; if (index) shape.lineTo(X, Y); else shape.moveTo(X, Y); });
    return shape;
  });
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 4, curveSegments: 1 });
  geometry.translate(0, 0, -0.25); geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, metalness: 0.9, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.25 });
  const mesh = new THREE.Mesh(geometry, material);

  // pitch > giro lateral (Y) > inclinação diagonal (Z) > símbolo
  const group = new THREE.Group(), pitch = new THREE.Group(), spin = new THREE.Group(), tilt = new THREE.Group();
  pitch.rotation.x = THREE.MathUtils.degToRad(TILT_X); tilt.rotation.z = THREE.MathUtils.degToRad(TILT_Z);
  tilt.add(mesh); spin.add(tilt); pitch.add(spin); group.add(pitch); scene.add(group);

  // Sombra de contato logo abaixo.
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 256;
  const sg = shadowCanvas.getContext('2d')!;
  const radial = sg.createRadialGradient(128, 128, 0, 128, 128, 128);
  radial.addColorStop(0, 'rgba(0,0,0,.6)'); radial.addColorStop(0.5, 'rgba(0,0,0,.22)'); radial.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = radial; sg.fillRect(0, 0, 256, 256);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false });
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
  shadow.position.z = -0.4; shadow.renderOrder = -1; scene.add(shadow);

  // Área de clique (esfera invisível).
  const hitGeometry = new THREE.SphereGeometry(2.35, 16, 16);
  const hit = new THREE.Mesh(hitGeometry, new THREE.MeshBasicMaterial({ visible: false })); pitch.add(hit);

  const layout = { s: 1, size: 1, vh: 1, x: 0, y: 0 };
  const resize = () => {
    const { width: w, height: h } = host.getBoundingClientRect(); if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * camera.position.z, vw = vh * camera.aspect;
    const size = Math.min(vw * 0.62, vh * 0.62);
    Object.assign(layout, { s: size / 4.7, size, vh, x: vw * 0.08, y: -vh * 0.06 });
  };
  const observer = new ResizeObserver(resize); observer.observe(host); resize();

  // Interação só com o mouse em cima do símbolo.
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  let hover = false, dragging = false, moved = 0, downAt = 0, lx = 0, ly = 0, vel = 0, pitchOff = 0, spinBase = 0, speed = 1, jump = -1, intro = 0;
  const over = (event: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set((event.clientX - r.left) / r.width * 2 - 1, -((event.clientY - r.top) / r.height * 2 - 1));
    ray.setFromCamera(pointer, camera); return ray.intersectObject(hit).length > 0;
  };
  const cursor = () => { canvas.style.cursor = dragging ? 'grabbing' : hover ? 'grab' : ''; };
  const listen = <K extends keyof HTMLElementEventMap>(type: K, fn: (event: HTMLElementEventMap[K]) => void) => canvas.addEventListener(type, fn, { signal });
  listen('pointermove', event => {
    if (dragging) {
      const dx = event.clientX - lx, dy = event.clientY - ly; lx = event.clientX; ly = event.clientY;
      moved += Math.abs(dx) + Math.abs(dy); spinBase += dx * 0.009; vel = dx * 0.009 / 0.016; pitchOff = clamp(pitchOff + dy * 0.005, -0.6, 0.6);
    } else hover = over(event);
    cursor(); wake();
  });
  listen('pointerdown', event => {
    if (!over(event)) return;
    dragging = true; hover = true; moved = 0; lx = event.clientX; ly = event.clientY; downAt = performance.now(); vel = 0;
    canvas.setPointerCapture(event.pointerId); cursor(); wake();
  });
  const release = (event: PointerEvent) => { if (!dragging) return; dragging = false; if (moved < 6 && performance.now() - downAt < 350) jump = 0; hover = over(event); cursor(); };
  listen('pointerup', release); listen('pointercancel', release);
  listen('pointerleave', () => { if (!dragging) { hover = false; cursor(); } });

  const timer = new THREE.Timer();
  let frame = 0, visible = true;
  // Com movimento reduzido, só redesenha enquanto há interação ou inércia.
  const settled = () => reduce && !dragging && jump < 0 && Math.abs(vel) < 0.01 && Math.abs(pitchOff) < 0.002;
  function loop(time: number) {
    frame = 0;
    timer.update(time);
    const dt = Math.min(timer.getDelta(), 0.05);
    intro = reduce ? 1 : Math.min(1, intro + dt * 0.75);
    const e = 1 - Math.pow(1 - intro, 3);
    const target = dragging ? 0 : hover ? 0.35 : 1; speed += (target - speed) * (1 - Math.exp(-dt * 5));
    if (!reduce) spinBase += dt * SPIN * (1 + (1 - e) * 3) * speed;
    if (!dragging) { spinBase += vel * dt; vel *= Math.exp(-dt * 3); pitchOff *= Math.exp(-dt * 4); }

    let hop = 0, kick = 0;
    if (jump >= 0) { jump += dt / 0.8; const t = Math.min(jump, 1); hop = Math.sin(Math.PI * t); kick = (1 - Math.pow(1 - t, 3)) * Math.PI * 2; if (jump >= 1) jump = -1; }

    spin.rotation.y = spinBase + kick;
    pitch.rotation.x = THREE.MathUtils.degToRad(TILT_X) + pitchOff;
    group.scale.setScalar(layout.s * (0.7 + 0.3 * e));
    group.position.set(layout.x, layout.y + hop * layout.size * 0.3 + (reduce ? 0 : Math.sin(timer.getElapsed() * 0.9) * 0.06), 0);

    const lift = (group.position.y - layout.y) / layout.size, k = 0.3 + 0.7 * Math.abs(Math.cos(spin.rotation.y)), fade = Math.max(0.35, 1 - lift * 1.6);
    shadow.position.set(layout.x, layout.y - layout.size * 0.6, -0.4);
    shadow.scale.set(layout.size * 0.85 * k * Math.max(0.45, 1 - lift * 1.6) * (0.7 + 0.3 * e), layout.size * 0.13, 1);
    shadowMaterial.opacity = 0.85 * e * fade;
    renderer.render(scene, camera);
    if (visible && !settled()) frame = requestAnimationFrame(loop);
  }
  function wake() { if (!frame && visible) frame = requestAnimationFrame(loop); }
  const pause = () => { visible = document.visibilityState === 'visible'; if (visible) wake(); else { cancelAnimationFrame(frame); frame = 0; } };
  document.addEventListener('visibilitychange', pause, { signal });
  wake();

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame); observer.disconnect();
    [geometry, shadowGeometry, hitGeometry].forEach(item => item.dispose());
    [material, shadowMaterial, hit.material as THREE.Material].forEach(item => item.dispose());
    shadowTexture.dispose(); environment.dispose(); timer.dispose(); renderer.dispose(); canvas.remove();
  }, { once: true });
}
