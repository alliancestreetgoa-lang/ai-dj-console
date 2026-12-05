// The 3D DJ console: one all-in-one DJ unit drawn live in the browser with three.js, laid out like the club
// all-in-one players (about 720 x 420 mm, drawn 1.3 times life size): two decks with big jog wheels, eight pads with
// four pages each, CUE, PLAY / PAUSE and tempo; a two-channel mixer; a raised centre screen with both waveforms.
// No brand names or logos. The body, the desk and the parts (knobs, pads, buttons, fader caps, jog wheels) are
// modelled in Blender (tools/blender/build_console.py -> public/models/console-v003.glb); if the model cannot load,
// the same unit is drawn from simple shapes. No stage: a studio backdrop, soft studio lights and the DJ type in
// animated 3D letters on the front of the desk. YouTube's player sits above the unit as a flat page element.
// Nothing here makes sound or decides anything: every control calls the same code as the classic console, and
// everything shown is read from the classic console and the sound engine (they keep running, hidden).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const PX = 2400; // pixels per metre on the printed top plates
const BEVEL = 0.004; // rounded edge on the unit bodies, in metres
const ROW_COLOR = ['#ff4d6d', '#8a6bff', '#ff5a3c', '#e8c26a'];
const MOVE_COLOR = '#2ff0b4';
const HY_COLOR = '#ffb020';
const CUE_COLORS = ['#28e05a', '#18d0c8', '#2a7bff', '#9b4dff', '#ff3fa4', '#ff3b30', '#ff9a1a', '#ffe11a'];
const NOTE_KEYS = ['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyU', 'KeyI', 'KeyO', 'KeyP'];
const NOTE_LABELS = ['J', 'K', 'L', ';', 'U', 'I', 'O', 'P'];

