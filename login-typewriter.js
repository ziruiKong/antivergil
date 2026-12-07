// Login page typewriter: an original 3D model of a classic upright typewriter (three.js).
// Each letter presses its key, swings its type bar up from the basket to the print point,
// prints the letter on the sheet and lets the carriage escape one character to the left.
// At the end of a line the return lever moves, the carriage slides back and the paper feeds up.
import * as THREE from 'three';
import { RoomEnvironment } from '/assets/vendor/three/RoomEnvironment.js';

const root = document.querySelector('.login-typewriter');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- sound: a synthesized typewriter (Web Audio, no samples) ----------
   Browsers only allow audio after a user gesture, so the machine stays silent until the
   first click, tap or key press on the page, then every key, strike, bell and return sounds. */
const sfx = (() => {
  let ctx = null, out = null, noise = null;
  const unlock = () => {
    if (ctx) { ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    out = ctx.createGain(); out.gain.value = 0.55;
    out.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach((t) => addEventListener(t, unlock, { capture: true, passive: true }));
  // Mute switch, bottom right; the choice is remembered on this device.
  let muted = false;
  try { muted = localStorage.getItem('antivergil-typewriter-muted') === '1'; } catch { /* storage blocked */ }
  const ICON_ON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8v4h3l4 3.5v-11L6.5 8z"/><path d="M13.5 7.2a4 4 0 0 1 0 5.6M15.6 5a7 7 0 0 1 0 10"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8v4h3l4 3.5v-11L6.5 8z"/><path d="m13.5 8 4 4M17.5 8l-4 4"/></svg>';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'typewriter-mute';
  const paint = () => {
    button.innerHTML = muted ? ICON_OFF : ICON_ON;
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? 'Turn typewriter sound on' : 'Mute typewriter sound');
    button.title = muted ? 'Sound off' : 'Sound on';
  };
  button.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('antivergil-typewriter-muted', muted ? '1' : '0'); } catch { /* storage blocked */ }
    if (out && ctx) out.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
    paint();
  });
  paint();
  document.body.append(button);
  const live = () => !muted && ctx && ctx.state === 'running';
  const jit = (v, amt = 0.08) => v * (1 + (Math.random() * 2 - 1) * amt);

  // Filtered noise burst with a fast attack and exponential decay.
  const burst = (t, { type = 'bandpass', freq = 2000, q = 1, gain = 0.3, dur = 0.03, attack = 0.001 }) => {
    const src = ctx.createBufferSource(); src.buffer = noise;
    src.playbackRate.value = jit(1, 0.2);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  };
  // Pitched body: a short sine (or other wave) that drops in pitch, for thumps and rings.
  const tone = (t, { freq = 120, to = freq, gain = 0.2, dur = 0.08, type = 'sine' }) => {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  };

  return {
    // Finger on the key: a light plastic-and-lever tick.
    key() {
      if (!live()) return; const t = ctx.currentTime;
      burst(t, { freq: jit(3600), q: 0.9, gain: 0.07, dur: 0.012 });
      tone(t, { freq: jit(420), to: 260, gain: 0.025, dur: 0.03, type: 'triangle' });
    },
    // Type slug hits the ribbon and platen: the sharp clack plus a little metal ring.
    strike() {
      if (!live()) return; const t = ctx.currentTime;
      burst(t, { freq: jit(2300), q: 1.3, gain: 0.55, dur: 0.035 });
      burst(t, { type: 'highpass', freq: 5200, q: 0.7, gain: 0.12, dur: 0.018 });
      tone(t, { freq: jit(160), to: 85, gain: 0.32, dur: 0.07 });
      tone(t, { freq: jit(1870, 0.03), gain: 0.025, dur: 0.09, type: 'triangle' });
      tone(t, { freq: jit(3140, 0.03), gain: 0.014, dur: 0.06 });
    },
    // Space bar: no strike, just the wide bar and the escapement.
    space() {
      if (!live()) return; const t = ctx.currentTime;
      burst(t, { type: 'lowpass', freq: 1100, q: 0.7, gain: 0.22, dur: 0.05 });
      tone(t, { freq: jit(110), to: 70, gain: 0.18, dur: 0.06 });
    },
    // Carriage escapement stepping one character.
    tick() {
      if (!live()) return; const t = ctx.currentTime;
      burst(t, { freq: jit(4300), q: 2, gain: 0.05, dur: 0.01 });
    },
    // End-of-line bell.
    bell() {
      if (!live()) return; const t = ctx.currentTime;
      [[2093, 0.16, 1.5], [4186, 0.05, 0.9], [5410, 0.035, 0.6], [6830, 0.015, 0.35]].forEach(([f, g, d]) => tone(t, { freq: f, gain: g, dur: d }));
      burst(t, { freq: 6000, q: 3, gain: 0.04, dur: 0.02 });
    },
    // Return lever ratchets the paper up, the carriage zips back, and lands with a clunk.
    carriage(slideMs = 640) {
      if (!live()) return; const t = ctx.currentTime;
      for (let i = 0; i < 2; i += 1) burst(t + i * 0.07, { freq: jit(2600), q: 2.2, gain: 0.16, dur: 0.02 });
      const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(700, t + 0.12); f.frequency.linearRampToValueAtTime(1500, t + slideMs / 1000);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.1);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.2);
      g.gain.setValueAtTime(0.09, t + slideMs / 1000 - 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + slideMs / 1000);
      s.connect(f).connect(g).connect(out);
      s.start(t + 0.1); s.stop(t + slideMs / 1000 + 0.05);
      for (let i = 0; i < 9; i += 1) burst(t + 0.14 + i * (slideMs / 1000 - 0.18) / 9, { freq: jit(3200), q: 2.5, gain: 0.025, dur: 0.008 });
      const end = t + slideMs / 1000;
      burst(end, { type: 'lowpass', freq: 900, q: 0.8, gain: 0.45, dur: 0.09 });
      tone(end, { freq: 95, to: 55, gain: 0.4, dur: 0.14 });
      burst(end, { freq: 2400, q: 1.5, gain: 0.12, dur: 0.03 });
    },
    // Platen knob rolling a sheet in or out.
    feed(ms = 1200) {
      if (!live()) return; const t = ctx.currentTime;
      const n = Math.round(ms / 70);
      for (let i = 0; i < n; i += 1) burst(t + (i * ms) / n / 1000, { freq: jit(2000), q: 1.8, gain: 0.03 + 0.02 * Math.sin((Math.PI * i) / n), dur: 0.015 });
      burst(t, { type: 'bandpass', freq: 1200, q: 0.5, gain: 0.03, dur: ms / 1000, attack: 0.2 });
    },
    backspace() {
      if (!live()) return; const t = ctx.currentTime;
      burst(t, { freq: jit(3000), q: 1.5, gain: 0.1, dur: 0.02 });
    },
  };
})();

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

