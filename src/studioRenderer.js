import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

function paint(draw) {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 512;
  draw(sheet.getContext("2d"));
  const texture = new T.CanvasTexture(sheet);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
function oak(c) {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = "#c1a481";
  c.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    for (let i = -1; i < 2; i++) {
      const x = i * 288 + (row % 3) * 93,
        y = row * 32;
      c.fillStyle = ["#e9ccb0", "#e5c4a3", "#eed2b3", "#e6c9ac", "#f0d4b6"][
        Math.floor(next() * 5)
      ];
      c.fillRect(x, y, 287, 31);
      for (let line = 0; line < 100; line++) {
        c.fillStyle = next() < 0.5 ? "#ffffff24" : "#744a2612";
        c.fillRect(
          x + next() * 165,
          y + next() * 30,
          next() * 121,
          next() * 1.4
        );
      }
    }
  }
}
function poster(c) {
  c.fillStyle = "#fff9ed";
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = "#ffb230";
  c.beginPath();
  c.arc(324, 157, 91, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#588574";
  c.beginPath();
  c.moveTo(48, 309);
  c.quadraticCurveTo(150, 120, 464, 376);
  c.lineTo(464, 464);
  c.lineTo(48, 464);
  c.fill();
  c.fillStyle = "#27445b";
  c.beginPath();
  c.moveTo(48, 419);
  c.quadraticCurveTo(182, 419, 464, 255);
  c.lineTo(464, 464);
  c.lineTo(48, 464);
  c.fill();
}
function release(node) {
  const materials = new Set();
  const textures = new Set();
  node.traverse((child) => {
    child.geometry?.dispose();
    if (child.material)
      [child.material].flat().forEach((m) => materials.add(m));
  });
  for (const mat of materials) {
    for (const v of Object.values(mat)) if (v?.isTexture) textures.add(v);
    mat.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    texture.image?.close?.();
  }
}

// One short-lived frame loop for all changes. Switching to reduced motion
// finishes even a delayed entrance immediately, without waiting for a frame.
function motion(draw) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const running = new Map();
  let frame;
  function tick(now) {
    frame = undefined;
    for (const [key, action] of running) {
      action.start ??= now + action.delay;
      const t = reduced.matches
        ? 1
        : T.MathUtils.clamp((now - action.start) / 340, 0, 1);
      action.apply(t * t * (3 - 2 * t));
      if (t === 1) running.delete(key);
    }
    draw();
    if (running.size) frame = requestAnimationFrame(tick);
  }
  function stop(key) {
    running.delete(key);
    if (!running.size && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  }
  function play(key, apply, delay = 0) {
    if (reduced.matches) {
      stop(key);
      apply(1);
      return;
    }
    apply(0);
    running.set(key, { apply, delay });
    frame ??= requestAnimationFrame(tick);
  }
  function finish() {
    if (reduced.matches && running.size) {
      cancelAnimationFrame(frame);
      tick(0);
    }
  }
  reduced.addEventListener("change", finish);
  return {
    play,
    stop,
    dispose() {
      reduced.removeEventListener("change", finish);
      if (frame !== undefined) cancelAnimationFrame(frame);
      running.clear();
    },
  };
}

export function createStudio(canvas, room, sample, onFailure) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const w = room.w / 100,
    d = room.d / 100,
    h = room.h / 100;
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 110);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.48;
  controls.minAzimuthAngle = -1.5;
  controls.maxAzimuthAngle = 1.52;
  controls.minZoom = 0.7;
  controls.maxZoom = 3.5;
  controls.zoomSpeed = 0.65;
  const radius = Math.max(w, d, h);
  const sun = new T.DirectionalLight(0xfff6e8, 1.96);
  sun.position.set(-1.5 * radius, 2.6 * radius, 1.9 * radius);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: 0.1,
    far: radius * 6,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 3;
  const fill = new T.DirectionalLight(0xfffffa, 0.78);
  fill.position.set(3, 2, 4);
  scene.add(new T.HemisphereLight(0xfffdfb, 0xffefdf, 1.82), sun, fill);
  const shell = new T.Group();
  scene.add(shell);
  function block(x, y, z, width, height, depth, color, map) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(width, height, depth),
      new T.MeshStandardMaterial({ color, map: map || null, roughness: 0.89 })
    );
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    shell.add(mesh);
    return mesh;
  }
  const floor = block(
    0,
    -0.052,
    0,
    w + 0.04,
    0.1,
    d + 0.04,
    0xffffff,
    paint(oak)
  );
  floor.material.map.wrapT = T.RepeatWrapping;
  floor.material.map.repeat.y = d / 2.8;
  const wall = block(0, h / 2, -d / 2 - 0.035, w + 0.1, h, 0.07, 0xede5d6);
  block(0, 0.044, -d / 2, w, 0.088, 0.026, 0xfffcf6);
  const side = new T.Group();
  scene.add(side);
  const panel = (...args) => side.add(block(...args));
  panel(-w / 2 - 0.035, h / 2, 0, 0.07, h, d, 0xe6ebe4);
  panel(-w / 2, 0.044, 0, 0.03, 0.088, d, 0xfffcf6);
  if (sample) {
    // Only the sample room has decorative architecture.
    const x = -w / 2 + 0.012;
    panel(x, 1.56, 0.12, 0.038, 1.4, 1.35, 0xfffdf7);
    const glass = block(x + 0.021, 1.56, 0.12, 0.016, 1.28, 1.23, 0xe0f1fc);
    glass.material.emissive.set(0xa6cfe7);
    side.add(glass);
    const light = new T.Mesh(
      new T.PlaneGeometry(1.08, 1.38),
      new T.MeshBasicMaterial({
        map: paint((c) => {
          c.filter = "blur(10px)";
          c.fillStyle = "#fffaf0";
          for (const x of [32, 270])
            for (const y of [32, 270]) c.fillRect(x, y, 211, 211);
        }),
        transparent: true,
        opacity: 0.39,
        depthWrite: false,
      })
    );
    light.rotation.x = -Math.PI / 2;
    light.rotation.z = 0.22;
    light.position.set(-0.88, 0.005, 0.28);
    side.add(light);
    panel(x + 0.052, 1.56, 0.12, 0.056, 1.34, 0.046, 0xffffff);
    panel(x + 0.05, 1.56, 0.12, 0.056, 0.05, 1.29, 0xffffff);
    panel(x + 0.044, 0.86, 0.12, 0.15, 0.05, 1.47, 0xfffef6);
    block(
      0.27,
      1.59,
      -d / 2 + 0.032,
      0.72,
      0.87,
      0.053,
      0x825636
    ).castShadow = true;
    block(
      0.27,
      1.59,
      -d / 2 + 0.061,
      0.674,
      0.823,
      0.01,
      0xffffff,
      paint(poster)
    );
    // A woven rug anchors the sample vignette.
    const rug = block(
      0.14,
      0.001,
      0.24,
      2.02,
      0.006,
      1.31,
      0xffffff,
      paint((c) => {
        c.fillStyle = "#f8f1e4";
        c.fillRect(0, 0, 512, 512);
        c.strokeStyle = "#cab89d";
        c.lineWidth = 3;
        c.strokeRect(13, 19, 486, 474);
        c.strokeRect(19, 28, 474, 456);
        c.fillStyle = "#81653e20";
        for (let i = 0; i < 512; i += 4) c.fillRect(0, i, 512, 1);
      })
    );
    rug.receiveShadow = true;
  }
  // Broad ambient contact under the plinth and each piece.
  function shade(parent, x, z, width, depth, opacity, base) {
    const tex = paint((c) => {
      const g = c.createRadialGradient(256, 256, 30, 256, 256, 256);
      g.addColorStop(0, "#281907ff");
      g.addColorStop(0.55, "#28190788");
      g.addColorStop(1, "#28190700");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
    });
    const o = new T.Mesh(
      new T.PlaneGeometry(width, depth),
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, base, z);
    parent.add(o);
    return o;
  }
  shade(scene, 0, 0, w * 1.65, d * 1.65, 0.25, -0.12);
  // A static scene only needs new shadows when pieces change.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const draw = () => {
    side.visible = camera.position.x > -0.04;
    wall.visible = camera.position.z > 0;
    renderer.render(scene, camera);
  };
  const animation = motion(draw);
  let disposed = false;
  controls.target.set(0, h * 0.47, 0);
  const home = new T.Vector3(0.68, 0.93, 1.6)
    .normalize()
    .multiplyScalar(radius * 3);
  camera.position.copy(home).add(controls.target);
  controls.update();
  camera.updateMatrixWorld();

  // Frame the room once in its home orientation. Resizing the viewport
  // should preserve the user's orbit and zoom, even mid-transition.
  const box = new T.Box3();
  for (const x of [-w / 2, w / 2])
    for (const y of [-0.14, h])
      for (const z of [-d / 2, d / 2])
        box.expandByPoint(
          new T.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
        );
  const size = box.getSize(new T.Vector3());
  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (disposed || !clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    const ratio = clientWidth / clientHeight;
    const height = Math.max(size.y * 1.06, (size.x * 1.13) / ratio);
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.left = (-ratio * height) / 2;
    camera.right = (ratio * height) / 2;
    camera.updateProjectionMatrix();
    draw();
  }
  function reset() {
    if (disposed) return;
    const offset = camera.position.clone().sub(controls.target);
    const zoom = camera.zoom;
    if (offset.distanceToSquared(home) < 1e-10 && zoom === 1) return;
    const from = new T.Spherical().setFromVector3(offset);
    const to = new T.Spherical().setFromVector3(home);
    animation.play(camera, (t) => {
      camera.position
        .setFromSphericalCoords(
          to.radius,
          T.MathUtils.lerp(from.phi, to.phi, t),
          T.MathUtils.lerp(from.theta, to.theta, t)
        )
        .add(controls.target);
      camera.zoom = zoom ** (1 - t);
      camera.lookAt(controls.target);
      camera.updateProjectionMatrix();
    });
    draw();
  }
  const interrupt = () => animation.stop(camera);
  controls.addEventListener("start", interrupt);
  controls.addEventListener("change", draw);
  canvas.addEventListener("webglcontextlost", onFailure);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let generation = 0;
  const loader = new GLTFLoader();
  // The pool holds only the visible arrangement and the next request.
  // Each article owns its meshes and ground shadow, including while moving.
  const pool = new Map();
  function acquire({ piece: { product, model } }) {
    const id = product.id;
    if (pool.has(id)) return pool.get(id).loaded;
    const group = new T.Group();
    const item = { group };
    pool.set(id, item);
    item.loaded = loader
      .loadAsync("/ar/models/" + model + ".glb")
      .then(({ scene: object }) => {
        if (pool.get(id) !== item) return release(object);
        const bounds = new T.Box3().setFromObject(object);
        const mid = bounds.getCenter(new T.Vector3());
        const ext = bounds.getSize(new T.Vector3());
        const { w, d, h } = product.size;
        const wrap = new T.Group();
        wrap.add(object);
        object.position.sub(new T.Vector3(mid.x, bounds.min.y, mid.z));
        wrap.scale.set(w / (ext.x * 100), h / (ext.y * 100), d / (ext.z * 100));
        object.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        group.add(wrap);
        item.wrap = wrap;
        item.shadow = shade(group, 0, 0, w * 0.016, d * 0.016, 0.38, 0.007);
        return item;
      });
    return item.loaded;
  }
  function prune(wanted, keepVisible = false) {
    for (const [id, { group }] of pool) {
      if (wanted.has(id) || (keepVisible && group.parent)) continue;
      pool.delete(id);
      animation.stop(group);
      group.removeFromParent();
      release(group);
    }
  }
  function place(item, { x, z, turn }, delay) {
    const { group, wrap, shadow, target } = item;
    if (target && target.x === x && target.z === z && target.turn === turn)
      return;
    item.target = { x, z, turn };
    const end = new T.Vector3(x / 100 - w / 2, 0, z / 100 - d / 2);
    const angle = (turn * Math.PI) / 2;
    const fresh = !group.parent;
    const start = fresh ? end : group.position.clone();
    const yaw = fresh ? angle : group.rotation.y;
    const arc = Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw));
    // A new piece settles from just above the floor. A retained piece
    // continues from its actual pose, even if a previous move was interrupted.
    const lift = fresh ? 0.09 : wrap.position.y - 0.006;
    if (fresh) scene.add(group);
    animation.play(
      group,
      (t) => {
        group.position.lerpVectors(start, end, t);
        group.rotation.y = yaw + arc * t;
        const above = lift * (1 - t);
        wrap.position.y = 0.006 + above;
        group.scale.setScalar(1 - above * 0.4);
        shadow.material.opacity = 0.38 - above * 2;
        renderer.shadowMap.needsUpdate = true;
      },
      fresh ? delay : 0
    );
  }
  function update(placements, ready) {
    if (disposed) return;
    const current = ++generation;
    const wanted = new Set(placements.map((p) => p.piece.product.id));
    prune(wanted, true);
    Promise.all(placements.map(acquire)).then(
      (items) => {
        if (generation !== current) return;
        // Swap only once the complete arrangement can be drawn.
        prune(wanted);
        let delay = 0;
        items.forEach((item, i) => {
          const fresh = !item.group.parent;
          place(item, placements[i], delay);
          if (fresh) delay += 45;
        });
        renderer.shadowMap.needsUpdate = true;
        draw();
        ready();
      },
      () => {
        if (generation !== current) return;
        prune(new Set(), true);
        onFailure();
      }
    );
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    generation++;
    canvas.removeEventListener("webglcontextlost", onFailure);
    observer.disconnect();
    controls.removeEventListener("start", interrupt);
    controls.removeEventListener("change", draw);
    controls.dispose();
    prune(new Set());
    animation.dispose();
    release(scene);
    sun.shadow.dispose();
    renderer.dispose();
    if (!canvas.isConnected) renderer.forceContextLoss();
  }
  return { update, reset, dispose };
}
