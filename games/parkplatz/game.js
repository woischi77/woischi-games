// Grafik + Bedienung für "Parkplatz-Chaos".
import { BUS_CAP, WAIT_SLOTS, DIRS, generateLevel, createState, cloneState, tap, hint as findHint, pathCells, carCells } from './logic.js';
import { sfx, haptic } from '../../js/core/sound.js';
import { el, ICONS, toast } from '../../js/core/ui.js';

// Autofarben (gleiche Farbwelt wie Paket-Sortierer)
const PALETTE = [
  { base: '#ff1641', light: '#ff8a96', dark: '#c8293b' },
  { base: '#008bff', light: '#86c1ff', dark: '#1f6fd0' },
  { base: '#ffcc33', light: '#ffe183', dark: '#d79e00' },
  { base: '#21d337', light: '#80e6aa', dark: '#1d9a52' },
  { base: '#a628ef', light: '#c39dff', dark: '#7238d6' },
  { base: '#ff8a2b', light: '#ffb470', dark: '#d0600a' },
];
const ANG = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 };

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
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
  let levelData, S, history, usedUndo, usedHint, moves;
  let V; // Darstellung: Autos, Transporter, Wartebereich, Zeitplan
  let particles = [], timers = [], hintCar = null, endAt = 0, endShown = false;
  let W = 0, H = 0, dpr = 1, G = null;
  let running = true;

  function newLevel() {
    levelData = generateLevel(level);
    S = createState(levelData);
    history = [];
    usedUndo = false;
    usedHint = false;
    moves = 0;
    resetVisuals(performance.now(), true);
  }

  // Darstellung aus Logik-Zustand neu aufbauen (Start, Rückgängig)
  function resetVisuals(now, fresh) {
    particles = [];
    timers = [];
    hintCar = null;
    endAt = 0;
    endShown = false;
    V = {
      cars: S.cars.map((c) => ({ id: c.id, legs: [], shake: -1, bump: null, attach: null, waitSlot: -1 })),
      busDock: [], busDepart: [], busArrive: [], // je Transporter: Zeiten
      slotCar: new Array(WAIT_SLOTS).fill(-1),
      slotFree: new Array(WAIT_SLOTS).fill(0),
      busyUntil: 0,
    };
    V.busDock[S.bus] = fresh ? now + 650 : now - 1;
    V.busArrive[S.bus] = [];
    S.onBus.forEach((id, k) => { V.cars[id].attach = { bus: S.bus, slot: k }; V.cars[id].legs.push({ t0: -1, dur: 0, path: null, end: 'bus', bus: S.bus, slot: k }); V.busArrive[S.bus].push(0); });
    S.waiting.forEach((id, k) => { V.slotCar[k] = id; V.cars[id].waitSlot = k; V.cars[id].legs.push({ t0: -1, dur: 0, path: null, end: 'wait', slot: k }); });
    updateSubtitle();
  }

  function updateSubtitle() {
    setSubtitle(`Level ${level} · Transporter ${Math.min(S.bus + 1, S.buses.length)}/${S.buses.length}`);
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
    const topH = 1.7 + 0.25 + 2.3 + 0.25; // Straße, Abstand, Wartebereich, Abstand
    const ring = 0.95;
    const sH = H / (topH + ring * 2 + rows + 0.8);
    const sW = W / (cols + ring * 2 + 0.9);
    const sTop = W / 8.1;
    const s = Math.min(sH, sW, sTop, 70);
    const total = s * (topH + ring * 2 + rows);
    const oy = Math.max(0, (H - total) / 2);
    const roadY = oy + s * 0.85;
    const waitTop = oy + s * 1.95;
    const lotW = cols * s, lotH = rows * s;
    const lx = (W - lotW) / 2, ly = waitTop + s * (2.3 + 0.25 + ring);
    const lane = s * ring / 2;
    const busLen = 7.7 * s;
    G = {
      s, roadY, waitTop, lx, ly, lotW, lotH, ring,
      x0: lx - lane, x1: lx + lotW + lane, y0: ly - lane, y1: ly + lotH + lane,
      dockX: (W - busLen) / 2,
      slots: Array.from({ length: WAIT_SLOTS }, (_, i) => ({ x: W / 2 + (i - (WAIT_SLOTS - 1) / 2) * 1.3 * s, y: waitTop + 1.15 * s })),
    };
  }

  const busSlotX = (k) => G.dockX + s_() * (0.25 + 1.05 + k * 2.05);
  function s_() { return G.s; }

  function gridPos(c) {
    const s = G.s;
    const h = c.dir === 'L' || c.dir === 'R';
    return { x: G.lx + (c.x + (h ? c.len / 2 : 0.5)) * s, y: G.ly + (c.y + (h ? 0.5 : c.len / 2)) * s, ang: ANG[c.dir] };
  }

  // Bus-Position (x-Versatz) zum Zeitpunkt t
  function busX(b, t) {
    const dock = V.busDock[b];
    if (dock === undefined) return null;
    if (t < dock) {
      const u = 1 - (dock - t) / 650;
      if (u < 0) return null;
      return G.dockX - (1 - easeOut(u)) * (W * 1.1);
    }
    const dep = V.busDepart[b];
    if (dep !== undefined && t > dep) {
      const u = (t - dep) / 750;
      if (u > 1) return null;
      return G.dockX + easeIn(u) * W * 1.2;
    }
    return G.dockX;
  }

  // Position eines Autos zum Zeitpunkt t
  function carPose(id, t) {
    const c = S.cars[id], v = V.cars[id];
    let leg = null;
    for (const l of v.legs) if (l.t0 <= t) leg = l;
    if (!leg) {
      const p = gridPos(c);
      if (v.bump) {
        const u = (t - v.bump.t0) / v.bump.dur;
        if (u >= 1) v.bump = null;
        else {
          const k = Math.sin(Math.PI * clamp01(u)) * v.bump.dist;
          const [dx, dy] = DIRS[c.dir];
          p.x += dx * k; p.y += dy * k;
        }
      }
      if (v.shake >= 0) {
        const u = (t - v.shake) / 380;
        if (u >= 1) v.shake = -1;
        else p.ang += Math.sin(u * Math.PI * 6) * 0.09 * (1 - u);
      }
      // Motor läuft (wartet auf Abfahrt)
      if (c.gone) { p.x += Math.sin(t / 30) * G.s * 0.012; }
      return p;
    }
    const u = leg.dur ? clamp01((t - leg.t0) / leg.dur) : 1;
    if (u >= 1) return endPose(leg, t);
    const p = along(leg.path, drive(u) * leg.path.len);
    if (leg.endAng !== undefined && u > 0.75) p.ang = lerpAngle(p.ang, leg.endAng, smooth((u - 0.75) / 0.25));
    return p;
  }

  function endPose(leg, t) {
    if (leg.end === 'bus') {
      const x = busX(leg.bus, t);
      if (x === null) return null;
      return { x: x + (busSlotX(leg.slot) - G.dockX), y: G.roadY, ang: 0 };
    }
    if (leg.end === 'wait') { const p = G.slots[leg.slot]; return { x: p.x, y: p.y, ang: -Math.PI / 2 }; }
    const last = leg.path.pts[leg.path.pts.length - 1];
    return { x: last.x, y: last.y, ang: along(leg.path, leg.path.len).ang };
  }

  // ---------- Routen ----------
  function exitPoint(c) {
    const p = gridPos(c);
    const side = c.dir === 'U' ? 'top' : c.dir === 'D' ? 'bottom' : c.dir === 'L' ? 'left' : 'right';
    const e = side === 'top' ? { x: p.x, y: G.y0 } : side === 'bottom' ? { x: p.x, y: G.y1 }
      : side === 'left' ? { x: G.x0, y: p.y } : { x: G.x1, y: p.y };
    return { p, e, side };
  }
  function routeFromLot(c, target) {
    const { p, e, side } = exitPoint(c);
    const TL = { x: G.x0, y: G.y0 }, TR = { x: G.x1, y: G.y0 }, BL = { x: G.x0, y: G.y1 }, BR = { x: G.x1, y: G.y1 };
    const pts = [p, e];
    if (target.kind === 'bus') {
      if (side === 'right') pts.push(TR, TL);
      else if (side === 'bottom') pts.push(BL, TL);
      else pts.push(TL);
      pts.push(...toRoad(target));
    } else {
      const tx = target.x;
      if (side === 'left') pts.push(TL);
      else if (side === 'right') pts.push(TR);
      else if (side === 'bottom') pts.push(...(e.x < (G.x0 + G.x1) / 2 ? [BL, TL] : [BR, TR]));
      pts.push({ x: tx, y: G.y0 }, { x: tx, y: target.y });
    }
    return rounded(pts);
  }
  function toRoad(target) {
    const s = G.s;
    const bx = Math.min(G.x0, G.dockX - s * 0.6);
    return [{ x: G.x0, y: G.waitTop + s * 2.3 }, { x: bx, y: G.roadY + s * 0.2 }, { x: bx + s * 0.6, y: G.roadY }, { x: target.x, y: G.roadY }];
  }
  function routeFromWait(slot, target) {
    const a = G.slots[slot];
    const s = G.s;
    return rounded([{ x: a.x, y: a.y }, { x: a.x, y: G.roadY + s * 0.9 }, { x: (a.x + target.x) / 2, y: G.roadY }, { x: target.x, y: G.roadY }]);
  }
  const legDur = (path) => Math.max(380, 220 + (path.len / (G.s * 19)) * 1000);

  // Ereignisse aus der Logik in einen Zeitplan übersetzen
  function schedule(events, now) {
    let lastT = now;
    for (const ev of events) {
      const v = V.cars[ev.id];
      const c = S.cars[ev.id];
      if (ev.to === 'bus') {
        const target = { kind: 'bus', x: busSlotX(ev.slot) };
        let path, ready;
        if (ev.from === 'lot') { path = routeFromLot(c, target); ready = now; }
        else {
          path = routeFromWait(v.waitSlot, target);
          const prev = v.legs[v.legs.length - 1];
          ready = Math.max(now, prev.t0 + prev.dur);
        }
        const dur = legDur(path);
        const t0 = Math.max(ready, V.busDock[ev.bus] - dur + 120);
        if (ev.from === 'wait') {
          V.slotFree[v.waitSlot] = t0 + 250;
          V.slotCar[v.waitSlot] = -1;
          v.waitSlot = -1;
        }
        v.legs.push({ t0, dur, path, end: 'bus', bus: ev.bus, slot: ev.slot, endAng: 0 });
        const arr = t0 + dur;
        (V.busArrive[ev.bus] = V.busArrive[ev.bus] || []).push(arr);
        timers.push({ t: arr, fn: () => { sfx.drop(); haptic(); } });
        if (ev.slot === BUS_CAP - 1) {
          const dep = Math.max(...V.busArrive[ev.bus]) + 280;
          V.busDepart[ev.bus] = dep;
          V.busDock[ev.bus + 1] = dep + 650;
          V.busArrive[ev.bus + 1] = [];
          const b = ev.bus;
          timers.push({ t: dep, fn: () => { sfx.complete(); burst(W / 2, G.roadY, 22, [PALETTE[S.buses[b]].base, '#fff', '#ffe066']); updateSubtitle(); } });
          lastT = Math.max(lastT, dep + 750);
        }
        lastT = Math.max(lastT, arr);
      } else if (ev.to === 'wait') {
        // freien Platz mit frühester Freigabe wählen
        let k = -1;
        for (let i = 0; i < WAIT_SLOTS; i++) if (V.slotCar[i] < 0 && (k < 0 || V.slotFree[i] < V.slotFree[k])) k = i;
        V.slotCar[k] = ev.id;
        v.waitSlot = k;
        const sp = G.slots[k];
        const path = routeFromLot(c, { kind: 'wait', x: sp.x, y: sp.y });
        const dur = legDur(path);
        const t0 = Math.max(now, V.slotFree[k] - dur + 100);
        v.legs.push({ t0, dur, path, end: 'wait', slot: k, endAng: -Math.PI / 2 });
        timers.push({ t: t0 + dur, fn: () => sfx.drop() });
        lastT = Math.max(lastT, t0 + dur);
      } else {
        // kein Platz mehr: fährt bis vor den Wartebereich und bleibt stehen
        const { p, e } = exitPoint(c);
        const path = rounded([p, e, { x: W / 2, y: G.y0 }]);
        const dur = legDur(path);
        v.legs.push({ t0: now, dur, path, end: 'stop' });
        lastT = Math.max(lastT, now + dur + 300);
      }
    }
    V.busyUntil = Math.max(V.busyUntil, lastT);
    if (S.failed) endAt = lastT + 200;
    if (S.won) endAt = lastT + 250;
  }

  // ---------- Zeichnen ----------
  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, rad) : ctx.rect(x, y, w, h);
  }

  function drawCar(color, x, y, ang, glow = 0) {
    const s = G.s, p = PALETTE[color];
    const L = s * 1.8, Wd = s * 0.8;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    // Schatten
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    rr(-L / 2 + s * 0.03, -Wd / 2 + s * 0.08, L, Wd, s * 0.22); ctx.fill();
    // Räder
    ctx.fillStyle = '#1b1b26';
    for (const wx of [-L * 0.3, L * 0.28]) for (const wy of [-1, 1]) { rr(wx - s * 0.16, wy * Wd / 2 - s * 0.07, s * 0.32, s * 0.14, s * 0.05); ctx.fill(); }
    if (glow) { ctx.shadowColor = '#fff6a0'; ctx.shadowBlur = s * 0.6 * glow; }
    // Karosserie
    const g = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
    g.addColorStop(0, p.light); g.addColorStop(0.45, p.base); g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    rr(-L / 2, -Wd / 2, L, Wd, s * 0.24); ctx.fill();
    ctx.shadowBlur = 0;
    // Frontscheibe + Heckscheibe
    ctx.fillStyle = '#2a3550';
    rr(L * 0.08, -Wd * 0.36, L * 0.17, Wd * 0.72, s * 0.08); ctx.fill();
    rr(-L * 0.36, -Wd * 0.34, L * 0.12, Wd * 0.68, s * 0.07); ctx.fill();
    ctx.fillStyle = 'rgba(160,215,255,0.55)';
    rr(L * 0.1, -Wd * 0.32, L * 0.06, Wd * 0.5, s * 0.04); ctx.fill();
    // Dach
    const rg = ctx.createLinearGradient(0, -Wd * 0.34, 0, Wd * 0.34);
    rg.addColorStop(0, p.light); rg.addColorStop(1, p.base);
    ctx.fillStyle = rg;
    rr(-L * 0.24, -Wd * 0.34, L * 0.32, Wd * 0.68, s * 0.1); ctx.fill();
    // Pfeil auf dem Dach (Fahrtrichtung)
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = s * 0.09; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-L * 0.2, 0); ctx.lineTo(-L * 0.02, 0); ctx.moveTo(-L * 0.1, -Wd * 0.2); ctx.lineTo(-L * 0.02, 0); ctx.lineTo(-L * 0.1, Wd * 0.2);
    ctx.stroke();
    // Scheinwerfer + Rücklichter
    ctx.fillStyle = '#fff7c2';
    rr(L / 2 - s * 0.1, -Wd * 0.4, s * 0.07, Wd * 0.2, s * 0.03); ctx.fill();
    rr(L / 2 - s * 0.1, Wd * 0.2, s * 0.07, Wd * 0.2, s * 0.03); ctx.fill();
    ctx.fillStyle = '#ff3045';
    rr(-L / 2 + s * 0.03, -Wd * 0.38, s * 0.06, Wd * 0.18, s * 0.03); ctx.fill();
    rr(-L / 2 + s * 0.03, Wd * 0.2, s * 0.06, Wd * 0.18, s * 0.03); ctx.fill();
    // Glanz
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(-L * 0.42, -Wd * 0.46, L * 0.84, Wd * 0.14, s * 0.06); ctx.fill();
    ctx.restore();
  }

  function drawBus(b, x) {
    const s = G.s, y = G.roadY, p = PALETTE[S.buses[b]];
    const bedL = 6.4 * s, bedH = 1.12 * s;
    // Schatten
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    rr(x + s * 0.05, y - bedH / 2 + s * 0.12, 7.7 * s, bedH, s * 0.2); ctx.fill();
    // Ladefläche
    const g = ctx.createLinearGradient(0, y - bedH / 2, 0, y + bedH / 2);
    g.addColorStop(0, '#d9dde8'); g.addColorStop(1, '#9aa1b5');
    ctx.fillStyle = g;
    rr(x, y - bedH / 2, bedL, bedH, s * 0.18); ctx.fill();
    // Seitenstreifen in Transporterfarbe
    ctx.fillStyle = p.base;
    rr(x, y - bedH / 2, bedL, s * 0.13, s * 0.06); ctx.fill();
    rr(x, y + bedH / 2 - s * 0.13, bedL, s * 0.13, s * 0.06); ctx.fill();
    // Stellplätze
    for (let k = 0; k < BUS_CAP; k++) {
      const cx = x + s * (0.25 + 1.05 + k * 2.05);
      ctx.strokeStyle = 'rgba(60,66,90,0.35)';
      ctx.lineWidth = s * 0.05;
      ctx.setLineDash([s * 0.15, s * 0.12]);
      rr(cx - s * 0.95, y - s * 0.42, s * 1.9, s * 0.84, s * 0.2); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Führerhaus
    const cx = x + 6.45 * s;
    const cg = ctx.createLinearGradient(0, y - bedH / 2, 0, y + bedH / 2);
    cg.addColorStop(0, p.light); cg.addColorStop(0.5, p.base); cg.addColorStop(1, p.dark);
    ctx.fillStyle = cg;
    rr(cx, y - bedH / 2, 1.25 * s, bedH, s * 0.3); ctx.fill();
    ctx.fillStyle = '#2a3550';
    rr(cx + 0.75 * s, y - bedH * 0.38, 0.28 * s, bedH * 0.76, s * 0.1); ctx.fill();
    ctx.fillStyle = 'rgba(160,215,255,0.55)';
    rr(cx + 0.8 * s, y - bedH * 0.32, 0.1 * s, bedH * 0.45, s * 0.05); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    rr(cx + 0.1 * s, y - bedH * 0.42, 0.55 * s, bedH * 0.16, s * 0.06); ctx.fill();
    // Zähler (wie viele Autos fehlen)
    const loaded = (V.busArrive[b] || []).filter((t) => t <= performance.now()).length;
    const left = BUS_CAP - Math.min(BUS_CAP, loaded);
    if (left > 0) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx + 0.45 * s, y, s * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.dark;
      ctx.font = `800 ${Math.round(s * 0.4)}px ui-rounded, -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(left), cx + 0.45 * s, y + s * 0.02);
    }
  }

  function drawScene(now) {
    const s = G.s;
    // Abendhimmel über der Laderampe
    const horizon = G.roadY - s * 0.8;
    if (horizon > 26) {
      const step = W / 13;
      ctx.fillStyle = '#ffde9a';
      ctx.beginPath(); ctx.arc(W * 0.73, horizon * 0.42, Math.min(step, horizon * 0.28), 0, Math.PI * 2); ctx.fill();
      const heights = [5, 8, 6, 3, 5, 7, 4, 6, 3, 2, 4, 7, 5];
      heights.forEach((height, i) => {
        const x = step * i, y = horizon * (1 - height / 10);
        ctx.fillStyle = i % 2 ? '#3d6aa0' : '#4f8ac3';
        rr(x, y, step + 1, horizon - y + 4, 3); ctx.fill();
        for (let row = 0; y + 10 + row * 9 < horizon; row++) {
          for (let col = 0; col < 3; col++) {
            ctx.fillStyle = (i * 3 + row * 2 + col) % 5 < 2 ? '#ffda8b' : '#739bca66';
            ctx.fillRect(x + step * (0.16 + col * 0.27), y + 5 + row * 9, step * 0.14, 4);
          }
        }
      });
    }
    // Straße oben
    const rg = ctx.createLinearGradient(0, G.roadY - s * 0.85, 0, G.roadY + s * 0.85);
    rg.addColorStop(0, '#454a6b'); rg.addColorStop(1, '#383c59');
    ctx.fillStyle = rg;
    ctx.fillRect(0, G.roadY - s * 0.8, W, s * 1.6);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, G.roadY - s * 0.8, W, s * 0.05);
    ctx.fillRect(0, G.roadY + s * 0.75, W, s * 0.05);

    // Wartebereich
    const ww = WAIT_SLOTS * 1.3 * s + s * 0.3;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(W / 2 - ww / 2, G.waitTop, ww, s * 2.3, s * 0.3); ctx.fill();
    const full = S.waiting.length;
    G.slots.forEach((p, i) => {
      const warn = full >= WAIT_SLOTS - 1 && V.slotCar[i] < 0;
      ctx.strokeStyle = warn ? `rgba(255,90,110,${0.55 + 0.35 * Math.sin(now / 160)})` : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = s * 0.05;
      rr(p.x - s * 0.52, p.y - s * 1.0, s * 1.04, s * 2.0, s * 0.18); ctx.stroke();
      ctx.fillStyle = '#354879ad'; ctx.fill();
      ctx.fillStyle = warn ? '#ffabb2' : '#fff';
      ctx.font = `800 ${Math.round(s * 0.5)}px ui-rounded, -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('P', p.x, p.y);
    });

    // Parkplatz mit Ringstraße
    const pad = G.ring * s;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(G.lx - pad + s * 0.04, G.ly - pad + s * 0.12, G.lotW + pad * 2, G.lotH + pad * 2, s * 0.6); ctx.fill();
    ctx.fillStyle = '#707d9b';
    rr(G.lx - pad, G.ly - pad, G.lotW + pad * 2, G.lotH + pad * 2, s * 0.6); ctx.fill();
    // Mittellinie Ringstraße
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = s * 0.05;
    ctx.setLineDash([s * 0.3, s * 0.25]);
    rr(G.x0, G.y0, G.x1 - G.x0, G.y1 - G.y0, s * 0.35); ctx.stroke();
    ctx.setLineDash([]);
    // Parkfläche
    const lg = ctx.createLinearGradient(0, G.ly, 0, G.ly + G.lotH);
    lg.addColorStop(0, '#dce9f5'); lg.addColorStop(1, '#bdd1e4');
    ctx.fillStyle = lg;
    rr(G.lx, G.ly, G.lotW, G.lotH, s * 0.25); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.07; ctx.stroke();
    // Markierungen
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.beginPath();
    for (let x = 1; x < S.cols; x++) { ctx.moveTo(G.lx + x * s, G.ly + s * 0.15); ctx.lineTo(G.lx + x * s, G.ly + G.lotH - s * 0.15); }
    for (let y = 1; y < S.rows; y++) { ctx.moveTo(G.lx + s * 0.15, G.ly + y * s); ctx.lineTo(G.lx + G.lotW - s * 0.15, G.ly + y * s); }
    ctx.stroke();
    // Bäume in den Ecken
    for (const [tx, ty] of [[G.lx - pad, G.ly - pad], [G.lx + G.lotW + pad, G.ly - pad], [G.lx - pad, G.ly + G.lotH + pad], [G.lx + G.lotW + pad, G.ly + G.lotH + pad]]) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(tx + s * 0.05, ty + s * 0.1, s * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#147554';
      ctx.beginPath(); ctx.arc(tx, ty, s * 0.42, 0, Math.PI * 2); ctx.fill();
      for (const [x, y, radius, color] of [[0.13, 0, 0.27, '#28af69'], [-0.13, 0.06, 0.24, '#4acb74'], [-0.05, -0.17, 0.24, '#7ce684'], [-0.12, -0.24, 0.07, '#cbf998']]) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(tx + s * x, ty + s * y, s * radius, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!G) return;
    drawScene(now);

    // Transporter
    for (let b = Math.max(0, S.bus - 2); b < Math.min(S.buses.length, S.bus + 2); b++) {
      const x = busX(b, now);
      if (x !== null) drawBus(b, x);
    }

    // Autos: erst stehende, dann fahrende
    const still = [], moving = [];
    for (const c of S.cars) {
      const v = V.cars[c.id];
      const leg = v.legs.filter((l) => l.t0 <= now).pop();
      const isMoving = leg && now < leg.t0 + leg.dur;
      (isMoving ? moving : still).push(c.id);
    }
    for (const id of [...still, ...moving]) {
      const p = carPose(id, now);
      if (!p) continue;
      const glow = hintCar === id ? 0.6 + 0.4 * Math.sin(now / 140) : 0;
      drawCar(S.cars[id].color, p.x, p.y, p.ang, glow);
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
    for (const p of particles) {
      p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt; p.life -= dt * 0.8;
    }
    particles = particles.filter((p) => p.life > 0 && p.y < H + 50);
    if (hintCar !== null && (S.cars[hintCar].gone || now > hintUntil)) hintCar = null;
    if (endAt && !endShown && now >= endAt) {
      endShown = true;
      if (S.won) { sfx.win(); for (let k = 0; k < 4; k++) burst(W * (0.2 + 0.2 * k), H * 0.35, 40, PALETTE.map((p) => p.base)); showWin(); }
      else showFail();
    }
  }
  let hintUntil = 0;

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
  function carAt(px, py) {
    const s = G.s;
    const cx = Math.floor((px - G.lx) / s), cy = Math.floor((py - G.ly) / s);
    let best = -1, bd = Infinity;
    for (const c of S.cars) {
      if (c.gone) continue;
      for (const [x, y] of carCells(c)) {
        if (x === cx && y === cy) return c.id;
        // etwas Toleranz für dicke Finger
        const d = Math.hypot(G.lx + (x + 0.5) * s - px, G.ly + (y + 0.5) * s - py);
        if (d < s * 0.75 && d < bd) { bd = d; best = c.id; }
      }
    }
    return best;
  }

  // Autos, die logisch weg sind, aber noch auf Abfahrt warten, blockieren sichtbar
  function pendingBlocker(c, now) {
    const path = pathCells(c, S.cols, S.rows);
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i];
      for (const o of S.cars) {
        if (!o.gone) continue;
        const v = V.cars[o.id];
        if (v.legs.length && v.legs[0].t0 > now && carCells(o).some(([a, b]) => a === x && b === y)) return { by: o.id, free: i };
      }
    }
    return null;
  }

  function onTap(e) {
    if (!G || S.failed || S.won) return;
    const now = performance.now();
    const b = canvas.getBoundingClientRect();
    const id = carAt(e.clientX - b.left, e.clientY - b.top);
    if (id < 0) return;
    const c = S.cars[id];
    const v = V.cars[id];
    if (v.bump) return;

    // zuerst prüfen, ob ein noch wartendes Auto im Weg steht
    const logicBlock = (() => { const tmp = cloneState(S); const r = tap(tmp, id); return r && r.blocked; })();
    const pend = pendingBlocker(c, now);
    let blk = logicBlock;
    if (pend && (!blk || pend.free < blk.free)) blk = pend;
    if (blk) {
      const dist = blk.free * G.s + G.s * 0.16;
      const dur = 260 + blk.free * 70;
      v.bump = { t0: now, dur, dist };
      timers.push({ t: now + dur / 2, fn: () => { V.cars[blk.by].shake = performance.now(); sfx.honk(); haptic(); } });
      return;
    }

    history.push(cloneState(S));
    const res = tap(S, id);
    moves++;
    usedHint = usedHint || hintCar === id;
    hintCar = null;
    sfx.pick();
    schedule(res.events, now);
  }

  function undo() {
    const now = performance.now();
    if (S.failed || S.won || !history.length || now < V.busyUntil) return;
    S = history.pop();
    usedUndo = true;
    resetVisuals(now, false);
    sfx.tap();
  }

  function showHint() {
    if (S.failed || S.won) return;
    const id = findHint(S);
    if (id === null) {
      toast(screen, 'Sackgasse – mach einen Zug rückgängig');
      sfx.error();
      return;
    }
    usedHint = true;
    hintCar = id;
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
        <h2>Geschafft!</h2>
        <p>Level ${level}: ${S.cars.length} Autos verladen</p>
        <div class="actions"><button class="big-btn" data-act="next">Weiter</button></div>
      </div></div>`);
    ov.querySelector('[data-act=next]').addEventListener('click', () => {
      sfx.tap();
      ov.remove();
      level += 1;
      newLevel();
      layout();
    });
    screen.appendChild(ov);
  }

  function showFail() {
    sfx.error();
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">🚗💥</div>
        <h2>Alles voll!</h2>
        <p>Im Wartebereich ist kein Platz mehr.</p>
        <div class="actions">
          <button class="big-btn" data-act="retry">Nochmal</button>
          ${history.length ? '<button class="big-btn secondary" data-act="undo">Zug zurück</button>' : ''}
        </div>
      </div></div>`);
    ov.querySelector('[data-act=retry]').addEventListener('click', () => { sfx.tap(); ov.remove(); S = createState(levelData); history = []; usedUndo = false; usedHint = false; resetVisuals(performance.now(), true); });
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
  tools.querySelector('[data-act=restart]').addEventListener('click', () => {
    sfx.tap();
    S = createState(levelData); history = []; usedUndo = false; usedHint = false;
    resetVisuals(performance.now(), true);
  });

  stage.__debug = () => ({ S, G, V, findHint: () => findHint(S) }); // für automatische Tests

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
