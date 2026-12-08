const threeURL = new URL('../vendor/three-0.128.0.min.js', import.meta.url);
const loaderURL = new URL('../vendor/three-svg-loader-0.128.0.js', import.meta.url);
const symbolURL = new URL('../logos/simbolo-hero-bow.svg', import.meta.url);
let library;

function loadScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url.href;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error('Cena indisponível.')); };
    document.head.append(script);
  });
}

function texture(THREE, width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  return new THREE.CanvasTexture(canvas);
}

function studioLight(THREE, renderer) {
  const reflections = texture(THREE, 1024, 512, context => {
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, '#f2f4f8');
    gradient.addColorStop(.55, '#9a9fa8');
    gradient.addColorStop(1, '#2a2b2e');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1024, 512);
    for (const [x, y, w, h, color] of [[60, 30, 90, 400, '#fff'], [300, 0, 30, 512, '#fff'], [470, 60, 240, 50, '#fff'], [780, 20, 120, 430, '#fff'], [140, 250, 200, 14, '#111'], [620, 300, 260, 24, '#111'], [940, 120, 40, 300, '#111']]) {
      context.fillStyle = color;
      context.fillRect(x, y, w, h);
    }
  });
  reflections.mapping = THREE.EquirectangularReflectionMapping;
  reflections.encoding = THREE.sRGBEncoding;
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(reflections);
  reflections.dispose();
  generator.dispose();
  return target;
}

function symbolGeometry(THREE, svg) {
  const paths = new THREE.SVGLoader().parse(svg).paths;
  const shapes = paths.flatMap(path => THREE.SVGLoader.createShapes(path));
  const outlines = shapes.map(shape => shape.getPoints(20));
  const bounds = new THREE.Box2().setFromPoints(outlines.flat());
  const center = bounds.getCenter(new THREE.Vector2());
  const scale = 4.2 / (bounds.max.x - bounds.min.x);
  function trace(path, points) {
    for (const [index, point] of points.entries()) {
      const x = (point.x - center.x) * scale;
      const y = (center.y - point.y) * scale;
      if (index === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    return path;
  }
  const normalized = shapes.map((shape, index) => {
    const next = trace(new THREE.Shape(), outlines[index]);
    next.holes = shape.holes.map(hole => trace(new THREE.Path(), hole.getPoints(20)));
    return next;
  });
  if (!normalized.length || !Number.isFinite(scale)) throw new Error('Símbolo indisponível.');
  return new THREE.ExtrudeGeometry(normalized, {
    depth: .5, bevelEnabled: true, bevelThickness: .045, bevelSize: .035, bevelSegments: 4, curveSegments: 1
  }).translate(0, 0, -.25);
}

function bindSymbolMotion(THREE, canvas, camera, hit, pitch, spin) {
  const ray = new THREE.Raycaster();
  const position = new THREE.Vector2();
  const restPitch = THREE.MathUtils.degToRad(10);
  // Este ângulo também é usado na imagem exibida durante o carregamento.
  let hovered = false, drag = null, velocity = 0, pitchOffset = 0, yaw = 2.3, speed = 1, jump = null;

  function hits(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return false;
    position.set((event.clientX - left) / width * 2 - 1, 1 - (event.clientY - top) / height * 2);
    ray.setFromCamera(position, camera);
    return ray.intersectObject(hit).length > 0;
  }
  function cursor() {
    canvas.classList.toggle('is-grab', hovered && !drag);
    canvas.classList.toggle('is-grabbing', Boolean(drag));
  }
  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !hits(event)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0, started: performance.now() };
    hovered = true;
    velocity = 0;
    canvas.setPointerCapture(event.pointerId);
    cursor();
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) hovered = event.pointerType !== 'touch' && hits(event);
    else if (event.pointerId === drag.id) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.distance += Math.abs(dx) + Math.abs(dy);
      yaw += dx * .009;
      velocity = dx * .009 / .016;
      pitchOffset = THREE.MathUtils.clamp(pitchOffset + dy * .005, -.6, .6);
    }
    cursor();
  });
  function finish(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const released = event.type === 'pointerup';
    if (released && drag.distance < 6 && performance.now() - drag.started < 350) jump = 0;
    drag = null;
    if (!released) velocity = 0;
    hovered = released && event.pointerType !== 'touch' && hits(event);
    cursor();
  }
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('lostpointercapture', finish);
  canvas.addEventListener('pointerleave', () => {
    hovered = false;
    cursor();
  });

  return (dt, ease) => {
    const target = drag ? 0 : hovered ? .35 : 1;
    speed += (target - speed) * (1 - Math.exp(-dt * 5));
    yaw += dt * .55 * (1 + (1 - ease) * 3) * speed;
    if (!drag) {
      yaw += velocity * dt;
      velocity *= Math.exp(-dt * 3);
      pitchOffset *= Math.exp(-dt * 4);
    }
    let hop = 0, turn = 0;
    if (jump !== null) {
      jump = Math.min(1, jump + dt / .8);
      hop = Math.sin(Math.PI * jump);
      turn = (1 - (1 - jump) ** 3) * Math.PI * 2;
      if (jump === 1) jump = null;
    }
    spin.rotation.y = yaw + turn;
    pitch.rotation.x = restPitch + pitchOffset;
    return hop;
  };
}