export async function create(o) {
  const { mount, slot, onSlot, engine, app, ui, PAD_ROWS, MOVES, HYBRID, HYBRID_ORDER, STYLES } = o;
  const canvas = mount.querySelector('canvas');
  const tip = mount.querySelector('.tip3d');

  // ---------- renderer, scene, camera ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020207);
  const pmrem = new THREE.PMREMGenerator(renderer);
  // a studio for reflections: a dark room with a big softbox overhead, two strip lights and a warm panel behind
  {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 7, 12), new THREE.MeshBasicMaterial({ color: 0x030304, side: THREE.BackSide })));
    const panel = (w, h, x, y, z, c, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(4.5, 1.8, 0, 3.2, 1.6, 0xffffff, 5);
    panel(0.7, 3.2, -5, 1.2, 0.4, 0xffffff, 2.4);
    panel(0.7, 3.2, 5, 1.2, 0.4, 0xffffff, 2.4);
    panel(3.5, 1.2, 0, 1.6, -5, 0xffd9b0, 1.2);
    scene.environment = pmrem.fromScene(s, 0.02).texture;
  }
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 60);
  const HOME = { yaw: 0, pitch: 0 };
  const view = { yaw: 0, pitch: 0, ty: 0, tp: 0 };
  const TARGET = new THREE.Vector3(0, 0.05, -0.1);
  const DIST = 1.08;
  const BASE_PITCH = 0.8; // radians down

  // quality: pixel ratio, bloom and shadows step down if the computer cannot keep up
  const small = Math.min(innerWidth, innerHeight) < 700;
  let dpr = Math.min(devicePixelRatio || 1, small ? 1 : 2);
  let bloomOn = !small;
  // a multisampled target, so edges stay smooth after the glow pass (the plain composer has no anti-aliasing)
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.28, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- the Blender model: bodies, booth and parts by name ----------
  let P = null;
  try {
    const gl = await new GLTFLoader().loadAsync(new URL('../models/console-v003.glb', import.meta.url).href);
    P = {};
    gl.scene.traverse((o) => { if (o.name) P[o.name] = o; });
    for (const o of Object.values(P)) if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  } catch (err) {
    console.warn('3D model did not load, drawing the simple console', err);
  }
  const part = (n) => (P && P[n] && P[n].isMesh ? P[n] : null);
  const geoCache = {};
  // a part's geometry scaled in x and z (cached), so lights and rings added to the mesh keep their own size
  const scaledGeo = (n, sx, sz) => {
    const k = `${n}|${sx.toFixed(4)}|${sz.toFixed(4)}`;
    if (!geoCache[k]) geoCache[k] = part(n).geometry.clone().scale(sx, 1, sz);
    return geoCache[k];
  };
  const bodyBevel = P ? 0 : BEVEL; // the modelled bodies' top runs exactly from hF to hB

  // ---------- materials ----------
  const mats = {
    body: new THREE.MeshPhysicalMaterial({ color: 0x17191e, metalness: 0.55, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
    side: new THREE.MeshStandardMaterial({ color: 0x0f1013, metalness: 0.6, roughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: 0.05, roughness: 0.78 }),
    cap: new THREE.MeshStandardMaterial({ color: 0xb9bec8, metalness: 1, roughness: 0.28 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: 0.16 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0.2, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }),
    slot: new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.9 }),
    fader: new THREE.MeshStandardMaterial({ color: 0x2a2c31, metalness: 0.3, roughness: 0.5 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    table: new THREE.MeshStandardMaterial({ color: 0x0b0b0e, metalness: 0.2, roughness: 0.6, envMapIntensity: 0.25 }),
    truss: new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.9, roughness: 0.35 }),
  };
  const pickables = [];
  const disposeList = [];
  const tex = (canvasEl) => {
    const t = new THREE.CanvasTexture(canvasEl);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    disposeList.push(t);
    return t;
  };
  const mkCanvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  };
  // fine finish: brushed-metal grain (lines along x), a knurled grip for knob sides, a soft shadow under each unit
  const brushC = mkCanvas(1024, 1024);
  {
    const x = brushC.getContext('2d');
    x.fillStyle = '#808080';
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 5200; i++) {
      const v = 100 + Math.random() * 60;
      x.fillStyle = `rgba(${v},${v},${v},${0.06 + Math.random() * 0.14})`;
      x.fillRect(Math.random() * 1024 - 200, Math.random() * 1024, 120 + Math.random() * 700, 1);
    }
  }
  const brushTex = (w, d) => {
    const t = new THREE.CanvasTexture(brushC);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(w / 0.3, d / 0.3);
    t.anisotropy = maxAniso;
    disposeList.push(t);
    return t;
  };
  const knurlC = mkCanvas(256, 8);
  {
    const x = knurlC.getContext('2d');
    for (let i = 0; i < 256; i++) {
      const v = i % 4 < 2 ? 200 : 60;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(i, 0, 1, 8);
    }
  }
  const knurlT = new THREE.CanvasTexture(knurlC);
  knurlT.anisotropy = maxAniso;
  disposeList.push(knurlT);
  const knurlMat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: 0.05, roughness: 0.7, bumpMap: knurlT, bumpScale: 2.5 });
  const shadowC = mkCanvas(256, 256);
  {
    const x = shadowC.getContext('2d');
    x.shadowColor = 'rgba(0,0,0,1)';
    x.shadowBlur = 34;
    x.fillStyle = 'rgba(0,0,0,.92)';
    x.fillRect(44, 44, 168, 168);
  }
  const shadowT = new THREE.CanvasTexture(shadowC);
  disposeList.push(shadowT);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false, color: 0x000000, opacity: 0.85 });
  // a soft dark patch on the table under a unit, so the gear sits on the table instead of floating
  const contactShadow = (parent, w, d) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.32, d * 1.32), shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.0008;
    m.renderOrder = -1;
    parent.add(m);
  };
  // a rounded key or pad: its printing goes on the top face only, the sides take a plain spot of the same texture
  const printedTop = (geo, u, v) => {
    const n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0.6) uv.setXY(i, u, v);
    uv.needsUpdate = true;
    return geo;
  };
  const screwGeo = new THREE.CylinderGeometry(0.0026, 0.0026, 0.0012, 20);
  const screwSlot = new THREE.BoxGeometry(0.0034, 0.0004, 0.0006);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xa8adb6, metalness: 1, roughness: 0.32 });

  // ---------- building blocks ----------
  // a unit's body: a wedge, lower at the front (towards the DJ) like the real players and mixers
  function unitBody(w, d, hF, hB, name) {
    if (part('Body_' + name)) {
      const b = P['Body_' + name].clone(true);
      b.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return b;
    }
    const r = 0.012;
    const s = new THREE.Shape();
    // shape in (depth s = -z, height y); front is +z, so s = -d/2 is the front
    const f = -d / 2;
    const b = d / 2;
    s.moveTo(f + r, 0);
    s.lineTo(b - r, 0);
    s.quadraticCurveTo(b, 0, b, r);
    s.lineTo(b, hB - r);
    s.quadraticCurveTo(b, hB, b - r, hB);
    s.lineTo(f + r, hF);
    s.quadraticCurveTo(f, hF, f, hF - r);
    s.lineTo(f, r);
    s.quadraticCurveTo(f, 0, f + r, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * BEVEL, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 4, curveSegments: 8 });
    g.rotateY(Math.PI / 2); // extrusion along +x; shape x (s) becomes -z
    g.translate(-(w - 2 * BEVEL) / 2, 0, 0);
    const m = new THREE.Mesh(g, mats.body);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  // the top surface of a unit, as a group: x to the right, z towards the DJ, y up out of the surface
  function topOf(unit, d, hF, hB) {
    const g = new THREE.Group();
    // the body's rounded bevel adds BEVEL above the drawn outline: the face plate sits on that surface, not inside it
    g.position.set(0, (hF + hB) / 2 + bodyBevel / Math.cos(Math.atan2(hB - hF, d)), 0);
    g.rotation.x = Math.atan2(hB - hF, d);
    unit.add(g);
    return g;
  }
  // a printed top plate: brushed dark metal with white labels drawn by `draw(ctx, X, Z)` (metres to pixels)
  function plate(top, w, d, draw) {
    const c = mkCanvas(w * PX, d * PX);
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, '#16181c');
    gr.addColorStop(1, '#0e0f12');
    x.fillStyle = gr;
    x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < c.height; i += 2) {
      x.fillStyle = `rgba(255,255,255,${Math.random() * 0.018})`;
      x.fillRect(0, i, c.width, 1);
    }
    const X = (m) => (m + w / 2) * PX;
    const Z = (m) => (m + d / 2) * PX;
    x.fillStyle = '#dfe3ea';
    x.strokeStyle = 'rgba(223,227,234,.6)';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    // a thin printed border inside the edge, like the real face plates
    x.save();
    x.strokeStyle = 'rgba(210,215,225,.16)';
    x.lineWidth = 2;
    x.strokeRect(0.007 * PX, 0.007 * PX, c.width - 0.014 * PX, c.height - 0.014 * PX);
    x.restore();
    draw(x, X, Z);
    const t = tex(c);
    const br = brushTex(w, d);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w - (P ? 0.01 : 0.004), d - (P ? 0.01 : 0.004)),
      new THREE.MeshPhysicalMaterial({ map: t, metalness: 0.55, roughness: 0.62, roughnessMap: br, bumpMap: br, bumpScale: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.35 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.0006;
    m.receiveShadow = true;
    top.add(m);
    // brushed aluminium trim along the four edges of the face plate
    const tw = 0.0035, th = 0.0018, ins = P ? 0.003 : 0;
    for (const [px, pz, sx, sz] of [[0, -d / 2 + tw / 2 + ins, w - 2 * ins, tw], [0, d / 2 - tw / 2 - ins, w - 2 * ins, tw], [-w / 2 + tw / 2 + ins, 0, tw, d - 2 * ins], [w / 2 - tw / 2 - ins, 0, tw, d - 2 * ins]]) {
      const e = new THREE.Mesh(new RoundedBoxGeometry(sx, th, sz, 1, 0.0008), trimMat);
      e.position.set(px, th / 2, pz);
      top.add(e);
    }
    // four screws in the corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const sc = new THREE.Mesh(screwGeo, mats.chrome);
      sc.position.set(sx * (w / 2 - 0.011), 0.0009, sz * (d / 2 - 0.011));
      const sl = new THREE.Mesh(screwSlot, mats.slot);
      sl.position.y = 0.0006;
      sl.rotation.y = Math.random() * Math.PI;
      sc.add(sl);
      top.add(sc);
    }
    return m;
  }
  const label = (x, text, px, py, size = 22, weight = 600, color = '#dfe3ea') => {
    x.font = `${weight} ${Math.round(size * (size < 16 ? 1.45 : 1))}px "Helvetica Neue", Arial, sans-serif`;
    x.fillStyle = color;
    x.fillText(text, px, py);
  };
  // a rubber pad with its name printed on it, lit from inside
  function pad(top, px, pz, w, d, color, name, key, ctl) {
    const c = mkCanvas(256, Math.round((256 * d) / w));
    const x = c.getContext('2d');
    x.fillStyle = '#0d0e11';
    x.fillRect(0, 0, c.width, c.height);
    // the light under the rubber shows round the edge, as on the club players' pads
    x.strokeStyle = color;
    x.lineWidth = 22;
    x.shadowColor = color;
    x.shadowBlur = 18;
    x.beginPath();
    x.roundRect(14, 14, c.width - 28, c.height - 28, 26);
    x.stroke();
    x.shadowBlur = 0;
    const g = x.createRadialGradient(c.width / 2, c.height / 2, 4, c.width / 2, c.height / 2, c.width * 0.6);
    g.addColorStop(0, 'rgba(255,255,255,.05)');
    g.addColorStop(1, 'rgba(0,0,0,.25)');
    x.fillStyle = g;
    x.fillRect(30, 30, c.width - 60, c.height - 60);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#e8ebf2';
    const words = String(name).split(' ');
    const lines = words.length > 1 && name.length > 6 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [name];
    let fs = 54;
    x.font = `800 ${fs}px "Helvetica Neue", Arial, sans-serif`;
    while (fs > 26 && (lines.some((ln) => x.measureText(ln).width > c.width - 70) || fs * lines.length > c.height - 80)) x.font = `800 ${(fs -= 2)}px "Helvetica Neue", Arial, sans-serif`;
    if (name) lines.forEach((ln, i) => x.fillText(ln, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * (fs + 3)));
    if (key) {
      x.font = '700 26px ui-monospace, Menlo, monospace';
      x.textAlign = 'right';
      x.fillStyle = 'rgba(255,255,255,.6)';
      x.fillText(key, c.width - 40, 52);
    }
    const t = tex(c);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x5a5a5a, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75, roughness: 0.62, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.55, sheen: 0.4, sheenRoughness: 0.6 });
    const m = part('Pad') ? new THREE.Mesh(scaledGeo('Pad', w / 0.047, d / 0.047), mat) : new THREE.Mesh(printedTop(new RoundedBoxGeometry(w, 0.011, d, 4, 0.0042), 0.5, 0.06), mat);
    const well = new THREE.Mesh(new RoundedBoxGeometry(w + 0.005, 0.0016, d + 0.005, 2, 0.0025), mats.slot);
    well.position.set(px, 0.0008, pz);
    top.add(well);
    const py = part('Pad') ? 0 : 0.0055;
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.userData.ctl = ctl;
    m.userData.baseY = py;
    top.add(m);
    if (ctl) pickables.push(m);
    return m;
  }
  function knob(top, px, pz, r, ctl, capColor) {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    if (part('Knob_Body')) {
      // the modelled knob: rubber skirt, knurled grip, brushed cap, white pointer
      g.scale.set(r / 0.011, 1, r / 0.011);
      const body = P.Knob_Body.clone();
      const cap = P.Knob_Cap.clone();
      if (capColor) {
        cap.material = P.Knob_Cap.material.clone();
        cap.material.color.set(capColor);
        cap.material.metalness = 0.6;
      }
      g.add(P.Knob_Skirt.clone(), body, cap, P.Knob_Line.clone());
      top.add(g);
      if (ctl) {
        body.userData.ctl = ctl;
        cap.userData.ctl = ctl;
        pickables.push(body, cap);
      }
      return { g, set: (v) => (g.rotation.y = (0.5 - clamp(v)) * Math.PI * 1.5) };
    }
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.24, 0.003, 48), mats.rubber);
    skirt.position.y = 0.0015;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.016, 48), [knurlMat, mats.rubber, mats.rubber]);
    body.position.y = 0.011;
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.86, 0.0025, 48), capColor ? new THREE.MeshStandardMaterial({ color: capColor, metalness: 0.6, roughness: 0.35 }) : mats.cap);
    cap.position.y = 0.0195;
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.0012, r * 0.85), mats.white);
    ind.position.set(0, 0.0212, -r * 0.42);
    g.add(skirt, body, cap, ind);
    top.add(g);
    if (ctl) {
      body.userData.ctl = ctl;
      cap.userData.ctl = ctl;
      pickables.push(body, cap);
    }
    return { g, set: (v) => (g.rotation.y = (0.5 - clamp(v)) * Math.PI * 1.5) };
  }
  // a fader: a dark slot and a cap. Vertical faders run back (1) to front (0); horizontal ones left (0) to right (1).
  function fader(top, px, pz, len, horizontal, ctl) {
    const slotM = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? len + 0.012 : 0.004, 0.0008, horizontal ? 0.004 : len + 0.012), mats.slot);
    slotM.position.set(px, 0.0006, pz);
    top.add(slotM);
    const lip = new THREE.Mesh(new RoundedBoxGeometry(horizontal ? len + 0.017 : 0.0075, 0.0006, horizontal ? 0.0075 : len + 0.017, 1, 0.0003), trimMat);
    lip.position.set(px, 0.0003, pz);
    top.add(lip);
    const real = !!part('Fader_Cap');
    const capM = real ? P.Fader_Cap.clone() : new THREE.Mesh(new RoundedBoxGeometry(horizontal ? 0.018 : 0.013, 0.012, horizontal ? 0.013 : 0.018, 3, 0.0028), mats.fader);
    capM.castShadow = true;
    if (real) {
      capM.add(P.Fader_Line.clone());
      if (horizontal) capM.rotation.y = Math.PI / 2;
    } else {
      const line = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 0.0015 : 0.011, 0.0008, horizontal ? 0.011 : 0.0015), mats.white);
      line.position.y = 0.0062;
      capM.add(line);
    }
    const capY = real ? 0 : 0.006;
    top.add(capM);
    if (ctl) {
      capM.userData.ctl = ctl;
      pickables.push(capM);
    }
    return {
      set(v) {
        v = clamp(v);
        if (horizontal) capM.position.set(px - len / 2 + v * len, capY, pz);
        else capM.position.set(px, capY, pz + len / 2 - v * len);
      },
    };
  }
  // a round or square push button with a light ring
  function button(top, px, pz, size, color, ctl, round = true) {
    const real = !!part('Button_Round');
    const geo = real ? scaledGeo(round ? 'Button_Round' : 'Button_Square', size, size) : round ? new THREE.CylinderGeometry(size / 2, size / 2, 0.007, 40) : new RoundedBoxGeometry(size, 0.007, size * 0.62, 2, 0.002);
    const mat = new THREE.MeshStandardMaterial({ color: round ? 0x1c1d21 : 0x141519, emissive: new THREE.Color(color), emissiveIntensity: 0.12, roughness: round ? 0.5 : 0.82, metalness: round ? 0.2 : 0, envMapIntensity: round ? 1 : 0.35 });
    const m = new THREE.Mesh(geo, mat);
    const by = real ? 0 : 0.0035;
    m.position.set(px, by, pz);
    m.castShadow = true;
    if (round) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(size / 2 + 0.0012, 0.0011, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = real ? 0.0058 : 0.0045;
      m.add(ring);
      m.userData.ring = ring;
    }
    m.userData.baseY = by;
    m.userData.color = new THREE.Color(color);
    if (ctl && ctl.cap) capText(m, ctl.cap, size, round ? size : size * 0.62, round);
    top.add(m);
    if (ctl) {
      m.userData.ctl = ctl;
      pickables.push(m);
    }
    return m;
  }
  // a name printed on top of a button, like the white print on real players' buttons
  function capText(m, text, w, d, round) {
    m.geometry.computeBoundingBox();
    const topY = m.geometry.boundingBox.max.y;
    const cw = 256, ch = Math.round((256 * d) / w);
    const c = mkCanvas(cw, ch);
    const x = c.getContext('2d');
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#ffffff';
    x.shadowColor = 'rgba(0,0,0,.8)';
    x.shadowBlur = 6;
    const lines = String(text).split('\n');
    let fs = round ? 92 : 86;
    const fits = () => lines.every((ln) => x.measureText(ln).width < cw * (round ? 0.72 : 0.88)) && fs * lines.length * 1.05 < ch * (round ? 0.72 : 0.86);
    for (x.font = `800 ${fs}px "Helvetica Neue", Arial, sans-serif`; !fits() && fs > 20; fs -= 4) x.font = `800 ${fs}px "Helvetica Neue", Arial, sans-serif`;
    x.lineJoin = 'round';
    x.strokeStyle = 'rgba(0,0,0,.85)';
    x.lineWidth = Math.max(4, fs * 0.16);
    lines.forEach((ln, i) => {
      const y = ch / 2 + (i - (lines.length - 1) / 2) * fs * 1.05;
      x.strokeText(ln, cw / 2, y);
      x.fillText(ln, cw / 2, y);
    });
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, d * 0.94), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, toneMapped: false }));
    dec.rotation.x = -Math.PI / 2;
    dec.position.y = topY + 0.0004;
    dec.renderOrder = 2;
    m.add(dec);
  }
  // a column of LED segments (level meter), drawn as one instanced mesh
  function meter(top, px, pz0, pz1, n, w = 0.005) {
    const geo = new THREE.BoxGeometry(w, 0.0012, ((pz1 - pz0) / n) * 0.7);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const im = new THREE.InstancedMesh(geo, mat, n);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      mtx.makeTranslation(px, 0.0008, pz1 - ((i + 0.5) / n) * (pz1 - pz0));
      im.setMatrixAt(i, mtx);
      im.setColorAt(i, new THREE.Color(0x000000));
    }
    top.add(im);
    const col = new THREE.Color();
    return {
      set(v) {
        for (let i = 0; i < n; i++) {
          const on = i / n < v;
          const hue = i >= n - 2 ? 0xff2a2a : i >= n - 5 ? 0xffb020 : 0x2bff7a;
          col.setHex(hue).multiplyScalar(on ? 2.2 : 0.05);
          im.setColorAt(i, col);
        }
        im.instanceColor.needsUpdate = true;
      },
    };
  }
  // a screen: a glossy black bezel and a lit picture that is drawn into a canvas
  function screen(top, px, pz, w, h, cw, ch, tilt = 0) {
    const bez = new THREE.Mesh(new RoundedBoxGeometry(w + 0.012, 0.004, h + 0.012, 2, 0.002), mats.black);
    const g = new THREE.Group();
    g.position.set(px, 0.002, pz);
    g.rotation.x = tilt;
    g.add(bez);
    const c = mkCanvas(cw, ch);
    const t = tex(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: 0xdddddd }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.0022;
    g.add(m);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.008, h + 0.008), new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.12, depthWrite: false }));
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 0.0026;
    g.add(glass);
    top.add(g);
    return { c, x: c.getContext('2d'), t };
  }

  // ---------- the booth ----------
  const booth = new THREE.Group();
  scene.add(booth);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
  if (P && P.Booth) {
    const b = P.Booth.clone(true);
    b.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.name === 'Booth_LED') o.material = stripMat;
    });
    booth.add(b);
  }
  const table = new THREE.Mesh(new RoundedBoxGeometry(2.24, 0.05, 0.74, 3, 0.012), mats.table);
  table.position.set(0, -0.025, 0.02);
  table.receiveShadow = true;
  if (!P || !P.Booth) booth.add(table);
  const edge = new THREE.Mesh(new RoundedBoxGeometry(2.25, 0.012, 0.012, 2, 0.004), trimMat);
  edge.position.set(0, -0.006, 0.392);
  if (!P || !P.Booth) booth.add(edge);
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.92, 0.66), new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: 0.4, roughness: 0.6 }));
  front.position.set(0, -0.5, 0.02);
  if (!P || !P.Booth) booth.add(front);
  // LED strips along both long edges of the booth (theme colour)
  for (const z of P && P.Booth ? [] : [0.39, -0.35]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.008, 0.008), stripMat);
    s.position.set(0, -0.056, z);
    booth.add(s);
  }

  // --- the all-in-one unit: two decks, a two-channel mixer and a screen in the middle, laid out like the club
  // all-in-one players (about 720 x 420 mm; drawn 1.3 times life size so it fills the booth). Sizes mirror
  // tools/blender/build_console.py (UNITS["AIO"], AIO). ---
  // what the listener has set on the unit's own mixer (sent to engine.userSet); 0.5 is a knob's middle
  const VAL_DEF = { 'A-trim': 0.5, 'A-hi': 0.5, 'A-mid': 0.5, 'A-low': 0.5, 'A-filter': 0.5, 'A-echo': 0, 'A-rev': 0, 'A-fader': 1, 'A-on': 1, 'B-trim': 0.5, 'B-hi': 0.5, 'B-mid': 0.5, 'B-low': 0.5, 'B-filter': 0.5, 'B-echo': 0, 'B-rev': 0, 'B-fader': 1, 'B-on': 1, xf: 0.5, tempo: 0.5, color: 0.5, pads: 0.5, live: 0.5 };
  const vals = { ...VAL_DEF };
  let valsSent = false;
  const setVal = (key, v) => {
    vals[key] = clamp(v);
    if (engine.ctx) engine.userSet(key, vals[key]);
  };
  const V = (key, label, dir = 'v') => ({ kind: 'val', key, label, dir });
  let colourType = 'filter';
  let bfx = 1; // the beat FX the arrows choose (an index into the DJ moves)
  const famV = () => window.__dj && window.__dj.fam;
  const AW = 0.72, AD = 0.42, AHF = 0.05, AHB = 0.072, AIO_SCALE = 1.3;
  const AIO = { hood_d: 0.072, hood_up: 0.016, hood_w: 0.236, deck_x: 0.24, scr_w: 0.238, scr_front: 0.165, scr_lift: 0.012, scr_back_up: 0.058 };
  const topH = (z) => AHF + ((AHB - AHF) * (AD / 2 - z)) / AD; // height of the main top at three z (front +AD/2)
  const unit = new THREE.Group();
  unit.scale.setScalar(AIO_SCALE);
  booth.add(unit);
  unit.add(unitBody(AW, AD, AHF, AHB, 'AIO'));
  contactShadow(unit, AW, AD);
  // the raised strips behind each deck and the screen housing (modelled in Blender; simple shapes if it did not load)
  const scrZf = AIO.scr_front - AD / 2, scrZb = -AD / 2;
  const scrHf = topH(scrZf) + AIO.scr_lift, scrHb = AHB + AIO.scr_back_up;
  const scrLen = Math.hypot(scrZf - scrZb, scrHb - scrHf);
  const scrTilt = Math.atan2(scrHb - scrHf, scrZf - scrZb);
  if (!part('Body_AIO')) {
    for (const sx of [-1, 1]) {
      const h = new THREE.Mesh(new RoundedBoxGeometry(AIO.hood_w, AHB + AIO.hood_up - 0.007, AIO.hood_d, 2, 0.003), mats.body);
      h.position.set(sx * AIO.deck_x, (AHB + AIO.hood_up + 0.007) / 2, -AD / 2 + AIO.hood_d / 2);
      unit.add(h);
    }
    const sh = new THREE.Mesh(new RoundedBoxGeometry(AIO.scr_w, 0.03, scrLen, 2, 0.003), mats.body);
    sh.position.set(0, (scrHf + scrHb) / 2 - 0.015, (scrZf + scrZb) / 2);
    sh.rotation.x = scrTilt;
    unit.add(sh);
  }
  const top = topOf(unit, AD, AHF, AHB);
  const DECK_X = { A: -AIO.deck_x, B: AIO.deck_x };
  const SLOT_COLORS = ['#ff3fd8', '#19e6ff', '#19e6ff', '#b04dff', '#b04dff', '#22ffb0', '#ffe14d', '#ff7a2a'];
  const MODE_Z = 0.083, PAD_Z = [0.113, 0.147], PAD_S = 0.029;
  const padX = (cx, i) => cx - 0.015 + (i - 1.5) * 0.034;
  const JOG = { dx: -0.006, z: -0.022, s: 0.75 };
  plate(top, AW, AD, (x, X, Z) => {
    // the mixer: a slightly darker panel between the decks, with thin dividing lines
    x.fillStyle = 'rgba(0,0,0,.28)';
    x.fillRect(X(-0.12), 0, 0.24 * PX, AD * PX);
    x.strokeStyle = 'rgba(210,215,225,.18)';
    x.lineWidth = 2;
    for (const lx of [-0.12, 0.12, -0.068, 0.068]) {
      x.beginPath();
      x.moveTo(X(lx), Z(lx === -0.12 || lx === 0.12 ? -AD / 2 : -0.04));
      x.lineTo(X(lx), Z(AD / 2));
      x.stroke();
    }
    for (const n of ['A', 'B']) {
      const cx = DECK_X[n];
      label(x, 'VOICE', X(cx + 0.098), Z(-0.094), 8);
      label(x, 'QUANTIZE', X(cx + 0.098), Z(-0.058), 8, 700, '#ff6060');
      label(x, 'NEXT', X(cx - 0.106), Z(-0.094), 9);
      label(x, 'TEMPO', X(cx + 0.098), Z(0.192), 10);
      label(x, 'REV', X(cx + JOG.dx - 0.072), Z(0.058), 9);
      label(x, 'FWD', X(cx + JOG.dx + 0.072), Z(0.058), 9);
      label(x, 'DECK ' + n, X(cx - 0.096), Z(0.19), 11, 800, '#ffffff');
      // tick marks around the jog wheel
      x.lineWidth = 2;
      x.strokeStyle = 'rgba(223,227,234,.35)';
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const r0 = 0.0905 * PX, r1 = (i % 4 ? 0.093 : 0.096) * PX;
        x.beginPath();
        x.moveTo(X(cx + JOG.dx) + Math.cos(a) * r0, Z(JOG.z) + Math.sin(a) * r0);
        x.lineTo(X(cx + JOG.dx) + Math.cos(a) * r1, Z(JOG.z) + Math.sin(a) * r1);
        x.stroke();
      }
      // tempo scale
      x.fillStyle = 'rgba(201,206,216,.5)';
      for (let k = 0; k <= 12; k++) x.fillRect(X(cx + 0.087), Z(0.0 + k * 0.0135) - 1, (k % 6 ? 0.004 : 0.007) * PX, 2);
    }
    // the mixer's labels
    ['TRIM', 'HI', 'MID', 'LOW'].forEach((t, k) => {
      label(x, t, X(-0.036), Z(-0.039 + k * 0.03), 9);
      label(x, t, X(0.036), Z(-0.039 + k * 0.03), 9);
    });
    label(x, '1', X(-0.036), Z(0.108), 16, 800, '#fff');
    label(x, '2', X(0.036), Z(0.108), 16, 800, '#fff');
    for (const cx of [-0.036, 0.036]) {
      x.fillStyle = 'rgba(201,206,216,.5)';
      for (let k = 0; k <= 8; k++) x.fillRect(X(cx - 0.012), Z(0.12 + k * 0.006) - 1, 0.004 * PX, 2);
    }
    label(x, 'COLOR', X(-0.094), Z(-0.037), 9);
    label(x, 'SOUND COLOR FX', X(-0.094), Z(0.013), 8, 700);
    label(x, 'LEVELS', X(-0.094), Z(0.08), 9, 700);
    label(x, 'PADS', X(-0.1125), Z(0.1045), 7);
    label(x, 'LIVE', X(-0.1125), Z(0.1515), 7);
    label(x, 'MASTER', X(0.094), Z(-0.037), 9, 700);
    label(x, 'BEAT FX', X(0.094), Z(0.011), 9, 700);
    label(x, 'BRASS', X(0.0755), Z(0.1185), 7);
    label(x, 'A', X(-0.056), Z(0.19), 13, 800);
    label(x, 'B', X(0.056), Z(0.19), 13, 800);
    label(x, 'AI DJ', X(0), Z(0.204), 13, 800, '#c9ced8');
  });
  // the strips behind the decks: the name on the outside, three knobs near the screen
  const hoodKnobs = [];
  for (const n of ['A', 'B']) {
    const sx = n === 'A' ? -1 : 1;
    const g = new THREE.Group();
    g.position.set(sx * AIO.deck_x, AHB + AIO.hood_up + (part('Body_AIO') ? 0 : BEVEL), -AD / 2 + AIO.hood_d / 2);
    unit.add(g);
    plate(g, AIO.hood_w, AIO.hood_d, (x, X, Z) => {
      if (n === 'A') {
        label(x, 'AI DJ', X(-0.058), Z(0.004), 30, 800, '#ffffff');
        label(x, 'CONSOLE', X(-0.058), Z(0.019), 11, 600);
      } else label(x, 'AIO-15', X(0.058), Z(0.004), 30, 800, '#ffffff');
      ['ECHO', 'FILTER', 'REVERB'].forEach((t, i) => label(x, t, X(-sx * (0.09 - i * 0.034)), Z(0.024), 8));
    });
    [['echo', 'echo on its own music'], ['filter', 'filter: left = low-pass, right = high-pass'], ['rev', 'reverb on its own music']].forEach(([what, desc], i) => {
      const k = knob(g, -sx * (0.09 - i * 0.034), -0.004, 0.0095, V(`${n}-${what}`, `Deck ${n} ${desc} (drag up or down; double-click resets)`));
      k.key = `${n}-${what}`;
      hoodKnobs.push(k);
    });
  }
  // the screen housing: the centre screen with both decks' waveforms
  const scrG = new THREE.Group();
  scrG.position.set(0, (scrHf + scrHb) / 2 + (part('Body_AIO') ? 0 : 0.001), (scrZf + scrZb) / 2);
  scrG.rotation.x = scrTilt;
  unit.add(scrG);
  plate(scrG, AIO.scr_w, scrLen, () => {});
  const centre = screen(scrG, 0, 0.002, 0.214, 0.122, 1280, 730, 0);

  // the decks: jog wheel, CUE and PLAY, tempo, buttons, and eight pads with four pages each
  const PAD_BY_ID = Object.fromEntries(PAD_ROWS.flatMap((r) => r[1]).map((p) => [p[0], p]));
  const HELD_PADS = ['horn', 'trumpet'];
  const P_ = (id) => {
    const [, name, key] = PAD_BY_ID[id];
    return { name, key, el: '#pad-' + id, ctl: { kind: 'pad', id, label: `${name} (key ${key})${HELD_PADS.includes(id) ? ': hold for a long blast' : ''}` } };
  };
  const M_ = (id) => {
    const [, name, key] = MOVES.find((m) => m[0] === id);
    return { name, key, el: '#mv-' + id, ctl: { kind: 'move', id, label: `DJ move: ${name} (key ${key})` } };
  };
  const H_ = (id, i) => {
    const key = String([7, 8, 9, 0][i]);
    return { name: HYBRID[id].name, key, el: '#hy-' + id, hy: id, ctl: { kind: 'hy', id, label: `${HYBRID[id].name} (key ${key}): click for the next pattern` } };
  };
  const N_ = (i) => ({ name: 'Note ' + (i + 1), key: NOTE_LABELS[i], note: i, ctl: { kind: 'note', n: i, label: `Note ${i + 1} (key ${NOTE_LABELS[i]})` } });
  const C_ = (sel, name, label, state) => ({ name, key: '', state, ctl: { kind: 'click', sel, label } });
  const movesPage = ['DJ MOVES', MOVES.map((m) => M_(m[0])).concat([null, null])];
  const PAGES = {
    A: [
      ['HORNS & FX', ['horn', 'siren', 'laser', 'whistle', 'scratch', 'rewind', 'trumpet', 'fanfare'].map(P_)],
      ['BUILD & DROP', ['riser', 'sweep', 'fill', 'kickroll', 'hatroll', 'boom', 'baraat', 'tutari'].map(P_)],
      ['HEAVY', ['drop808', 'braam', 'wobble', 'hardkick', 'logdrum', 'phonk'].map(P_).concat([null, null])],
      movesPage,
    ],
    B: [
      movesPage,
      ['LIVE PARTS', HYBRID_ORDER.map(H_).concat([C_('#hy-on', 'Live on / off', 'Live instruments on or off', 'on'), C_('#hy-mode', 'AI / You', 'AI plays the instruments, or you do', 'ai'), null, null])],
      ['KEYS', NOTE_LABELS.map((_, i) => N_(i))],
      ['BRASS', ['trumpet', 'fanfare', 'baraat', 'tutari', 'horn', 'braam', 'boom', 'drop808'].map(P_)],
    ],
  };
  const PAGE_CAP = { 'HORNS & FX': 'HORNS\n& FX', 'BUILD & DROP': 'BUILD\n& DROP', HEAVY: 'HEAVY', 'DJ MOVES': 'DJ\nMOVES', 'LIVE PARTS': 'LIVE\nPARTS', KEYS: 'KEYS', BRASS: 'BRASS' };
  const decks = {};
  const shiftBtns = [];
  for (const n of ['A', 'B']) {
    const cx = DECK_X[n];
    // jog wheel: chrome bezel over a dark well, grooved platter, the round display, light rings
    const jog = new THREE.Group();
    jog.position.set(cx + JOG.dx, 0, JOG.z);
    jog.scale.setScalar(JOG.s);
    top.add(jog);
    const grooves = mkCanvas(512, 512);
    {
      const x = grooves.getContext('2d');
      x.fillStyle = '#060607';
      x.fillRect(0, 0, 512, 512);
      for (let r = 120; r < 256; r += 3) {
        x.strokeStyle = `rgba(255,255,255,${0.035 + Math.random() * 0.03})`;
        x.beginPath();
        x.arc(256, 256, r, 0, Math.PI * 2);
        x.stroke();
      }
      // the dimples around the edge of the real jog tops
      x.fillStyle = 'rgba(0,0,0,.55)';
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        x.beginPath();
        x.arc(256 + Math.cos(a) * 214, 256 + Math.sin(a) * 214, 13, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        x.beginPath();
        x.arc(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240, 5, 0, Math.PI * 2);
        x.fill();
      }
    }
    const platMat = new THREE.MeshPhysicalMaterial({ map: tex(grooves), metalness: 0.4, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 });
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 96), platMat);
    platter.position.y = 0.008;
    platter.castShadow = true;
    const disp = mkCanvas(256, 256);
    const dispT = tex(disp);
    const dm = new THREE.Mesh(new THREE.CircleGeometry(0.037, 64), new THREE.MeshBasicMaterial({ map: dispT, toneMapped: false }));
    dm.rotation.x = -Math.PI / 2;
    dm.position.y = 0.0065;
    platter.add(dm);
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.0395, 0.0018, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    ledRing.rotation.x = -Math.PI / 2;
    ledRing.position.y = 0.0145;
    // the coloured light around the outside of the jog, as in the picture
    const edgeRing = new THREE.Mesh(new THREE.TorusGeometry(0.1155, 0.0016, 8, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    edgeRing.rotation.x = -Math.PI / 2;
    edgeRing.position.y = 0.0005;
    if (part('Jog_Platter')) {
      platter.geometry = P.Jog_Platter.geometry;
      platter.position.y = 0;
      dm.position.y = 0.0131;
      jog.add(P.Jog_Housing.clone(true), P.Jog_Edge.clone(), platter, ledRing, edgeRing);
    } else {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.105, 0.014, 96, 1, true), mats.chrome);
      ring.position.y = 0.007;
      jog.add(ring, platter, ledRing, edgeRing);
    }
    platter.userData.ctl = { kind: 'jog', deck: n, label: `Deck ${n} jog wheel: click to scratch; drag left or right to move back or forward in a YouTube song` };
    pickables.push(platter);
    // buttons along the top of the deck, by the strip
    const bz = -0.12;
    const mv = (id) => {
      const m = MOVES.find((x) => x[0] === id);
      return { kind: 'move', id, label: `DJ move: ${m[1]} (key ${m[2]})` };
    };
    const loopIn = button(top, cx - 0.095, bz, 0.016, '#ffb020', { ...mv('roll'), cap: 'ROLL' });
    const loopOut = button(top, cx - 0.068, bz, 0.016, '#ffb020', { ...mv('chop'), cap: 'CHOP' });
    button(top, cx - 0.032, bz, 0.011, '#4da3ff', { ...mv('reload'), cap: '↺' });
    button(top, cx + 0.002, bz, 0.009, '#4da3ff', { ...mv('brk'), cap: 'B' });
    button(top, cx + 0.018, bz, 0.009, '#4da3ff', { ...mv('cutfill'), cap: 'C' });
    const stopFx = button(top, cx + 0.05, bz, 0.02, '#cfd6e4', { kind: 'stopfx', cap: 'STOP\nFX', label: 'Stop every pad sound that is playing' }, false);
    button(top, cx + 0.085, bz, 0.02, '#cfd6e4', { ...mv('build'), cap: 'BUILD' }, false);
    button(top, cx - 0.106, -0.082, 0.012, '#cfd6e4', { kind: 'mix', cap: '⏭', label: 'Next song: the AI DJ mixes into it now' });
    const voiceB = button(top, cx + 0.098, -0.082, 0.012, '#cfd6e4', { kind: 'voice', cap: 'MIC', label: 'DJ voice on / off (short shouts and countdowns)' });
    const quantB = button(top, cx + 0.098, -0.046, 0.012, '#ff3b30', { kind: 'quant', cap: 'Q', label: 'Quantize on / off: pads wait for the next beat, or sound at once' });
    const shift = button(top, cx - 0.1, 0.055, 0.018, '#ffffff', { kind: 'shift', cap: 'SHIFT', label: 'Shift: the next pad you press stops instead' }, false);
    shiftBtns.push(shift);
    const cue = button(top, cx - 0.096, 0.094, 0.032, '#ff9a1a', { kind: 'mix', cap: 'CUE', label: 'CUE: the AI DJ mixes into the next song now' });
    const play = button(top, cx - 0.096, 0.146, 0.034, '#2bff7a', { kind: 'play', cap: '▶ ❚❚', label: 'Play / Stop the set' });
    const tempo = fader(top, cx + 0.098, 0.081, 0.15, false, V('tempo', 'Tempo +/- 8 % for the AI\'s own music, beats and live instruments (YouTube songs keep their speed; double-click resets)'));
    // pad pages: four mode buttons over the pads choose what the eight pads do
    const pages = PAGES[n].map(([pname, items], p) => {
      const g = new THREE.Group();
      g.visible = p === 0;
      top.add(g);
      const meshes = items.map((it, i) => {
        const px = padX(cx, i % 4), pz = PAD_Z[Math.floor(i / 4)];
        const color = SLOT_COLORS[i];
        if (!it) return { m: pad(g, px, pz, PAD_S, PAD_S, '#2a2c33', '', '', null), it: null };
        return { m: pad(g, px, pz, PAD_S, PAD_S, color, it.name, it.key, it.ctl), it };
      });
      return { name: pname, g, meshes };
    });
    const modes = PAGES[n].map(([pname], p) => button(top, padX(cx, p), MODE_Z, 0.03, '#3d7bff', { kind: 'page', deck: n, p, cap: PAGE_CAP[pname] || pname, label: `Pads: ${pname[0] + pname.slice(1).toLowerCase()}` }, false));
    decks[n] = { cx, platter, disp, dispT, ledRing, edgeRing, play, cue, tempo, loopIn, loopOut, stopFx, voiceB, quantB, pages, modes, page: 0, key: '', modeLit: [] };
  }
  function setPage(n, p) {
    const D = decks[n];
    D.page = p;
    D.pages.forEach((pg, i) => (pg.g.visible = i === p));
  }
  // --- the mixer ---
  const CH = [-0.036, 0.036];
  const mk = {};
  CH.forEach((cx, i) => {
    const n = i ? 'B' : 'A';
    const what = { trim: 'gain', hi: 'treble (all the way down cuts it out)', mid: 'mids (all the way down cuts them out)', low: 'bass (all the way down cuts it out)' };
    ['trim', 'hi', 'mid', 'low'].forEach((t, k) => {
      const kk = knob(top, cx, -0.027 + k * 0.03, 0.0095, V(`${n}-${t}`, `Channel ${i + 1} ${what[t]}, on the AI's own music (drag; double-click resets)`));
      kk.key = `${n}-${t}`;
      mk[i + t] = kk;
    });
    mk[i + 'cue'] = button(top, cx, 0.093, 0.02, '#ff9a1a', { kind: 'chon', key: `${n}-on`, cap: 'ON', label: `Channel ${i + 1} on / off` }, false);
    mk[i + 'fader'] = fader(top, cx, 0.144, 0.05, false, V(`${n}-fader`, `Channel ${i + 1} fader: its level, YouTube songs included (drag up or down)`));
  });
  const chMeter = [meter(top, -0.0135, -0.04, 0.07, 14, 0.004), meter(top, 0.0135, -0.04, 0.07, 14, 0.004)];
  const masterL = meter(top, -0.0045, -0.04, 0.07, 14, 0.004);
  const masterR = meter(top, 0.0045, -0.04, 0.07, 14, 0.004);
  const filterK = knob(top, -0.094, -0.022, 0.0105, V('color', 'COLOR: turns the chosen sound colour effect left or right, on the AI\'s own music and pads (double-click resets)'), 0x9aa3b5);
  const COLOURS = ['filter', 'noise', 'echo', 'crush'];
  const fxBtns = ['FILTER', 'NOISE', 'ECHO', 'CRUSH'].map((t, i) => button(top, -0.106 + (i % 2) * 0.024, 0.03 + Math.floor(i / 2) * 0.023, 0.02, '#4da3ff', { kind: 'colour', type: COLOURS[i], cap: t, label: `Sound colour: ${t.toLowerCase()} (then turn COLOR)` }, false));
  const padsK = knob(top, -0.094, 0.103, 0.0095, V('pads', 'Level of the pads and the AI DJ\'s own sounds (double-click resets)'));
  const liveK = knob(top, -0.094, 0.15, 0.0095, V('live', 'Level of the live instruments (Hybrid DJ; double-click resets)'));
  const master = knob(top, 0.094, -0.022, 0.0105, { kind: 'range', sel: '#vol', min: 0, max: 1, label: 'Master volume (drag up or down)' });
  const fxScr = screen(top, 0.094, 0.034, 0.042, 0.022, 336, 176);
  const beatLeds = [0, 1, 2, 3].map((i) => button(top, 0.082 + i * 0.008, 0.052, 0.005, '#ffffff', null, false));
  button(top, 0.082, 0.065, 0.016, '#cfd6e4', { kind: 'bfx', d: -1, cap: '◀', label: 'Beat FX: choose (back)' }, false);
  button(top, 0.106, 0.065, 0.016, '#cfd6e4', { kind: 'bfx', d: 1, cap: '▶', label: 'Beat FX: choose (next)' }, false);
  const autoB = button(top, 0.082, 0.083, 0.016, '#4da3ff', { kind: 'automoves', cap: 'AUTO', label: 'AUTO: the AI DJ makes its own moves on / off' }, false);
  const goB = button(top, 0.106, 0.083, 0.016, '#4da3ff', { kind: 'bfxgo', cap: 'GO', label: 'GO: play the beat FX on the screen' }, false);
  const brass = knob(top, 0.094, 0.117, 0.0105, { kind: 'range', sel: '#brass-level', min: 0, max: 150, label: 'Horn & brass level (drag up or down)' }, 0xe8c26a);
  const rec = button(top, 0.08, 0.164, 0.018, '#ff3b30', { kind: 'rec', cap: 'REC', label: 'Record the set' });
  const mixBtn = button(top, 0.106, 0.164, 0.022, '#ff3fa4', { kind: 'mix', cap: 'MIX', label: 'Mix now: the AI DJ mixes into the next song' });
  const xf = fader(top, 0, 0.19, 0.08, true, V('xf', 'Crossfader: left = deck A only, right = deck B only, middle = both (drag; double-click resets)', 'h'));

  // ---------- the studio: a dark backdrop with a soft glow in the DJ type's colours, and a floor ----------
  const glowU = { uC1: { value: new THREE.Color(0x00e5ff) }, uC2: { value: new THREE.Color(0x7c4dff) }, uL: { value: 0 }, uT: { value: 0 } };
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 4.5),
    new THREE.ShaderMaterial({
      uniforms: glowU,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uC1; uniform vec3 uC2; uniform float uL; uniform float uT; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - vec2(0.5, 0.42)) * vec2(1.9, 1.0);
          float r = length(p);
          vec3 c = mix(uC1, uC2, smoothstep(-0.6, 0.6, p.x + 0.25 * sin(uT * 0.25)));
          float glow = exp(-r * r * 9.0) * (0.05 + 0.07 * uL);
          float haze = exp(-r * r * 2.0) * 0.012;
          gl_FragColor = vec4(c * (glow + haze) + vec3(0.006, 0.006, 0.008), 1.0);
        }`,
    })
  );
  backdrop.position.set(0, 0.55, -1.7);
  scene.add(backdrop);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.35, metalness: 0.2, envMapIntensity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.97;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---------- lights: a soft studio key from above the DJ, coloured rim lights behind the gear, a cool fill ----------
  scene.add(new THREE.HemisphereLight(0x3a4058, 0x050505, 0.35));
  const key = new THREE.SpotLight(0xfff4e8, 30, 8, 0.62, 1, 2);
  key.position.set(0.35, 2.7, 1.7);
  key.target.position.set(0, 0, 0.05);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.012;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x9fb4ff, 0.35);
  fill.position.set(-2, 1.2, 2);
  scene.add(fill);
  const rimA = new THREE.SpotLight(0x00e5ff, 4, 6, 0.8, 0.9, 2);
  rimA.position.set(-2.2, 1.3, -0.5);
  rimA.target.position.set(-0.4, 0, 0.1);
  const rimB = new THREE.SpotLight(0x7c4dff, 4, 6, 0.8, 0.9, 2);
  rimB.position.set(2.2, 1.3, -0.5);
  rimB.target.position.set(0.4, 0, 0.1);
  scene.add(rimA, rimA.target, rimB, rimB.target);

  // ---------- the animated 3D letters ----------
  const font = new FontLoader().parse(await (await fetch(new URL('../fonts/bebas-neue.typeface.json', import.meta.url))).json());
  const glyphCache = {};
  const glyph = (ch, size) => {
    const k = ch + size;
    if (!glyphCache[k]) {
      const g = new TextGeometry(ch, { font, size, depth: size * 0.22, curveSegments: 6, bevelEnabled: true, bevelThickness: size * 0.03, bevelSize: size * 0.022, bevelSegments: 3 });
      g.computeBoundingBox();
      const bb = g.boundingBox;
      g.translate(-(bb.min.x + bb.max.x) / 2, 0, -(size * 0.11));
      glyphCache[k] = { g, w: bb.max.x - bb.min.x };
    }
    return glyphCache[k];
  };
  const letters = new THREE.Group();
  // on the logo plate across the front of the booth (the plate is 0.9 x 0.2 m, its face at z 0.461)
  letters.position.set(0, -0.292, 0.474);
  scene.add(letters);
  let lettersFor = '';
  function buildLetters(styleName) {
    lettersFor = styleName;
    for (const m of letters.children) m.material.dispose();
    letters.clear();
    const parts = [
      ['AI DJ', 0.3, 0],
      [styleName.toUpperCase(), 0.17, 1],
    ];
    const items = [];
    let width = 0;
    parts.forEach(([text, size, line], p) => {
      if (p) width += 0.16;
      for (const ch of text) {
        const adv = ch === ' ' ? size * 0.28 : glyph(ch, size).w + size * 0.07;
        if (ch !== ' ' && font.data.glyphs[ch]) items.push({ ch, size, x: width + adv / 2, line });
        width += adv;
      }
    });
    // fit the name on the logo plate
    const fit = Math.min(0.46, 0.8 / width);
    letters.scale.setScalar(fit);
    items.forEach((it, i) => {
      const { g } = glyph(it.ch, it.size);
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xe6e9f0, metalness: 1, roughness: 0.22, emissive: 0xffffff, emissiveIntensity: 0.2, clearcoat: 0.6, envMapIntensity: 2.2 });
      const m = new THREE.Mesh(g, mat);
      m.position.set(it.x - width / 2, it.line ? 0.02 : 0, 0);
      m.castShadow = false;
      m.userData = { i, n: items.length, line: it.line, x: m.position.x };
      letters.add(m);
    });
  }

  // ---------- what the console shows: read from the classic console and the engine ----------
  let c1 = new THREE.Color(0x00e5ff), c2 = new THREE.Color(0x7c4dff), c1s = '#00e5ff', c2s = '#7c4dff';
  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const a = cs.getPropertyValue('--c1').trim();
    const b = cs.getPropertyValue('--c2').trim();
    if (a && a !== c1s) { c1s = a; c1 = new THREE.Color(a); }
    if (b && b !== c2s) { c2s = b; c2 = new THREE.Color(b); }
  }
  function deckState(n) {
    const el = $('#deck-' + n);
    const pl = $('#pl-' + n);
    const pg = $('#pg-' + n);
    const em = pg && pg.querySelector('em');
    return {
      on: !!el && el.classList.contains('on'),
      live: !!el && el.classList.contains('live'),
      title: ($('#dt-' + n) || {}).textContent || 'Empty',
      meta: $('#dm-' + n) ? [...$('#dm-' + n).children].map((c) => c.textContent) : [],
      level: (parseFloat(($('#lv-' + n) || { style: {} }).style.width) || 0) / 100,
      angle: parseFloat((/rotate\(([-\d.e]+)deg/.exec((pl && pl.style.transform) || '') || [])[1]) || 0,
      sections: pg ? [...pg.querySelectorAll('s')].map((s) => ({ w: parseFloat(s.style.width) || 0, c: s.style.background || c1s, o: +s.style.opacity || 0.5 })) : [],
      head: em ? (parseFloat(em.style.left) || 0) / 100 : -1,
    };
  }
  const knobV = (k) => {
    const i = document.querySelector(`[data-k="${k}"] i`);
    return i ? parseFloat(i.style.getPropertyValue('--v')) || 0 : 0;
  };
  const hasCls = (sel, c) => {
    const e = $(sel);
    return !!e && e.classList.contains(c);
  };

  // the player screen: deck, song, state, a coloured waveform that scrolls, the whole song below with the playhead
  const hash = (s) => {
    let h = 2166136261;
    for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  // the centre screen: both decks' waveforms scrolling past a playhead, the song boxes, and a status line
  function wave(x, title, head, live, on, x0, x1, mid, amp, color, t) {
    const seed = hash(title);
    const pos = head >= 0 ? head : 0;
    for (let i = x0; i < x1; i += 3) {
      const k = Math.floor(i / 3 + pos * 4000 + (live ? t * 18 : 0));
      const r = Math.abs(Math.sin(k * 0.37 + (seed % 97)) * Math.sin(k * 0.071 + (seed % 13)) + Math.sin(k * 0.013 + (seed % 7)) * 0.4);
      const kick = k % 8 < 2 ? 1 : 0.55;
      const h = (amp * 0.2 + r * amp * 0.8) * kick * (on ? 1 : 0.22);
      x.fillStyle = color;
      x.globalAlpha = 0.9;
      x.fillRect(i, mid - h, 2, h * 2);
    }
    x.globalAlpha = 1;
  }
  function songBox(x, n, d, bpmText, bx, by, bw, color) {
    x.fillStyle = '#0b1220';
    x.fillRect(bx, by, bw, 118);
    x.strokeStyle = 'rgba(120,160,255,.35)';
    x.lineWidth = 2;
    x.strokeRect(bx + 1, by + 1, bw - 2, 116);
    x.fillStyle = d.live ? '#ff3b30' : color;
    x.fillRect(bx + 10, by + 14, 8, 90);
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    x.fillStyle = '#ffffff';
    x.font = '700 34px "Helvetica Neue", Arial, sans-serif';
    let title = d.title;
    while (x.measureText(title).width > bw - 60 && title.length > 4) title = title.slice(0, -2);
    if (title !== d.title) title += '…';
    x.fillText(title, bx + 32, by + 34);
    x.font = '800 38px ui-monospace, Menlo, monospace';
    x.fillText(bpmText.replace(/[^\d.]/g, '').slice(0, 5) || '—', bx + 32, by + 84);
    x.font = '700 20px "Helvetica Neue", Arial, sans-serif';
    x.fillStyle = '#9aa3b8';
    x.fillText('BPM', bx + 160, by + 90);
    x.textAlign = 'right';
    x.fillStyle = d.live ? '#ffffff' : '#9aa3b8';
    x.font = '800 30px ui-monospace, Menlo, monospace';
    x.fillText(d.live ? 'ON AIR' : d.on ? 'CUED' : '— —', bx + bw - 18, by + 84);
    x.font = '800 22px "Helvetica Neue", Arial, sans-serif';
    x.fillStyle = color;
    x.fillText('DECK ' + n, bx + bw - 18, by + 30);
    // the whole song with the playhead
    x.fillStyle = '#1b202a';
    x.fillRect(bx + 32, by + 106, bw - 52, 5);
    if (d.head >= 0) {
      x.fillStyle = color;
      x.fillRect(bx + 32, by + 106, (bw - 52) * d.head, 5);
    }
  }
  function drawCentre(A, B, bpmText, t, status) {
    const { c, x } = centre;
    const W = c.width, H = c.height;
    x.fillStyle = '#04060b';
    x.fillRect(0, 0, W, H);
    // icon strips: top and both sides
    x.fillStyle = '#0a1324';
    x.fillRect(0, 0, W, 58);
    x.fillStyle = '#5d8dff';
    x.font = '700 30px "Helvetica Neue", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    ['♪', '♫', '≡'].forEach((g, i) => x.fillText(g, 40 + i * 64, 30));
    ['◐', '⌂', 'KEY'].forEach((g, i) => x.fillText(g, W - 168 + i * 64, 30));
    for (let i = 0; i < 4; i++) {
      x.strokeStyle = '#3a63c4';
      x.lineWidth = 3;
      x.strokeRect(14, 96 + i * 120, 30, 24);
      x.strokeRect(W - 44, 96 + i * 120, 30, 24);
    }
    // waveforms: deck A over deck B, a shared playhead in the middle
    const x0 = 64, x1 = W - 64;
    x.fillStyle = '#060a14';
    x.fillRect(x0, 70, x1 - x0, 300);
    wave(x, A.title, A.head, A.live, A.on, x0, x1, 150, 66, c1s, t);
    wave(x, B.title, B.head, B.live, B.on, x0, x1, 292, 66, c2s, t);
    x.fillStyle = 'rgba(255,255,255,.12)';
    x.fillRect(x0, 220, x1 - x0, 2);
    x.fillStyle = '#ffffff';
    x.fillRect(W / 2 - 2, 74, 4, 292);
    // the two songs
    songBox(x, 'A', A, bpmText, x0, 392, (x1 - x0) / 2 - 8, c1s);
    songBox(x, 'B', B, bpmText, x0 + (x1 - x0) / 2 + 8, 392, (x1 - x0) / 2 - 8, c2s);
    // status line
    x.fillStyle = '#0a1324';
    x.fillRect(0, H - 72, W, 72);
    x.textAlign = 'left';
    x.fillStyle = '#cfd6e4';
    x.font = '700 28px "Helvetica Neue", Arial, sans-serif';
    x.fillText((status[0] || '').slice(0, 44), 30, H - 36);
    x.textAlign = 'right';
    x.fillStyle = '#9aa3b8';
    x.fillText((status[1] || '').slice(0, 40), W - 30, H - 36);
    centre.t.needsUpdate = true;
  }
  function drawJog(n, d) {
    const { disp, dispT } = decks[n];
    const x = disp.getContext('2d');
    x.fillStyle = '#04060a';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = d.live ? c1s : '#3a4150';
    x.lineWidth = 10;
    x.beginPath();
    x.arc(128, 128, 112, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = '#fff';
    x.fillRect(122, 14, 12, 50);
    x.fillStyle = d.live ? c1s : '#8a93a6';
    x.font = '800 70px "Helvetica Neue", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(n, 128, 140);
    dispT.needsUpdate = true;
  }
  function drawSmall(s, lines, color) {
    const { c, x, t } = s;
    x.fillStyle = '#03050a';
    x.fillRect(0, 0, c.width, c.height);
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      x.fillStyle = i ? '#9aa3b8' : color;
      x.font = `${i ? 600 : 800} ${i ? 30 : 40}px "Helvetica Neue", Arial, sans-serif`;
      x.fillText(ln.slice(0, 34), 18, (c.height / (lines.length + 1)) * (i + 1));
    });
    t.needsUpdate = true;
  }

  // ---------- controls ----------
  let shiftLatch = false;
  const held = new Map(); // pointer id -> what it holds
  const press = (m) => {
    m.userData.down = performance.now();
  };
  function act(ctl, e, m) {
    const sel = ctl.sel && $(ctl.sel);
    if (ctl.kind === 'pad') {
      if (e.shiftKey || shiftLatch) {
        ui.padStop(ctl.id);
        shiftLatch = false;
        return null;
      }
      ui.padDown(ctl.id);
      return () => ui.padUp(ctl.id);
    }
    if (ctl.kind === 'move') ui.djMove(ctl.id);
    if (ctl.kind === 'hy') ui.hyPart(ctl.id);
    if (ctl.kind === 'note') {
      ui.hyNote(ctl.n);
      keyDown[ctl.n] = performance.now();
    }
    if (ctl.kind === 'click' && sel && !sel.disabled) sel.click();
    if (ctl.kind === 'play') $('#btn-play').click();
    if (ctl.kind === 'mix' && !$('#btn-skip').disabled) $('#btn-skip').click();
    if (ctl.kind === 'rec' && !$('#btn-rec').disabled) $('#btn-rec').click();
    if (ctl.kind === 'shift') shiftLatch = !shiftLatch;
    if (ctl.kind === 'page') setPage(ctl.deck, ctl.p);
    if (ctl.kind === 'val') return { val: true, ctl, start: vals[ctl.key], x: e.clientX, y: e.clientY };
    if (ctl.kind === 'jog') return { jog: true, ctl, x: e.clientX, moved: 0 };
    if (ctl.kind === 'chon') setVal(ctl.key, vals[ctl.key] ? 0 : 1);
    if (ctl.kind === 'colour') {
      colourType = ctl.type;
      if (engine.ctx) engine.setColour(ctl.type);
    }
    if (ctl.kind === 'stopfx' && ui.stopPads) ui.stopPads();
    if (ctl.kind === 'voice' && ui.toggleVoice) ui.toggleVoice();
    if (ctl.kind === 'quant') engine.quantize = engine.quantize === false;
    if (ctl.kind === 'automoves' && ui.toggleMoves) ui.toggleMoves();
    if (ctl.kind === 'bfx') bfx = (bfx + ctl.d + MOVES.length) % MOVES.length;
    if (ctl.kind === 'bfxgo') ui.djMove(MOVES[bfx][0]);
    if (ctl.kind === 'range' && sel) {
      const start = (+sel.value - ctl.min) / (ctl.max - ctl.min);
      return { drag: true, sel, start, y: e.clientY, ctl };
    }
    if (m) press(m);
    return null;
  }
  const keyDown = new Array(8).fill(0);
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const shown = (o) => {
      for (; o; o = o.parent) if (!o.visible) return false;
      return true;
    };
    const hit = ray.intersectObjects(pickables, false).find((h) => shown(h.object));
    return hit ? hit.object : null;
  }
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    engine.wake();
    const m = pick(e);
    canvas.setPointerCapture(e.pointerId);
    if (m) {
      press(m);
      const r = act(m.userData.ctl, e, m);
      if (r) held.set(e.pointerId, r);
      e.preventDefault();
    } else drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.ty, pitch: view.tp };
  });
  canvas.addEventListener('pointermove', (e) => {
    const h = held.get(e.pointerId);
    if (h && h.val) {
      const v = clamp(h.start + (h.ctl.dir === 'h' ? (e.clientX - h.x) / 200 : (h.y - e.clientY) / 160));
      setVal(h.ctl.key, v);
      showTip(e, h.ctl.label.replace(/\s*\(.*\)$/, '') + ': ' + Math.round(v * 100) + '%');
      return;
    }
    if (h && h.jog) {
      h.moved = e.clientX - h.x;
      showTip(e, h.moved > 0 ? 'Forward ' + Math.round(h.moved / 12) + ' s' : 'Back ' + Math.round(-h.moved / 12) + ' s');
      return;
    }
    if (h && h.drag) {
      const v = clamp(h.start + (h.y - e.clientY) / 160);
      h.sel.value = String(h.ctl.min + v * (h.ctl.max - h.ctl.min));
      h.sel.dispatchEvent(new Event('input', { bubbles: true }));
      showTip(e, h.ctl.label.replace(/\(.*\)/, '') + ' ' + Math.round(v * (h.ctl.max === 1 ? 100 : h.ctl.max)) + '%');
      return;
    }
    if (drag && drag.id === e.pointerId) {
      view.ty = clamp(drag.yaw - (e.clientX - drag.x) * 0.003, -0.26, 0.26);
      view.tp = clamp(drag.pitch + (e.clientY - drag.y) * 0.003, -0.06, 0.16);
      return;
    }
    hover = e;
  });
  const end = (e) => {
    const h = held.get(e.pointerId);
    if (h) {
      if (typeof h === 'function') h();
      if (h.jog) jogRelease(h);
      held.delete(e.pointerId);
    }
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // the jog wheel: a click scratches; a drag moves back or forward in a YouTube song (one second for every 12 px)
  function jogRelease(h) {
    ui.padDown('scratch');
    setTimeout(() => ui.padUp('scratch'), 60);
    const f = famV();
    if (Math.abs(h.moved) < 8 || !f || !f.active || !f.player || !f.player.getCurrentTime) return;
    try {
      f.seek(f.player.getCurrentTime() + h.moved / 12);
    } catch {}
  }
  canvas.addEventListener('dblclick', (e) => {
    const m = pick(e);
    const c = m && m.userData.ctl;
    if (c && c.kind === 'val') {
      setVal(c.key, VAL_DEF[c.key]);
      return;
    }
    view.ty = HOME.yaw;
    view.tp = HOME.pitch;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    tip.hidden = true;
    canvas.style.cursor = '';
  });
  let hover = null;
  function showTip(e, text) {
    const r = mount.getBoundingClientRect();
    tip.hidden = false;
    tip.textContent = text;
    tip.style.left = e.clientX - r.left + 14 + 'px';
    tip.style.top = e.clientY - r.top + 14 + 'px';
  }
  const onKey = (e) => {
    const n = NOTE_KEYS.indexOf(e.code);
    if (n >= 0 && engine.hy.on && !e.repeat) keyDown[n] = performance.now();
  };
  addEventListener('keydown', onKey);

  // ---------- the YouTube player's place: a flat screen above the console ----------
  let slotKey = '';
  let slotBottom = 0;
  function placeSlot() {
    const r = canvas.getBoundingClientRect();
    // a 16:9 screen centred near the top of the view, over the backdrop and clear of the gear
    let h = Math.max(200, Math.min(300, r.height * 0.27));
    let w = (h * 16) / 9;
    if (w > r.width * 0.92) { w = r.width * 0.92; h = (w * 9) / 16; }
    slotBottom = 10 + h;
    const k = [(r.width - w) / 2, 10, w, h].map((v) => Math.round(v)).join(',');
    if (k === slotKey) return;
    slotKey = k;
    const [a, b, c, d] = k.split(',');
    slot.style.cssText = `position:absolute;left:${a}px;top:${b}px;width:${c}px;height:${d}px;margin:0;aspect-ratio:auto`;
    onSlot();
  }

  // ---------- size and quality ----------
  function resize() {
    const r = mount.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(r.width, r.height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(r.width, r.height);
    camera.aspect = r.width / r.height;
    // a narrow window: step back so the whole booth stays in view
    camera.fov = camera.aspect < 1.2 ? 58 : camera.aspect < 1.6 ? 46 : 40;
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    lastShift = -1;
    slotKey = '';
  }
  const ro = new ResizeObserver(resize);
  ro.observe(mount);
  let visible = true;
  const io = new IntersectionObserver((en) => (visible = en[0].isIntersecting), { threshold: 0.01 });
  io.observe(mount);

  // ---------- the loop ----------
  let running = false;
  let raf = 0;
  let last = performance.now();
  let frameN = 0;
  let slowFor = 0;
  let beatPhase = 0;
  let lastBeat = -1;
  let pattern = 0;
  let flash = 0;
  const freq = new Uint8Array(1024);
  const avg = (a, i0, i1) => {
    let s = 0;
    for (let i = i0; i < i1; i++) s += a[i];
    return s / (i1 - i0) / 255;
  };
  const tmpC = new THREE.Color();
  const fitV = new THREE.Vector3();
  const fitTop = new THREE.Vector3(0, 0.006, -scrLen / 2);
  const fitFront = new THREE.Vector3(0, 0, AD / 2 + 0.012);
  const fitSide = new THREE.Vector3(AW / 2 + 0.01, 0, AD / 2);
  let lastShift = -1;
  let hyWasOn = false;
  let centreKey = '';
  let centreStatus = ['', ''];
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    frameN++;
    const t = now / 1000;
    if (frameN % 30 === 1) readTheme();
    const style = STYLES[app.style || 'house'] || STYLES.house;
    if (lettersFor !== style.name) buildLetters(style.name);

    // beat clock: the console's beat lights when they run, else the DJ type's tempo
    const bpmText = ($('#pill-bpm') || {}).textContent || '';
    const bpmNum = parseFloat(bpmText) || parseFloat((/(\d+(\.\d+)?) BPM/.exec(bpmText) || [])[1]) || (Array.isArray(style.bpm) ? (style.bpm[0] + style.bpm[1]) / 2 : 124);
    const lit = [...document.querySelectorAll('#beats i')].findIndex((i) => i.classList.contains('on'));
    if (lit >= 0 && lit !== lastBeat) {
      // follow the console's beat lights, but keep counting up so the light patterns keep changing every 8 beats
      let b = Math.floor(beatPhase / 4) * 4 + lit;
      if (b < beatPhase - 2) b += 4;
      beatPhase = b;
    } else beatPhase += (dt * bpmNum) / 60;
    lastBeat = lit;
    const beat = beatPhase % 4;
    const onBeat = Math.pow(1 - (beatPhase % 1), 6); // 1 on the beat, falling fast
    const playing = /Stop/.test(($('#btn-play') || {}).textContent || '');

    // how loud it is: the engine's own sound, or the famous song's volume (its sound cannot be read)
    const A = deckState('A');
    const B = deckState('B');
    let level = 0, bass = 0;
    if (engine.analyser && (engine.playing || engine.br)) {
      engine.analyser.getByteFrequencyData(freq);
      level = avg(freq, 2, 200) * 1.6;
      bass = avg(freq, 1, 8);
    }
    const songLvl = Math.max(A.live ? A.level : 0, B.live ? B.level : 0);
    level = clamp(Math.max(level, songLvl * (0.55 + 0.3 * onBeat)));
    bass = clamp(Math.max(bass, songLvl * onBeat));
    const energy = playing ? 0.35 + level * 0.65 : 0.08;

    // decks
    const hy = engine.hy || {};
    if (hy.on && !hyWasOn) setPage('B', 1); // live instruments switched on: the right deck's pads show them
    hyWasOn = !!hy.on;
    for (const [n, d] of [['A', A], ['B', B]]) {
      const D = decks[n];
      D.platter.rotation.y = (-d.angle * Math.PI) / 180;
      D.ledRing.material.color.copy(d.live ? c1 : c2).multiplyScalar(d.live ? 2.2 : d.on ? 0.6 : 0.15);
      D.edgeRing.material.color.copy(n === 'A' ? c2 : c1).multiplyScalar(0.5 + (d.live ? 1.3 * (0.6 + 0.4 * onBeat) : 0.2));
      const pc = D.play.userData;
      pc.ring.material.color.copy(pc.color).multiplyScalar(d.live ? 2.4 : d.on ? (Math.sin(t * 6) > 0 ? 1.6 : 0.1) : 0.15);
      D.cue.userData.ring.material.color.copy(D.cue.userData.color).multiplyScalar(d.on && !d.live ? 1.8 : 0.6);
      const rolling = hasCls('#mv-roll', 'lit');
      for (const b of [D.loopIn, D.loopOut]) b.userData.ring.material.color.copy(b.userData.color).multiplyScalar(rolling && d.live ? (Math.floor(beatPhase * 4) % 2 ? 2.4 : 0.3) : 0.9);
      D.tempo.set(vals.tempo);
      if (frameN % 30 === 0 || D.jogKey !== d.live + c1s) {
        D.jogKey = d.live + c1s;
        drawJog(n, d);
      }
    }
    const ckey = [A.title, B.title, A.live, B.live, A.on, B.on, Math.round(A.head * 400), Math.round(B.head * 400), bpmText, c1s, c2s].join('#');
    if (frameN % 2 === 0 && (ckey !== centreKey || A.live || B.live)) {
      centreKey = ckey;
      drawCentre(A, B, bpmText.replace('AI beat · ', ''), t, centreStatus);
    }
    // mixer: knobs and faders follow the classic console
    if (engine.ctx && !valsSent) {
      valsSent = true;
      for (const k in vals) engine.userSet(k, vals[k]);
      engine.setColour(colourType);
    }
    for (const i of [0, 1]) for (const tk of ['trim', 'hi', 'mid', 'low']) mk[i + tk].set(vals[mk[i + tk].key]);
    for (const k of hoodKnobs) k.set(vals[k.key]);
    filterK.set(vals.color);
    padsK.set(vals.pads);
    liveK.set(vals.live);
    const padLit = (id) => hasCls('#pad-' + id, 'lit') || hasCls('#pad-' + id, 'hit');
    const anyPad = PAD_ROWS.some((r) => r[1].some((p) => padLit(p[0])));
    const fxOn = [Math.abs(knobV('A-hp') - 0.5) > 0.06 || Math.abs(knobV('B-hp') - 0.5) > 0.06, padLit('riser') || padLit('sweep') || padLit('laser'), anyPad, padLit('rewind') || padLit('scratch') || hasCls('#mv-reload', 'lit')];
    fxBtns.forEach((b, i) => (b.material.emissiveIntensity = COLOURS[i] === colourType ? (Math.abs(vals.color - 0.5) > 0.03 ? 1.5 : 0.7) : 0.08 + (fxOn[i] ? 0.25 : 0)));
    mk['0fader'].set(vals['A-fader']);
    mk['1fader'].set(vals['B-fader']);
    mk['0cue'].material.emissiveIntensity = vals['A-on'] ? 1.2 : 0.06;
    mk['1cue'].material.emissiveIntensity = vals['B-on'] ? 1.2 : 0.06;
    // YouTube songs: the live deck's fader, the crossfader and the on / off switch turn the song up or down
    const fv = famV();
    if (fv && fv.setUser && frameN % 4 === 0) {
      const ln = B.live && !A.live ? 'B' : 'A';
      const xg = ln === 'A' ? clamp((1 - vals.xf) * 2) : clamp(vals.xf * 2);
      fv.setUser(vals[ln + '-fader'] * vals[ln + '-fader'] * xg * vals[ln + '-on']);
    }
    const lvA = Math.max(A.live || A.level ? A.level : 0, engine.playing || engine.br ? level : 0);
    chMeter[0].set(lvA * (0.7 + 0.3 * onBeat));
    chMeter[1].set((B.live || B.level ? B.level : hy.on && playing ? level * 0.8 : 0) * (0.7 + 0.3 * onBeat));
    masterL.set(playing ? level * (0.75 + 0.25 * onBeat) : 0);
    masterR.set(playing ? level * (0.72 + 0.28 * Math.pow(1 - ((beatPhase + 0.06) % 1), 6)) : 0);
    xf.set(vals.xf);
    master.set(+($('#vol') || { value: 0.85 }).value);
    const br = $('#brass-level');
    if (br) brass.set(+br.value / 150);
    beatLeds.forEach((b, i) => (b.material.emissiveIntensity = lit === i ? 3 : 0.08));
    rec.userData.ring.material.color.copy(rec.userData.color).multiplyScalar(hasCls('#btn-rec', 'rec') || /Stop rec|■ Rec/.test(($('#btn-rec') || {}).textContent || '') ? (Math.sin(t * 5) > 0 ? 2.5 : 0.2) : 0.3);
    mixBtn.userData.ring.material.color.copy(mixBtn.userData.color).multiplyScalar(playing && !$('#btn-skip').disabled ? 0.8 + onBeat * 1.4 : 0.15);
    if (frameN % 2 === 0) {
      const sc = $('#scope');
      const { c, x, t: tt } = fxScr;
      x.fillStyle = '#03050a';
      x.fillRect(0, 0, c.width, c.height);
      if (sc) x.drawImage(sc, 0, 44, c.width, c.height - 50);
      x.fillStyle = '#cfd6e4';
      x.font = '700 30px "Helvetica Neue", Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'top';
      x.fillText('◂ ' + MOVES[bfx][1].toUpperCase().slice(0, 12) + ' ▸', c.width / 2, 6);
      tt.needsUpdate = true;
    }

    // pads: the page on show lights up the same way as the classic console; a mode button blinks when a pad on
    // a page that is not on show is playing
    const pressDepth = (m) => (now - (m.userData.down || -1e9) < 140 ? 0.003 : 0);
    const state = (it) => {
      if (!it) return 'off';
      if (it.note !== undefined) return now - keyDown[it.note] < 180 ? 'hit' : hy.on ? 'idle' : 'dim';
      if (it.state === 'on') return hy.on ? 'lit' : 'idle';
      if (it.state === 'ai') return hy.on && hy.ai ? 'lit' : hy.on ? 'idle' : 'dim';
      const el = $(it.el);
      if (it.hy) {
        const on = hy.on && hy.parts && hy.parts[it.hy] && hy.parts[it.hy].on;
        return !hy.on ? 'dim' : el && el.classList.contains('lit') ? 'hit' : on ? 'lit' : 'idle';
      }
      if (!el) return 'idle';
      return el.classList.contains('hit') ? 'hit' : el.classList.contains('wait') ? 'wait' : el.classList.contains('lit') ? 'lit' : 'idle';
    };
    for (const n of ['A', 'B']) {
      const D = decks[n];
      D.pages.forEach((pg, p) => {
        const shown = p === D.page;
        if (!shown && frameN % 3) return;
        let busy = false;
        for (const { m, it } of pg.meshes) {
          const s = state(it);
          if (s === 'hit' || s === 'lit' || s === 'wait') busy = true;
          if (!shown) continue;
          if (s === 'hit') m.userData.down = Math.max(m.userData.down || 0, now - 20);
          m.material.emissiveIntensity = s === 'off' ? 0 : s === 'dim' ? 0.12 : s === 'hit' ? 3 : s === 'wait' ? (Math.sin(t * 30) > 0 ? 2.4 : 0.3) : s === 'lit' ? 1.9 : 0.75;
          m.position.y = m.userData.baseY - pressDepth(m) - (s === 'lit' ? 0.001 : 0);
        }
        D.modeLit[p] = busy;
      });
      D.modes.forEach((b, p) => (b.material.emissiveIntensity = p === D.page ? 0.9 : D.modeLit[p] ? (Math.sin(t * 9) > 0 ? 0.9 : 0.08) : 0.08));
    }
    shiftBtns.forEach((b) => (b.material.emissiveIntensity = shiftLatch ? 2.5 : 0.15));
    const ring = (b, on, hi = 2) => b.userData.ring.material.color.copy(b.userData.color).multiplyScalar(on ? hi : 0.18);
    for (const D of Object.values(decks)) {
      ring(D.voiceB, ui.voice && ui.voice());
      ring(D.quantB, engine.quantize !== false);
      D.stopFx.material.emissiveIntensity = anyPad ? 1.2 : 0.06;
    }
    autoB.material.emissiveIntensity = ui.movesOn && ui.movesOn() ? 1.2 : 0.06;
    goB.material.emissiveIntensity = hasCls('#mv-' + MOVES[bfx][0], 'lit') ? 2.2 : 0.5;
    for (const b of beatLeds) b.position.y = b.userData.baseY;
    if (frameN % 10 === 0) {
      const lastPad = PAD_ROWS.flatMap((r) => r[1]).find((p) => hasCls('#pad-' + p[0], 'lit'));
      const parts = HYBRID_ORDER.filter((id) => hy.parts && hy.parts[id] && hy.parts[id].on).map((id) => HYBRID[id].name.split(' ')[0]);
      centreStatus = [
        shiftLatch ? 'SHIFT: the next pad stops' : lastPad ? 'PAD · ' + lastPad[1].toUpperCase() : 'PADS · ' + PAGES.A[decks.A.page][0] + ' / ' + PAGES.B[decks.B.page][0],
        hy.on ? (hy.ai ? 'LIVE · AI PLAYS' : 'LIVE · YOU PLAY') + (parts.length ? ' · ' + parts.join(' ') : '') : 'BRASS ' + (br ? br.value : 100) + '%',
      ];
    }

    // the studio: backdrop glow and rim lights breathe with the music, the LED strip takes the DJ type's colour
    if (frameN % 30 === 2) {
      glowU.uC1.value.copy(c1);
      glowU.uC2.value.copy(c2);
      stripMat.color.copy(c1).multiplyScalar(1.6);
      rimA.color.copy(c1);
      rimB.color.copy(c2);
    }
    glowU.uT.value = t;
    glowU.uL.value = playing ? level * (0.6 + 0.4 * onBeat) : 0;
    rimA.intensity = 2.5 + energy * 4 * (0.75 + 0.25 * onBeat);
    rimB.intensity = 2.5 + energy * 4 * (0.75 + 0.25 * Math.pow(1 - ((beatPhase + 0.5) % 1), 6));
    if (Math.floor(beatPhase / 8) !== pattern) {
      pattern = Math.floor(beatPhase / 8);
      flash = 1;
    }
    flash *= 0.9;
    // the letters: a wave runs through them on every beat; colours drift between the DJ type's two colours
    for (const m of letters.children) {
      const u = m.userData;
      const ph = (((beatPhase - u.i * 0.07) % 1) + 1) % 1;
      const bounce = playing ? Math.pow(clamp(1 - ph * 2.2), 3) : 0;
      m.position.y = (u.line ? 0.02 : 0) + bounce * 0.03 * (0.5 + level) + Math.sin(t * 1.3 + u.i * 0.5) * 0.004;
      m.rotation.y = Math.sin(t * 0.9 + u.i * 0.45) * 0.12;
      m.rotation.z = Math.sin(t * 0.7 + u.i) * 0.03;
      const s = 1 + bounce * 0.08;
      m.scale.set(s, s, s);
      tmpC.copy(c1).lerp(c2, 0.5 + 0.5 * Math.sin(t * 0.8 + u.i * 0.35));
      m.material.emissive.copy(tmpC);
      m.material.emissiveIntensity = 0.25 + bounce * 1.1 + flash * 0.5;
    }

    // camera: eases towards where it was dragged, with a slow drift
    view.yaw += (view.ty - view.yaw) * 0.08;
    view.pitch += (view.tp - view.pitch) * 0.08;
    const yaw = view.yaw + Math.sin(t * 0.11) * 0.012;
    const pitch = BASE_PITCH + view.pitch;
    placeSlot();
    // fit: the top of the screen housing sits just under the YouTube player, and the front of the unit stays in
    // view (step back a little if it would not)
    const ch = renderer.domElement.clientHeight || 1;
    if (camera.view && camera.view.enabled) camera.clearViewOffset(); // measure without last frame's shift
    // start close and step back until the whole unit fits: as big as the window allows
    let k = (camera.aspect < 1.2 ? 1.25 : 1) * 0.72, shift = 0;
    const cwid = renderer.domElement.clientWidth || 1;
    for (let i = 0; i < 16; i++) {
      const dist = DIST * k;
      camera.position.set(TARGET.x + Math.sin(yaw) * Math.cos(pitch) * dist, TARGET.y + Math.sin(pitch) * dist, TARGET.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.lookAt(TARGET);
      camera.updateMatrixWorld();
      const py = (o, v) => (1 - fitV.copy(v).applyMatrix4(o.matrixWorld).project(camera).y) / 2 * ch;
      shift = Math.max(0, slotBottom + 14 - py(scrG, fitTop));
      const sx = (1 + fitV.copy(fitSide).applyMatrix4(unit.matrixWorld).project(camera).x) / 2 * cwid;
      if (py(unit, fitFront) + shift < ch - 40 && sx < cwid - 24) break;
      k *= 1.04;
    }
    shift = Math.round(shift);
    lastShift = shift;
    if (shift) {
      const cw = renderer.domElement.clientWidth || 1;
      camera.setViewOffset(cw, ch, 0, -shift, cw, ch);
    }

    // hover: the pointer turns into a hand over anything that can be played, with its name
    if (hover && !drag && frameN % 2 === 0) {
      const m = pick(hover);
      canvas.style.cursor = m ? 'pointer' : 'grab';
      if (m) showTip(hover, m.userData.ctl.label);
      else tip.hidden = true;
    }

    if (bloomOn) composer.render(dt);
    else renderer.render(scene, camera);

    // keep it smooth: if frames take too long, draw fewer pixels, then drop the glow and the shadows
    if (dt > 0.026) slowFor++;
    else slowFor = Math.max(0, slowFor - 1);
    if (slowFor > 90) {
      slowFor = 0;
      if (dpr > 1) { dpr = Math.max(1, dpr - 0.25); resize(); }
      else if (bloomOn) bloomOn = false;
      else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; key.castShadow = false; }
    }
  }

  resize();
  return {
    start() {
      if (running) return;
      running = true;
      slotKey = '';
      resize();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      slot.style.cssText = '';
      tip.hidden = true;
    },
    // for testing
    debug: { scene, camera, renderer, pick, pickables, get quality() { return { dpr, bloomOn, shadows: renderer.shadowMap.enabled }; }, frame: () => frame(performance.now()) },
  };
}
