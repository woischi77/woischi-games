// Grafik + Bedienung für "Einsteigen, bitte!".
import {
  FW, FH, BW, LEN, VIP, NORMAL_BAYS, BAY_COUNT, DIR8, BELT, FEATURES,
  generateLevel, createState, tap, crane, openExtra, extrasLeft, shuffle, revealFree,
  frontMatch, boardOne, isStuck, blockerOf, tappable, posOf, beltX, advanceBelt,
  busBody, pointIn, tunnelBody,
} from './logic.js';
import { sfx, haptic } from '../../js/core/sound.js';
import { el, ICONS, toast } from '../../js/core/ui.js';

// Farben (gleiche Farbwelt wie die anderen Spiele, erweitert auf 8)
const PALETTE = [
  { base: '#ff4d5e', light: '#ff9aa5', dark: '#c8293b' },
  { base: '#3d9bff', light: '#93c8ff', dark: '#1f6fd0' },
  { base: '#ffcc33', light: '#ffe58f', dark: '#d79e00' },
  { base: '#37d07a', light: '#8beab2', dark: '#1d9a52' },
  { base: '#a066ff', light: '#c9a6ff', dark: '#7238d6' },
  { base: '#ff8a2b', light: '#ffbb7c', dark: '#d0600a' },
  { base: '#2fd3e0', light: '#93f0f6', dark: '#1597a8' },
  { base: '#ff6fc1', light: '#ffb0de', dark: '#d13f93' },
];
const HIDDEN = { base: '#3b3e57', light: '#62667f', dark: '#23253a' };
const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif';
const RING = 0.62;          // Abstand Ringstraße vom Feldrand (Einheiten)
const BOARD_GAP = 55;       // ms zwischen zwei einsteigenden Fahrgästen
const DEP_DUR = 650;
const SPAWN_DUR = 420;
const BOOSTERS = {
  crane: { name: 'Kran', desc: 'hebt einen beliebigen Bus auf den VIP-Platz' },
  mix: { name: 'Mischen', desc: 'tauscht die Farben gleich großer Busse' },
  slot: { name: 'Platz +', desc: 'öffnet eine zusätzliche Haltebucht' },
};
const INTROS = [
  { level: 2, key: 'boost', title: 'Helfer', text: 'Unten findest du drei Helfer: <b>Kran</b> (beliebigen Bus auf den VIP-Platz heben), <b>Mischen</b> und <b>Platz +</b>. Nach jedem Level gibt es Nachschub.', art: 'boost' },
  { level: FEATURES.diag, key: 'diag', title: 'Schräge Busse', text: 'Busse können jetzt auch schräg stehen. Sie fahren genau in Pfeilrichtung.', art: 'diag' },
  { level: FEATURES.hidden, key: 'hidden', title: 'Geheimnisvolle Busse', text: 'Dunkle <b>?</b>-Busse zeigen ihre Farbe erst, wenn ihr Weg frei ist.', art: 'hidden' },
  { level: FEATURES.tunnel, key: 'tunnel', title: 'Bus-Depot', text: 'Aus dem Depot rollt der nächste Bus nach, sobald der vordere weg ist. Die Zahl zeigt, wie viele noch drin sind.', art: 'tunnel' },
  { level: FEATURES.belt, key: 'belt', title: 'Förderband', text: 'Das Band läuft im Kreis. Tippe einen Bus an, wenn sein Weg nach oben frei ist.', art: 'belt' },
];

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const drive = (u) => u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) * 0.5;
const angOf = (dir) => Math.atan2(DIR8[dir][1], DIR8[dir][0]);
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// Ecken einer Route abrunden (Chaikin) + Längen
function rounded(pts, iter = 3) {
  for (let k = 0; k < iter; k++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      if (i > 0) out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      if (i < pts.length - 2) out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return measured(pts);
}
function measured(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] };
}
function along(path, d) {
  const { pts, cum } = path;
  let lo = 1, hi = pts.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m + 1; else hi = m; }
  const i = Math.max(1, lo);
  const a = pts[i - 1], b = pts[i];
  const seg = cum[i] - cum[i - 1] || 1;
  const t = clamp01((d - cum[i - 1]) / seg);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x) };
}

const SVG = {
  crane: '<svg viewBox="0 0 48 48"><path d="M10 42V10h26" fill="none" stroke="#ffd43b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 18l8-8M18 18l8-8M26 18l8-8" stroke="#e0a800" stroke-width="3"/><path d="M34 10v10" stroke="#fff" stroke-width="2.5"/><path d="M30 20h8l-1 4a3 3 0 01-6 0z" fill="#fff"/><rect x="24" y="30" width="20" height="10" rx="3" fill="#ff4d5e"/><rect x="27" y="32" width="5" height="4" rx="1" fill="#2a3550"/><rect x="34" y="32" width="5" height="4" rx="1" fill="#2a3550"/><rect x="4" y="40" width="14" height="4" rx="2" fill="#fff" opacity=".8"/></svg>',
  mix: '<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16h22l-5-5M30 16l-5 5" stroke="#fff" stroke-width="5"/><path d="M40 32H18l5-5M18 32l5 5" stroke="#ffd43b" stroke-width="5"/></svg>',
  slot: '<svg viewBox="0 0 48 48"><rect x="6" y="8" width="22" height="32" rx="5" fill="none" stroke="#fff" stroke-width="3.5" stroke-dasharray="5 4"/><circle cx="35" cy="30" r="10" fill="#37d07a" stroke="#fff" stroke-width="3"/><path d="M35 24v12M29 30h12" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>',
};

