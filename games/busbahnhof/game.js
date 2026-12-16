// Grafik + Bedienung für "Einsteigen, bitte!".
import { GROUP, BAYS, DIRS, generateLevel, createState, cloneState, tap, frontMatch, boardOne, isStuck, hint as findHint, pathCells, busCells } from './logic.js';
import { sfx, haptic } from '../../js/core/sound.js';
import { el, ICONS, toast } from '../../js/core/ui.js';

// Farben (gleiche Farbwelt wie die anderen Spiele)
const PALETTE = [
  { base: '#ff4d5e', light: '#ff8a96', dark: '#c8293b' },
  { base: '#3d9bff', light: '#86c1ff', dark: '#1f6fd0' },
  { base: '#ffcc33', light: '#ffe183', dark: '#d79e00' },
  { base: '#37d07a', light: '#80e6aa', dark: '#1d9a52' },
  { base: '#a066ff', light: '#c39dff', dark: '#7238d6' },
  { base: '#ff8a2b', light: '#ffb470', dark: '#d0600a' },
];
const ANG = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 };
const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif';
const DEP_DUR = 950;      // Abfahrt aus der Bucht
const BOARD_GAP = 150;    // Abstand zwischen zwei einsteigenden Gruppen (ms)

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (t) => t * t * (3 - 2 * t);
const drive = (u) => u - Math.sin(2 * Math.PI * u) / (2 * Math.PI) * 0.55; // anfahren, rollen, bremsen
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Ecken einer Route abrunden (Chaikin)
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
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, len: cum[cum.length - 1] };
}
function along(path, d) {
  const { pts, cum } = path;
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const a = pts[i - 1], b = pts[i];
  const seg = cum[i] - cum[i - 1] || 1;
  const t = clamp01((d - cum[i - 1]) / seg);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x) };
}