if (root && webglOK()) build();

function build() {
  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  root.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(24, 1, 1, 400);
  const target = new THREE.Vector3(0, 11.4, 1.5);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-5, 40, 22);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -22, right: 22, top: 26, bottom: -14, near: 10, far: 90 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xf4f3ee, 0x2a2926, 0.3));
  const rim = new THREE.DirectionalLight(0xffffff, 0.8);
  rim.position.set(18, 18, -20);
  scene.add(rim);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.12 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  /* ---------- materials ---------- */
  const M = {
    // Piano-black lacquer: near-black base under a mirror-smooth clearcoat.
    lacquer: new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.35, envMapIntensity: 0.55 }),
    // Brass for the key rims.
    brass: new THREE.MeshPhysicalMaterial({ color: 0x8c6d35, metalness: 1, roughness: 0.34, envMapIntensity: 0.75 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeceae4, metalness: 1, roughness: 0.14 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8f8c84, metalness: 0.9, roughness: 0.32 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x151514, roughness: 0.82 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0b0a, roughness: 0.9 }),
    lever: new THREE.MeshStandardMaterial({ color: 0x2a2926, metalness: 0.6, roughness: 0.45 }),
    keySide: new THREE.MeshStandardMaterial({ color: 0x0c0c0b, roughness: 0.35 }),
    ribbonRed: new THREE.MeshStandardMaterial({ color: 0x7d2a24, roughness: 0.7 }),
  };

  const machine = new THREE.Group();
  scene.add(machine);
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = machine) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cylX = (r, len, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);

  /* ---------- frame ---------- */
  // Side profile of the upright frame (u = forward z, v = up y), extruded across x.
  const profile = new THREE.Shape();
  [[-9.4, 0], [10.6, 0], [10.6, 1.2], [9.6, 1.5], [3.4, 6.3], [1.6, 7.2], [1.6, 12.7], [0.6, 13.5], [-7.6, 13.5], [-9.4, 12.2]]
    .forEach(([u, v], i) => (i ? profile.lineTo(u, v) : profile.moveTo(u, v)));
  profile.closePath();
  const sideGeo = new THREE.ExtrudeGeometry(profile, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.22, bevelSegments: 4, curveSegments: 8 });
  sideGeo.rotateY(-Math.PI / 2);
  // Hollow out the keyboard well so the levers show: the side plates are open frames below the deck.
  add(sideGeo, M.lacquer, -10.6, 0, 0);
  add(sideGeo, M.lacquer, 11.8, 0, 0);

  // Sled base: front and back bars.
  add(box(23.4, 1.1, 1.3), M.lacquer, 0, 0.55, 9.9);
  add(box(23.4, 1.6, 1.4), M.lacquer, 0, 0.8, -8.6);
  // Keyboard well floor and rear wall (dark, behind the levers).
  add(box(21.2, 0.2, 13.5), M.dark, 0, 0.6, 2.2);
  add(box(21.2, 6.6, 0.3), M.dark, 0, 4.2, -1.2);

  // Front plate with the arched basket opening.
  const plate = new THREE.Shape();
  plate.moveTo(-10.6, 7.0); plate.lineTo(10.6, 7.0); plate.lineTo(10.6, 12.7); plate.lineTo(-10.6, 12.7); plate.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 12.7, 6.3, Math.PI, 2 * Math.PI, false);
  hole.closePath();
  plate.holes.push(hole);
  const plateGeo = new THREE.ExtrudeGeometry(plate, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 3, curveSegments: 48 });
  add(plateGeo, M.lacquer, 0, 0, 0.7);
  // Top deck under the carriage.
  add(box(21.4, 0.8, 9.2), M.lacquer, 0, 13.1, -3.2);
  // Basket back wall seen through the opening.
  const basketBack = add(new THREE.CircleGeometry(6.3, 48, Math.PI, Math.PI), M.dark, 0, 12.7, -2.6);
  basketBack.castShadow = false;

  // Name plate.
  const plateTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#0d0d0c'; g.fillRect(0, 0, 512, 64);
    g.strokeStyle = '#c9b98f'; g.lineWidth = 3; g.strokeRect(4, 4, 504, 56);
    g.fillStyle = '#d6c79c'; g.font = '600 34px "DM Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('A N T I V E R G I L', 256, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  add(box(4.2, 0.52, 0.06), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.3 }), 0, 7.9, 1.68);

  // Screws on the front plate.
  [[-9.4, 8.0], [9.4, 8.0], [-9.4, 11.9], [9.4, 11.9]].forEach(([x, y]) => {
    const s = add(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 20).rotateX(Math.PI / 2), M.chrome, x, y, 1.66);
    s.castShadow = false;
  });

  /* ---------- fixed front scale and line-space rod ---------- */
  add(box(23.2, 1.0, 0.7), M.lacquer, 0, 13.55, 1.25);
  const scaleTex = (() => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 64); grd.addColorStop(0, '#efeee8'); grd.addColorStop(0.5, '#c9c6bb'); grd.addColorStop(1, '#e4e2d9');
    g.fillStyle = grd; g.fillRect(0, 0, 2048, 64);
    g.strokeStyle = '#2b2a27'; g.fillStyle = '#2b2a27'; g.font = '500 20px "DM Mono", monospace'; g.textAlign = 'center';
    for (let i = 0; i <= 90; i += 1) {
      const x = 24 + i * 22.2; const h = i % 10 === 0 ? 26 : i % 5 === 0 ? 18 : 11;
      g.lineWidth = i % 5 === 0 ? 2.4 : 1.6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      if (i % 10 === 0) g.fillText(String(i), x, 56);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  add(box(17.6, 0.5, 0.04), new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.35, metalness: 0.4 }), 0, 13.58, 1.62);
  [-10.8, 10.8].forEach((x) => add(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 20).rotateX(Math.PI / 2), M.chrome, x, 13.58, 1.64));
  add(cylX(0.15, 19.6), M.chrome, 0, 12.55, 1.95);
  [-8.2, 8.2].forEach((x) => add(box(0.8, 0.7, 0.6), M.chrome, x, 12.6, 1.85));
  // Ribbon guide at the print point.
  const ribbon = new THREE.Group();
  ribbon.position.set(0, 14.55, 0.35);
  machine.add(ribbon);
  add(box(0.9, 0.16, 0.05), M.dark, 0, 0.08, 0, ribbon);
  add(box(0.9, 0.16, 0.05), M.ribbonRed, 0, -0.08, 0, ribbon);
  add(box(1.3, 0.08, 0.3), M.chrome, 0, -0.32, -0.1, ribbon);
  // Ribbon spools on the top deck.
  [-6.8, 6.8].forEach((x) => {
    add(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 40), M.lacquer, x, 13.75, -4.2);
    add(new THREE.CylinderGeometry(0.9, 0.9, 0.56, 32), M.ribbonRed, x, 13.76, -4.2);
    add(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 16), M.chrome, x, 13.8, -4.2);
  });

  /* ---------- carriage (moves) ---------- */
  const carriage = new THREE.Group();
  machine.add(carriage);
  const PLATEN = { y: 15.0, z: -1.1, r: 1.15 };
  add(cylX(PLATEN.r, 23.2, 48), M.rubber, 0, PLATEN.y, PLATEN.z, carriage);
  add(box(24.4, 0.7, 4.2), M.lacquer, 0, 13.85, -1.9, carriage);           // carriage rail
  add(box(24.6, 0.12, 0.5), M.chrome, 0, 14.25, 0.15, carriage);          // front trim
  [-12.1, 12.1].forEach((x) => add(box(0.6, 2.6, 3.2), M.lacquer, x, 15.0, -1.4, carriage)); // end plates
  add(cylX(0.85, 0.8), M.lacquer, -12.9, PLATEN.y, PLATEN.z, carriage);   // left knob
  const knob = add(new THREE.CylinderGeometry(1.45, 1.45, 1.3, 40).rotateZ(Math.PI / 2), M.lacquer, 13.25, PLATEN.y, PLATEN.z, carriage);
  for (let i = 0; i < 24; i += 1) {                                     // knurling
    const a = (i / 24) * Math.PI * 2;
    add(box(1.2, 0.08, 0.08), M.steel, 13.25, PLATEN.y + Math.sin(a) * 1.46, PLATEN.z + Math.cos(a) * 1.46, carriage).castShadow = false;
  }
  knob.castShadow = true;
  add(cylX(0.4, 0.7), M.chrome, 12.4, PLATEN.y, PLATEN.z, carriage);
  // Paper table behind the sheet.
  // Paper bail with rubber rollers.
  const BAIL = { y: 17.0, z: -0.75 };
  add(cylX(0.09, 20.6), M.chrome, 0, BAIL.y, BAIL.z, carriage);
  [-4.6, 4.6].forEach((x) => add(cylX(0.3, 1.1), M.rubber, x, BAIL.y, BAIL.z, carriage));
  [-10.4, 10.4].forEach((x) => add(box(0.18, 2.2, 0.18), M.chrome, x, 16.0, -0.95, carriage).rotation.x = 0.35);
  // Carriage return lever (left).
  const leverPivot = new THREE.Group();
  leverPivot.position.set(-12.3, 15.3, 0.2);
  carriage.add(leverPivot);
  const leverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(-1.1, 0.5, 1.0), new THREE.Vector3(-2.0, 1.6, 1.4), new THREE.Vector3(-2.0, 2.8, 0.9), new THREE.Vector3(-1.5, 3.3, 0.4),
  ]);
  add(new THREE.TubeGeometry(leverCurve, 48, 0.16, 12), M.chrome, 0, 0, 0, leverPivot);
  add(new THREE.SphereGeometry(0.3, 20, 16), M.chrome, -1.5, 3.3, 0.4, leverPivot);

  /* ---------- paper ---------- */
  // A long roll of paper: typing feeds it up, and above the platen it bends back under its own weight.
  const PAPER_W = 14.5, PAPER_H = 32, CW = Math.round(1024 * PAPER_W / 15), CH = Math.round(CW * PAPER_H / PAPER_W); // same type size, wider sheet
  const paperCanvas = document.createElement('canvas'); paperCanvas.width = CW; paperCanvas.height = CH;
  const pg = paperCanvas.getContext('2d');
  const FONT_PX = 62;
  pg.font = `700 ${FONT_PX}px "Courier Prime", "Courier New", Courier, monospace`;
  const ADV = pg.measureText('M').width;              // monospaced advance
  const MARGIN_PX = 72, TOP_PX = 500, LINE_PX = 78, MAX_LINES = Math.floor((CH - TOP_PX - 40) / LINE_PX);
  // Warm ivory stock with darker deckle edges, so the sheet reads against the pale page.
  const fillPaper = (y, h) => {
    const grd = pg.createLinearGradient(0, 0, 0, CH); grd.addColorStop(0, '#f4e9cc'); grd.addColorStop(1, '#e9dbb6');
    pg.fillStyle = grd; pg.fillRect(0, y, CW, h);
    const edge = pg.createLinearGradient(0, 0, CW, 0);
    edge.addColorStop(0, 'rgba(120,96,52,.16)'); edge.addColorStop(0.02, 'rgba(120,96,52,0)');
    edge.addColorStop(0.98, 'rgba(120,96,52,0)'); edge.addColorStop(1, 'rgba(120,96,52,.16)');
    pg.fillStyle = edge; pg.fillRect(0, y, CW, h);
  };
  const clearPaper = () => {
    fillPaper(0, CH);
    const top = pg.createLinearGradient(0, 0, 0, 18); top.addColorStop(0, 'rgba(120,96,52,.30)'); top.addColorStop(1, 'rgba(120,96,52,0)');
    pg.fillStyle = top; pg.fillRect(0, 0, CW, 18);
  };
  clearPaper();
  const paperTex = new THREE.CanvasTexture(paperCanvas);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const PRINT = new THREE.Vector3(0, PLATEN.y + 0.55, PLATEN.z + PLATEN.r + 0.02); // print line on the sheet
  const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(PRINT.y - 0.75));
  const paperMat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.92, side: THREE.DoubleSide, clippingPlanes: [clip] });
  const paperPivot = new THREE.Group();
  paperPivot.position.copy(PRINT);
  paperPivot.rotation.x = -0.26;                     // the sheet leans back over the paper table
  carriage.add(paperPivot);
  const paperGeo = new THREE.PlaneGeometry(PAPER_W, PAPER_H, 1, 160);
  const paper = add(paperGeo, paperMat, 0, 0, 0, paperPivot);
  paper.castShadow = true; paper.receiveShadow = true;
  // Bend the sheet: straight for BEND_AT above the print line, then curling back with radius BEND_R
  // to at most BEND_MAX, and hanging straight beyond that. Done in pivot space, so it follows the feed.
  const BEND_AT = 4.6, BEND_R = 3.4, BEND_MAX = 2.7;
  const paperPos = paperGeo.attributes.position;
  const baseY = Float32Array.from({ length: paperPos.count }, (_, i) => paperPos.getY(i));
  let bentFor = NaN;
  const bendPaper = () => {
    const off = paper.position.y;
    if (off === bentFor) return;
    bentFor = off;
    const arcEnd = BEND_R * BEND_MAX;
    for (let i = 0; i < paperPos.count; i += 1) {
      const y = baseY[i] + off;                     // height along the sheet above the print line
      let py = y, pz = 0;
      if (y > BEND_AT) {
        const s = y - BEND_AT;
        const a = Math.min(s, arcEnd) / BEND_R;
        py = BEND_AT + BEND_R * Math.sin(a);
        pz = -BEND_R * (1 - Math.cos(a));
        if (s > arcEnd) { const r = s - arcEnd; py += r * Math.cos(BEND_MAX); pz -= r * Math.sin(BEND_MAX); }
      }
      paperPos.setY(i, py - off); paperPos.setZ(i, pz);
    }
    paperPos.needsUpdate = true;
    paperGeo.computeVertexNormals();
  };
  const lineLocalY = (n) => -((0.5 - (TOP_PX + n * LINE_PX) / CH) * PAPER_H);   // puts line n on the print line
  const charLocalX = (i) => ((MARGIN_PX + (i + 0.5) * ADV) / CW - 0.5) * PAPER_W;

  /* ---------- type bars ---------- */
  const SEG = new THREE.Vector3(0, 12.7, -0.6);
  const bars = [];
  const BAR_COUNT = 40;
  for (let i = 0; i < BAR_COUNT; i += 1) {
    const th = THREE.MathUtils.degToRad(196 + (148 * i) / (BAR_COUNT - 1));
    const pivot = new THREE.Vector3(SEG.x + Math.cos(th) * 2.3, SEG.y + Math.sin(th) * 2.1, SEG.z);
    const len = pivot.distanceTo(PRINT) - 0.25;
    const rest = new THREE.Vector3(Math.cos(th), Math.sin(th), 0.75).normalize();
    const strike = PRINT.clone().sub(pivot).normalize();
    const g = new THREE.Group();
    g.position.copy(pivot);
    const qRest = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rest);
    const qHit = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), strike);
    g.quaternion.copy(qRest);
    machine.add(g);
    add(box(0.09, len, 0.16).translate(0, len / 2, 0), M.steel, 0, 0, 0, g).castShadow = false;
    add(box(0.3, 0.42, 0.26), M.steel, 0, len, 0.02, g).castShadow = false;
    bars.push({ g, qRest, qHit, x: Math.cos(th) });
  }
  add(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 48).rotateX(Math.PI / 2), M.lacquer, SEG.x, SEG.y - 0.2, SEG.z - 0.3);
  add(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 24).rotateX(Math.PI / 2), M.chrome, SEG.x, SEG.y - 0.2, SEG.z - 0.1);

  /* ---------- keyboard ---------- */
  const legendTex = new Map();
  const legend = (ch) => {
    if (legendTex.has(ch)) return legendTex.get(ch);
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(46, 40, 6, 64, 64, 64); grd.addColorStop(0, '#3e3d39'); grd.addColorStop(1, '#070707');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ece7d8'; g.font = '600 62px "DM Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ch, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    legendTex.set(ch, t); return t;
  };
  const ROWS = ['234567890-', 'QWERTYUIOP', 'ASDFGHJKL;', 'ZXCVBNM,./'];
  const keyMap = new Map();
  const keyX = new Map();
  const ringGeo = new THREE.TorusGeometry(0.6, 0.055, 12, 48).rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 40).rotateY(Math.PI / 2); // cap UVs: legend upright seen from the front
  ROWS.forEach((row, r) => {
    const fromFront = 3 - r;
    const y = 3.1 + fromFront * 0.98;
    const z = 8.3 - fromFront * 1.42;
    const offset = [0.2, -0.25, 0.1, -0.45][r];
    [...row].forEach((ch, i) => {
      const x = (i - (row.length - 1) / 2) * 1.78 + offset;
      const k = new THREE.Group();
      k.position.set(x, y, z);
      k.rotation.x = 0.32;                               // key tops tilt toward the typist
      machine.add(k);
      const cap = new THREE.Group();
      k.add(cap);
      add(ringGeo, M.brass, 0, 0.06, 0, cap);
      const top = new THREE.MeshPhysicalMaterial({ map: legend(ch), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
      add(capGeo, [M.keySide, top, M.keySide], 0, 0, 0, cap);
      // Stem down to the lever, and the lever running back into the machine.
      add(box(0.1, 0.9, 0.1), M.lever, 0, -0.5, 0, cap);
      const foot = new THREE.Vector3(x, y - 1.0, z);
      const back = new THREE.Vector3(x * 0.55, 1.35, -0.9);
      const len = foot.distanceTo(back);
      const lev = add(box(0.1, 0.1, len), M.lever, 0, 0, 0);
      lev.position.copy(foot).add(back).multiplyScalar(0.5);
      lev.lookAt(back);
      keyMap.set(ch, cap);
      keyX.set(ch, x);
    });
  });
  // Space bar on two arms.
  const space = new THREE.Group();
  space.position.set(0, 2.35, 9.35);
  machine.add(space);
  add(box(13.5, 0.22, 0.5), M.lacquer, 0, 0, 0, space);
  add(box(13.5, 0.05, 0.52), M.chrome, 0, 0.12, 0, space);
  [-6.2, 6.2].forEach((x) => add(box(0.12, 0.12, 4.2), M.lever, x, -0.6, -2.0, space).rotation.x = -0.28);
  keyMap.set(' ', space);
  keyX.set(' ', 0);

  /* ---------- layout ---------- */
  const resize = () => {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the machine (about 31 wide, 26 tall with the sheet) from a slightly raised front view.
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // A tall canvas keeps the same machine scale (about 14px per unit) and leaves headroom for the curling sheet.
    const halfV = Math.max(13.3, h / 34.6);         // about 17px per unit on desktop
    const dist = Math.max(halfV / tanV, 18.5 / (tanV * camera.aspect));
    const dir = new THREE.Vector3(0, 0.42, 1).normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(root);
  resize();

  /* ---------- motion ---------- */
  const tweens = [];
  const tween = (dur, fn, done) => tweens.push({ t0: performance.now(), dur, fn, done });
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

  let carriageX = 0;
  const setCarriage = (x, dur) => {
    const from = carriage.position.x;
    carriageX = x;
    if (!dur) { carriage.position.x = x; return; }
    tween(dur, (p) => { carriage.position.x = from + (x - from) * (dur > 200 ? easeInOut(p) : easeOut(p)); });
  };
  const setPaperLine = (n, dur) => {
    const from = paper.position.y, to = lineLocalY(n);
    if (!dur) { paper.position.y = to; return; }
    tween(dur, (p) => { paper.position.y = from + (to - from) * easeOut(p); });
  };

  const press = (ch) => {
    const cap = keyMap.get(ch.toUpperCase()) || keyMap.get(' ');
    if (ch !== ' ') sfx.key();
    tween(150, (p) => { cap.position.y = -0.32 * Math.sin(Math.PI * p); });
  };

  const swing = (ch, onHit) => {
    const kx = keyX.get(ch.toUpperCase()) ?? (Math.random() * 14 - 7);
    // Pick the bar whose slot matches the key's side of the keyboard.
    const t = THREE.MathUtils.clamp(0.5 - kx / 18, 0, 1);
    const bar = bars[Math.round(t * (bars.length - 1))];
    let hit = false;
    tween(190, (p) => {
      const up = p < 0.5 ? easeOut(p / 0.5) : 1 - easeInOut((p - 0.5) / 0.5);
      bar.g.quaternion.slerpQuaternions(bar.qRest, bar.qHit, up);
      ribbon.position.y = 14.55 + 0.32 * up;
      if (!hit && p >= 0.5) { hit = true; onHit(); }
    }, () => { bar.g.quaternion.copy(bar.qRest); ribbon.position.y = 14.55; });
  };

  let lineNo = 0;
  let col = 0;
  const COLS = Math.floor((CW - MARGIN_PX * 2) / ADV);
  const printChar = (ch, c = col, ln = lineNo, red = false) => {
    const x = MARGIN_PX + c * ADV;
    const y = TOP_PX + ln * LINE_PX;
    pg.save();
    pg.translate(x + ADV / 2, y);
    pg.rotate((Math.random() - 0.5) * 0.04);
    pg.globalAlpha = 0.86 + Math.random() * 0.14;
    pg.fillStyle = red ? '#8e2a22' : '#0d0c0a';
    pg.font = `700 ${FONT_PX}px "Courier Prime", "Courier New", Courier, monospace`;
    pg.textAlign = 'center';
    pg.textBaseline = 'alphabetic';
    pg.fillText(ch, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 2);
    pg.restore();
    paperTex.needsUpdate = true;
  };

  /* ---------- what the machine types ---------- */
  const plain = (t) => ({ text: t, red: new Set() });
  const inRed = (t) => ({ text: t, red: new Set([...t].keys()) });

  // The way out of Hell (Inferno XXXIV, the closing lines, Longfellow's 1867 translation, public domain),
  // broken to fit the line.
  const DANTE = [
    ...[
      'The Guide and I into', 'that hidden road', 'Now entered, to', 'return to the bright', 'world;',
      'And without care of', 'having any rest', 'We mounted up,', 'he first and I', 'the second,',
      'Till I beheld through', 'a round aperture', 'Some of the beauteous', 'things that Heaven',
      'doth bear;',
    ].map(plain),
    inRed('Thence we came forth'), inRed('to rebehold'), inRed('the stars.'), plain(''),
    plain(' -- Dante, Inf. XXXIV'),
  ];
  const PIECES = [DANTE];
  // Typing "virgil" or "dante" skips straight to the last lines (out to the stars).
  const DANTE_EGG = DANTE.slice(DANTE.findIndex((l) => l.text.startsWith('Thence we')));

  /* ---------- operations, run one at a time ---------- */
  const typeChar = (ch, done, red = false) => {
    press(ch);
    const myCol = col; const myLine = lineNo; col += 1;
    const escape = () => { setCarriage(-charLocalX(myCol + 1), 70); sfx.tick(); };
    if (ch === ' ') { sfx.space(); setTimeout(escape, 40); setTimeout(done, 110 + Math.random() * 50); return; }
    swing(ch, () => { sfx.strike(); printChar(ch, myCol, myLine, red); escape(); });
    const quick = ch === '.' || ch === '-';           // leaders and rules are typed in quick runs
    setTimeout(done, quick ? 95 : 150 + Math.random() * 90);
  };

  const bell = () => sfx.bell() || tween(260, (p) => { ribbon.position.y = 14.55 + 0.18 * Math.sin(Math.PI * p * 3) * (1 - p); });

  const newSheet = (done) => {
    // Pull the sheet up and out over the back until its bottom edge clears the platen.
    const from = paper.position.y, to = PAPER_H / 2 + 0.8;
    sfx.feed(900);
    tween(900, (p) => { paper.position.y = from + (to - from) * easeInOut(p); }, () => {
      clearPaper(); paperTex.needsUpdate = true; lineNo = 0; col = 0;
      setCarriage(-charLocalX(0), 0);
      feedIn(() => setTimeout(done, 250));
    });
  };

  // A fresh sheet comes up from behind the platen.
  const feedIn = (done) => {
    paper.position.y = lineLocalY(0) - (TOP_PX / CH) * PAPER_H - 0.3;
    sfx.feed(1300);
    tween(1300, (p) => { paper.position.y = lineLocalY(0) - ((TOP_PX / CH) * PAPER_H + 0.3) * (1 - easeInOut(p)); }, done);
  };

  const carriageReturn = (done) => {
    tween(460, (p) => { leverPivot.rotation.z = -0.5 * Math.sin(Math.PI * p); });
    sfx.carriage(640);
    col = 0;
    lineNo += 1;
    if (lineNo >= MAX_LINES) {
      // Bottom of the sheet: scroll the typing up one line, like an endless roll of paper.
      lineNo = MAX_LINES - 1;
      pg.drawImage(paperCanvas, 0, LINE_PX, CW, CH - LINE_PX, 0, 0, CW, CH - LINE_PX);
      fillPaper(CH - LINE_PX, LINE_PX);
      paperTex.needsUpdate = true;
      setPaperLine(lineNo - 1, 0);
    }
    setPaperLine(lineNo, 320);
    setCarriage(-charLocalX(0), 640);
    setTimeout(done, 760);
  };

  const backspace = (done) => {
    if (col > 0) { col -= 1; setCarriage(-charLocalX(col), 90); sfx.backspace(); }
    setTimeout(done, 120);
  };

  const queue = [];
  let busy = false;
  const pump = () => {
    if (busy) return;
    const op = queue.shift();
    if (!op) { scheduleMenu(); return; }
    busy = true;
    const done = () => { busy = false; pump(); };
    if (op.kind === 'char') {
      if (col >= COLS) { bell(); queue.unshift(op); carriageReturn(done); return; }
      typeChar(op.ch, done, op.red);
    } else if (op.kind === 'cr') carriageReturn(done);
    else if (op.kind === 'back') backspace(done);
    else if (op.kind === 'sheet') newSheet(done);
    else if (op.kind === 'wait') setTimeout(done, op.ms);
  };

  /* ---------- automatic poem, paused while the visitor types ---------- */
  // Both run down one long roll; after the poem the sheet is pulled out and a fresh one goes in.
  let pieceIndex = 0;
  let menuIndex = 0;                     // line within the current piece
  let userTyping = false;
  let menuTimer = 0;
  const pushLine = ({ text, red }, auto) => {
    if (col > 0) queue.push({ kind: 'cr', auto });
    [...text].forEach((ch, i) => queue.push({ kind: 'char', ch, red: red.has(i), auto }));
    queue.push({ kind: 'cr', auto });
  };
  const scheduleMenu = () => {
    clearTimeout(menuTimer);
    if (userTyping) return;
    menuTimer = setTimeout(() => {
      if (userTyping || busy || queue.length) return;
      const piece = PIECES[pieceIndex];
      if (menuIndex >= piece.length) {
        menuIndex = 0;
        pieceIndex = (pieceIndex + 1) % PIECES.length;
        if (pieceIndex === 0) queue.push({ kind: 'wait', ms: 4200, auto: true }, { kind: 'sheet', auto: true });
        else queue.push({ kind: 'wait', ms: 1600, auto: true }, { kind: 'cr', auto: true }, { kind: 'cr', auto: true });
      } else {
        pushLine(piece[menuIndex], true);
        menuIndex += 1;
      }
      pump();
    }, menuIndex === 0 ? 700 : 520);
  };

  // Easter egg: type on your own keyboard and the machine types along.
  // Type "virgil" or "dante" and it answers with the inscription over the gate of Hell.
  let idleTimer = 0;
  let typed = '';
  const isField = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || isField(e.target) || isField(document.activeElement)) return;
    if (getComputedStyle(root).visibility === 'hidden') return;
    let op = null;
    if (e.key === 'Enter') op = { kind: 'cr' };
    else if (e.key === 'Backspace') op = { kind: 'back' };
    else if (e.key.length === 1 && /[\x20-\x7e]/.test(e.key)) op = { kind: 'char', ch: e.key };
    if (!op) return;
    if (e.key === ' ' || e.key === 'Backspace') e.preventDefault();
    if (!userTyping) {
      userTyping = true;
      clearTimeout(menuTimer);
      for (let i = queue.length - 1; i >= 0; i -= 1) if (queue[i].auto) queue.splice(i, 1);
      if (col > 0) queue.push({ kind: 'cr' });
    }
    if (queue.length < 60) queue.push(op);
    typed = (op.kind === 'char' ? typed + op.ch : '').slice(-12).toLowerCase();
    if (/(virgil|dante)$/.test(typed)) {
      typed = '';
      queue.push({ kind: 'wait', ms: 500 }, { kind: 'cr' }, { kind: 'cr' });
      DANTE_EGG.forEach((line) => pushLine(line, false));
      queue.push({ kind: 'cr' });
    }
    pump();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      userTyping = false;
      if (!busy && !queue.length) scheduleMenu();
    }, 6000);
  });

  setCarriage(-charLocalX(0), 0);
  setPaperLine(0, 0);

  if (reduce) {
    DANTE.slice(0, MAX_LINES).forEach(({ text, red }, n) => { [...text].forEach((ch, i) => { if (ch !== ' ') printChar(ch, i, n, red.has(i)); }); });
    lineNo = Math.min(DANTE.length, MAX_LINES) - 1;
    setPaperLine(lineNo, 0);
  } else {
    setTimeout(() => feedIn(pump), 500);
  }

  /* ---------- render loop ---------- */
  machine.rotation.y = 0;
  const render = (now) => {
    for (const tw of tweens.slice()) {
      const p = Math.min(1, (now - tw.t0) / tw.dur);
      tw.fn(p);
      if (p >= 1) { tweens.splice(tweens.indexOf(tw), 1); tw.done?.(); }
    }
    bendPaper();
    renderer.render(scene, camera);
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
  root.classList.add('is-ready');
}