function introArt(kind) {
  const bus = (x, y, rot, c, q) => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-26" y="-11" width="52" height="22" rx="7" fill="${c}"/><rect x="-20" y="-6" width="36" height="12" rx="4" fill="rgba(255,255,255,.35)"/><rect x="18" y="-9" width="6" height="18" rx="2" fill="#2a3550"/>${q ? '<text x="0" y="6" font-size="16" font-weight="900" fill="#fff" text-anchor="middle" transform="rotate(' + -rot + ')">?</text>' : '<path d="M-8 0h14M1-5l6 5-6 5" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'}</g>`;
  if (kind === 'diag') return `<svg viewBox="0 0 200 110">${bus(60, 60, -45, '#3d9bff')}${bus(140, 55, 45, '#ff8a2b')}${bus(100, 85, 0, '#37d07a')}</svg>`;
  if (kind === 'hidden') return `<svg viewBox="0 0 200 110">${bus(60, 55, 0, '#3b3e57', 1)}<path d="M96 55h14" stroke="#a066ff" stroke-width="4" stroke-linecap="round"/><path d="M104 48l7 7-7 7" stroke="#a066ff" stroke-width="4" fill="none" stroke-linecap="round"/>${bus(150, 55, 0, '#ff6fc1')}</svg>`;
  if (kind === 'tunnel') return `<svg viewBox="0 0 200 110"><rect x="20" y="30" width="50" height="50" rx="14" fill="#5b7bd6"/><rect x="58" y="36" width="12" height="38" rx="5" fill="#1d2140"/><circle cx="34" cy="30" r="12" fill="#fff"/><text x="34" y="35" font-size="14" font-weight="900" text-anchor="middle" fill="#3b4ba8">3</text>${bus(105, 55, 0, '#ffcc33')}<path d="M140 55h30M162 47l8 8-8 8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/></svg>`;
  if (kind === 'belt') return `<svg viewBox="0 0 200 110"><rect x="10" y="40" width="180" height="50" rx="10" fill="#2d3050"/><rect x="4" y="34" width="30" height="62" rx="12" fill="#5b7bd6"/><rect x="166" y="34" width="30" height="62" rx="12" fill="#5b7bd6"/>${bus(70, 65, -90, '#ff4d5e')}${bus(100, 65, -90, '#3d9bff')}${bus(130, 65, -90, '#37d07a')}<path d="M100 30V8M92 15l8-8 8 8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `<svg viewBox="0 0 200 90"><g transform="translate(14 18) scale(1.1)">${SVG.crane.replace('<svg viewBox="0 0 48 48">', '').replace('</svg>', '')}</g><g transform="translate(76 18) scale(1.1)"><rect width="48" height="48" rx="14" fill="#7a5cff"/>${SVG.mix.replace('<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">', '<g fill="none" stroke-linecap="round" stroke-linejoin="round">').replace('</svg>', '</g>')}</g><g transform="translate(138 18) scale(1.1)">${SVG.slot.replace('<svg viewBox="0 0 48 48">', '').replace('</svg>', '')}</g></svg>`;
}

export function start({ screen, stage, store, setSubtitle }) {
  const canvas = document.createElement('canvas');
  stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const bar = el(`
    <div class="bus-boosters">
      <button class="bb-btn bb-crane" data-b="crane"><span class="bb-ico">${SVG.crane}</span><span class="bb-n"></span><span class="bb-l">Kran</span></button>
      <button class="bb-btn bb-mix" data-b="mix"><span class="bb-ico">${SVG.mix}</span><span class="bb-n"></span><span class="bb-l">Mischen</span></button>
      <button class="bb-btn bb-slot" data-b="slot"><span class="bb-ico">${SVG.slot}</span><span class="bb-n"></span><span class="bb-l">Platz +</span></button>
      <button class="bb-btn bb-restart" data-b="restart"><span class="bb-ico">${ICONS.restart}</span><span class="bb-l">Neu</span></button>
    </div>`);
  screen.appendChild(bar);

  // ---------- Zustand ----------
  let level = store.get('level', 1);
  let inv = { crane: 2, mix: 2, slot: 2, ...store.get('boosters', {}) };
  let levelData, S, V, used;
  let particles = [], timers = [];
  let failAt = 0, endShown = false, lastFullToast = 0, craneMode = false, paused = false;
  let W = 0, H = 0, dpr = 1, G = null;
  let running = true;
  const sprites = new Map();

  function saveInv() { store.set('boosters', inv); updateBar(); }

  function newLevel() {
    levelData = generateLevel(level);
    restart();
    showIntro();
  }

  function restart() {
    S = createState(levelData);
    used = 0;
    craneMode = false;
    resetVisuals(performance.now());
    layout();
    updateBar();
  }

  function resetVisuals(now) {
    particles = [];
    timers = [];
    failAt = 0;
    endShown = false;
    V = {
      buses: S.buses.map((b) => ({
        leg: null, arrive: Infinity, shown: 0, departAt: undefined,
        bump: null, shake: -1, flip: null, spawnAt: 0,
        pop: now + 120 + (b.kind === 'field' ? hash(b.id) * 500 : 300),
      })),
      walkers: [],
      bayFree: new Array(BAY_COUNT).fill(0),
      bayPop: new Array(BAY_COUNT).fill(0),
      qv: S.qi,
      nextBoard: now + 700,
      busyUntil: 0,
    };
    updateSubtitle();
  }

  function paxLeft() { return S.queue.length - S.qi; }
  function updateSubtitle() {
    setSubtitle(`Level ${level}${S.hard ? ' · SCHWER' : ''} · ${paxLeft()} Fahrgäste`);
  }

  function updateBar() {
    for (const k of Object.keys(BOOSTERS)) {
      const b = bar.querySelector(`[data-b=${k}]`);
      b.querySelector('.bb-n').textContent = inv[k] > 0 ? inv[k] : '0';
      b.classList.toggle('empty', !inv[k]);
    }
    bar.querySelector('[data-b=crane]').classList.toggle('active', craneMode);
    bar.querySelector('[data-b=slot]').classList.toggle('empty', !inv.slot || (S && !extrasLeft(S)));
  }

  // ---------- Layout ----------
  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    layout();
  }

  function layout() {
    if (!S || !W) return;
    const bottom = (S.belt ? BELT.bot : FH) + RING;
    const unitsH = RING + 0.55 + bottom + 0.55;
    const unitsW = FW + RING * 2 + 1.0;
    const sw = Math.min(54, (W - 6) / BAY_COUNT);
    const BH = sw * 1.5;
    const badge = 22;
    let QH = Math.max(118, H * 0.21);
    const u = Math.max(8, Math.min((H - QH - BH - badge - 8) / unitsH, W / unitsW, 40));
    let rest = H - (QH + BH + badge + 8 + unitsH * u);
    const addQ = Math.max(0, Math.min(rest, H * 0.33 - QH));
    QH += addQ; rest -= addQ;
    const oy = Math.max(0, rest / 2);
    const baysTop = oy + QH + 6;
    const fy = baysTop + BH + badge + (RING + 0.55) * u;
    const fx = (W - FW * u) / 2;
    const bsc = Math.min((BH - 10) / (LEN[12] * u), (sw * 0.84 - 8) / (BW * u), 1);
    G = {
      u, fx, fy, oy, QH, baysTop, BH, sw, bsc,
      slots: Array.from({ length: BAY_COUNT }, (_, i) => ({ x: W / 2 + (i - (BAY_COUNT - 1) / 2) * sw })),
      ring: { x0: fx - RING * u, y0: fy - RING * u, x1: fx + (FW + RING) * u, y1: fy + bottom * u },
    };
    buildQueuePath();
    sprites.clear();
  }

  const X = (x) => G.fx + x * G.u;
  const Y = (y) => G.fy + y * G.u;

  // Warteschlange: Zickzack-Gasse mit Absperrkordeln
  function buildQueuePath() {
    const ps = Math.max(10, Math.min(G.u * 0.62, 17));
    const laneW = ps * 2.25, gap = ps * 0.45;
    const step = laneW + gap;
    const top = G.oy + 8, bottom = G.oy + G.QH - 6;
    const rows = Math.max(2, Math.floor((bottom - top) / step));
    const r = step / 2;
    const xl = 14 + r, xr = W - 14 - r;
    const row0 = bottom - laneW / 2 - 2;
    const pts = [];
    const add = (x, y) => pts.push({ x, y });
    const gx = W * 0.5;
    add(gx, row0);
    for (let k = 0; k < rows; k++) {
      const y = row0 - k * step;
      const toRight = k % 2 === 0;
      const ex = toRight ? xr : xl;
      add(ex, y);
      if (k === rows - 1) { add(toRight ? W + 200 : -200, y); break; }
      const cx = ex, cy = y - r;
      for (let a = 1; a <= 12; a++) {
        const t = (a / 12) * Math.PI;
        const ang = toRight ? Math.PI / 2 - t : Math.PI / 2 + t;
        add(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
      }
    }
    G.q = { path: measured(pts), ps, laneW, gap, rows, gate: { x: gx, y: row0 }, spacing: ps * 0.66 };
  }

  function queuePos(i) {
    const rel = i - V.qv;
    const d = Math.max(0, rel) / 2 * G.q.spacing;
    const p = along(G.q.path, d);
    const side = (i % 2 ? 1 : -1) * G.q.laneW * 0.22 + (hash(i) - 0.5) * G.q.ps * 0.18;
    const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
    return { x: p.x + nx * side + (hash(i + 7) - 0.5) * G.q.ps * 0.15, y: p.y + ny * side, d };
  }

  function slotRect(i) {
    const w = G.sw * 0.84;
    return { x: G.slots[i].x - w / 2, y: G.baysTop, w, h: G.BH };
  }
  function bayPose(i) {
    return { x: G.slots[i].x, y: G.baysTop + G.BH / 2, ang: -Math.PI / 2, sc: G.bsc };
  }

  // ---------- Sprites ----------
  function busSprite(color, len, hidden) {
    const key = `${hidden ? 'h' : color}|${len}`;
    let c = sprites.get(key);
    if (c) return c;
    const u = G.u, s = dpr;
    const L = len * u, Wd = BW * u, pad = u * 0.14;
    c = document.createElement('canvas');
    c.width = Math.ceil((L + pad * 2) * s);
    c.height = Math.ceil((Wd + pad * 2) * s);
    const g = c.getContext('2d');
    g.scale(s, s);
    g.translate(L / 2 + pad, Wd / 2 + pad);
    const p = hidden ? HIDDEN : PALETTE[color];
    const r = (x, y, w, h, rad) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, Math.max(0, rad)) : g.rect(x, y, w, h); };
    // Räder
    g.fillStyle = '#16161f';
    for (const wx of [-L / 2 + u * 0.36, L / 2 - u * 0.4]) for (const wy of [-1, 1]) { r(wx - u * 0.15, wy * Wd / 2 - u * 0.085, u * 0.3, u * 0.17, u * 0.06); g.fill(); }
    // Karosserie
    const bg = g.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
    bg.addColorStop(0, p.light); bg.addColorStop(0.35, p.base); bg.addColorStop(1, p.dark);
    g.fillStyle = bg;
    r(-L / 2, -Wd / 2, L, Wd, u * 0.2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = Math.max(1, u * 0.03);
    g.stroke();
    // Seitenfenster
    g.fillStyle = hidden ? '#161827' : '#273352';
    const xa = -L / 2 + u * 0.16, xb = L / 2 - u * 0.36;
    const n = Math.max(2, Math.round((xb - xa) / (u * 0.3)));
    const ww = (xb - xa) / n;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      r(xa + i * ww + u * 0.025, side * (Wd / 2 - u * 0.075) - u * 0.04, ww - u * 0.05, u * 0.08, u * 0.025); g.fill();
    }
    // Dach
    const rg = g.createLinearGradient(0, -Wd * 0.3, 0, Wd * 0.3);
    rg.addColorStop(0, 'rgba(255,255,255,0.55)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.22)'); rg.addColorStop(1, 'rgba(255,255,255,0.08)');
    g.fillStyle = rg;
    r(-L / 2 + u * 0.12, -Wd * 0.3, L - u * 0.42, Wd * 0.6, u * 0.13); g.fill();
    // Frontscheibe, Heckscheibe, Lichter
    g.fillStyle = hidden ? '#161827' : '#273352';
    r(L / 2 - u * 0.25, -Wd * 0.4, u * 0.17, Wd * 0.8, u * 0.07); g.fill();
    g.fillStyle = 'rgba(170,220,255,0.55)';
    r(L / 2 - u * 0.22, -Wd * 0.32, u * 0.05, Wd * 0.36, u * 0.025); g.fill();
    g.fillStyle = hidden ? '#161827' : '#273352';
    r(-L / 2 + u * 0.04, -Wd * 0.3, u * 0.07, Wd * 0.6, u * 0.03); g.fill();
    g.fillStyle = '#fff6c2';
    r(L / 2 - u * 0.06, -Wd * 0.45, u * 0.05, Wd * 0.17, u * 0.02); g.fill();
    r(L / 2 - u * 0.06, Wd * 0.28, u * 0.05, Wd * 0.17, u * 0.02); g.fill();
    if (!hidden) {
      // Pfeil auf dem Dach
      const al = Math.min(L * 0.55, u * 0.95), ah = u * 0.26;
      const x0 = -al / 2 - u * 0.08, x1 = al / 2 - u * 0.08;
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, lw] of [['rgba(0,0,0,0.28)', u * 0.2], ['#fff', u * 0.11]]) {
        g.strokeStyle = col; g.lineWidth = lw;
        g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0);
        g.moveTo(x1 - ah, -ah); g.lineTo(x1, 0); g.lineTo(x1 - ah, ah);
        g.stroke();
      }
    }
    c.ox = L / 2 + pad; c.oy = Wd / 2 + pad;
    sprites.set(key, c);
    return c;
  }

  function personSprite(color) {
    const key = 'p' + color;
    let c = sprites.get(key);
    if (c) return c;
    const sz = G.q.ps, s = dpr;
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(sz * 1.5 * s);
    const g = c.getContext('2d');
    g.scale(s, s);
    g.translate(sz * 0.75, sz * 0.82);
    const p = PALETTE[color];
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.beginPath(); g.ellipse(0, sz * 0.5, sz * 0.4, sz * 0.13, 0, 0, Math.PI * 2); g.fill();
    // Körper
    const bg = g.createLinearGradient(-sz * 0.4, 0, sz * 0.4, 0);
    bg.addColorStop(0, p.light); bg.addColorStop(0.45, p.base); bg.addColorStop(1, p.dark);
    g.fillStyle = bg;
    g.beginPath(); g.ellipse(0, sz * 0.18, sz * 0.38, sz * 0.36, 0, 0, Math.PI * 2); g.fill();
    // Kopf
    g.fillStyle = '#ffd9b5';
    g.beginPath(); g.arc(0, -sz * 0.26, sz * 0.27, 0, Math.PI * 2); g.fill();
    // Mütze in Gruppenfarbe
    g.fillStyle = p.base;
    g.beginPath(); g.arc(0, -sz * 0.3, sz * 0.28, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    g.fillStyle = p.dark;
    g.beginPath(); g.ellipse(0, -sz * 0.31, sz * 0.3, sz * 0.07, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath(); g.arc(-sz * 0.08, -sz * 0.43, sz * 0.06, 0, Math.PI * 2); g.fill();
    c.o = sz * 0.75; c.oy = sz * 0.82;
    sprites.set(key, c);
    return c;
  }

  // ---------- Posen ----------
  function fieldPose(b, t) {
    const v = V.buses[b.id];
    const p = posOf(S, b);
    const out = { x: X(p.x), y: Y(p.y), ang: angOf(b.dir), sc: 1, alpha: 1 };
    if (b.kind === 'tunnel' && v.spawnAt && t < v.spawnAt + SPAWN_DUR) {
      const k = 1 - smooth(clamp01((t - v.spawnAt) / SPAWN_DUR));
      const [ux, uy] = DIR8[b.dir];
      const back = (b.len + 0.15) * G.u * k;
      out.x -= ux * back; out.y -= uy * back;
      out.hiddenInTunnel = t < v.spawnAt;
    }
    if (v.bump) {
      const u = (t - v.bump.t0) / v.bump.dur;
      if (u >= 1) v.bump = null;
      else {
        const k = Math.sin(Math.PI * clamp01(u)) * v.bump.dist;
        const [dx, dy] = DIR8[b.dir];
        out.x += dx * k; out.y += dy * k;
      }
    }
    if (v.shake >= 0) {
      const u = (t - v.shake) / 380;
      if (u >= 1) v.shake = -1;
      else out.ang += Math.sin(u * Math.PI * 6) * 0.08 * (1 - u);
    }
    if (v.pop > t) out.sc = 0;
    else if (t - v.pop < 380) { const u = (t - v.pop) / 380 - 1; out.sc = 1 + 2.7 * u * u * u + 1.7 * u * u; }
    return out;
  }

  function busPose(id, t) {
    const b = S.buses[id], v = V.buses[id];
    if (b.status === 'wait') return null;
    if (b.status === 'field') return fieldPose(b, t);
    if (v.departAt !== undefined && t >= v.departAt) {
      const u = (t - v.departAt) / DEP_DUR;
      if (u >= 1) return null;
      const p = bayPose(b.bay);
      return { ...p, y: p.y - easeInOut(u) * G.BH * 0.9, sc: p.sc * (1 + 0.15 * u), alpha: 1 - u * u };
    }
    const leg = v.leg;
    if (!leg) return { ...bayPose(b.bay), alpha: 1 };
    if (t < leg.t0) return { x: leg.sx, y: leg.sy, ang: leg.sang, sc: 1, alpha: 1 };
    const u = clamp01((t - leg.t0) / leg.dur);
    if (u >= 1) return { ...bayPose(b.bay), alpha: 1 };
    if (leg.crane) {
      const e = easeInOut(u);
      const end = bayPose(b.bay);
      const lift = Math.sin(Math.PI * u);
      return {
        x: leg.sx + (end.x - leg.sx) * e,
        y: leg.sy + (end.y - leg.sy) * e - lift * G.u * 1.2,
        ang: lerpAngle(leg.sang, -Math.PI / 2, smooth(clamp01((u - 0.15) / 0.7))),
        sc: (1 + (G.bsc - 1) * e) * (1 + 0.22 * lift), alpha: 1, lift,
      };
    }
    const p = along(leg.path, drive(u) * leg.path.len);
    const k = smooth(clamp01((u - 0.75) / 0.25));
    p.sc = 1 + (G.bsc - 1) * k;
    if (u > 0.85) p.ang = lerpAngle(p.ang, -Math.PI / 2, smooth((u - 0.85) / 0.15));
    p.alpha = 1;
    return p;
  }

  // ---------- Routen ----------
  // Geradeaus bis zur Ringstraße, dann außen herum nach oben und in die Bucht
  function routeToBay(b, sx, sy) {
    const R = G.ring;
    const [ux, uy] = DIR8[b.dir];
    let t = Infinity;
    if (ux > 1e-6) t = Math.min(t, (R.x1 - sx) / ux);
    if (ux < -1e-6) t = Math.min(t, (R.x0 - sx) / ux);
    if (uy > 1e-6) t = Math.min(t, (R.y1 - sy) / uy);
    if (uy < -1e-6) t = Math.min(t, (R.y0 - sy) / uy);
    const e = { x: sx + ux * t, y: sy + uy * t };
    const per = [{ x: R.x0, y: R.y0 }, { x: R.x1, y: R.y0 }, { x: R.x1, y: R.y1 }, { x: R.x0, y: R.y1 }];
    const Wr = R.x1 - R.x0, Hr = R.y1 - R.y0, P = 2 * (Wr + Hr);
    const pos = (q) => {
      if (Math.abs(q.y - R.y0) < 0.5) return q.x - R.x0;
      if (Math.abs(q.x - R.x1) < 0.5) return Wr + (q.y - R.y0);
      if (Math.abs(q.y - R.y1) < 0.5) return Wr + Hr + (R.x1 - q.x);
      return 2 * Wr + Hr + (R.y1 - q.y);
    };
    const bx = G.slots[b.bay].x;
    const target = { x: Math.max(R.x0, Math.min(R.x1, bx)), y: R.y0 };
    const pa = pos(e), pb = pos(target);
    const cw = ((pb - pa) % P + P) % P, ccw = P - cw;
    const cornersPos = [0, Wr, Wr + Hr, 2 * Wr + Hr];
    const pts = [{ x: sx, y: sy }, e];
    const between = [];
    for (let i = 0; i < 4; i++) {
      const cp = cornersPos[i];
      if (cw <= ccw) { const d = ((cp - pa) % P + P) % P; if (d > 0.5 && d < cw - 0.5) between.push({ d, p: per[i] }); }
      else { const d = ((pa - cp) % P + P) % P; if (d > 0.5 && d < ccw - 0.5) between.push({ d, p: per[i] }); }
    }
    between.sort((a, c) => a.d - c.d).forEach((c) => pts.push(c.p));
    const end = bayPose(b.bay);
    pts.push(target, { x: bx, y: R.y0 - G.u * 0.2 }, { x: bx, y: G.baysTop + G.BH + 4 }, { x: end.x, y: end.y });
    return rounded(pts);
  }
  const legDur = (path) => Math.max(500, 280 + (path.len / (G.u * 22)) * 1000);

  // ---------- Einsteigen (läuft automatisch) ----------
  function director(now) {
    if (paused || S.won || now < V.nextBoard) return;
    const id = frontMatch(S);
    if (id < 0 || now < V.buses[id].arrive) return;
    const i = S.qi;
    const color = S.queue[i];
    const st = queuePos(i);
    const res = boardOne(S);
    const b = S.buses[id], v = V.buses[id];
    const dest = bayPose(b.bay);
    const ex = dest.x + (hash(i) - 0.5) * G.sw * 0.3, ey = G.baysTop + G.BH * 0.25;
    const dist = Math.hypot(ex - st.x, ey - st.y);
    const dur = Math.min(650, 240 + dist / (G.u * 16) * 1000);
    V.walkers.push({ color, sx: st.x, sy: st.y, ex, ey, t0: now, dur, bus: id });
    const arr = now + dur;
    if (res.departed) {
      v.departAt = arr + 180;
      V.bayFree[res.bay] = v.departAt + DEP_DUR * 0.6;
      timers.push({ t: v.departAt, fn: () => {
        sfx.complete(); haptic();
        burst(dest.x, dest.y, 16, [PALETTE[b.color].base, '#fff', '#ffe066']);
      } });
      V.busyUntil = Math.max(V.busyUntil, v.departAt + DEP_DUR);
    }
    V.busyUntil = Math.max(V.busyUntil, arr);
    V.nextBoard = now + BOARD_GAP;
    updateSubtitle();
  }

  // ---------- Zeichnen ----------
  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.max(0, rad)) : ctx.rect(x, y, w, h);
  }

  function drawBus(b, p, now, opts = {}) {
    if (!p || p.sc <= 0.01) return;
    const v = V.buses[b.id];
    let hidden = !!b.hidden, color = b.color, sy = 1;
    if (v.flip) {
      const u = (now - v.flip.t0) / 360;
      if (u >= 1) v.flip = null;
      else {
        sy = Math.abs(Math.cos(Math.PI * u));
        if (u < 0.5) { hidden = v.flip.hidden; color = v.flip.color; }
      }
    }
    const spr = busSprite(color, b.len, hidden);
    const u = G.u;
    ctx.save();
    ctx.globalAlpha = p.alpha ?? 1;
    // Schatten (immer nach unten versetzt)
    const lift = p.lift || 0;
    ctx.save();
    ctx.translate(p.x + u * 0.06 + lift * u * 0.25, p.y + u * 0.14 + lift * u * 0.5);
    ctx.rotate(p.ang);
    ctx.scale(p.sc, p.sc * sy);
    ctx.fillStyle = `rgba(20,16,50,${0.28 - lift * 0.12})`;
    rr(-b.len * u / 2, -BW * u / 2, b.len * u, BW * u, u * 0.2); ctx.fill();
    ctx.restore();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.scale(p.sc, p.sc * sy);
    if (opts.glow) { ctx.shadowColor = opts.glowColor || '#fff6a0'; ctx.shadowBlur = u * 0.8 * opts.glow; }
    ctx.drawImage(spr, -spr.ox, -spr.oy, spr.width / dpr, spr.height / dpr);
    ctx.restore();
    if (hidden && sy > 0.2) {
      // Fragezeichen immer aufrecht
      ctx.save();
      ctx.globalAlpha = p.alpha ?? 1;
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${Math.round(u * 0.62 * p.sc)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', p.x, p.y + u * 0.04);
      ctx.restore();
    }
  }

  function drawPlaza(now) {
    const q = G.q;
    const top = G.oy + 2, h = G.QH - 4;
    // Platz mit Pflaster
    const pg = ctx.createLinearGradient(0, top, 0, top + h);
    pg.addColorStop(0, '#fde9c4'); pg.addColorStop(1, '#f4d6a0');
    ctx.fillStyle = pg;
    rr(2, top, W - 4, h, 20); ctx.fill();
    ctx.save();
    rr(2, top, W - 4, h, 20); ctx.clip();
    ctx.strokeStyle = 'rgba(160,110,50,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const tile = 18;
    for (let y = top; y < top + h; y += tile) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (let x = 0; x < W; x += tile) { ctx.moveTo(x, top); ctx.lineTo(x, top + h); }
    ctx.stroke();
    // Gasse: Kordel außen, Boden innen
    const trace = () => {
      ctx.beginPath();
      const pts = q.path.pts;
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    };
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    trace(); ctx.strokeStyle = 'rgba(120,70,30,0.18)'; ctx.lineWidth = q.laneW + q.gap * 0.9 + 3; ctx.stroke();
    trace(); ctx.strokeStyle = '#e8485e'; ctx.lineWidth = q.laneW + q.gap * 0.6; ctx.stroke();
    trace(); ctx.strokeStyle = '#ecd2a8'; ctx.lineWidth = q.laneW; ctx.stroke();
    // Pfosten
    const post = (x, y) => {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.arc(x + 1, y + 1.5, q.ps * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9cede'; ctx.beginPath(); ctx.arc(x, y, q.ps * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - q.ps * 0.05, y - q.ps * 0.05, q.ps * 0.07, 0, Math.PI * 2); ctx.fill();
    };
    const off = q.laneW / 2 + q.gap * 0.3;
    for (let d = q.ps * 2; d < q.path.len; d += q.ps * 3.2) {
      const p = along(q.path, d);
      if (p.x < -10 || p.x > W + 10) continue;
      const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
      post(p.x + nx * off, p.y + ny * off);
      post(p.x - nx * off, p.y - ny * off);
    }
    ctx.restore();
    // Haltestellenschild links vom Eingang
    const sx = q.gate.x - q.laneW * 1.4, sy = q.gate.y;
    ctx.fillStyle = '#9aa0bd'; rr(sx - 1.5, sy - q.ps * 0.6, 3, q.ps * 1.1, 1.5); ctx.fill();
    ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(sx, sy - q.ps * 0.75, q.ps * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1d9a52'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy - q.ps * 0.75, q.ps * 0.45, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1d9a52'; ctx.font = `900 ${Math.round(q.ps * 0.6)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', sx, sy - q.ps * 0.72);
  }

  function drawQueue(now) {
    const q = G.q;
    const walking = Math.abs(S.qi - V.qv) > 0.05;
    let last = S.qi;
    while (last < S.queue.length && (last - V.qv) / 2 * q.spacing < q.path.len - 4) last++;
    for (let i = last - 1; i >= S.qi; i--) {
      const p = queuePos(i);
      if (p.x < -q.ps || p.x > W + q.ps) continue;
      const spr = personSprite(S.queue[i]);
      const bob = walking ? Math.abs(Math.sin(now / 70 + i)) * q.ps * 0.1 : 0;
      ctx.drawImage(spr, p.x - spr.o, p.y - spr.oy + q.ps * 0.22 - bob, spr.width / dpr, spr.height / dpr);
    }
    // Wie viele warten noch außerhalb des Bildes?
    const hiddenCount = S.queue.length - last;
    if (hiddenCount > 0) {
      const end = along(q.path, Math.min(q.path.len, (q.rows % 2 ? W - 30 : 30)));
      const tx = q.rows % 2 ? W - 34 : 34;
      const ty = q.gate.y - (q.rows - 1) * (q.laneW + q.gap);
      ctx.fillStyle = 'rgba(43,35,80,0.85)';
      rr(tx - 24, ty - 11, 48, 22, 11); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `800 12px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`+${hiddenCount}`, tx, ty + 0.5);
      void end;
    }
  }

  function drawBays(now) {
    const u = G.u;
    // Asphaltfläche der Haltestelle
    ctx.fillStyle = '#464a75';
    rr(2, G.baysTop - 6, W - 4, G.ring.y0 - G.baysTop + 6 + u * 0.45, 18); ctx.fill();
    const used = S.bays.filter((id, i) => i > 0 && id >= 0).length;
    const openN = S.open.filter(Boolean).length;
    for (let i = 0; i < BAY_COUNT; i++) {
      const r = slotRect(i);
      const pop = V.bayPop[i] && now - V.bayPop[i] < 400 ? 1 + 0.15 * Math.sin(Math.PI * (now - V.bayPop[i]) / 400) : 1;
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(pop, pop); ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
      if (i === VIP) {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
        g.addColorStop(0, '#ffe27a'); g.addColorStop(1, '#f2b705');
        ctx.fillStyle = g; rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
        ctx.strokeStyle = craneMode ? `rgba(255,255,255,${0.6 + 0.4 * Math.sin(now / 120)})` : '#c98d00';
        ctx.lineWidth = craneMode ? 3 : 2; ctx.stroke();
        ctx.save(); ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = 'rgba(150,95,0,0.55)'; ctx.font = `900 ${Math.round(r.w * 0.36)}px ${FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('VIP', 0, 1);
        ctx.restore();
      } else if (S.open[i]) {
        ctx.fillStyle = '#5a5f8f'; rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
        const warn = used >= openN - 2 && S.bays[i] < 0;
        ctx.strokeStyle = warn ? `rgba(255,110,125,${0.55 + 0.4 * Math.sin(now / 150)})` : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.font = `900 ${Math.round(r.w * 0.5)}px ${FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('H', r.x + r.w / 2, r.y + r.h / 2);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2, rad = Math.min(r.w * 0.28, 12);
        ctx.fillStyle = inv.slot ? '#37d07a' : '#7d80a0';
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx - rad * 0.5, cy); ctx.lineTo(cx + rad * 0.5, cy); ctx.moveTo(cx, cy - rad * 0.5); ctx.lineTo(cx, cy + rad * 0.5); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBadges() {
    for (let i = 0; i < BAY_COUNT; i++) {
      const id = S.bays[i];
      let b = id >= 0 ? S.buses[id] : null;
      if (!b) {
        // abfahrender Bus behält sein Schild bis zur Abfahrt
        b = S.buses.find((o) => o.status === 'gone' && o.bay === i && V.buses[o.id].departAt > performance.now());
        if (!b) continue;
      }
      const v = V.buses[b.id];
      if (performance.now() < v.arrive) continue;
      const left = b.cap - v.shown;
      const x = G.slots[i].x, y = G.baysTop + G.BH + 11;
      const p = PALETTE[b.color];
      ctx.fillStyle = p.dark; rr(x - 17, y - 9, 34, 19, 9); ctx.fill();
      ctx.fillStyle = p.base; rr(x - 17, y - 10, 34, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 13px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(left > 0 ? String(left) : '✓', x, y - 0.5);
    }
  }

  function drawLot(now) {
    const u = G.u, R = G.ring;
    const pad = u * 0.45;
    // Ringstraße
    ctx.fillStyle = 'rgba(15,10,40,0.35)';
    rr(R.x0 - pad + 2, R.y0 - pad + 5, R.x1 - R.x0 + pad * 2, R.y1 - R.y0 + pad * 2, u * 0.9); ctx.fill();
    ctx.fillStyle = '#464a75';
    rr(R.x0 - pad, R.y0 - pad, R.x1 - R.x0 + pad * 2, R.y1 - R.y0 + pad * 2, u * 0.9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = Math.max(1.5, u * 0.06);
    ctx.setLineDash([u * 0.35, u * 0.3]);
    rr(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0, u * 0.55); ctx.stroke();
    ctx.setLineDash([]);
    // Abstellfläche
    const fx0 = X(0) - u * 0.05, fy0 = Y(0) - u * 0.05;
    const fh = (S.belt ? BELT.bot : FH) * u + u * 0.1;
    const lg = ctx.createLinearGradient(0, fy0, 0, fy0 + fh);
    lg.addColorStop(0, '#e9ecf8'); lg.addColorStop(1, '#d6dbef');
    ctx.fillStyle = lg;
    rr(fx0, fy0, FW * u + u * 0.1, fh, u * 0.35); ctx.fill();
    // feine Markierungspunkte
    ctx.fillStyle = 'rgba(80,90,140,0.13)';
    for (let x = 1; x < FW; x++) for (let y = 1; y < FH; y++) { ctx.beginPath(); ctx.arc(X(x), Y(y), Math.max(1, u * 0.05), 0, Math.PI * 2); ctx.fill(); }
  }

  function drawTunnels(now) {
    const u = G.u;
    S.tunnels.forEach((t) => {
      const o = tunnelBody(t);
      const ang = angOf(t.dir);
      ctx.save();
      ctx.translate(X(o.cx), Y(o.cy));
      ctx.rotate(ang);
      const L = o.hl * 2 * u, Wd = o.hw * 2 * u;
      ctx.fillStyle = 'rgba(20,16,50,0.3)';
      rr(-L / 2 + u * 0.05, -Wd / 2 + u * 0.12, L, Wd, u * 0.3); ctx.fill();
      const g = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
      g.addColorStop(0, '#8fa8ff'); g.addColorStop(0.5, '#5b7bd6'); g.addColorStop(1, '#3d55a8');
      ctx.fillStyle = g;
      rr(-L / 2, -Wd / 2, L, Wd, u * 0.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      rr(-L / 2 + u * 0.1, -Wd / 2 + u * 0.08, L - u * 0.35, Wd * 0.3, u * 0.12); ctx.fill();
      ctx.fillStyle = '#1b1e3a';
      rr(L / 2 - u * 0.28, -Wd / 2 + u * 0.12, u * 0.3, Wd - u * 0.24, u * 0.12); ctx.fill();
      ctx.restore();
      const left = t.ids.length - t.next;
      const cx = X(o.cx - o.ux * o.hl * 0.2), cy = Y(o.cy - o.uy * o.hl * 0.2);
      ctx.fillStyle = left ? '#fff' : 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(cx, cy, u * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b4ba8'; ctx.font = `900 ${Math.round(u * 0.4)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(left), cx, cy + 0.5);
    });
  }

  function drawBelt(now, list) {
    if (!S.belt) return;
    const u = G.u;
    const x0 = X(BELT.x0), x1 = X(BELT.x1), y0 = Y(BELT.top), y1 = Y(BELT.bot);
    // Band
    ctx.fillStyle = '#2d3050'; rr(X(0.2), y0, X(FW - 0.2) - X(0.2), y1 - y0, u * 0.25); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = Math.max(1, u * 0.06);
    const step = 0.56;
    const off = (S.belt.off % step);
    ctx.beginPath();
    for (let x = -1 + off; x < FW + 1; x += step) { ctx.moveTo(X(x), y0 + u * 0.12); ctx.lineTo(X(x), y1 - u * 0.12); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x0, y0, x1 - x0, u * 0.08); ctx.fillRect(x0, y1 - u * 0.08, x1 - x0, u * 0.08);
    for (const id of list) drawBus(S.buses[id], busPose(id, now), now);
    ctx.restore();
    // Tunnel an beiden Enden
    for (const [ax, dirSign] of [[BELT.x0, 1], [BELT.x1, -1]]) {
      const w = u * 0.95, h = y1 - y0 + u * 0.5;
      const cx = X(ax) - dirSign * w / 2 + dirSign * u * 0.08;
      const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      g.addColorStop(0, dirSign > 0 ? '#3d55a8' : '#8fa8ff'); g.addColorStop(1, dirSign > 0 ? '#8fa8ff' : '#3d55a8');
      ctx.fillStyle = 'rgba(20,16,50,0.3)'; rr(cx - w / 2 + 2, y0 - u * 0.25 + 4, w, h, u * 0.35); ctx.fill();
      ctx.fillStyle = g; rr(cx - w / 2, y0 - u * 0.25, w, h, u * 0.35); ctx.fill();
      ctx.fillStyle = '#1b1e3a'; rr(cx + dirSign * (w / 2 - u * 0.22) - u * 0.11, y0 + u * 0.05, u * 0.22, h - u * 0.6, u * 0.1); ctx.fill();
    }
  }

  function drawHook(p) {
    if (!p || !p.lift) return;
    ctx.strokeStyle = 'rgba(40,40,60,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x, -10); ctx.lineTo(p.x, p.y - G.u * 0.2); ctx.stroke();
    ctx.fillStyle = '#ffd43b';
    rr(p.x - G.u * 0.2, p.y - G.u * 0.45, G.u * 0.4, G.u * 0.25, 3); ctx.fill();
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!G) return;
    drawPlaza(now);
    drawLot(now);
    drawBays(now);

    const still = [], belt = [], moving = [], inBay = [];
    for (const b of S.buses) {
      if (b.status === 'wait') continue;
      if (b.status === 'field') { (b.kind === 'belt' ? belt : still).push(b.id); continue; }
      const v = V.buses[b.id];
      const driving = v.leg && now < v.leg.t0 + v.leg.dur;
      const leaving = v.departAt !== undefined && now >= v.departAt;
      (driving || leaving ? moving : inBay).push(b.id);
    }
    drawBelt(now, belt);
    const pulse = 0.6 + 0.4 * Math.sin(now / 130);
    for (const id of still) {
      const p = busPose(id, now);
      if (p && p.hiddenInTunnel) continue;
      drawBus(S.buses[id], p, now, craneMode ? { glow: pulse, glowColor: '#ffd43b' } : {});
    }
    drawTunnels(now);
    for (const id of inBay) drawBus(S.buses[id], busPose(id, now), now);
    drawBadges();
    for (const id of moving) {
      const p = busPose(id, now);
      drawBus(S.buses[id], p, now);
      drawHook(p);
    }

    drawQueue(now);
    // Einsteigende Fahrgäste
    for (const w of V.walkers) {
      const u = clamp01((now - w.t0) / w.dur);
      const e = smooth(u);
      const cx = (w.sx + w.ex) / 2, cy = Math.min(w.sy, w.ey) - G.u * 0.6;
      const x = (1 - e) * (1 - e) * w.sx + 2 * (1 - e) * e * cx + e * e * w.ex;
      const y = (1 - e) * (1 - e) * w.sy + 2 * (1 - e) * e * cy + e * e * w.ey;
      const spr = personSprite(w.color);
      const sc = 1 - 0.35 * e;
      ctx.globalAlpha = u > 0.8 ? (1 - u) / 0.2 : 1;
      ctx.drawImage(spr, x - spr.o * sc, y - spr.oy * sc, spr.width / dpr * sc, spr.height / dpr * sc);
      ctx.globalAlpha = 1;
    }

    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function update(now, dt) {
    timers = timers.filter((t) => { if (now >= t.t) { t.fn(); return false; } return true; });
    if (!paused) advanceBelt(S, dt);
    director(now);
    V.qv += (S.qi - V.qv) * Math.min(1, dt * 8);
    if (Math.abs(S.qi - V.qv) < 0.01) V.qv = S.qi;
    V.walkers = V.walkers.filter((w) => {
      if (now < w.t0 + w.dur) return true;
      V.buses[w.bus].shown += 1;
      if (V.buses[w.bus].shown % 4 === 0) sfx.drop();
      return false;
    });
    for (const p of particles) {
      p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt; p.life -= dt * 0.8;
    }
    particles = particles.filter((p) => p.life > 0 && p.y < H + 50);

    if (endShown || paused) return;
    const settled = !V.walkers.length && S.buses.every((b) => b.status !== 'bay' || now >= V.buses[b.id].arrive);
    if (S.won && settled && now > V.busyUntil + 200) {
      endShown = true;
      sfx.win();
      for (let k = 0; k < 4; k++) burst(W * (0.2 + 0.2 * k), H * 0.3, 40, PALETTE.map((p) => p.base));
      showWin();
    } else if (!craneMode && isStuck(S) && settled && now > V.busyUntil) {
      if (!failAt) failAt = now + 700;
      else if (now >= failAt) { endShown = true; showFail(); }
    } else failAt = 0;
  }

  function burst(x, y, count, colors) {
    for (let i = 0; i < count; i++) {
      const an = Math.random() * Math.PI * 2, sp = 250 + Math.random() * 450;
      particles.push({
        x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 450,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
        size: 6 + Math.random() * 8, life: 1 + Math.random() * 0.6,
        color: colors[i % colors.length],
      });
    }
  }

  // ---------- Bedienung ----------
  function busAt(px, py) {
    const now = performance.now();
    const ux = (px - G.fx) / G.u, uy = (py - G.fy) / G.u;
    let best = -1, bd = Infinity;
    for (const b of S.buses) {
      if (b.status !== 'field') continue;
      if (b.kind === 'tunnel' && now < V.buses[b.id].spawnAt + SPAWN_DUR) continue;
      const p = posOf(S, b);
      const o = busBody(b, p.x, p.y);
      if (!pointIn(o, ux, uy, 0.22)) continue;
      const d = Math.hypot(p.x - ux, p.y - uy);
      if (d < bd) { bd = d; best = b.id; }
    }
    return best;
  }

  function slotAt(px, py) {
    for (let i = 0; i < BAY_COUNT; i++) {
      const r = slotRect(i);
      if (px >= r.x - 3 && px <= r.x + r.w + 3 && py >= r.y - 3 && py <= r.y + r.h + 3) return i;
    }
    return -1;
  }

  function sendToBay(b, res, now, viaCrane) {
    const v = V.buses[b.id];
    const sx = X(b.fromX), sy = Y(b.fromY), sang = angOf(b.dir);
    if (viaCrane) {
      v.leg = { t0: now, dur: 950, crane: true, sx, sy, sang };
    } else {
      const path = routeToBay(b, sx, sy);
      const dur = legDur(path);
      const t0 = Math.max(now, V.bayFree[b.bay] - dur + 120);
      v.leg = { t0, dur, path, sx, sy, sang };
    }
    v.arrive = v.leg.t0 + v.leg.dur;
    V.busyUntil = Math.max(V.busyUntil, v.arrive);
    timers.push({ t: v.arrive, fn: () => { sfx.tap(); V.bayPop[b.bay] = performance.now(); } });
    if (res.spawned >= 0) {
      V.buses[res.spawned].spawnAt = now + 260;
      V.buses[res.spawned].pop = 0;
    }
    afterChange(now);
  }

  function afterChange(now) {
    for (const id of revealFree(S)) {
      V.buses[id].flip = { t0: now + 120, hidden: true, color: S.buses[id].color };
      timers.push({ t: now + 300, fn: () => sfx.pick() });
    }
    updateBar();
  }

  function onTap(e) {
    if (!G || endShown) return;
    const now = performance.now();
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;

    const si = slotAt(px, py);
    if (si > NORMAL_BAYS && !S.open[si]) { useSlot(); return; }
    if (si === VIP && S.bays[VIP] < 0 && !craneMode) { toast(screen, 'VIP-Platz: mit dem Kran einen Bus herheben'); return; }

    const id = busAt(px, py);
    if (id < 0) return;
    const b = S.buses[id];
    const v = V.buses[id];

    if (craneMode) {
      const res = crane(S, id);
      if (!res) { sfx.error(); return; }
      craneMode = false;
      inv.crane--; used++; saveInv();
      sfx.pick(); haptic();
      sendToBay(b, res, now, true);
      return;
    }
    if (v.bump) return;
    if (!tappable(S, id)) return;
    const blk = blockerOf(S, id);
    if (blk) {
      const dist = Math.min(blk.dist, 3) * G.u + G.u * 0.12;
      const dur = 240 + Math.min(blk.dist, 3) * 80;
      v.bump = { t0: now, dur, dist };
      timers.push({ t: now + dur / 2, fn: () => { if (blk.by >= 0) V.buses[blk.by].shake = performance.now(); sfx.honk(); haptic(); } });
      return;
    }
    const res = tap(S, id);
    if (!res) return;
    if (res.full) {
      v.shake = now;
      sfx.error();
      if (now - lastFullToast > 1500) { toast(screen, 'Alle Haltebuchten belegt'); lastFullToast = now; }
      return;
    }
    sfx.pick();
    sendToBay(b, res, now, false);
  }

  function useCrane() {
    if (endShown) return;
    if (craneMode) { craneMode = false; updateBar(); return; }
    if (!inv.crane) { toast(screen, 'Kein Kran mehr – gewinne Level für Nachschub'); sfx.error(); return; }
    if (S.bays[VIP] >= 0) { toast(screen, 'VIP-Platz ist noch belegt'); sfx.error(); return; }
    craneMode = true;
    sfx.tap();
    toast(screen, 'Tippe einen Bus an – auch einen blockierten');
    updateBar();
  }

  function useMix() {
    if (endShown) return;
    if (!inv.mix) { toast(screen, 'Kein Mischen mehr – gewinne Level für Nachschub'); sfx.error(); return; }
    const before = S.buses.map((b) => b.color);
    const changed = shuffle(S, Date.now() & 0xffff);
    if (!changed.length) { toast(screen, 'Hier gibt es nichts zu mischen'); return; }
    inv.mix--; used++; saveInv();
    const now = performance.now();
    changed.forEach((id, k) => {
      const b = S.buses[id];
      V.buses[id].flip = { t0: now + k * 25, hidden: b.hidden, color: before[id] };
    });
    sfx.complete();
    afterChange(now);
  }

  function useSlot() {
    if (endShown && !paused) return;
    if (!inv.slot) { toast(screen, 'Kein Platz + mehr – gewinne Level für Nachschub'); sfx.error(); return false; }
    const i = openExtra(S);
    if (i < 0) { toast(screen, 'Alle Zusatzplätze sind offen'); return false; }
    inv.slot--; used++; saveInv();
    V.bayPop[i] = performance.now();
    sfx.complete(); haptic();
    return true;
  }

  function finishLevel(stars) {
    const best = store.get('stars', {});
    best[level] = Math.max(best[level] || 0, stars);
    store.set('stars', best);
    store.set('level', level + 1);
    const keys = ['crane', 'mix', 'slot'];
    const gift = [keys[level % 3]];
    if (S.hard) gift.push(keys[(level + 1) % 3]);
    for (const k of gift) inv[k] = Math.min(9, (inv[k] || 0) + 1);
    saveInv();
    return gift;
  }

  function showWin() {
    const stars = used === 0 ? 3 : used === 1 ? 2 : 1;
    const gift = finishLevel(stars);
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">${[1, 2, 3].map((k) => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
        <h2>Alle an Bord!</h2>
        <p>Level ${level}: ${S.queue.length} Fahrgäste, ${S.buses.length} Busse</p>
        <div class="bb-gift">${gift.map((k) => `<span><i>${SVG[k]}</i>+1 ${BOOSTERS[k].name}</span>`).join('')}</div>
        <div class="actions"><button class="big-btn" data-act="next">Weiter</button></div>
      </div></div>`);
    ov.querySelector('[data-act=next]').addEventListener('click', () => {
      sfx.tap();
      ov.remove();
      level += 1;
      newLevel();
    });
    screen.appendChild(ov);
  }

  function showFail() {
    sfx.error();
    paused = true;
    const canSlot = inv.slot > 0 && extrasLeft(S) > 0;
    const canCrane = inv.crane > 0 && S.bays[VIP] < 0 && S.buses.some((b) => b.status === 'field');
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">🚌💥</div>
        <h2>Kein Platz mehr!</h2>
        <p>Kein Bus in den Haltebuchten passt zur Farbe der wartenden Fahrgäste.</p>
        <div class="actions">
          ${canSlot ? `<button class="big-btn" data-act="slot">Platz + nutzen (${inv.slot})</button>` : ''}
          ${canCrane ? `<button class="big-btn secondary" data-act="crane">Kran nutzen (${inv.crane})</button>` : ''}
          <button class="big-btn ${canSlot || canCrane ? 'secondary' : ''}" data-act="retry">Nochmal</button>
        </div>
      </div></div>`);
    const resume = () => { ov.remove(); paused = false; endShown = false; failAt = 0; };
    ov.querySelector('[data-act=retry]').addEventListener('click', () => { sfx.tap(); ov.remove(); paused = false; restart(); });
    ov.querySelector('[data-act=slot]')?.addEventListener('click', () => { resume(); useSlot(); });
    ov.querySelector('[data-act=crane]')?.addEventListener('click', () => { resume(); useCrane(); });
    screen.appendChild(ov);
  }

  function showIntro() {
    const seen = store.get('intros', {});
    const it = INTROS.find((x) => x.level === level && !seen[x.key]);
    if (!it) return;
    seen[it.key] = 1;
    store.set('intros', seen);
    paused = true;
    const ov = el(`
      <div class="overlay"><div class="panel bb-intro">
        <div class="bb-new">NEU</div>
        <h2>${it.title}</h2>
        <div class="bb-art">${introArt(it.art)}</div>
        <p>${it.text}</p>
        <div class="actions"><button class="big-btn" data-act="ok">Los geht's</button></div>
      </div></div>`);
    ov.querySelector('[data-act=ok]').addEventListener('click', () => {
      sfx.tap(); ov.remove(); paused = false;
      const now = performance.now();
      V.nextBoard = now + 500;
      V.buses.forEach((v, i) => { v.pop = now + 80 + hash(i) * 400; });
    });
    screen.appendChild(ov);
  }

  // ---------- Schleife ----------
  let last = performance.now();
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(now, dt);
    draw(now);
    requestAnimationFrame(loop);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  canvas.addEventListener('pointerdown', onTap);
  bar.querySelector('[data-b=crane]').addEventListener('click', useCrane);
  bar.querySelector('[data-b=mix]').addEventListener('click', useMix);
  bar.querySelector('[data-b=slot]').addEventListener('click', () => useSlot());
  bar.querySelector('[data-b=restart]').addEventListener('click', () => { sfx.tap(); restart(); });

  stage.__debug = () => ({ S, G, V, busPose, X, Y, setLevel: (l) => { level = l; newLevel(); } }); // für automatische Tests

  newLevel();
  resize();
  requestAnimationFrame(loop);

  return {
    destroy() {
      running = false;
      ro.disconnect();
    },
  };
}