export function start({ screen, stage, store, setSubtitle }) {
  const canvas = document.createElement('canvas');
  stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const tools = el(`
    <div class="game-tools">
      <button class="round-btn" data-act="undo" aria-label="Rückgängig">${ICONS.undo}</button>
      <button class="round-btn" data-act="hint" aria-label="Tipp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/></svg></button>
      <button class="round-btn" data-act="restart" aria-label="Neu starten">${ICONS.restart}</button>
    </div>`);
  screen.appendChild(tools);

  // ---------- Zustand ----------
  let level = store.get('level', 1);
  let levelData, S, history, usedUndo, usedHint;
  let V; // Darstellung
  let particles = [], timers = [], hintBus = null, hintUntil = 0;
  let failAt = 0, endShown = false, lastFullToast = 0;
  let W = 0, H = 0, dpr = 1, G = null;
  let running = true;

  function newLevel() {
    levelData = generateLevel(level);
    restart(true);
  }

  function restart(fresh) {
    S = createState(levelData);
    history = [];
    usedUndo = false;
    usedHint = false;
    resetVisuals(performance.now(), fresh);
    layout();
  }

  // Darstellung aus Logik-Zustand neu aufbauen (Start, Rückgängig)
  function resetVisuals(now, fresh) {
    particles = [];
    timers = [];
    hintBus = null;
    failAt = 0;
    endShown = false;
    V = {
      buses: S.buses.map((b) => ({
        leg: b.gone ? { t0: -2, dur: 1, path: null } : null,
        arrive: b.gone ? -1 : Infinity,
        shown: b.filled,
        departAt: b.left ? -1e9 : undefined,
        depPath: null,
        bump: null, shake: -1,
        pop: fresh ? now + 80 + b.id * 45 : 0,
      })),
      walkers: [],
      bayFree: new Array(BAYS).fill(0),
      qv: S.qi,
      nextBoard: now + (fresh ? 600 : 150),
      busyUntil: 0,
    };
    updateSubtitle();
  }

  function paxLeft() { return (S.queue.length - S.qi) * GROUP; }
  function updateSubtitle() {
    setSubtitle(`Level ${level} · ${paxLeft()} Fahrgäste warten`);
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
    const { cols, rows } = S;
    const maxLen = Math.max(...S.buses.map((b) => b.len));
    const qH = 1.15, roadH = 1.0, gap = 0.3, ring = 0.95;
    const rest = qH + roadH + gap + ring * 2 + rows + 0.3;
    const sH = H / (rest + 3.3);
    const sW = W / (cols + ring * 2 + 0.5);
    const s = Math.min(sH, sW, 66);
    // übrige Höhe für größere Busse in den Buchten nutzen
    const bayH = Math.max(3.3, Math.min(maxLen * 0.85 + 0.45, H / s - rest));
    const total = s * (qH + roadH + bayH + gap + ring * 2 + rows);
    const oy = Math.max(0, (H - total) / 2);
    const lotW = cols * s, lotH = rows * s;
    const bayTop = oy + s * (qH + roadH);
    const bayBot = bayTop + s * bayH;
    const lx = (W - lotW) / 2, ly = bayBot + s * (gap + ring);
    const lane = s * ring / 2;
    const bw = Math.min(s * 1.75, (W - s * 0.6) / BAYS);
    G = {
      s, oy, qH, ring, lx, ly, lotW, lotH, bayTop, bayBot, bw,
      queueY: oy + s * 0.62,
      roadY: oy + s * (qH + roadH / 2),
      frontX: s * 1.05,
      sp: s * 0.34, ggap: s * 0.16,
      bsc: Math.min(0.85, (bayH - 0.45) / (maxLen - 0.16)),
      x0: lx - lane, x1: lx + lotW + lane, y0: ly - lane, y1: ly + lotH + lane,
      bays: Array.from({ length: BAYS }, (_, i) => ({ x: W / 2 + (i - (BAYS - 1) / 2) * bw })),
    };
  }

  const busLenPx = (b) => b.len * G.s - 0.16 * G.s;

  function gridPos(b) {
    const s = G.s;
    const h = b.dir === 'L' || b.dir === 'R';
    return { x: G.lx + (b.x + (h ? b.len / 2 : 0.5)) * s, y: G.ly + (b.y + (h ? 0.5 : b.len / 2)) * s, ang: ANG[b.dir], sc: 1 };
  }
  function bayPose(b) {
    return { x: G.bays[b.bay].x, y: G.bayTop + G.s * 0.2 + busLenPx(b) * G.bsc / 2, ang: -Math.PI / 2, sc: G.bsc };
  }

  // Position eines Busses zum Zeitpunkt t (null = weg)
  function busPose(id, t) {
    const b = S.buses[id], v = V.buses[id];
    if (v.departAt !== undefined && t >= v.departAt) {
      const u = (t - v.departAt) / DEP_DUR;
      if (u >= 1 || !v.depPath) return null;
      const p = along(v.depPath, u * u * v.depPath.len);
      return { ...p, sc: G.bsc };
    }
    const leg = v.leg;
    if (!leg || t < leg.t0) {
      const p = gridPos(b);
      if (v.bump) {
        const u = (t - v.bump.t0) / v.bump.dur;
        if (u >= 1) v.bump = null;
        else {
          const k = Math.sin(Math.PI * clamp01(u)) * v.bump.dist;
          const [dx, dy] = DIRS[b.dir];
          p.x += dx * k; p.y += dy * k;
        }
      }
      if (v.shake >= 0) {
        const u = (t - v.shake) / 380;
        if (u >= 1) v.shake = -1;
        else p.ang += Math.sin(u * Math.PI * 6) * 0.07 * (1 - u);
      }
      if (b.gone) p.x += Math.sin(t / 30) * G.s * 0.012; // Motor läuft
      if (v.pop > t) p.sc = 0;
      else if (v.pop && t - v.pop < 380) { const u = (t - v.pop) / 380 - 1; p.sc = 1 + 2.7 * u * u * u + 1.7 * u * u; }
      return p;
    }
    const u = clamp01((t - leg.t0) / leg.dur);
    if (u >= 1 || !leg.path) return bayPose(b);
    const p = along(leg.path, drive(u) * leg.path.len);
    const k = smooth(clamp01((u - 0.7) / 0.3));
    p.sc = 1 + (G.bsc - 1) * k;
    if (u > 0.8) p.ang = lerpAngle(p.ang, -Math.PI / 2, smooth((u - 0.8) / 0.2));
    return p;
  }

  // ---------- Routen ----------
  function routeToBay(b) {
    const p = gridPos(b);
    const side = b.dir === 'U' ? 'top' : b.dir === 'D' ? 'bottom' : b.dir === 'L' ? 'left' : 'right';
    const e = side === 'top' ? { x: p.x, y: G.y0 } : side === 'bottom' ? { x: p.x, y: G.y1 }
      : side === 'left' ? { x: G.x0, y: p.y } : { x: G.x1, y: p.y };
    const TL = { x: G.x0, y: G.y0 }, TR = { x: G.x1, y: G.y0 }, BL = { x: G.x0, y: G.y1 }, BR = { x: G.x1, y: G.y1 };
    const bx = G.bays[b.bay].x;
    const pts = [{ x: p.x, y: p.y }, e];
    if (side === 'left') pts.push(TL);
    else if (side === 'right') pts.push(TR);
    else if (side === 'bottom') pts.push(...(bx < (G.x0 + G.x1) / 2 ? [BL, TL] : [BR, TR]));
    const end = bayPose(b);
    pts.push({ x: bx, y: G.y0 }, { x: bx, y: G.bayBot - G.s * 0.2 }, { x: end.x, y: end.y });
    return rounded(pts);
  }
  function departPath(b) {
    const p = bayPose(b);
    const s = G.s;
    return rounded([{ x: p.x, y: p.y }, { x: p.x, y: G.roadY + s * 0.5 }, { x: p.x + s * 0.8, y: G.roadY + s * 0.12 }, { x: W + s * 6, y: G.roadY + s * 0.12 }], 2);
  }
  const legDur = (path) => Math.max(450, 260 + (path.len / (G.s * 17)) * 1000);

  // Position in der Warteschlange (Gruppe g, Person k)
  function queuePos(g, k) {
    const rel = g - V.qv;
    return { x: G.frontX + rel * (GROUP * G.sp + G.ggap) + k * G.sp, y: G.queueY };
  }

  // ---------- Einsteigen (läuft automatisch) ----------
  function director(now) {
    if (S.won || now < V.nextBoard) return;
    const id = frontMatch(S);
    if (id < 0 || now < V.buses[id].arrive) return;
    const g = S.qi;
    const color = S.queue[g];
    const res = boardOne(S);
    const b = S.buses[id], v = V.buses[id];
    const dest = bayPose(b);
    let lastArr = now;
    for (let k = 0; k < GROUP; k++) {
      const st = queuePos(g, k);
      const ex = dest.x + G.s * 0.22 * (k % 2 ? 1 : -1) * G.bsc;
      const ey = G.bayTop + G.s * 0.55;
      const dist = Math.hypot(ex - st.x, ey - st.y);
      const t0 = now + k * 55;
      const dur = Math.min(900, 300 + dist / (G.s * 11) * 1000);
      V.walkers.push({ color, sx: st.x, sy: st.y, ex, ey, t0, dur, bus: id, last: k === GROUP - 1 });
      lastArr = Math.max(lastArr, t0 + dur);
    }
    if (res.departed) {
      v.departAt = lastArr + 220;
      V.bayFree[res.bay] = v.departAt + 520;
      timers.push({ t: v.departAt, fn: () => {
        v.depPath = departPath(b);
        sfx.complete(); haptic();
        burst(dest.x, dest.y - G.s, 18, [PALETTE[b.color].base, '#fff', '#ffe066']);
      } });
      timers.push({ t: v.departAt + 120, fn: () => sfx.honk() });
      V.busyUntil = Math.max(V.busyUntil, v.departAt + DEP_DUR);
    }
    V.busyUntil = Math.max(V.busyUntil, lastArr);
    V.nextBoard = now + BOARD_GAP;
    updateSubtitle();
  }

  // ---------- Zeichnen ----------
  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.max(0, rad)) : ctx.rect(x, y, w, h);
  }

  function drawBus(b, x, y, ang, sc, shown, glow = 0) {
    if (sc <= 0.01) return;
    const s = G.s, p = PALETTE[b.color];
    const L = busLenPx(b), Wd = s * 0.78;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    // Schatten
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    rr(-L / 2 + s * 0.03, -Wd / 2 + s * 0.09, L, Wd, s * 0.2); ctx.fill();
    // Räder
    ctx.fillStyle = '#1b1b26';
    for (const wx of [-L / 2 + s * 0.38, L / 2 - s * 0.42]) for (const wy of [-1, 1]) { rr(wx - s * 0.16, wy * Wd / 2 - s * 0.07, s * 0.32, s * 0.14, s * 0.05); ctx.fill(); }
    if (glow) { ctx.shadowColor = '#fff6a0'; ctx.shadowBlur = s * 0.7 * glow; }
    // Karosserie
    const g = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
    g.addColorStop(0, p.light); g.addColorStop(0.45, p.base); g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    rr(-L / 2, -Wd / 2, L, Wd, s * 0.2); ctx.fill();
    ctx.shadowBlur = 0;
    // Dach (heller)
    const rg = ctx.createLinearGradient(0, -Wd * 0.3, 0, Wd * 0.3);
    rg.addColorStop(0, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = rg;
    rr(-L / 2 + s * 0.14, -Wd * 0.27, L - s * 0.42, Wd * 0.54, s * 0.12); ctx.fill();
    // Seitenfenster: je Fenster 2 Plätze
    const n = b.len * 2;
    const xa = -L / 2 + s * 0.16, xb = L / 2 - s * 0.3;
    const ww = (xb - xa) / n;
    const filledWin = Math.floor(shown / 2);
    let w = 0;
    for (let i = n - 1; i >= 0; i--) {
      for (const side of [-1, 1]) {
        const fx = xa + i * ww + s * 0.025;
        const fy = side * (Wd / 2 - s * 0.075) - s * 0.045;
        const full = w++ < filledWin;
        ctx.fillStyle = full ? '#fff1c9' : '#2a3550';
        rr(fx, fy, ww - s * 0.05, s * 0.09, s * 0.03); ctx.fill();
        if (full) { ctx.fillStyle = p.dark; ctx.beginPath(); ctx.arc(fx + (ww - s * 0.05) / 2, fy + s * 0.045, s * 0.03, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // Frontscheibe + Heckscheibe
    ctx.fillStyle = '#2a3550';
    rr(L / 2 - s * 0.22, -Wd * 0.4, s * 0.15, Wd * 0.8, s * 0.06); ctx.fill();
    ctx.fillStyle = 'rgba(160,215,255,0.6)';
    rr(L / 2 - s * 0.2, -Wd * 0.32, s * 0.05, Wd * 0.4, s * 0.025); ctx.fill();
    ctx.fillStyle = '#2a3550';
    rr(-L / 2 + s * 0.04, -Wd * 0.3, s * 0.07, Wd * 0.6, s * 0.03); ctx.fill();
    // Scheinwerfer
    ctx.fillStyle = '#fff7c2';
    rr(L / 2 - s * 0.06, -Wd * 0.44, s * 0.05, Wd * 0.16, s * 0.02); ctx.fill();
    rr(L / 2 - s * 0.06, Wd * 0.28, s * 0.05, Wd * 0.16, s * 0.02); ctx.fill();
    // Pfeil (Fahrtrichtung)
    const ax = L / 2 - s * 0.55;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = s * 0.09; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ax - s * 0.1, -Wd * 0.17); ctx.lineTo(ax + s * 0.04, 0); ctx.lineTo(ax - s * 0.1, Wd * 0.17);
    ctx.stroke();
    ctx.restore();

    // freie Plätze (Zahl immer aufrecht)
    const nx = Math.min(0, L / 2 - s * 1.12) * sc;
    const cx = x + Math.cos(ang) * nx, cy = y + Math.sin(ang) * nx;
    const left = b.cap - shown;
    if (left > 0) {
      ctx.fillStyle = '#fff';
      const ts = Math.max(sc, 0.82);
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.25 * ts, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.dark;
      ctx.font = `800 ${Math.round(s * 0.27 * ts)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(left), cx, cy + s * 0.015 * ts);
    }
  }

  function drawPerson(x, y, color, sz, phase = 0, alpha = 1) {
    const p = PALETTE[color];
    const bob = phase ? Math.abs(Math.sin(phase)) * sz * 0.12 : 0;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x, y + sz * 0.62, sz * 0.38, sz * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    const by = y - bob;
    const g = ctx.createLinearGradient(0, by - sz * 0.1, 0, by + sz * 0.6);
    g.addColorStop(0, p.light); g.addColorStop(0.5, p.base); g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    rr(x - sz * 0.36, by - sz * 0.08, sz * 0.72, sz * 0.68, sz * 0.3); ctx.fill();
    ctx.fillStyle = '#ffd7b0';
    ctx.beginPath(); ctx.arc(x, by - sz * 0.34, sz * 0.27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b3a2a';
    ctx.beginPath(); ctx.arc(x, by - sz * 0.4, sz * 0.27, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(x - sz * 0.24, by - sz * 0.02, sz * 0.16, sz * 0.3, sz * 0.08); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawScene(now) {
    const s = G.s;
    // Gehweg mit Haltestelle
    const swTop = G.oy, swH = s * G.qH;
    ctx.fillStyle = '#5e5f92';
    ctx.fillRect(0, swTop, W, swH);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (let x = (-(now / 40) % (s * 0.7)) * 0; x < W; x += s * 0.7) { ctx.moveTo(x, swTop); ctx.lineTo(x, swTop + swH); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, swTop + swH - s * 0.08, W, s * 0.08);
    // Straße
    const rTop = swTop + swH, rH = s * 1.0;
    ctx.fillStyle = '#3c4064';
    ctx.fillRect(0, rTop, W, rH);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = s * 0.05;
    ctx.setLineDash([s * 0.35, s * 0.3]);
    ctx.beginPath(); ctx.moveTo(0, G.roadY); ctx.lineTo(W, G.roadY); ctx.stroke();
    ctx.setLineDash([]);

    // Haltebuchten
    const full = S.bays.filter((id) => id >= 0).length;
    const bx0 = G.bays[0].x - G.bw / 2, bwAll = G.bw * BAYS;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(bx0 - s * 0.1, G.bayTop, bwAll + s * 0.2, G.bayBot - G.bayTop, s * 0.3); ctx.fill();
    G.bays.forEach((bay, i) => {
      const warn = full >= BAYS - 1 && S.bays[i] < 0;
      ctx.strokeStyle = warn ? `rgba(255,90,110,${0.55 + 0.35 * Math.sin(now / 160)})` : 'rgba(255,255,255,0.33)';
      ctx.lineWidth = s * 0.05;
      ctx.setLineDash([s * 0.18, s * 0.12]);
      rr(bay.x - G.bw * 0.42, G.bayTop + s * 0.1, G.bw * 0.84, G.bayBot - G.bayTop - s * 0.2, s * 0.2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.font = `800 ${Math.round(s * 0.5)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', bay.x, G.bayBot - G.s * 0.55);
    });

    // Busparkplatz mit Ringstraße
    const pad = G.ring * s;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(G.lx - pad + s * 0.04, G.ly - pad + s * 0.12, G.lotW + pad * 2, G.lotH + pad * 2, s * 0.6); ctx.fill();
    ctx.fillStyle = '#41456a';
    rr(G.lx - pad, G.ly - pad, G.lotW + pad * 2, G.lotH + pad * 2, s * 0.6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = s * 0.05;
    ctx.setLineDash([s * 0.3, s * 0.25]);
    rr(G.x0, G.y0, G.x1 - G.x0, G.y1 - G.y0, s * 0.35); ctx.stroke();
    ctx.setLineDash([]);
    const lg = ctx.createLinearGradient(0, G.ly, 0, G.ly + G.lotH);
    lg.addColorStop(0, '#565b85'); lg.addColorStop(1, '#4b4f76');
    ctx.fillStyle = lg;
    rr(G.lx, G.ly, G.lotW, G.lotH, s * 0.25); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.beginPath();
    for (let x = 1; x < S.cols; x++) { ctx.moveTo(G.lx + x * s, G.ly + s * 0.15); ctx.lineTo(G.lx + x * s, G.ly + G.lotH - s * 0.15); }
    for (let y = 1; y < S.rows; y++) { ctx.moveTo(G.lx + s * 0.15, G.ly + y * s); ctx.lineTo(G.lx + G.lotW - s * 0.15, G.ly + y * s); }
    ctx.stroke();
    // Bäume an den unteren Ecken
    for (const [tx, ty] of [[G.lx - pad, G.ly + G.lotH + pad], [G.lx + G.lotW + pad, G.ly + G.lotH + pad]]) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(tx + s * 0.05, ty + s * 0.1, s * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2fae5c';
      ctx.beginPath(); ctx.arc(tx, ty, s * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#56d17f';
      ctx.beginPath(); ctx.arc(tx - s * 0.1, ty - s * 0.1, s * 0.24, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawStopSign() {
    const s = G.s;
    const x = s * 0.45, y = G.queueY;
    ctx.fillStyle = '#c9cbe0';
    rr(x - s * 0.04, y - s * 0.2, s * 0.08, s * 0.75, s * 0.03); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(x + s * 0.02, y - s * 0.22, s * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.arc(x, y - s * 0.25, s * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1d9a52'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.arc(x, y - s * 0.25, s * 0.23, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#1d9a52';
    ctx.font = `900 ${Math.round(s * 0.3)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', x, y - s * 0.24);
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!G) return;
    drawScene(now);

    // Busse: stehende zuerst, fahrende oben drauf
    const still = [], moving = [];
    for (const b of S.buses) {
      const v = V.buses[b.id];
      const driving = v.leg && now >= v.leg.t0 && now < v.leg.t0 + v.leg.dur;
      const leaving = v.departAt !== undefined && now >= v.departAt;
      (driving || leaving ? moving : still).push(b.id);
    }
    for (const id of [...still, ...moving]) {
      const p = busPose(id, now);
      if (!p) continue;
      const glow = hintBus === id ? 0.6 + 0.4 * Math.sin(now / 140) : 0;
      drawBus(S.buses[id], p.x, p.y, p.ang, p.sc, V.buses[id].shown, glow);
    }

    // Warteschlange
    const sz = G.s * 0.42;
    const walking = Math.abs(S.qi - V.qv) > 0.02;
    for (let g = S.qi; g < S.queue.length; g++) {
      const first = queuePos(g, 0);
      if (first.x > W + G.sp) break;
      for (let k = 0; k < GROUP; k++) {
        const q = queuePos(g, k);
        drawPerson(q.x, q.y, S.queue[g], sz, walking ? now / 70 + k + g : 0);
      }
    }
    drawStopSign();

    // Einsteigende Fahrgäste
    for (const w of V.walkers) {
      if (now < w.t0) {
        drawPerson(w.sx, w.sy, w.color, sz);
        continue;
      }
      const u = clamp01((now - w.t0) / w.dur);
      const e = smooth(u);
      const cx = w.ex, cy = w.sy;
      const x = (1 - e) * (1 - e) * w.sx + 2 * (1 - e) * e * cx + e * e * w.ex;
      const y = (1 - e) * (1 - e) * w.sy + 2 * (1 - e) * e * cy + e * e * w.ey;
      drawPerson(x, y, w.color, sz * (1 - 0.35 * e), now / 60, u > 0.85 ? (1 - u) / 0.15 : 1);
    }

    // Konfetti
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function update(now, dt) {
    timers = timers.filter((t) => { if (now >= t.t) { t.fn(); return false; } return true; });
    director(now);
    V.qv += (S.qi - V.qv) * Math.min(1, dt * 9);
    if (Math.abs(S.qi - V.qv) < 0.002) V.qv = S.qi;
    V.walkers = V.walkers.filter((w) => {
      if (now < w.t0 + w.dur) return true;
      V.buses[w.bus].shown += 1;
      if (w.last) sfx.drop();
      return false;
    });
    for (const p of particles) {
      p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt; p.life -= dt * 0.8;
    }
    particles = particles.filter((p) => p.life > 0 && p.y < H + 50);
    if (hintBus !== null && (S.buses[hintBus].gone || now > hintUntil)) hintBus = null;

    if (endShown) return;
    const settled = !V.walkers.length && S.buses.every((b) => !b.gone || now >= V.buses[b.id].arrive);
    if (S.won && settled && now > V.busyUntil + 200) {
      endShown = true;
      sfx.win();
      for (let k = 0; k < 4; k++) burst(W * (0.2 + 0.2 * k), H * 0.35, 40, PALETTE.map((p) => p.base));
      showWin();
    } else if (isStuck(S) && settled) {
      if (!failAt) failAt = now + 650;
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
    const s = G.s;
    const cx = Math.floor((px - G.lx) / s), cy = Math.floor((py - G.ly) / s);
    let best = -1, bd = Infinity;
    for (const b of S.buses) {
      if (b.gone) continue;
      for (const [x, y] of busCells(b)) {
        if (x === cx && y === cy) return b.id;
        const d = Math.hypot(G.lx + (x + 0.5) * s - px, G.ly + (y + 0.5) * s - py);
        if (d < s * 0.75 && d < bd) { bd = d; best = b.id; }
      }
    }
    return best;
  }

  // Busse, die logisch schon los sind, aber noch auf eine freie Bucht warten, blockieren sichtbar
  function pendingBlocker(b, now) {
    const path = pathCells(b, S.cols, S.rows);
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i];
      for (const o of S.buses) {
        if (!o.gone) continue;
        const v = V.buses[o.id];
        if (v.leg && v.leg.t0 > now && busCells(o).some(([a, c]) => a === x && c === y)) return { by: o.id, free: i };
      }
    }
    return null;
  }

  function onTap(e) {
    if (!G || endShown) return;
    const now = performance.now();
    const r = canvas.getBoundingClientRect();
    const id = busAt(e.clientX - r.left, e.clientY - r.top);
    if (id < 0) return;
    const b = S.buses[id];
    const v = V.buses[id];
    if (v.bump) return;

    const probe = tap(cloneState(S), id);
    const pend = pendingBlocker(b, now);
    let blk = probe && probe.blocked;
    if (pend && (!blk || pend.free < blk.free)) blk = pend;
    if (blk) {
      const dist = blk.free * G.s + G.s * 0.16;
      const dur = 260 + blk.free * 70;
      v.bump = { t0: now, dur, dist };
      timers.push({ t: now + dur / 2, fn: () => { V.buses[blk.by].shake = performance.now(); sfx.honk(); haptic(); } });
      return;
    }
    if (probe && probe.full) {
      v.shake = now;
      sfx.error();
      if (now - lastFullToast > 1500) { toast(screen, 'Alle Haltebuchten belegt'); lastFullToast = now; }
      return;
    }

    history.push(cloneState(S));
    tap(S, id);
    usedHint = usedHint || hintBus === id;
    hintBus = null;
    sfx.pick();
    const path = routeToBay(b);
    const dur = legDur(path);
    const t0 = Math.max(now, V.bayFree[b.bay] - dur + 150);
    v.leg = { t0, dur, path };
    v.arrive = t0 + dur;
    V.busyUntil = Math.max(V.busyUntil, v.arrive);
    timers.push({ t: v.arrive, fn: () => sfx.tap() });
  }

  function undo() {
    const now = performance.now();
    if (endShown || !history.length) return;
    if (V.walkers.length || now < V.busyUntil) { toast(screen, 'Kurz warten …', 900); return; }
    S = history.pop();
    usedUndo = true;
    resetVisuals(now, false);
    sfx.tap();
  }

  function showHint() {
    if (endShown) return;
    const id = findHint(S);
    if (id === null) {
      toast(screen, 'Sackgasse – mach einen Zug rückgängig');
      sfx.error();
      return;
    }
    usedHint = true;
    hintBus = id;
    hintUntil = performance.now() + 2600;
    sfx.tap();
  }

  function showWin() {
    const stars = usedHint ? 1 : usedUndo ? 2 : 3;
    const best = store.get('stars', {});
    best[level] = Math.max(best[level] || 0, stars);
    store.set('stars', best);
    store.set('level', level + 1);
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">${[1, 2, 3].map((k) => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
        <h2>Alle an Bord!</h2>
        <p>Level ${level}: ${S.queue.length * GROUP} Fahrgäste, ${S.buses.length} Busse</p>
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
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">🚌💥</div>
        <h2>Buchten voll!</h2>
        <p>Kein Bus in den Haltebuchten passt zur Farbe der wartenden Fahrgäste.</p>
        <div class="actions">
          <button class="big-btn" data-act="retry">Nochmal</button>
          ${history.length ? '<button class="big-btn secondary" data-act="undo">Zug zurück</button>' : ''}
        </div>
      </div></div>`);
    ov.querySelector('[data-act=retry]').addEventListener('click', () => { sfx.tap(); ov.remove(); restart(true); });
    ov.querySelector('[data-act=undo]')?.addEventListener('click', () => {
      sfx.tap(); ov.remove();
      S = history.pop(); usedUndo = true; resetVisuals(performance.now(), false);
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
  tools.querySelector('[data-act=undo]').addEventListener('click', undo);
  tools.querySelector('[data-act=hint]').addEventListener('click', showHint);
  tools.querySelector('[data-act=restart]').addEventListener('click', () => { sfx.tap(); restart(true); });

  stage.__debug = () => ({ S, G, V, findHint: () => findHint(S), busPose }); // für automatische Tests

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
