/* 3D-улица: вид из середины улицы, дома по бокам, главный дом в конце.
   Работает через Three.js (lib/three.min.js, обычный скрипт — не модуль). */
function init3D() {
  const canvas = document.getElementById('scene');
  const labelsBox = document.getElementById('labels');
  if (!canvas || !labelsBox || typeof THREE === 'undefined') return false;

  const mobileLite = Math.min(window.innerWidth, window.innerHeight) < 600 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobileLite, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    console.warn('WebGL init failed', e);
    return false;
  }
  renderer.setPixelRatio(Math.min(mobileLite ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  if (renderer.outputColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2b3d6e, 0.0145);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 180);

  const M = (color, rough, metal) => new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.95 : rough, metalness: metal || 0 });
  const BM = (color, opts) => new THREE.MeshBasicMaterial(Object.assign({ color }, opts || {}));
  const SRGB = (tex) => { if (renderer.outputColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace; return tex; };

  function radialTexture(inner, mid) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, mid); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return SRGB(new THREE.CanvasTexture(c));
  }
  const warmGlowTex = radialTexture('rgba(255,205,120,0.75)', 'rgba(255,170,70,0.28)');
  const goldGlowTex = radialTexture('rgba(255,228,150,0.85)', 'rgba(255,190,90,0.30)');
  const snowDotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  /* ---------- свет ---------- */
  scene.add(new THREE.AmbientLight(0x95aae8, 0.56));
  const moonLight = new THREE.DirectionalLight(0xc8d8ff, 0.55);
  moonLight.position.set(-6, 14, 8);
  scene.add(moonLight);
  const fill = new THREE.PointLight(0xffc98a, 0.4, 34);
  fill.position.set(0, 4.5, 6);
  scene.add(fill);

  /* ---------- земля, дорога, тротуары ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 160), M(0xd9e5f6, 1));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -34); scene.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 60), M(0xb7c8e6, 0.8));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.012, -18); scene.add(road);

  [-2.8, 2.8].forEach((x) => {
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 60), M(0xeef4ff, 1));
    walk.rotation.x = -Math.PI / 2; walk.position.set(x, 0.02, -18); scene.add(walk);
  });
  [-2.0, 2.0].forEach((x) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 60), M(0xa9bada, 0.9));
    curb.position.set(x, 0.03, -18); scene.add(curb);
  });

  function mound(x, z, sx, sy, sz, color) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), M(color || 0xedf4ff, 1));
    m.scale.set(sx, sy, sz); m.position.set(x, sy * 0.32, z); scene.add(m);
  }
  [[-3.5, 4.6, 1.0, 0.42, 2.2], [3.5, 2.6, 1.0, 0.4, 2.0], [-3.5, -2.4, 0.9, 0.38, 1.8], [3.5, -6.2, 1.0, 0.42, 2.0],
   [-3.5, -10.0, 0.9, 0.38, 1.9], [3.5, -13.8, 1.0, 0.42, 2.1], [-3.5, -19.0, 1.1, 0.45, 2.4], [3.5, -20.5, 1.1, 0.45, 2.3],
   [-8, -23, 3.5, 0.8, 4.0], [8, -23, 3.5, 0.8, 4.0]].forEach((a) => mound(a[0], a[1], a[2], a[3], a[4]));

  /* ---------- небо: звёзды и луна ---------- */
  const starGeo = new THREE.BufferGeometry();
  const starCount = mobileLite ? 170 : 280;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 90;
    starPos[i * 3 + 1] = 5 + Math.random() * 30;
    starPos[i * 3 + 2] = -52 - Math.random() * 22;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfff7d6, size: 0.42, map: snowDotTex, transparent: true, opacity: 0.95, fog: false, depthWrite: false, alphaTest: 0.02 }));
  scene.add(stars);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 24), BM(0xfff3c8, { fog: false }));
  moon.position.set(12, 19, -56); scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,240,190,0.55)', 'rgba(255,232,160,0.2)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  moonGlow.scale.set(15, 15, 1); moonGlow.position.copy(moon.position); scene.add(moonGlow);

  /* ---------- общие элементы ---------- */
  const clickable = [];
  const houses = [];
  const labelItems = [];

  function addTree(x, z, s) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.17 * s, 0.7 * s, 8), M(0x5a3a24, 1));
    trunk.position.y = 0.35 * s; g.add(trunk);
    const greens = [0x1f6f48, 0x258452, 0x1b5d3f];
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.0 - i * 0.2) * s, (1.1 - i * 0.1) * s, 9), M(greens[i], 1));
      cone.position.y = (1.0 + i * 0.6) * s; g.add(cone);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry((0.55 - i * 0.11) * s, (0.42 - i * 0.04) * s, 9), M(0xf3f8ff, 1));
      snowCap.position.y = (1.46 + i * 0.6 - i * 0.02) * s; g.add(snowCap);
    }
    const cols = [0xffd166, 0xef476f, 0x06d6a0, 0x4cc9f0, 0xff9f1c, 0xffffff];
    for (let i = 0; i < 7; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 8, 8), BM(cols[i % cols.length]));
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const hgt = (0.85 + (i % 3) * 0.55) * s;
      const rad = (0.9 - (i % 3) * 0.18) * s;
      bulb.position.set(Math.cos(a) * rad, hgt, Math.sin(a) * rad);
      bulb.userData.tw = Math.random() * 6;
      g.add(bulb);
      g.userData.bulbs = g.userData.bulbs || []; g.userData.bulbs.push(bulb);
    }
    scene.add(g);
  }

  function addLamp(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const metal = M(0x343a55, 0.75, 0.25);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 2.7, 8), metal); pole.position.y = 1.35; g.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 8), metal); base.position.y = 0.09; g.add(base);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.26, 0.34, 8), metal); head.position.y = 2.82; g.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), BM(0xffe2a0)); bulb.position.y = 2.66; g.add(bulb);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: goldGlowTex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.2, 2.2, 1); glow.position.y = 2.66; g.add(glow);
    const light = new THREE.PointLight(0xffc46a, 0.85, 11, 1.6); light.position.y = 2.6; g.add(light);
    const snowCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), M(0xf3f8ff, 1)); snowCap.scale.y = 0.35; snowCap.position.y = 3.0; g.add(snowCap);
    scene.add(g);
  }

  function addString(z, y0, sag) {
    const cols = [0xffd166, 0xef476f, 0x06d6a0, 0x4cc9f0, 0xff9f1c, 0xffffff, 0xc77dff];
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector3(-3.55 + 7.1 * t, y0 - Math.sin(t * Math.PI) * sag, z));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x20263c }));
    scene.add(line);
    for (let i = 1; i < 20; i++) {
      const t = i / 20;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), BM(cols[i % cols.length]));
      b.position.set(-3.55 + 7.1 * t, y0 - Math.sin(t * Math.PI) * sag - 0.09, z + 0.02);
      b.userData.tw = i * 0.6;
      scene.add(b);
      if (!window.__strBulbs) window.__strBulbs = [];
      window.__strBulbs.push(b);
    }
  }

  /* ---------- дом ---------- */
  function addHouse(o) {
    const g = new THREE.Group();
    const w = o.w || 2.7, h = o.h || 2.15, d = o.d || 2.1, roofH = o.roofH || 1.35;
    g.position.set(o.x, 0, o.z || 0);
    g.rotation.y = o.rotY || 0;
    const wallMat = M(o.color || 0x3f5a8a, 0.95);
    const roofMat = M(o.roof || 0x1f2a4a, 0.95);
    const trimMat = M(0xf2f6ff, 0.9);
    g.userData.winMats = [];
    g.userData.bulbs = [];

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2; g.add(body);
    // цоколь
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.28, d + 0.08), M(0x1a2140, 0.95));
    plinth.position.y = 0.14; g.add(plinth);

    // крыша-призма + снег
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 - 0.22, 0); shape.lineTo(0, roofH); shape.lineTo(w / 2 + 0.22, 0); shape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.3, bevelEnabled: false });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, h, -(d + 0.3) / 2); g.add(roof);
    const snowRoof = new THREE.Mesh(roofGeo, M(0xf4f8ff, 1));
    snowRoof.position.set(0, h + 0.05, -(d + 0.3) / 2 - 0.02);
    snowRoof.scale.set(1.045, 1.0, 1.04); g.add(snowRoof);

    // труба
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.34), roofMat);
    chim.position.set(w * 0.24, h + roofH * 0.6, -d * 0.12); g.add(chim);
    const chimSnow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), trimMat);
    chimSnow.position.set(w * 0.24, h + roofH * 0.6 + 0.56, -d * 0.12); g.add(chimSnow);

    // дверь
    const doorX = o.doorX == null ? w * 0.18 : o.doorX;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.98, 0.1), M(0x3a2840, 0.9));
    door.position.set(doorX, 0.5, d / 2 + 0.03); g.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), BM(0xffd98a));
    knob.position.set(doorX + 0.18, 0.54, d / 2 + 0.1); g.add(knob);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 16), M(0x1f7a4c, 0.9));
    wreath.position.set(doorX, 0.72, d / 2 + 0.09); g.add(wreath);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.5), trimMat);
    step.position.set(doorX, 0.06, d / 2 + 0.25); g.add(step);

    // окна
    const frameMat = M(0x33251e, 0.9);
    function addWindow(x, y, ww, wh) {
      const paneMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.0, roughness: 0.5 });
      g.userData.winMats.push(paneMat);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.08), paneMat);
      pane.position.set(x, y, d / 2 + 0.02); g.add(pane);
      const vb = new THREE.Mesh(new THREE.BoxGeometry(0.055, wh + 0.02, 0.11), frameMat); vb.position.set(x, y, d / 2 + 0.05); g.add(vb);
      const hb = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.02, 0.055, 0.11), frameMat); hb.position.set(x, y, d / 2 + 0.05); g.add(hb);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 0.08, 0.2), trimMat); sill.position.set(x, y - wh / 2 - 0.06, d / 2 + 0.1); g.add(sill);
      const top = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.16, 0.08, 0.14), trimMat); top.position.set(x, y + wh / 2 + 0.04, d / 2 + 0.07); g.add(top);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: warmGlowTex, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(ww * 2.9, wh * 2.9, 1); glow.position.set(x, y, d / 2 + 0.22); g.add(glow);
    }
    const wins = o.windows || [[-w * 0.24, 1.42, 0.64, 0.74], [w * 0.24, 1.42, 0.64, 0.74]];
    wins.forEach((p) => addWindow(p[0], p[1], p[2], p[3]));

    // гирлянда под крышей
    if (o.garland !== false) {
      const cols = [0xffd166, 0xef476f, 0x06d6a0, 0x4cc9f0, 0xff9f1c, 0xffffff];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const bx = -w * 0.42 + t * w * 0.84;
        const by = h + 0.18 + Math.sin(t * Math.PI) * 0.2;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), BM(cols[i % cols.length]));
        bulb.position.set(bx, by, d / 2 + 0.1);
        bulb.userData.tw = Math.random() * 6;
        g.add(bulb); g.userData.bulbs.push(bulb);
      }
    }

    // хит-зона
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, h + roofH + 0.2, d + 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, (h + roofH) / 2, 0);
    hit.userData.type = o.final ? 'final' : 'house';
    hit.userData.index = o.index;
    g.add(hit); clickable.push(hit);
    g.userData.hit = hit;

    scene.add(g);
    g.updateMatrixWorld(true);

    // HTML-табличка над домом
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'house-tag' + (o.final ? ' house-tag--final' : '');
    btn.dataset.index = o.final ? 'final' : String(o.index);
    btn.innerHTML = '<span class="tag-text">' + (o.final ? '❄ откроется в полночь' : esc(o.label)) + '</span>';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.uiOn();
      if (o.final) onFinalClick(); else openMemory(o.index);
    });
    labelsBox.appendChild(btn);
    const anchor = g.localToWorld(new THREE.Vector3(0, h + roofH + 0.72, d / 2 + 0.35));
    labelItems.push({ el: btn, anchor, final: !!o.final, index: o.index });
    if (o.final) g.userData.labelEl = btn;
    houses.push(g);
    return g;
  }

  /* ---------- расстановка домов ---------- */
  // слева (лицом к улице, +X)
  houses.push(addHouse({ x: -4.95, z: 2.4, rotY: Math.PI / 2, w: 2.9, h: 2.25, roofH: 1.4, color: 0x6a4a88, roof: 0x2a1a3e, label: 'Окно 1 · Как всё началось', index: 0 }));
  houses.push(addHouse({ x: -4.95, z: -5.6, rotY: Math.PI / 2, w: 2.8, h: 2.15, roofH: 1.35, color: 0x8a4a63, roof: 0x3a1828, label: 'Окно 3 · Вася сейчас', index: 2 }));
  houses.push(addHouse({ x: -5.05, z: -13.6, rotY: Math.PI / 2, w: 2.8, h: 2.2, roofH: 1.4, color: 0x4f7a62, roof: 0x1d3329, label: 'Окно 5 · Хлопушка', index: 4 }));
  // справа (лицом к улице, -X)
  houses.push(addHouse({ x: 4.95, z: -1.6, rotY: -Math.PI / 2, w: 2.8, h: 2.15, roofH: 1.35, color: 0x3f6a84, roof: 0x183042, label: 'Окно 2 · Маленькая Вася', index: 1 }));
  houses.push(addHouse({ x: 4.95, z: -9.6, rotY: -Math.PI / 2, w: 2.9, h: 2.25, roofH: 1.4, color: 0x4a5f95, roof: 0x1b2648, label: 'Окно 4 · Твой плейлист', index: 3 }));

  // главный дом в конце улицы
  const finalHouse = addHouse({ x: 0, z: -26.5, w: 5.4, h: 3.6, d: 3.0, roofH: 2.4, color: 0x5f3f80, roof: 0x241638, label: 'Окно Васи', final: true, doorX: -1.95, windows: [[-1.45, 2.05, 0.95, 1.15], [0, 2.15, 1.35, 1.4], [1.45, 2.05, 0.95, 1.15]] });

  // лёд на окнах главного дома, пока не наступил Новый год
  const frostMat = new THREE.MeshBasicMaterial({ color: 0xa9c9ff, transparent: true, opacity: 0.72 });
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.55), frostMat);
  frost.position.set(0, 2.1, 1.62); finalHouse.add(frost);
  const frostFrame = new THREE.Mesh(new THREE.BoxGeometry(4.45, 1.7, 0.06), M(0xe9f2ff, 0.9));
  frostFrame.position.set(0, 2.1, 1.58); finalHouse.add(frostFrame);

  // звезда на крыше главного дома
  const starTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.translate(128, 128);
    g.shadowColor = 'rgba(255,210,110,0.95)'; g.shadowBlur = 38;
    g.fillStyle = '#ffe08a';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 92 : 40, a = -Math.PI / 2 + i * Math.PI / 5;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
    return SRGB(new THREE.CanvasTexture(c));
  })();
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  star.scale.set(2.4, 2.4, 1); star.position.set(0, 3.6 + 2.4 + 0.85, 0.35); finalHouse.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: goldGlowTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  starGlow.scale.set(7, 7, 1); starGlow.position.copy(star.position); finalHouse.add(starGlow);

  const finalLight = new THREE.PointLight(0xffc46a, 0.5, 20, 1.5);
  finalLight.position.set(0, 3.0, 3.2); finalHouse.add(finalLight);

  let lockedState = null;
  window.__finalDoor = {
    setLocked(locked) {
      if (lockedState === locked) return;
      lockedState = locked;
      frost.visible = locked;
      frostFrame.visible = locked;
      finalLight.intensity = locked ? 0.45 : 2.3;
      star.material.opacity = locked ? 0.4 : 1;
      starGlow.material.opacity = locked ? 0.16 : 0.7;
      finalHouse.userData.winMats.forEach((m) => { m.emissiveIntensity = locked ? 0.32 : 1.35; });
      if (finalHouse.userData.labelEl) {
        finalHouse.userData.labelEl.classList.toggle('unlocked', !locked);
        const el = finalHouse.userData.labelEl.querySelector('.tag-text');
        if (el) {
          if (locked) el.innerHTML = '❄ откроется в полночь · <b data-countdown>' + fmtLeft(nyState().remaining) + '</b>';
          else el.textContent = '✦ Открыть окно';
        }
        for (const it of labelItems) if (it.final) it.w = 0;
      }
    }
  };

  /* ---------- декор ---------- */
  [-2.35, 2.35, -2.35, 2.35, -2.35].forEach((x, i) => addLamp(x, [4.2, -0.6, -6.4, -11.6, -16.8][i]));
  [[-7.9, 2.4, 1.2], [-8.1, -5.6, 1.05], [-7.8, -13.6, 1.15], [7.9, -1.6, 1.1], [8.1, -9.6, 1.2], [7.8, -17.6, 1.05],
   [-4.9, -22.6, 1.2], [4.9, -22.6, 1.25], [-7.2, -23.8, 1.3], [7.2, -23.8, 1.3]].forEach((a) => addTree(a[0], a[1], a[2]));
  addString(1.4, 4.55, 0.55);
  addString(-7.2, 4.55, 0.55);
  addString(-16.0, 4.7, 0.6);

  // подарки у главного дома
  const giftCols = [[0xef476f, 0xffd166], [0x06d6a0, 0xef476f], [0x4cc9f0, 0xffd166]];
  [[-3.2, -24.6, 0.55], [-2.5, -24.2, 0.42], [3.1, -24.7, 0.6]].forEach((p, i) => {
    const c = giftCols[i];
    const box = new THREE.Mesh(new THREE.BoxGeometry(p[2], p[2] * 0.8, p[2]), M(c[0], 0.8));
    box.position.set(p[0], p[2] * 0.4, p[1]); box.rotation.y = i * 0.5; scene.add(box);
    const ribbon1 = new THREE.Mesh(new THREE.BoxGeometry(p[2] * 1.02, p[2] * 0.82, p[2] * 0.14), M(c[1], 0.7));
    ribbon1.position.copy(box.position); ribbon1.rotation.y = box.rotation.y; scene.add(ribbon1);
    const ribbon2 = new THREE.Mesh(new THREE.BoxGeometry(p[2] * 0.14, p[2] * 0.82, p[2] * 1.02), M(c[1], 0.7));
    ribbon2.position.copy(box.position); ribbon2.rotation.y = box.rotation.y; scene.add(ribbon2);
  });

  /* ---------- снег ---------- */
  const snowCount = REDUCED ? 180 : (mobileLite ? 280 : 560);
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 16;
    snowPos[i * 3 + 1] = Math.random() * 14;
    snowPos[i * 3 + 2] = 2 - Math.random() * 30;
    snowVel[i] = 0.55 + Math.random() * 1.0;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: mobileLite ? 0.15 : 0.13, map: snowDotTex, transparent: true, opacity: 0.9, depthWrite: false }));
  scene.add(snow);

  /* ---------- снеговики ---------- */
  const snowmen = [];
  window.__snowmen = { collected: [], collect(index) {
    if (window.__snowmen.collected[index]) return;
    window.__snowmen.collected[index] = true;
    const sm = snowmen[index];
    if (sm) sm.userData.collecting = 0.001;
  } };

  function makeSnowman(i, x, z) {
    const g = new THREE.Group();
    const baseScale = 0.68;
    g.position.set(x, 0, z);
    g.rotation.y = x < 0 ? Math.PI / 2 - 0.55 : -Math.PI / 2 + 0.55;
    g.scale.setScalar(baseScale);
    g.userData.baseScale = baseScale;
    const white = M(0xf5f8ff, 1);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 14), white); b1.position.y = 0.5; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 14), white); b2.position.y = 1.18; g.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), white); b3.position.y = 1.72; g.add(b3);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 8), M(0xff8a3c, 0.6));
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.74, 0.29); g.add(nose);
    const eyeMat = BM(0x1a2238);
    [-0.08, 0.08].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat); e.position.set(ex, 1.8, 0.24); g.add(e); });
    // улыбка из угольков
    [-0.07, -0.025, 0.025, 0.07].forEach((mx, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat); m.position.set(mx, 1.64 - Math.abs(k - 1.5) * 0.025, 0.255); g.add(m); });
    const hatMat = M(0x28304a, 0.85);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.045, 12), hatMat); brim.position.y = 1.99; g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12), hatMat); top.position.y = 2.15; g.add(top);
    const scarfCol = [0xef476f, 0x06d6a0, 0xffd166, 0x4cc9f0, 0xff9f1c, 0xc77dff, 0x7ae582][i % 7];
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.075, 10, 18), M(scarfCol, 0.9));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.47; g.add(scarf);
    // руки-веточки
    [-1, 1].forEach((sx) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.62, 6), M(0x5a3a24, 1));
      arm.position.set(sx * 0.52, 1.25, 0); arm.rotation.z = sx * -1.05; g.add(arm);
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.24, 6), M(0x5a3a24, 1));
      finger.position.set(sx * 0.73, 1.42, 0); finger.rotation.z = sx * 0.35; g.add(finger);
    });
    // тёплое свечение, чтобы снеговика было видно издалека
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: goldGlowTex, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(2.9, 2.9, 1); halo.position.set(0, 1.2, 0); g.add(halo);

    const hit = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.1; hit.userData.type = 'snowman'; hit.userData.index = i; g.add(hit); clickable.push(hit);
    g.userData.hit = hit;
    g.userData.phase = i * 1.7 + 0.4;
    scene.add(g);
    snowmen.push(g);
    window.__snowmen.collected[i] = false;
  }

  // 7 снеговиков вдоль улицы (по одному-два у домов)
  [
    [-2.95, 3.4], [-2.95, 1.2], [2.95, -0.2], [-2.95, -4.6], [2.95, -8.6], [2.95, -10.8], [-2.95, -12.8]
  ].slice(0, totalWords).forEach((p, i) => makeSnowman(i, p[0], p[1]));

  /* ---------- камера и управление ---------- */
  const YAW_MAX = 0.85, Z_MIN = -16.4, Z_MAX = 9.0;
  let yaw = 0, yawT = 0, pz = 7.6, pzT = 7.6;
  const lookTarget = new THREE.Vector3();

  function updateCamera(now) {
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    const portrait = aspect < 0.85;
    const fov = portrait ? 63 : 55;
    if (Math.abs(camera.fov - fov) > 0.01 || Math.abs(camera.aspect - aspect) > 0.0001) {
      camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix();
    }
    const bob = REDUCED ? 0 : Math.sin((now || 0) * 0.0007) * 0.025 + Math.sin((now || 0) * 0.0014) * 0.015;
    camera.position.set(Math.sin(yaw) * 0.45, 2.45 + bob, pz);
    lookTarget.set(Math.sin(yaw) * 10, 2.7 + bob * 0.4, pz - Math.cos(yaw) * 10);
    camera.lookAt(lookTarget);
  }
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    labelItems.forEach((it) => { it.w = 0; });
    updateCamera();
  }
  window.addEventListener('resize', resize);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging = false, moved = false, dragStartX = 0, dragStartY = 0, dragStartYaw = 0, dragStartZ = 0, downX = 0, downY = 0;

  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickable, false);
    return hits.length ? hits[0].object : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const hintEl = document.getElementById('hint');
    if (hintEl) hintEl.classList.add('gone');
    dragging = true; moved = false;
    dragStartX = e.clientX; dragStartY = e.clientY;
    downX = e.clientX; downY = e.clientY;
    dragStartYaw = yawT; dragStartZ = pzT;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) {
      if (e.pointerType === 'mouse') {
        const now = performance.now();
        if (!canvas.__hoverT || now - canvas.__hoverT > 90) {
          canvas.__hoverT = now;
          canvas.style.cursor = pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
        }
      }
      return;
    }
    const dx = e.clientX - dragStartX, dy = e.clientY - dragStartY;
    if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
    const w = window.innerWidth;
    const portrait = (w / window.innerHeight) < 0.85;
    const yawSens = portrait ? 0.0042 : 0.003;
    const walkSens = portrait ? 0.03 : 0.02;
    yawT = Math.max(-YAW_MAX, Math.min(YAW_MAX, dragStartYaw - dx * yawSens));
    pzT = Math.max(Z_MIN, Math.min(Z_MAX, dragStartZ + dy * walkSens));
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    if (moved) return;
    const obj = pickAt(e.clientX, e.clientY);
    if (!obj) return;
    const t = obj.userData.type;
    if (t === 'house') openMemory(obj.userData.index);
    else if (t === 'final') onFinalClick();
    else if (t === 'snowman') collectSnowman(obj.userData.index, downX, downY);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    pzT = Math.max(Z_MIN, Math.min(Z_MAX, pzT + d * 0.012));
    const hintEl = document.getElementById('hint');
    if (hintEl) hintEl.classList.add('gone');
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const modalEl = document.getElementById('modal');
    if (modalEl && !modalEl.hidden) return;
    if (e.key === 'ArrowLeft') yawT = Math.max(-YAW_MAX, yawT - 0.28);
    else if (e.key === 'ArrowRight') yawT = Math.min(YAW_MAX, yawT + 0.28);
    else if (e.key === 'ArrowUp') pzT = Math.max(Z_MIN, pzT - 1.2);
    else if (e.key === 'ArrowDown') pzT = Math.min(Z_MAX, pzT + 1.2);
  });

  /* ---------- таблички над домами ---------- */
  const projV = new THREE.Vector3();
  function updateLabels() {
    const w = window.innerWidth, h = window.innerHeight;
    const minY = w < 700 ? 116 : 102;
    const maxY = h - (w < 700 ? 150 : 110);
    const ordered = labelItems.slice().sort((a, b) => (Number(b.final) - Number(a.final)) || (a.anchor.distanceToSquared(camera.position) - b.anchor.distanceToSquared(camera.position)));
    const placed = [];
    for (const it of ordered) {
      projV.copy(it.anchor).project(camera);
      const visible = projV.z < 1 && projV.x > -1.08 && projV.x < 1.08 && projV.y > -1.15 && projV.y < 1.08;
      if (!visible) { if (it.shown !== false) { it.el.style.display = 'none'; it.shown = false; } continue; }
      if (it.shown !== true) { it.el.style.display = ''; it.shown = true; it.w = 0; }
      if (!it.w) it.w = it.el.offsetWidth || 170;
      const lw = it.w, lh = 30;
      let x = Math.max(lw / 2 + 8, Math.min(w - lw / 2 - 8, (projV.x * 0.5 + 0.5) * w));
      let y = Math.max(minY, Math.min(maxY, (-projV.y * 0.5 + 0.5) * h));
      for (let guard = 0; guard < 10; guard++) {
        const hit = placed.find((r) => Math.abs(r.x - x) < (r.w + lw) / 2 + 6 && Math.abs(r.y - y) < (r.h + lh) / 2 + 4);
        if (!hit) break;
        y += (hit.h + lh) / 2 + 4;
      }
      if (y > maxY) y = Math.max(minY, y - (y - maxY));
      placed.push({ x, y, w: lw, h: lh });
      it.el.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
  }

  /* ---------- анимация ---------- */
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    yaw += (yawT - yaw) * Math.min(1, dt * 7);
    pz += (pzT - pz) * Math.min(1, dt * 6);

    updateCamera(now);

    // снег
    const pos = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      pos[i * 3 + 1] -= snowVel[i] * dt * (REDUCED ? 1.2 : 2.0);
      pos[i * 3] += Math.sin(now * 0.0006 + snowPhase[i]) * dt * 0.35;
      if (pos[i * 3 + 1] < -0.1) {
        pos[i * 3 + 1] = 12 + Math.random() * 5;
        pos[i * 3] = (Math.random() - 0.5) * 16;
        pos[i * 3 + 2] = pz - 6 - Math.random() * 27;
      }
      if (pos[i * 3 + 2] > pz - 5 || pos[i * 3 + 2] < pz - 36) {
        pos[i * 3 + 2] = pz - 6 - Math.random() * 27;
        pos[i * 3] = (Math.random() - 0.5) * 16;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;

    // мигание лампочек
    for (const hG of houses) {
      const bl = hG.userData.bulbs || [];
      for (let i = 0; i < bl.length; i++) {
        const k = 0.72 + 0.28 * (Math.sin(now * 0.004 + (bl[i].userData.tw || 0) + i * 0.9) * 0.5 + 0.5);
        bl[i].scale.setScalar(k);
      }
    }
    if (window.__strBulbs) {
      for (let i = 0; i < window.__strBulbs.length; i++) {
        const b = window.__strBulbs[i];
        b.scale.setScalar(0.75 + 0.3 * (Math.sin(now * 0.0035 + b.userData.tw) * 0.5 + 0.5));
      }
    }

    // главный дом
    if (lockedState === false) {
      const pulse = 1 + Math.sin(now * 0.003) * 0.08;
      star.scale.set(2.4 * pulse, 2.4 * pulse, 1);
      star.rotation = Math.sin(now * 0.0008) * 0.12;
    } else {
      star.material.rotation = Math.sin(now * 0.0008) * 0.08;
    }

    // снеговики
    for (let i = 0; i < snowmen.length; i++) {
      const sm = snowmen[i];
      if (!sm.visible) continue;
      if (sm.userData.collecting) {
        sm.userData.collecting += dt * 2.8;
        const p = sm.userData.collecting;
        sm.position.y = p * 1.4;
        const sc = sm.userData.baseScale * Math.max(0.02, 1 - p * 0.75);
        sm.scale.setScalar(sc);
        sm.rotation.y += dt * 7;
        if (p >= 1.05) sm.visible = false;
      } else {
        sm.position.y = Math.sin(now * 0.0017 + sm.userData.phase) * 0.045;
        sm.rotation.y = sm.userData.rotY0 == null ? (sm.userData.rotY0 = sm.rotation.y, sm.rotation.y) : sm.userData.rotY0 + Math.sin(now * 0.0008 + sm.userData.phase) * 0.16;
      }
    }

    // звёзды чуть мерцают
    stars.material.opacity = 0.8 + 0.2 * Math.sin(now * 0.0012);

    updateLabels();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // небольшое API для проверки (из консоли браузера)
  window.__scene3d = {
    camera, snowmen, houses,
    screenOfSnowman(i) {
      const sm = snowmen[i];
      if (!sm || !sm.visible) return { vis: false, x: 0, y: 0 };
      const v = new THREE.Vector3();
      sm.userData.hit.getWorldPosition(v);
      v.project(camera);
      return { vis: true, x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
    }
  };

  resize();
  requestAnimationFrame(frame);
  return true;
}