export async function mountLoginScene(surface, signal) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true }) ||
    canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!context) return null;
  let renderer, environment, geometry, material, hit, shadowMap, shadow, resizeObserver, intersectionObserver, frame, disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange', sync);
    shadow?.geometry.dispose();
    shadow?.material.dispose();
    shadowMap?.dispose();
    geometry?.dispose();
    material?.dispose();
    hit?.geometry.dispose();
    hit?.material.dispose();
    environment?.dispose();
    renderer?.dispose();
    context.getExtension('WEBGL_lose_context')?.loseContext();
    if (canvas.isConnected) {
      canvas.remove();
      delete surface.dataset.rendering;
    }
  }
  let visible = true, elapsed = 0, last = 0, size = 1;
  let scene, camera, floating, spin, advanceMotion;
  function render(time) {
    const dt = last ? Math.min((time - last) / 1000, .05) : 0;
    elapsed += dt;
    last = time;
    const ease = 1 - (1 - Math.min(elapsed * .75, 1)) ** 3;
    const hop = advanceMotion(dt, ease);
    const lift = Math.sin(elapsed * .9) * .06 + hop * size * .94;
    floating.scale.setScalar(size);
    floating.position.y = lift + .08;
    const proximity = Math.max(.45, 1 - hop * .48);
    shadow.scale.set(4 * size * (.3 + .7 * Math.abs(Math.cos(spin.rotation.y))) * proximity, .61 * size, 1);
    shadow.position.set(0, -2 * size, -.4);
    shadow.material.opacity = .85 * proximity;
    renderer.render(scene, camera);
  }
  function draw(time) {
    render(time);
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  try {
    library ||= loadScript(threeURL).then(() => loadScript(loaderURL)).catch(error => { library = null; throw error; });
    const [response] = await Promise.all([fetch(symbolURL, { signal }), library]);
    if (!response.ok) throw new Error('Símbolo indisponível.');
    const svg = await response.text();
    if (signal.aborted) { dispose(); return null; }
    const THREE = window.THREE;
    renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputEncoding = THREE.sRGBEncoding;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
    camera.position.z = 14;
    environment = studioLight(THREE, renderer);
    scene.environment = environment.texture;
    scene.add(new THREE.AmbientLight(0xffffff, .25));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-4, 6, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffffff, 1.2);
    rim.position.set(6, -2, -5);
    scene.add(rim);
    geometry = symbolGeometry(THREE, svg);
    material = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, metalness: .9, roughness: .2, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.25 });
    floating = new THREE.Group();
    const pitch = new THREE.Group();
    const tilt = new THREE.Group();
    spin = new THREE.Group();
    pitch.rotation.x = THREE.MathUtils.degToRad(10);
    tilt.rotation.z = THREE.MathUtils.degToRad(45);
    tilt.add(new THREE.Mesh(geometry, material));
    spin.add(tilt);
    pitch.add(spin);
    floating.add(pitch);
    scene.add(floating);
    hit = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 16), new THREE.MeshBasicMaterial({ visible: false }));
    pitch.add(hit);
    advanceMotion = bindSymbolMotion(THREE, canvas, camera, hit, pitch, spin);
    shadowMap = texture(THREE, 256, 256, context => {
      const falloff = context.createRadialGradient(128, 128, 0, 128, 128, 128);
      falloff.addColorStop(0, 'rgba(0,0,0,.6)');
      falloff.addColorStop(.5, 'rgba(0,0,0,.22)');
      falloff.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = falloff;
      context.fillRect(0, 0, 256, 256);
    });
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false }));
    shadow.renderOrder = -1;
    scene.add(shadow);
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = surface;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const viewHeight = 2 * Math.tan(Math.PI / 12) * camera.position.z;
      size = Math.min(viewHeight * (height < 200 ? .72 : .76), viewHeight * camera.aspect * .79) / 4.7;
    };
    canvas.addEventListener('webglcontextlost', dispose, { once: true });
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(surface);
    intersectionObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    intersectionObserver.observe(surface);
    document.addEventListener('visibilitychange', sync);
    surface.append(canvas);
    resize();
    render(performance.now());
    surface.dataset.rendering = 'webgl';
    sync();
    return dispose;
  } catch (_) {
    dispose();
    return null;
  }
}
