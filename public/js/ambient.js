// The page's motion around the console (theme.css): a neural network drawn behind the page that pulses with the BPM
// and lights up near the pointer, a soft glow that follows the pointer, the headline resolving out of random
// characters, the hero numbers counting up, sections sliding in, the navigation marking the section on screen, and
// the LIVE signs. Nothing here makes sound or touches the DJ: it only reads the page (BPM pill, Start button text).
import { STYLES, STYLE_ORDER } from './styles.js';
const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

// ---------- theme colours (app.js sets --c1 / --c2 per DJ type) ----------
let c1 = '#00e5ff', c2 = '#7c4dff';
function readColours() {
  const cs = getComputedStyle(root);
  c1 = cs.getPropertyValue('--c1').trim() || c1;
  c2 = cs.getPropertyValue('--c2').trim() || c2;
}
readColours();
setInterval(readColours, 1000);

// ---------- is the music on, and at what tempo ----------
let bpm = 0, live = false;
function readState() {
  const m = ($('#pill-bpm').textContent || '').match(/(\d+(?:\.\d+)?)/);
  bpm = m ? +m[1] : 0;
  live = /stop/i.test($('#btn-hero').textContent || '');
  $('#live-dot').classList.toggle('on', live);
  $('#hero-status').textContent = live ? (bpm ? `live · ${Math.round(bpm)} BPM` : 'live') : 'standing by';
}
new MutationObserver(readState).observe($('#btn-hero'), { childList: true, characterData: true, subtree: true });
new MutationObserver(readState).observe($('#pill-bpm'), { childList: true, characterData: true, subtree: true });
readState();

// ---------- pointer: page glow, and the light inside cards and tiles ----------
let px = innerWidth / 2, py = innerHeight * 0.3, pointerOn = false, rafPending = false;
addEventListener('pointermove', (e) => {
  px = e.clientX;
  py = e.clientY;
  pointerOn = true;
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      root.style.setProperty('--mx', px + 'px');
      root.style.setProperty('--my', py + 'px');
    });
  }
  const t = e.target.closest && e.target.closest('.card, .how-step, .stats li');
  if (t) {
    const r = t.getBoundingClientRect();
    t.style.setProperty('--x', ((e.clientX - r.left) / r.width) * 100 + '%');
    t.style.setProperty('--y', ((e.clientY - r.top) / r.height) * 100 + '%');
  }
}, { passive: true });
addEventListener('pointerleave', () => (pointerOn = false));

// ---------- the neural network behind the page ----------
const cv = $('#neural');
const ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, nodes = [];
function size() {
  dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth;
  H = innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round(Math.min(90, Math.max(30, (W * H) / 22000)));
  nodes = Array.from({ length: n }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    vx: (Math.random() - 0.5) * 0.18,
    vy: (Math.random() - 0.5) * 0.18,
    r: 0.8 + Math.random() * 1.6,
    p: Math.random() * Math.PI * 2,
  }));
}
size();
addEventListener('resize', size);

let lastDraw = 0;
function draw(now) {
  requestAnimationFrame(draw);
  if (document.hidden || now - lastDraw < 33) return; // about 30 frames a second is plenty for a backdrop
  lastDraw = now;
  ctx.clearRect(0, 0, W, H);
  const beat = bpm && live ? Math.pow(1 - ((now / 1000) * (bpm / 60)) % 1, 3) : 0;
  const LINK = Math.min(170, W * 0.12);
  for (const n of nodes) {
    if (!reduce) {
      n.x += n.vx;
      n.y += n.vy;
    }
    if (n.x < -20) n.x = W + 20;
    if (n.x > W + 20) n.x = -20;
    if (n.y < -20) n.y = H + 20;
    if (n.y > H + 20) n.y = -20;
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const dx = a.x - b.x, dy = a.y - b.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > LINK * LINK) continue;
      const k = 1 - Math.sqrt(d2) / LINK;
      ctx.globalAlpha = k * (0.12 + beat * 0.18);
      ctx.strokeStyle = (i + j) % 3 ? c1 : c2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // the pointer is a node too: links to it glow brighter
    if (pointerOn) {
      const dx = a.x - px, dy = a.y - py;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < LINK * 1.3) {
        ctx.globalAlpha = (1 - d / (LINK * 1.3)) * 0.45;
        ctx.strokeStyle = c1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
    }
  }
  for (const n of nodes) {
    const glow = 0.35 + 0.25 * Math.sin(now / 900 + n.p) + beat * 0.5;
    ctx.globalAlpha = Math.min(1, glow);
    ctx.fillStyle = n.p > Math.PI ? c1 : c2;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r + beat * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
requestAnimationFrame(draw);

// ---------- the headline resolves out of random characters ----------
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>';
function scramble(el, delay) {
  const text = el.textContent;
  if (reduce) return;
  const start = performance.now() + delay;
  const dur = 900 + text.length * 18;
  el.setAttribute('aria-label', text);
  function step(now) {
    const t = Math.max(0, (now - start) / dur);
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ' || t * text.length * 1.2 > i + 2) out += ch;
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = text;
  }
  requestAnimationFrame(step);
}
document.querySelectorAll('[data-scramble]').forEach((el, i) => scramble(el, 150 + i * 260));

// ---------- the hero numbers count up ----------
document.querySelectorAll('.stats b[data-count]').forEach((b, i) => {
  const to = +b.dataset.count;
  if (reduce) return;
  const t0 = performance.now() + 400 + i * 120;
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - t0) / 1100));
    b.textContent = String(Math.round(to * (1 - Math.pow(1 - t, 3)))).padStart(2, '0');
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

// ---------- sections slide in; the navigation marks the section on screen ----------
const reveal = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) {
    e.target.classList.add('in');
    reveal.unobserve(e.target);
  }
}, { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('[data-reveal]').forEach((el) => reveal.observe(el));

const navLinks = [...document.querySelectorAll('.nav a[data-nav]')];
const seen = new Map();
const spy = new IntersectionObserver((es) => {
  for (const e of es) seen.set(e.target.id, e.intersectionRatio);
  let best = null, bestR = 0;
  for (const [id, r] of seen) if (r > bestR) { best = id; bestR = r; }
  navLinks.forEach((a) => a.classList.toggle('on', a.dataset.nav === best));
}, { threshold: [0, 0.15, 0.3, 0.5, 0.7] });
for (const a of navLinks) {
  const el = document.getElementById(a.dataset.nav);
  if (el) spy.observe(el);
}

// ---------- the strip under the console: every DJ type and the legends it is modelled on (shown twice so it loops) ----------
const strip = $('#marquee');
if (strip) {
  const items = STYLE_ORDER.map((id) => STYLES[id]).filter(Boolean).map((st) => {
    const who = (st.famous || []).slice(0, 2).map((f) => f.name).join(' · ');
    return `<span style="--a:${st.color}">${st.name}<i>${who}</i></span>`;
  }).join('');
  strip.innerHTML = items + items;
  strip.children.length && [...strip.children].slice(STYLE_ORDER.length).forEach((el) => el.setAttribute('aria-hidden', 'true'));
}
