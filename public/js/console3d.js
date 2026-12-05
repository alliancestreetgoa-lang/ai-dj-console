// The 3D DJ console: a club booth drawn live in the browser with three.js.
// Two players and a four-channel mixer laid out like the club standard (player 329 x 453 mm, jog wheel 206 mm,
// eight cue pads under the screen; mixer about 407 x 458 mm), a sampler for the pads and the DJ moves, and a
// synth with a mini keyboard for the Hybrid DJ instruments. No brand names or logos.
// Behind the booth: an LED wall (YouTube's player sits on it as a flat page element, never covered), moving-head
// "intelligent" lights, lasers, and the DJ type in animated 3D letters.
// Nothing here makes sound or decides anything: every control calls the same code as the classic console, and
// everything shown is read from the classic console and the sound engine (they keep running, hidden).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020207);
  scene.fog = new THREE.FogExp2(0x040309, 0.085);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.14;
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 60);
  const HOME = { yaw: 0, pitch: 0 };
  const view = { yaw: 0, pitch: 0, ty: 0, tp: 0 };
  const TARGET = new THREE.Vector3(0, 0.3, -0.62);
  const DIST = 2.55;
  const BASE_PITCH = 0.385; // radians down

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
  function unitBody(w, d, hF, hB) {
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
    g.position.set(0, (hF + hB) / 2 + BEVEL / Math.cos(Math.atan2(hB - hF, d)), 0);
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
      new THREE.PlaneGeometry(w - 0.004, d - 0.004),
      new THREE.MeshPhysicalMaterial({ map: t, metalness: 0.55, roughness: 0.62, roughnessMap: br, bumpMap: br, bumpScale: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.35 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.0006;
    m.receiveShadow = true;
    top.add(m);
    // brushed aluminium trim along the four edges of the face plate
    const tw = 0.0035, th = 0.0018;
    for (const [px, pz, sx, sz] of [[0, -d / 2 + tw / 2, w, tw], [0, d / 2 - tw / 2, w, tw], [-w / 2 + tw / 2, 0, tw, d], [w / 2 - tw / 2, 0, tw, d]]) {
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
    x.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;
    x.fillStyle = color;
    x.fillText(text, px, py);
  };
  // a rubber pad with its name printed on it, lit from inside
  function pad(top, px, pz, w, d, color, name, key, ctl) {
    const c = mkCanvas(256, Math.round((256 * d) / w));
    const x = c.getContext('2d');
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    const g = x.createRadialGradient(c.width / 2, c.height / 2, 4, c.width / 2, c.height / 2, c.width * 0.75);
    g.addColorStop(0, 'rgba(255,255,255,.18)');
    g.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    x.shadowColor = 'rgba(0,0,0,.6)';
    x.shadowBlur = 4;
    const words = String(name).split(' ');
    const lines = words.length > 1 && name.length > 9 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [name];
    const fs = name.length > 11 ? 34 : 40;
    x.font = `700 ${fs}px "Helvetica Neue", Arial, sans-serif`;
    lines.forEach((ln, i) => x.fillText(ln, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * (fs + 3)));
    if (key) {
      x.font = '700 28px ui-monospace, Menlo, monospace';
      x.textAlign = 'right';
      x.fillStyle = 'rgba(255,255,255,.75)';
      x.fillText(key, c.width - 16, 24);
    }
    const t = tex(c);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x5a5a5a, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2, roughness: 0.62, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.55, sheen: 0.4, sheenRoughness: 0.6 });
    const m = new THREE.Mesh(printedTop(new RoundedBoxGeometry(w, 0.011, d, 4, 0.0042), 0.5, 0.06), mat);
    const well = new THREE.Mesh(new RoundedBoxGeometry(w + 0.005, 0.0016, d + 0.005, 2, 0.0025), mats.slot);
    well.position.set(px, 0.0008, pz);
    top.add(well);
    m.position.set(px, 0.0055, pz);
    m.castShadow = true;
    m.userData.ctl = ctl;
    m.userData.baseY = 0.0055;
    top.add(m);
    pickables.push(m);
    return m;
  }
  function knob(top, px, pz, r, ctl, capColor) {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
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
    const capM = new THREE.Mesh(new RoundedBoxGeometry(horizontal ? 0.018 : 0.013, 0.012, horizontal ? 0.013 : 0.018, 3, 0.0028), mats.fader);
    capM.castShadow = true;
    const line = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 0.0015 : 0.011, 0.0008, horizontal ? 0.011 : 0.0015), mats.white);
    line.position.y = 0.0062;
    capM.add(line);
    top.add(capM);
    if (ctl) {
      capM.userData.ctl = ctl;
      pickables.push(capM);
    }
    return {
      set(v) {
        v = clamp(v);
        if (horizontal) capM.position.set(px - len / 2 + v * len, 0.006, pz);
        else capM.position.set(px, 0.006, pz + len / 2 - v * len);
      },
    };
  }
  // a round or square push button with a light ring
  function button(top, px, pz, size, color, ctl, round = true) {
    const geo = round ? new THREE.CylinderGeometry(size / 2, size / 2, 0.007, 40) : new RoundedBoxGeometry(size, 0.007, size * 0.62, 2, 0.002);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c1d21, emissive: new THREE.Color(color), emissiveIntensity: 0.12, roughness: 0.5, metalness: 0.2 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, 0.0035, pz);
    m.castShadow = true;
    if (round) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(size / 2 + 0.0012, 0.0011, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.0045;
      m.add(ring);
      m.userData.ring = ring;
    }
    m.userData.baseY = 0.0035;
    m.userData.color = new THREE.Color(color);
    top.add(m);
    if (ctl) {
      m.userData.ctl = ctl;
      pickables.push(m);
    }
    return m;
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
  const table = new THREE.Mesh(new RoundedBoxGeometry(2.24, 0.05, 0.74, 3, 0.012), mats.table);
  table.position.set(0, -0.025, 0.02);
  table.receiveShadow = true;
  booth.add(table);
  const edge = new THREE.Mesh(new RoundedBoxGeometry(2.25, 0.012, 0.012, 2, 0.004), trimMat);
  edge.position.set(0, -0.006, 0.392);
  booth.add(edge);
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.92, 0.66), new THREE.MeshStandardMaterial({ color: 0x08080a, metalness: 0.4, roughness: 0.6 }));
  front.position.set(0, -0.5, 0.02);
  booth.add(front);
  // LED strips along both long edges of the booth (theme colour)
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
  for (const z of [0.39, -0.35]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.008, 0.008), stripMat);
    s.position.set(0, -0.056, z);
    booth.add(s);
  }

  // --- the two players ---
  const PW = 0.329, PD = 0.453, PHF = 0.064, PHB = 0.118;
  const decks = {};
  for (const n of ['A', 'B']) {
    const unit = new THREE.Group();
    unit.position.set(n === 'A' ? -0.385 : 0.385, 0, 0);
    booth.add(unit);
    unit.add(unitBody(PW, PD, PHF, PHB));
    contactShadow(unit, PW, PD);
    const top = topOf(unit, PD, PHF, PHB);
    plate(top, PW, PD, (x, X, Z) => {
      label(x, 'DECK ' + n, X(0.098), Z(0.206), 30, 800, '#ffffff');
      label(x, 'HOT CUE', X(0), Z(-0.069), 18);
      label(x, 'PLAY / STOP', X(-0.128), Z(0.1615), 11, 700);
      label(x, 'MIX NOW', X(-0.128), Z(0.1115), 11, 700);
      label(x, 'TEMPO', X(0.143), Z(0.006), 16);
      label(x, 'LOOP', X(-0.143), Z(-0.042), 15);
      label(x, 'BEAT JUMP', X(0.12), Z(-0.042), 15);
      x.lineWidth = 3;
      x.beginPath();
      x.arc(X(0), Z(0.085), 0.112 * PX, 0, Math.PI * 2);
      x.stroke();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2;
        const r0 = 0.114 * PX;
        const r1 = (i % 5 ? 0.117 : 0.121) * PX;
        x.beginPath();
        x.moveTo(X(0) + Math.cos(a) * r0, Z(0.085) + Math.sin(a) * r0);
        x.lineTo(X(0) + Math.cos(a) * r1, Z(0.085) + Math.sin(a) * r1);
        x.stroke();
      }
    });
    const scr = screen(top, 0, -0.147, 0.222, 0.124, 900, 504, 0.1);
    const cues = CUE_COLORS.map((c, i) => button(top, -0.0945 + i * 0.027, -0.054, 0.022, c, null, false));
    // jog wheel: metal ring, glossy platter with grooves, the round display in the middle, a light ring around it
    const jog = new THREE.Group();
    jog.position.set(0, 0, 0.085);
    top.add(jog);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.105, 0.014, 96, 1, true), mats.chrome);
    ring.position.y = 0.007;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.107, 0.107, 0.003, 96), mats.slot);
    base.position.y = 0.0015;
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
      x.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        x.beginPath();
        x.arc(256 + Math.cos(a) * 232, 256 + Math.sin(a) * 232, 5, 0, Math.PI * 2);
        x.fill();
      }
    }
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 96), [new THREE.MeshPhysicalMaterial({ color: 0x0a0a0b, metalness: 0.6, roughness: 0.3 }), new THREE.MeshPhysicalMaterial({ map: tex(grooves), metalness: 0.4, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }), mats.black]);
    platter.position.y = 0.008;
    platter.castShadow = true;
    const disp = mkCanvas(256, 256);
    const dispT = tex(disp);
    const dm = new THREE.Mesh(new THREE.CircleGeometry(0.037, 64), new THREE.MeshBasicMaterial({ map: dispT, toneMapped: false }));
    dm.rotation.x = -Math.PI / 2;
    dm.position.y = 0.0145;
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.0395, 0.0018, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    ledRing.rotation.x = -Math.PI / 2;
    ledRing.position.y = 0.0145;
    platter.add(dm);
    dm.position.y = 0.0065;
    jog.add(base, ring, platter, ledRing);
    platter.userData.ctl = { kind: 'jog', deck: n, label: `Deck ${n} jog wheel: it turns with the song` };
    pickables.push(platter);
    const play = button(top, -0.128, 0.187, 0.032, '#2bff7a', { kind: 'play', label: 'Play / Stop the set' });
    const cue = button(top, -0.128, 0.134, 0.032, '#ff9a1a', { kind: 'mix', label: 'Mix now: the AI DJ mixes into the next song' });
    const tempo = fader(top, 0.143, 0.1, 0.13, false, { kind: 'tempo', label: 'Tempo: shows the speed the AI DJ has set' });
    for (let i = 0; i < 4; i++) button(top, i < 2 ? -0.152 + i * 0.022 : 0.11 + (i - 2) * 0.022, -0.025, 0.017, '#4da3ff', null, false);
    decks[n] = { unit, top, scr, cues, platter, disp, dispT, ledRing, play, cue, tempo, key: '' };
  }

  // --- the mixer ---
  const MW = 0.407, MD = 0.458, MHF = 0.072, MHB = 0.104;
  const mixer = new THREE.Group();
  booth.add(mixer);
  mixer.add(unitBody(MW, MD, MHF, MHB));
  contactShadow(mixer, MW, MD);
  const mtop = topOf(mixer, MD, MHF, MHB);
  const CHX = [-0.0825, -0.0275, 0.0275, 0.0825];
  const CH_NAME = ['DECK A', 'DECK B', 'AI BEAT', 'HYBRID'];
  plate(mtop, MW, MD, (x, X, Z) => {
    CHX.forEach((cx, i) => {
      label(x, String(i + 1), X(cx), Z(-0.214), 22, 800, '#fff');
      ['TRIM', 'HI', 'MID', 'LOW', 'COLOR'].forEach((t, k) => label(x, t, X(cx), Z(-0.198 + k * 0.043 + 0.028), 12));
      label(x, CH_NAME[i], X(cx), Z(0.183), 12, 700);
      x.fillStyle = 'rgba(201,206,216,.5)';
      for (let k = 0; k <= 10; k++) x.fillRect(X(cx - 0.014), Z(0.06 + k * 0.01) - 1, 0.005 * PX, 2);
    });
    label(x, 'MASTER', X(-0.168), Z(-0.012), 13);
    label(x, 'BOOTH', X(-0.168), Z(0.048), 13);
    label(x, 'REC', X(-0.168), Z(0.11), 13, 700, '#ff8080');
    label(x, 'PHONES', X(-0.168), Z(0.17), 13);
    label(x, 'BEAT FX', X(0.168), Z(-0.214), 14, 700);
    label(x, 'BEAT', X(0.168), Z(-0.12), 12);
    label(x, 'LEVEL', X(0.148), Z(-0.06), 12);
    label(x, 'TIME', X(0.188), Z(-0.06), 12);
    label(x, 'MIX NOW', X(0.168), Z(0.205), 13, 700);
    label(x, 'A', X(-0.07), Z(0.214), 16, 800);
    label(x, 'B', X(0.07), Z(0.214), 16, 800);
    label(x, 'CROSSFADER', X(0), Z(0.226), 11);
  });
  const mk = {};
  CHX.forEach((cx, i) => {
    ['trim', 'hi', 'mid', 'low', 'color'].forEach((t, k) => {
      const kk = knob(mtop, cx, -0.198 + k * 0.043, t === 'color' ? 0.0125 : 0.011, null, t === 'color' ? 0x9aa3b5 : null);
      kk.set(0.5);
      mk[i + t] = kk;
    });
    button(mtop, cx, 0.033, 0.022, '#ff9a1a', null, false);
    mk[i + 'fader'] = fader(mtop, cx, 0.11, 0.1, false);
    mk[i + 'meter'] = meter(mtop, cx + 0.017, 0.06, 0.16, 15);
  });
  const xf = fader(mtop, 0, 0.205, 0.12, true, { kind: 'xf', label: 'Crossfader: follows the mix' });
  const master = knob(mtop, -0.168, -0.035, 0.012, { kind: 'range', sel: '#vol', min: 0, max: 1, label: 'Master volume (drag up or down)' });
  knob(mtop, -0.168, 0.025, 0.011).set(0.6);
  const rec = button(mtop, -0.168, 0.09, 0.024, '#ff3b30', { kind: 'rec', label: 'Record the set' });
  knob(mtop, -0.168, 0.15, 0.011).set(0.55);
  const masterL = meter(mtop, -0.176, -0.205, -0.07, 12, 0.004);
  const masterR = meter(mtop, -0.16, -0.205, -0.07, 12, 0.004);
  const fxScr = screen(mtop, 0.168, -0.176, 0.07, 0.04, 360, 206, 0.05);
  const beatLeds = [0, 1, 2, 3].map((i) => button(mtop, 0.147 + i * 0.014, -0.135, 0.01, '#ffffff', null, false));
  knob(mtop, 0.148, -0.085, 0.011).set(0.7);
  knob(mtop, 0.188, -0.085, 0.011).set(0.4);
  const mixBtn = button(mtop, 0.168, 0.17, 0.04, '#ff3fa4', { kind: 'mix', label: 'Mix now: the AI DJ mixes into the next song' });

  // --- the sampler: the pads in four rows, the DJ moves below them ---
  const SW = 0.4, SD = 0.33, SHF = 0.034, SHB = 0.05;
  const sampler = new THREE.Group();
  sampler.position.set(-0.8, 0, 0.06);
  booth.add(sampler);
  sampler.add(unitBody(SW, SD, SHF, SHB));
  contactShadow(sampler, SW, SD);
  const stop = topOf(sampler, SD, SHF, SHB);
  const PITCH = 0.056;
  const colX = (i) => (i - 2.5) * PITCH;
  const rowZ = [-0.083, -0.027, 0.029, 0.085, 0.145];
  plate(stop, SW, SD, (x, X, Z) => {
    label(x, 'SAMPLER', X(-0.155), Z(-0.148), 22, 800, '#fff');
    label(x, 'DJ PADS', X(-0.155), Z(-0.128), 13);
    PAD_ROWS.forEach(([name], r) => {
      x.save();
      x.translate(X(-0.185), Z(rowZ[r]));
      x.rotate(-Math.PI / 2);
      label(x, name.toUpperCase(), 0, 0, 11, 700, ROW_COLOR[r]);
      x.restore();
    });
    x.save();
    x.translate(X(-0.185), Z(rowZ[4]));
    x.rotate(-Math.PI / 2);
    label(x, 'DJ MOVES', 0, 0, 11, 700, MOVE_COLOR);
    x.restore();
    label(x, 'BRASS LEVEL', X(colX(4)), Z(rowZ[3] + 0.032), 11);
    label(x, 'SHIFT = STOP', X(colX(5)), Z(rowZ[3] + 0.032), 11);
  });
  const sScr = screen(stop, 0.07, -0.135, 0.15, 0.036, 600, 144);
  const padMeshes = {};
  PAD_ROWS.forEach(([, list], r) => {
    list.forEach(([id, name, key], i) => {
      padMeshes[id] = pad(stop, colX(i), rowZ[r], 0.047, 0.047, ROW_COLOR[r], name, key, { kind: 'pad', id, label: `${name} (key ${key})${['horn', 'trumpet'].includes(id) ? ': hold for a long blast' : ''}` });
    });
  });
  const brass = knob(stop, colX(4), rowZ[3] - 0.004, 0.014, { kind: 'range', sel: '#brass-level', min: 0, max: 150, label: 'Horn & brass level (drag up or down)' }, 0xe8c26a);
  const shiftBtn = button(stop, colX(5), rowZ[3] - 0.004, 0.03, '#ffffff', { kind: 'shift', label: 'Shift: the next pad you press stops instead' }, false);
  const moveMeshes = {};
  MOVES.forEach(([id, name, key], i) => {
    moveMeshes[id] = pad(stop, colX(i), rowZ[4], 0.047, 0.034, MOVE_COLOR, name, key, { kind: 'move', id, label: `DJ move: ${name} (key ${key})` });
  });

  // --- the synth: the Hybrid DJ's live instruments and a mini keyboard ---
  const YW = 0.42, YD = 0.26, YHF = 0.04, YHB = 0.06;
  const synth = new THREE.Group();
  synth.position.set(0.81, 0, 0.1);
  booth.add(synth);
  synth.add(unitBody(YW, YD, YHF, YHB));
  contactShadow(synth, YW, YD);
  const ytop = topOf(synth, YD, YHF, YHB);
  plate(ytop, YW, YD, (x, X, Z) => {
    label(x, 'HYBRID', X(-0.168), Z(-0.112), 22, 800, '#fff');
    label(x, 'LIVE INSTRUMENTS', X(-0.152), Z(-0.094), 11);
    label(x, 'LIVE ON/OFF', X(0.112), Z(-0.112), 11);
    label(x, 'AI / YOU', X(0.17), Z(-0.112), 11);
    ['CUTOFF', 'RESO', 'DRIVE', 'DELAY'].forEach((t, i) => label(x, t, X(0.06 + i * 0.044), Z(0.0), 10));
  });
  const yScr = screen(ytop, -0.035, -0.095, 0.11, 0.03, 520, 142);
  const hyOn = button(ytop, 0.112, -0.083, 0.026, '#ff3b30', { kind: 'click', sel: '#hy-on', label: 'Live instruments on or off' });
  const hyMode = button(ytop, 0.17, -0.083, 0.026, '#4da3ff', { kind: 'click', sel: '#hy-mode', label: 'AI plays the instruments, or you do' });
  const hyMeshes = {};
  HYBRID_ORDER.forEach((id, i) => {
    hyMeshes[id] = pad(ytop, -0.17 + i * 0.054, -0.03, 0.046, 0.04, HY_COLOR, HYBRID[id].name, String([7, 8, 9, 0][i]), { kind: 'hy', id, label: `${HYBRID[id].name} (key ${[7, 8, 9, 0][i]}): click for the next pattern` });
  });
  ['#ffb020', '#ffb020', '#ff5a3c', '#4da3ff'].forEach((c, i) => knob(ytop, 0.06 + i * 0.044, -0.028, 0.011, null, c).set(0.35 + i * 0.1));
  const keys = [];
  const KW = 0.046;
  NOTE_LABELS.forEach((lab, i) => {
    const kx = -0.184 + i * (KW + 0.002);
    const c = mkCanvas(64, 192);
    const x = c.getContext('2d');
    x.fillStyle = '#c9c9c4';
    x.fillRect(0, 0, 64, 192);
    x.fillStyle = '#555';
    x.font = '700 22px ui-monospace, Menlo, monospace';
    x.textAlign = 'center';
    x.fillText(lab, 32, 172);
    const t = tex(c);
    const m = new THREE.Mesh(printedTop(new RoundedBoxGeometry(KW, 0.014, 0.085, 3, 0.0025), 0.5, 0.97), new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.4, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: new THREE.Color(HY_COLOR), emissiveIntensity: 0 }));
    m.position.set(kx + KW / 2 - 0.0, 0.007, 0.07);
    m.castShadow = true;
    m.userData.ctl = { kind: 'note', n: i, label: `Note ${i + 1} (key ${lab})` };
    m.userData.baseY = 0.007;
    ytop.add(m);
    pickables.push(m);
    keys.push(m);
    if ([0, 1, 3, 4, 5].includes(i)) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.012, 0.05, 2, 0.002), mats.black);
      b.position.set(kx + KW + 0.001, 0.019, 0.05);
      ytop.add(b);
    }
  });

  // ---------- the club: LED wall, intelligent lights, lasers ----------
  const WALL_W = 2.0, WALL_H = WALL_W * (9 / 16);
  const wallZ = -2.2, wallY = 0.56;
  const wallU = {
    uT: { value: 0 }, uL: { value: 0 }, uB: { value: 0 },
    uC1: { value: new THREE.Color(0x00e5ff) }, uC2: { value: new THREE.Color(0x7c4dff) },
  };
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(WALL_W, WALL_H),
    new THREE.ShaderMaterial({
      uniforms: wallU,
      toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT, uL, uB; uniform vec3 uC1, uC2; varying vec2 vUv;
        void main(){
          vec2 grid = vec2(176.0, 99.0);
          vec2 cell = floor(vUv * grid); vec2 f = fract(vUv * grid) - 0.5;
          vec2 p = (cell + 0.5) / grid - 0.5; p.x *= 16.0 / 9.0;
          float r = length(p); float a = atan(p.y, p.x);
          float rings = sin(r * 26.0 - uT * 2.6 - uB * 1.5) * 0.5 + 0.5;
          float rays = sin(a * 6.0 + uT * 0.5 + sin(uT * 0.3) * 2.0) * 0.5 + 0.5;
          float v = smoothstep(0.45, 1.0, rings * 0.65 + rays * 0.45) * (0.28 + uL * 0.9);
          vec3 col = mix(uC2, uC1, rings) * v * 1.35 + uC1 * uB * 0.12 * (1.0 - r);
          float led = smoothstep(0.5, 0.28, length(f));
          gl_FragColor = vec4(col * led, 1.0);
        }`,
    })
  );
  wall.position.set(0, wallY, wallZ);
  scene.add(wall);
  const wallFrame = new THREE.Mesh(new THREE.BoxGeometry(WALL_W + 0.08, WALL_H + 0.08, 0.06), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.6, metalness: 0.4 }));
  wallFrame.position.set(0, wallY, wallZ - 0.035);
  scene.add(wallFrame);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ color: 0x010102, roughness: 0.95, envMapIntensity: 0 }));
  back.position.set(0, 1.5, -2.45);
  scene.add(back);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 0.7, metalness: 0.1, envMapIntensity: 0.03 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.96;
  floor.receiveShadow = true;
  scene.add(floor);
  // truss above and two towers either side of the wall
  const trussBar = (len, x, y, z, vertical) => {
    const g = new THREE.Group();
    for (const [dx, dz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, len, 8), mats.truss);
      tube.position.set(vertical ? dx : 0, vertical ? 0 : dx, dz);
      if (!vertical) tube.rotation.z = Math.PI / 2;
      g.add(tube);
    }
    const seg = 0.3;
    const n = Math.floor(len / seg);
    const brace = new THREE.CylinderGeometry(0.007, 0.007, Math.hypot(seg, 0.24), 6);
    const ang = Math.atan2(0.24, seg);
    for (let i = 0; i < n; i++) {
      const p = -len / 2 + (i + 0.5) * seg;
      for (const face of [-0.12, 0.12]) {
        const b = new THREE.Mesh(brace, mats.truss);
        if (vertical) { b.position.set(0, p, face); b.rotation.z = (i % 2 ? 1 : -1) * ang; }
        else { b.position.set(p, 0, face); b.rotation.z = Math.PI / 2 + (i % 2 ? 1 : -1) * ang; }
        g.add(b);
      }
    }
    g.position.set(x, y, z);
    scene.add(g);
  };
  trussBar(4.2, 0, 1.78, -2.1, false);
  trussBar(2.75, -1.85, 0.4, -2.1, true);
  trussBar(2.75, 1.85, 0.4, -2.1, true);

  // beams: a soft cone of light in the haze, brightest at the lens
  const beamMat = (color) =>
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ vY = uv.y; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uI; varying float vY; varying vec3 vN; varying vec3 vV;
        void main(){ float along = pow(vY, 2.2); float edge = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); gl_FragColor = vec4(uColor, uI * along * edge * 0.42); }`,
    });
  const BEAM_LEN = 7;
  const beamGeo = new THREE.CylinderGeometry(0.02, 0.5, BEAM_LEN, 32, 1, true);
  beamGeo.translate(0, -BEAM_LEN / 2, 0);
  const heads = [];
  function movingHead(x, y, z, hang) {
    const base = new THREE.Group();
    base.position.set(x, y, z);
    if (hang) base.rotation.x = Math.PI;
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.07, 0.2, 2, 0.015), mats.side);
    const yoke = new THREE.Group();
    yoke.position.y = 0.04;
    for (const sx of [-0.1, 0.1]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.2, 0.08, 2, 0.01), mats.side);
      arm.position.set(sx, 0.1, 0);
      yoke.add(arm);
    }
    const head = new THREE.Group();
    head.position.y = 0.15;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.2, 24), mats.side);
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.y = -0.101;
    const beam = new THREE.Mesh(beamGeo, beamMat(0xffffff));
    beam.position.y = -0.1;
    beam.renderOrder = 5;
    head.add(can, lens, beam);
    yoke.add(head);
    base.add(foot, yoke);
    scene.add(base);
    const h = { base, yoke, head, beam, lensMat, i: heads.length, hang };
    heads.push(h);
    return h;
  }
  for (const sx of [-1, 1]) for (const y of [-0.45, 0.2, 0.85]) movingHead(sx * 1.85, y, -1.88, false).side = sx;
  for (let i = 0; i < 6; i++) movingHead(-1.5 + i * 0.6, 1.66, -1.9, true).side = 0;
  // lasers: thin lines fanning from the top of the wall, for the harder DJ types
  const laserGroup = new THREE.Group();
  laserGroup.position.set(0, 1.62, -2.0);
  scene.add(laserGroup);
  const laserMat = new THREE.MeshBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const lasers = [];
  for (let i = 0; i < 8; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0035, 9, 6, 1, true), laserMat);
    l.geometry.translate(0, -4.5, 0);
    laserGroup.add(l);
    lasers.push(l);
  }

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x30344a, 0x000000, 0.18));
  const key = new THREE.SpotLight(0xfff1e0, 20, 7, 0.75, 0.7, 2);
  key.position.set(0.1, 2.1, 1.0);
  key.target.position.set(0, 0, 0.0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  scene.add(key, key.target);
  const rimA = new THREE.PointLight(0x00e5ff, 2.5, 5, 2);
  rimA.position.set(-1.1, 0.55, -0.9);
  const rimB = new THREE.PointLight(0x7c4dff, 2.5, 5, 2);
  rimB.position.set(1.1, 0.55, -0.9);
  const wallLight = new THREE.DirectionalLight(0x00e5ff, 0.4);
  wallLight.position.set(0, 1, -3);
  wallLight.target.position.set(0, 0, 0.3);
  scene.add(rimA, rimB, wallLight, wallLight.target);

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
  letters.position.set(0, 0.07, -0.95);
  letters.rotation.x = -0.28;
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
  function drawPlayer(n, d, bpmText, t) {
    const { c, x } = decks[n].scr;
    const W = c.width, H = c.height;
    x.fillStyle = '#05070b';
    x.fillRect(0, 0, W, H);
    // header
    x.fillStyle = d.live ? c1s : '#2a2f3a';
    x.fillRect(0, 0, W, 64);
    x.fillStyle = d.live ? '#05060c' : '#cfd6e4';
    x.font = '800 40px "Helvetica Neue", Arial, sans-serif';
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    x.fillText(n, 22, 33);
    x.font = '700 30px "Helvetica Neue", Arial, sans-serif';
    let title = d.title;
    while (x.measureText(title).width > W - 260 && title.length > 4) title = title.slice(0, -2);
    if (title !== d.title) title += '…';
    x.fillText(title, 70, 33);
    x.textAlign = 'right';
    x.font = '700 26px ui-monospace, Menlo, monospace';
    x.fillText(d.live ? 'ON AIR' : d.on ? 'CUED' : '', W - 22, 33);
    // details
    x.textAlign = 'left';
    x.fillStyle = '#9aa3b8';
    x.font = '600 24px "Helvetica Neue", Arial, sans-serif';
    x.fillText(d.meta.join('  ·  ').slice(0, 64), 22, 92);
    // waveform: made from the song's name (YouTube's sound cannot be read), scrolling while it plays
    const seed = hash(d.title);
    const mid = 230;
    const pos = d.head >= 0 ? d.head : 0;
    for (let i = 0; i < W; i += 3) {
      const k = Math.floor(i / 3 + pos * 4000 + (d.live ? t * 18 : 0));
      const r = Math.abs(Math.sin(k * 0.37 + (seed % 97)) * Math.sin(k * 0.071 + (seed % 13)) + Math.sin(k * 0.013 + (seed % 7)) * 0.4);
      const kick = k % 8 < 2 ? 1 : 0.55;
      const h = (18 + r * 70) * kick * (d.on ? 1 : 0.25);
      x.fillStyle = k % 16 < 8 ? c1s : c2s;
      x.globalAlpha = i > W / 2 - 2 && i < W / 2 + 2 ? 1 : 0.85;
      x.fillRect(i, mid - h, 2, h * 2);
    }
    x.globalAlpha = 1;
    x.fillStyle = '#ff3b30';
    x.fillRect(W / 2 - 2, mid - 110, 4, 220);
    // the whole song
    let px = 22;
    const bw = W - 44;
    if (d.sections.length) {
      for (const s of d.sections) {
        x.globalAlpha = Math.min(1, s.o + 0.25);
        x.fillStyle = s.c;
        x.fillRect(px, 380, (s.w / 100) * bw, 34);
        px += (s.w / 100) * bw;
      }
      x.globalAlpha = 1;
    } else {
      x.fillStyle = '#1b202a';
      x.fillRect(22, 380, bw, 34);
    }
    if (d.head >= 0) {
      x.fillStyle = '#fff';
      x.fillRect(22 + d.head * bw - 2, 372, 4, 50);
    }
    // footer: tempo and level
    x.fillStyle = '#cfd6e4';
    x.font = '800 34px ui-monospace, Menlo, monospace';
    x.fillText(bpmText, 22, 462);
    x.fillStyle = '#1b202a';
    x.fillRect(W - 300, 448, 278, 22);
    x.fillStyle = c1s;
    x.fillRect(W - 300, 448, 278 * clamp(d.level), 22);
    decks[n].scr.t.needsUpdate = true;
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
    const hit = ray.intersectObjects(pickables, false)[0];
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
      held.delete(e.pointerId);
    }
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('dblclick', () => {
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

  // ---------- the YouTube player's place: exactly over the LED wall ----------
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => new THREE.Vector3(sx * WALL_W * 0.5, wallY + sy * WALL_H * 0.5, wallZ));
  let slotKey = '';
  function placeSlot() {
    const r = canvas.getBoundingClientRect();
    // the largest upright box that stays inside the wall as it is seen (corners: bottom-left, bottom-right, top-right, top-left)
    const q = corners.map((c) => {
      const p = c.clone().project(camera);
      return [((p.x + 1) / 2) * r.width, ((1 - p.y) / 2) * r.height];
    });
    const x0 = Math.max(q[0][0], q[3][0]), x1 = Math.min(q[1][0], q[2][0]);
    const y0 = Math.max(q[2][1], q[3][1]), y1 = Math.min(q[0][1], q[1][1]);
    // keep 16:9 inside the wall's outline
    let w = x1 - x0, h = y1 - y0, left = x0, topY = y0;
    if (w / h > 16 / 9) { const nw = (h * 16) / 9; left += (w - nw) / 2; w = nw; } else { const nh = (w * 9) / 16; topY += (h - nh) / 2; h = nh; }
    const k = [left, topY, w, h].map((v) => Math.round(v)).join(',');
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
    camera.updateProjectionMatrix();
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
    for (const [n, d] of [['A', A], ['B', B]]) {
      const D = decks[n];
      D.platter.rotation.y = (-d.angle * Math.PI) / 180;
      D.ledRing.material.color.copy(d.live ? c1 : c2).multiplyScalar(d.live ? 2.2 : d.on ? 0.6 : 0.15);
      const pc = D.play.userData;
      pc.ring.material.color.copy(pc.color).multiplyScalar(d.live ? 2.4 : d.on ? (Math.sin(t * 6) > 0 ? 1.6 : 0.1) : 0.15);
      D.cue.userData.ring.material.color.copy(D.cue.userData.color).multiplyScalar(d.on && !d.live ? 1.8 : 0.25);
      D.cues.forEach((c, i) => (c.material.emissiveIntensity = d.live ? 0.25 + (Math.floor(beatPhase * 2) % 8 === i ? 2.2 : 0) : 0.15));
      D.tempo.set(0.5);
      const key = [d.title, d.meta.join('|'), d.live, d.on, Math.round(d.head * 400), Math.round(d.level * 30), bpmText, c1s].join('#');
      if ((frameN % 3 === n.charCodeAt(0) % 3 && key !== D.key) || (d.live && frameN % 3 === 0)) {
        D.key = key;
        drawPlayer(n, d, bpmText.replace('AI beat · ', ''), t);
        if (frameN % 30 === 0 || D.jogKey !== d.live + c1s) {
          D.jogKey = d.live + c1s;
          drawJog(n, d);
        }
      }
    }
    // mixer: knobs and faders follow the classic console
    mk['0low'].set(knobV('A-low'));
    mk['0color'].set(knobV('A-hp'));
    mk['1low'].set(knobV('B-low'));
    mk['1color'].set(knobV('B-hp'));
    mk['2low'].set(0.5 + 0.08 * Math.sin(t * 0.7));
    const fxOnLvl = Object.keys(padMeshes).some((id) => hasCls('#pad-' + id, 'lit')) ? 1 : 0;
    mk['3color'].set(0.5 + fxOnLvl * 0.35);
    mk['0fader'].set(A.on ? Math.max(0.15, A.level) : 0);
    mk['1fader'].set(B.on ? Math.max(0.15, B.level) : 0);
    mk['2fader'].set(engine.br ? 0.85 : 0);
    mk['3fader'].set(engine.hy && engine.hy.on ? 0.8 : 0);
    mk['0meter'].set(A.live || A.level ? A.level * (0.7 + 0.3 * onBeat) : 0);
    mk['1meter'].set(B.live || B.level ? B.level * (0.7 + 0.3 * onBeat) : 0);
    mk['2meter'].set(engine.br || engine.playing ? level * (0.6 + 0.4 * onBeat) : 0);
    mk['3meter'].set(engine.hy && engine.hy.on && playing ? level * 0.8 * onBeat : 0);
    masterL.set(playing ? level * (0.75 + 0.25 * onBeat) : 0);
    masterR.set(playing ? level * (0.72 + 0.28 * Math.pow(1 - ((beatPhase + 0.06) % 1), 6)) : 0);
    const xv = parseFloat(($('#xf') || { style: {} }).style.left);
    xf.set(Number.isFinite(xv) ? xv / 100 : 0.5);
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
      if (sc) x.drawImage(sc, 0, 30, c.width, c.height - 40);
      x.fillStyle = '#cfd6e4';
      x.font = '700 24px "Helvetica Neue", Arial, sans-serif';
      x.textAlign = 'left';
      x.textBaseline = 'top';
      x.fillText(bpmText || '— BPM', 10, 4);
      tt.needsUpdate = true;
    }

    // pads, moves and instruments light up the same way as on the classic console
    const pressDepth = (m) => {
      const since = now - (m.userData.down || -1e9);
      return since < 140 ? 0.004 : 0;
    };
    for (const id in padMeshes) {
      const m = padMeshes[id];
      const el = $('#pad-' + id);
      const isLit = el && el.classList.contains('lit');
      const isHit = el && el.classList.contains('hit');
      const isWait = el && el.classList.contains('wait');
      if (isHit) m.userData.down = Math.max(m.userData.down || 0, now - 20);
      m.material.emissiveIntensity = isHit ? 2.6 : isWait ? (Math.sin(t * 30) > 0 ? 2 : 0.2) : isLit ? 1.5 : 0.2;
      m.position.y = m.userData.baseY - pressDepth(m) - (isLit ? 0.0015 : 0);
    }
    for (const id in moveMeshes) {
      const m = moveMeshes[id];
      const el = $('#mv-' + id);
      if (el && el.classList.contains('hit')) m.userData.down = now - 20;
      m.material.emissiveIntensity = el && el.classList.contains('lit') ? 1.6 : el && el.classList.contains('hit') ? 2.4 : 0.2;
      m.position.y = m.userData.baseY - pressDepth(m);
    }
    const hy = engine.hy || {};
    for (const id of HYBRID_ORDER) {
      const m = hyMeshes[id];
      const el = $('#hy-' + id);
      const on = hy.on && hy.parts && hy.parts[id] && hy.parts[id].on;
      m.material.emissiveIntensity = !hy.on ? 0.05 : el && el.classList.contains('lit') ? 1.8 : on ? 0.6 : 0.12;
      m.position.y = m.userData.baseY - pressDepth(m);
    }
    keys.forEach((m, i) => {
      const since = now - keyDown[i];
      const down = since < 180;
      m.position.y = m.userData.baseY - (down ? 0.004 : 0);
      m.rotation.x = down ? 0.05 : 0;
      m.material.emissiveIntensity = down ? 1.2 : 0;
    });
    hyOn.userData.ring.material.color.copy(hyOn.userData.color).multiplyScalar(hy.on ? 2.2 : 0.2);
    hyMode.userData.ring.material.color.copy(hyMode.userData.color).multiplyScalar(hy.on ? (hy.ai ? 2 : 0.5) : 0.15);
    shiftBtn.material.emissiveIntensity = shiftLatch ? 2.5 : 0.1;
    for (const b of [...decks.A.cues, ...decks.B.cues, ...beatLeds]) b.position.y = b.userData.baseY;
    if (frameN % 10 === 0) {
      const lastPad = Object.keys(padMeshes).find((id) => hasCls('#pad-' + id, 'lit'));
      const name = lastPad ? PAD_ROWS.flatMap((r) => r[1]).find((p) => p[0] === lastPad)[1] : shiftLatch ? 'SHIFT: next pad stops' : 'Ready';
      drawSmall(sScr, [name.toUpperCase(), `Brass ${br ? br.value : 100}%`], c1s);
      const parts = HYBRID_ORDER.filter((id) => hy.parts && hy.parts[id] && hy.parts[id].on).map((id) => HYBRID[id].name.split(' ')[0]);
      drawSmall(yScr, [hy.on ? (hy.ai ? 'LIVE · AI PLAYS' : 'LIVE · YOU PLAY') : 'LIVE: OFF', hy.on ? parts.join(' · ') || 'nothing playing yet' : 'press LIVE ON/OFF'], hy.on ? HY_COLOR : '#6b7385');
    }

    // the club
    if (frameN % 30 === 2) {
      wallU.uC1.value.copy(c1);
      wallU.uC2.value.copy(c2);
      stripMat.color.copy(c1).multiplyScalar(1.6);
      rimA.color.copy(c1);
      rimB.color.copy(c2);
    }
    wallU.uT.value = t;
    wallU.uL.value = playing ? level : 0.05;
    wallU.uB.value = playing ? onBeat : 0;
    wallLight.color.copy(c1).lerp(c2, 0.5 + 0.5 * Math.sin(t * 0.5));
    wallLight.intensity = 0.12 + energy * 0.3;
    rimA.intensity = 0.6 + energy * 2.2 * (0.6 + 0.4 * onBeat);
    rimB.intensity = 0.6 + energy * 2.2 * (0.6 + 0.4 * Math.pow(1 - ((beatPhase + 0.5) % 1), 6));
    if (Math.floor(beatPhase / 8) !== pattern) {
      pattern = Math.floor(beatPhase / 8);
      flash = 1;
    }
    flash *= 0.9;
    const pat = pattern % 4;
    const sp = (beatPhase / 4) * Math.PI;
    for (const h of heads) {
      const k = h.i;
      let pan, tilt;
      if (h.side) {
        // side towers: sweep across the room
        if (pat === 0) { pan = Math.sin(sp + k * 0.6) * 0.9; tilt = 0.9 + Math.sin(sp * 0.5 + k) * 0.35; }
        else if (pat === 1) { pan = -h.side * (0.6 + Math.sin(sp) * 0.5); tilt = 1.1 + 0.3 * Math.sin(sp * 2 + k); }
        else if (pat === 2) { pan = Math.sin(sp * 2 + k) * 0.5 - h.side * 0.5; tilt = 0.7 + Math.cos(sp * 2 + k) * 0.4; }
        else { pan = -h.side * 0.9 + Math.sin(sp + k) * 0.15; tilt = 1.35 + Math.sin(sp * 4 + k * 0.4) * 0.12; }
        h.yoke.rotation.y = pan * h.side;
        h.head.rotation.x = -tilt;
      } else {
        // the hanging row: fans and waves over the crowd
        const j = k - 6 - 2.5;
        if (pat === 0) { pan = 0; tilt = 0.45 + j * 0.16 * Math.sin(sp); }
        else if (pat === 1) { pan = Math.sin(sp * 2 + j) * 0.6; tilt = 0.6; }
        else if (pat === 2) { pan = j * 0.12; tilt = 0.35 + 0.35 * Math.sin(sp * 2 + j * 0.8); }
        else { pan = Math.sin(sp + j * 0.5) * 0.4; tilt = 0.9 - Math.abs(j) * 0.1; }
        h.yoke.rotation.y = pan;
        h.head.rotation.x = -0.55 - tilt * 0.6;
      }
      const useC = (k + pattern) % 2 ? c1 : c2;
      const strobe = pat === 3 && (style.traits && style.traits.Energy >= 8) ? (Math.floor(beatPhase * 4) % 2 ? 1 : 0.2) : 1;
      const inten = playing ? (0.35 + energy * 0.9) * (0.65 + 0.35 * (h.side ? onBeat : Math.pow(1 - ((beatPhase + k * 0.125) % 1), 4))) * strobe : 0.1;
      tmpC.copy(useC).lerp(new THREE.Color(0xffffff), flash * 0.6);
      h.beam.material.uniforms.uColor.value.copy(tmpC);
      h.beam.material.uniforms.uI.value = inten;
      h.lensMat.color.copy(tmpC).multiplyScalar(0.4 + inten * 3);
    }
    const laserOn = playing && ['techno', 'trance', 'psytrance', 'festival', 'hardstyle', 'dubstep', 'dnb'].includes(style.id);
    laserGroup.visible = laserOn;
    if (laserOn) {
      laserMat.color.setHSL((t * 0.03) % 1 < 0.5 ? 0.33 : 0.0, 1, 0.5);
      laserMat.opacity = 0.25 + 0.4 * onBeat * level;
      lasers.forEach((l, i) => {
        const j = i - 3.5;
        l.rotation.z = j * (0.13 + 0.07 * Math.sin(sp * 0.5));
        l.rotation.x = -(1.45 + 0.06 * Math.sin(sp + i * 0.2));
      });
    }
    // the letters: a wave runs through them on every beat; colours drift between the DJ type's two colours
    for (const m of letters.children) {
      const u = m.userData;
      const ph = (((beatPhase - u.i * 0.07) % 1) + 1) % 1;
      const bounce = playing ? Math.pow(clamp(1 - ph * 2.2), 3) : 0;
      m.position.y = (u.line ? 0.02 : 0) + bounce * (u.line ? 0.035 : 0.05) * (0.5 + level) + Math.sin(t * 1.3 + u.i * 0.5) * 0.006;
      m.rotation.y = Math.sin(t * 0.9 + u.i * 0.45) * 0.18;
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
    const dist = DIST * (camera.aspect < 1.2 ? 1.25 : 1);
    camera.position.set(TARGET.x + Math.sin(yaw) * Math.cos(pitch) * dist, TARGET.y + Math.sin(pitch) * dist, TARGET.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(TARGET);
    placeSlot();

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
