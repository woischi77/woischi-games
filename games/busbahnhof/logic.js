// Spiellogik "Einsteigen, bitte!" (ohne Grafik, damit testbar).
//
// Busfeld (10 × 10 Einheiten): Busse stehen frei verteilt, schauen in 8 Richtungen
// (auch schräg) und fahren nur in Pfeilrichtung. Ist der Weg bis zum Feldrand frei,
// fährt der Bus in die nächste freie Haltebucht.
// Haltebuchten: 1 Express-Platz (nur per Kran), 4 normale, 3 Zusatzplätze (freischaltbar).
// Fahrgäste stehen in einer langen Schlange (je Farbe in Viererblöcken). Die vorderste
// Person steigt in den zuerst angekommenen Bus ihrer Farbe. Voller Bus fährt ab.
// Sonderteile: verdeckte "?"-Busse (Farbe erst sichtbar, wenn der Weg frei ist),
// Depots (Tunnel mit Nachschub), Förderband unten (läuft im Kreis).

export const GROUP = 4;
export const FW = 10, FH = 10;
export const BW = 0.8;                       // Busbreite
export const LEN = { 4: 1.4, 8: 1.95, 12: 2.55 };
export const VIP = 0;
export const NORMAL_BAYS = 4, EXTRA_BAYS = 3;
export const BAY_COUNT = 1 + NORMAL_BAYS + EXTRA_BAYS;
const SQ = Math.SQRT1_2;
// 0 = rechts, dann im Uhrzeigersinn (Bildschirm: y nach unten)
export const DIR8 = [[1, 0], [SQ, SQ], [0, 1], [-SQ, SQ], [-1, 0], [-SQ, -SQ], [0, -1], [SQ, -SQ]];
export const UP = 6;
export const BELT = { y: FH + 1.35, top: FH + 0.25, bot: FH + 2.45, spacing: 1.12, slots: 12, speed: 0.55, x0: 0.75, x1: FW - 0.75 };
const TUNNEL_LEN = 1.15, TUNNEL_W = 1.2;

// ---------- Geometrie (gedrehte Rechtecke) ----------
export function obb(cx, cy, dir, hl, hw) {
  const [ux, uy] = DIR8[dir];
  return { cx, cy, ux, uy, hl, hw };
}
function overlap(a, b, pad = 0) {
  const axes = [[a.ux, a.uy], [-a.uy, a.ux], [b.ux, b.uy], [-b.uy, b.ux]];
  const dx = b.cx - a.cx, dy = b.cy - a.cy;
  for (const [x, y] of axes) {
    const ra = a.hl * Math.abs(x * a.ux + y * a.uy) + a.hw * Math.abs(-x * a.uy + y * a.ux);
    const rb = b.hl * Math.abs(x * b.ux + y * b.uy) + b.hw * Math.abs(-x * b.uy + y * b.ux);
    if (Math.abs(dx * x + dy * y) > ra + rb + pad) return false;
  }
  return true;
}
export function corners(o) {
  const vx = -o.uy, vy = o.ux;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [o.cx + o.ux * o.hl * a + vx * o.hw * b, o.cy + o.uy * o.hl * a + vy * o.hw * b]);
}
export function pointIn(o, px, py, pad = 0) {
  const dx = px - o.cx, dy = py - o.cy;
  return Math.abs(dx * o.ux + dy * o.uy) <= o.hl + pad && Math.abs(-dx * o.uy + dy * o.ux) <= o.hw + pad;
}
// Strecke vom Punkt (x,y) in Richtung dir bis zum Rand des Rechtecks
function rayExit(x, y, dir, x0, y0, x1, y1) {
  const [ux, uy] = DIR8[dir];
  let t = Infinity;
  if (ux > 1e-9) t = Math.min(t, (x1 - x) / ux);
  if (ux < -1e-9) t = Math.min(t, (x0 - x) / ux);
  if (uy > 1e-9) t = Math.min(t, (y1 - y) / uy);
  if (uy < -1e-9) t = Math.min(t, (y0 - y) / uy);
  return Math.max(0, t);
}

export function busBody(b, x = b.x, y = b.y) { return obb(x, y, b.dir, b.len / 2, BW / 2); }
// Fahrweg vor dem Bus bis zum Feldrand
export function busPath(b, x = b.x, y = b.y) {
  const [ux, uy] = DIR8[b.dir];
  const fx = x + ux * b.len / 2, fy = y + uy * b.len / 2;
  const d = rayExit(fx, fy, b.dir, 0, 0, FW, b.kind === 'belt' ? BELT.bot : FH) + 0.05;
  return obb(fx + ux * d / 2, fy + uy * d / 2, b.dir, d / 2, BW / 2 - 0.04);
}
export function tunnelBody(t) {
  const [ux, uy] = DIR8[t.dir];
  return obb(t.x - ux * TUNNEL_LEN / 2, t.y - uy * TUNNEL_LEN / 2, t.dir, TUNNEL_LEN / 2, TUNNEL_W / 2);
}
export function tunnelSpot(t, len) {
  const [ux, uy] = DIR8[t.dir];
  return { x: t.x + ux * (len / 2 + 0.05), y: t.y + uy * (len / 2 + 0.05) };
}
const inside = (o) => corners(o).every(([x, y]) => x > 0.04 && y > 0.04 && x < FW - 0.04 && y < FH - 0.04);

// ---------- Zufall ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// ---------- Level-Stufen ----------
export const FEATURES = {
  diag: 3,    // schräge Busse
  hidden: 5,  // verdeckte Busse
  tunnel: 7,  // Depot mit Nachschub
  belt: 10,   // Förderband
};

export function levelConfig(L) {
  const hard = L >= 8 && L % 5 === 0;
  const n = Math.min(8 + Math.round(L * 1.8), 30) + (hard ? 2 : 0);
  const tunnelOn = L >= FEATURES.tunnel && (L === FEATURES.tunnel || L % 2 === 1 || hard);
  const beltOn = L >= FEATURES.belt && (L === FEATURES.belt || L % 3 !== 1 || hard);
  return {
    hard,
    buses: beltOn ? n - 4 : n,
    colors: Math.min(2 + Math.floor((L + 1) / 2), 8) + (hard && L < 14 ? 1 : 0),
    caps: L < 3 ? [4, 8] : L < 6 ? [4, 8, 8, 12] : [4, 8, 8, 12, 12],
    diag: L >= FEATURES.diag,
    hidden: L >= FEATURES.hidden ? Math.min(0.18 + (L - FEATURES.hidden) * 0.015, 0.38) : 0,
    tunnels: tunnelOn ? Math.min(1 + Math.floor((L - FEATURES.tunnel) / 9) + (hard ? 1 : 0), 3) : 0,
    tunnelSize: L >= FEATURES.tunnel ? 2 + Math.min(Math.floor((L - FEATURES.tunnel) / 5), 3) : 0,
    belt: beltOn ? Math.min(5 + Math.floor((L - FEATURES.belt) / 3), 9) : 0,
    slack: L <= 3 ? 1 : hard ? 0 : (L % 2 ? 0 : 1),
  };
}

// ---------- Level-Erzeugung ----------
// Kante i -> j heißt: Bus i wird von j blockiert. Ein lösbares Feld ist kreisfrei.
function reaches(adj, from, target) {
  const seen = new Set([from]);
  const st = [from];
  while (st.length) {
    const n = st.pop();
    for (const m of adj[n]) {
      if (m === target) return true;
      if (!seen.has(m)) { seen.add(m); st.push(m); }
    }
  }
  return false;
}

function buildField(r, cfg) {
  const nodes = [];     // { body, path, bus-Daten }
  const adj = [];       // adj[i] = Busse, die i blockieren
  const bodies = [];    // feste Hindernisse (Tunnelkörper)
  const tunnels = [];

  // Depots an den Seiten
  for (let k = 0; k < cfg.tunnels; k++) {
    for (let tr = 0; tr < 60; tr++) {
      const left = (k % 2 === 0) === (r() < 0.8);
      const dirs = cfg.diag ? (left ? [0, 0, 1, 7] : [4, 4, 3, 5]) : (left ? [0] : [4]);
      const dir = pick(r, dirs);
      const t = { x: left ? 1.2 : FW - 1.2, y: 1.6 + Math.round(r() * (FH - 3.2) * 2) / 2, dir };
      const body = tunnelBody(t);
      const sp = tunnelSpot(t, LEN[8]);
      const spot = busBody({ dir, len: LEN[8] }, sp.x, sp.y);
      if (!inside(spot)) continue;
      if (bodies.some((o) => overlap(o, body, 0.3)) || nodes.some((n) => overlap(n.body, spot, 0.15) || overlap(n.body, body, 0.15))) continue;
      const path = busPath({ dir, len: LEN[8], kind: 'tunnel' }, sp.x, sp.y);
      if (bodies.some((o) => overlap(o, path))) continue;
      if (nodes.some((n) => overlap(path, n.body) || overlap(n.path, spot) || overlap(n.path, body))) continue;
      bodies.push(body);
      t.node = nodes.length;
      tunnels.push(t);
      nodes.push({ body: spot, path, kind: 'tunnel', tunnel: tunnels.length - 1, dir, x: sp.x, y: sp.y });
      adj.push([]);
      break;
    }
  }

  const dirs = cfg.diag ? [0, 1, 2, 3, 4, 5, 6, 7, 6, 6, 0, 4] : [0, 2, 4, 6, 6];
  let placed = 0, tries = 0;
  while (placed < cfg.buses && tries < cfg.buses * 120) {
    tries++;
    let best = null, bestScore = -1;
    for (let k = 0; k < 10; k++) {
      const dir = pick(r, dirs);
      if (cfg.belt && (dir === 2 || dir === 1 || dir === 3) && r() < 0.7) continue;
      const cap = pick(r, cfg.caps);
      const len = LEN[cap];
      const diag = dir % 2 === 1;
      const x = Math.round((0.6 + r() * (FW - 1.2)) * (diag ? 4 : 2)) / (diag ? 4 : 2);
      const y = Math.round((0.6 + r() * (FH - 1.2)) * (diag ? 4 : 2)) / (diag ? 4 : 2);
      const b = { dir, len, cap, x, y, kind: 'field' };
      const body = busBody(b);
      if (!inside(body)) continue;
      if (bodies.some((o) => overlap(o, body, 0.08))) continue;
      if (nodes.some((n) => overlap(n.body, body, 0.09))) continue;
      const path = busPath(b);
      if (bodies.some((o) => overlap(o, path))) continue;
      // Förderband: kein Bus darf nach unten über das Band fahren
      if (cfg.belt) {
        const [ux, uy] = DIR8[dir];
        const fx = x + ux * len / 2, fy = y + uy * len / 2;
        if (uy > 0 && fy + uy * rayExit(fx, fy, dir, 0, 0, FW, FH) > FH - 0.01) continue;
      }
      const blockedBy = nodes.map((n, i) => i).filter((i) => overlap(path, nodes[i].body));
      const blocks = nodes.map((n, i) => i).filter((i) => overlap(nodes[i].path, body));
      // Kreis? (neuer Bus blockiert i, und i hängt – direkt oder indirekt – am neuen Bus)
      const tmpAdj = adj.map((a) => a.slice());
      tmpAdj.push(blockedBy);
      for (const i of blocks) tmpAdj[i].push(nodes.length);
      if (reaches(tmpAdj, nodes.length, nodes.length)) continue;
      // dichte, verschachtelte Felder bevorzugen
      let near = 0;
      for (const n of nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < 2.4) near += 1; }
      const score = blockedBy.length * 1.1 + blocks.length * 1.3 + near * 0.35 + r() * 1.5;
      if (score > bestScore) { bestScore = score; best = { b, body, path, blockedBy, blocks }; }
    }
    if (!best) continue;
    const id = nodes.length;
    nodes.push({ ...best.b, body: best.body, path: best.path });
    adj.push(best.blockedBy);
    for (const i of best.blocks) adj[i].push(id);
    placed++;
  }
  return { nodes, adj, bodies, tunnels };
}

// Für das Förderband: welche Feld-Busse stehen in welcher Spur nach oben?
function beltLanes(nodes, bodies) {
  // Spur = Fenster von 0,5 Einheiten Breite, damit man den Bus bequem antippen kann
  const xs = [];
  for (let x = BELT.x0 + 0.5; x <= BELT.x1 - 0.5; x += 0.25) xs.push(x);
  const hit = xs.map((x) => {
    const p = busPath({ dir: UP, len: LEN[4], kind: 'belt' }, x, BELT.y);
    if (bodies.some((o) => overlap(o, p))) return null;
    return nodes.map((n, i) => i).filter((i) => overlap(p, nodes[i].body));
  });
  const lanes = [];
  for (let i = 0; i + 2 < xs.length; i++) {
    if (!hit[i] || !hit[i + 1] || !hit[i + 2]) continue;
    lanes.push([...new Set([...hit[i], ...hit[i + 1], ...hit[i + 2]])]);
  }
  return lanes;
}

export function generateLevel(level) {
  const cfg = levelConfig(level);
  let best = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = rng(level * 7919 + attempt * 104729 + 977);
    const f = buildField(r, cfg);
    const lanes = cfg.belt ? beltLanes(f.nodes, f.bodies) : [];
    if (cfg.belt && !lanes.length) continue;
    const ok = f.tunnels.length === cfg.tunnels;
    const fieldCount = f.nodes.length - f.tunnels.length;
    if (!best || (ok && !best.ok) || (ok === best.ok && fieldCount > best.fieldCount)) best = { ...f, lanes, r, ok, fieldCount };
    if (ok && fieldCount >= cfg.buses * 0.9) break;
  }
  const { nodes, adj, tunnels, lanes, r } = best;

  // ohne Depots/Band: Busgruppe mittig ins Feld schieben (ändert nichts an den Abhängigkeiten)
  if (!tunnels.length && !cfg.belt && nodes.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) for (const [x, y] of corners(n.body)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const dx = Math.round(((FW - x1 - x0) / 2) * 2) / 2, dy = Math.round(((FH - y1 - y0) / 2) * 2) / 2;
    if (x0 + dx > 0.04 && x1 + dx < FW - 0.04 && y0 + dy > 0.04 && y1 + dy < FH - 0.04) for (const n of nodes) { n.x += dx; n.y += dy; }
  }

  // Busse anlegen
  const buses = [];
  const nodeBus = [];
  nodes.forEach((n, i) => {
    if (n.kind === 'field') {
      nodeBus[i] = [buses.length];
      buses.push({ id: buses.length, kind: 'field', x: n.x, y: n.y, dir: n.dir, cap: n.cap, len: n.len, node: i });
    } else {
      const t = tunnels[n.tunnel];
      t.ids = [];
      nodeBus[i] = [];
      for (let k = 0; k < cfg.tunnelSize; k++) {
        const cap = r() < 0.5 ? 4 : 8;
        const sp = tunnelSpot(t, LEN[cap]);
        nodeBus[i].push(buses.length);
        t.ids.push(buses.length);
        buses.push({ id: buses.length, kind: 'tunnel', tunnel: n.tunnel, x: sp.x, y: sp.y, dir: t.dir, cap, len: LEN[cap], node: i });
      }
    }
  });
  let belt = null;
  if (cfg.belt) {
    const slots = new Array(BELT.slots).fill(-1);
    const free = slots.map((_, i) => i);
    for (let k = 0; k < cfg.belt && free.length; k++) {
      const si = free.splice(Math.floor(r() * free.length), 1)[0];
      const cap = r() < 0.55 ? 4 : 8;
      slots[si] = buses.length;
      buses.push({ id: buses.length, kind: 'belt', slot: si, x: 0, y: BELT.y, dir: UP, cap, len: LEN[cap] });
    }
    belt = { slots };
  }

  // Farben: jede Farbe mind. einmal, danach zufällig
  const colors = Math.min(cfg.colors, buses.length);
  const cols = buses.map((_, i) => (i < colors ? i : Math.floor(r() * colors)));
  for (let i = cols.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cols[i], cols[j]] = [cols[j], cols[i]];
  }
  buses.forEach((b, i) => { b.color = cols[i]; });

  // Verdeckte Busse: nur solche, die anfangs blockiert sind
  if (cfg.hidden) {
    for (const b of buses) if (b.kind === 'field' && adj[b.node].length && r() < cfg.hidden * 1.15) b.hidden = true;
  }

  // Fahrgast-Schlange aus einer gültigen Lösung erzeugen
  const removed = new Array(nodes.length).fill(false);
  const tunnelLeft = nodes.map((n, i) => (n.kind === 'tunnel' ? nodeBus[i].length : 0));
  const tunnelNext = nodes.map(() => 0);
  const beltLeft = buses.filter((b) => b.kind === 'belt').map((b) => b.id);
  const nodeFree = (i) => !removed[i] && adj[i].every((j) => removed[j]);
  const beltFree = () => lanes.some((ln) => ln.every((j) => removed[j]));
  function candidates() {
    const out = [];
    nodes.forEach((n, i) => { if (nodeFree(i)) out.push({ node: i }); });
    if (beltLeft.length && beltFree()) for (const id of beltLeft) out.push({ belt: id });
    return out;
  }
  function take(c) {
    if (c.belt !== undefined) { beltLeft.splice(beltLeft.indexOf(c.belt), 1); return buses[c.belt]; }
    const i = c.node;
    if (nodes[i].kind === 'tunnel') {
      const b = buses[nodeBus[i][tunnelNext[i]++]];
      if (--tunnelLeft[i] === 0) removed[i] = true;
      return b;
    }
    removed[i] = true;
    return buses[nodeBus[i][0]];
  }
  const k = NORMAL_BAYS - cfg.slack;
  const active = [];
  const queue = [];
  const solution = [];
  for (;;) {
    while (active.length < k) {
      const cs = candidates();
      if (!cs.length) break;
      // bevorzugt Busse, deren Farbe schon wartet -> längere Blöcke
      const b = take(pick(r, cs));
      solution.push(b.id);
      active.push({ color: b.color, left: b.cap / GROUP });
      if (active.length >= 2 && r() < 0.3) break;
    }
    if (!active.length) break;
    const c = active[Math.floor(r() * active.length)].color;
    const t = active.find((a) => a.color === c);
    for (let g = 0; g < GROUP; g++) queue.push(c);
    if (--t.left === 0) active.splice(active.indexOf(t), 1);
  }

  return {
    level, hard: cfg.hard,
    buses: buses.map(({ node, ...b }) => b),
    tunnels: tunnels.map((t) => ({ x: t.x, y: t.y, dir: t.dir, ids: t.ids })),
    belt, queue, solution,
  };
}

// ---------- Spielzustand ----------
// status: 'field' (steht/fährt auf Band), 'wait' (im Depot), 'bay', 'gone'
export function createState(lvl) {
  const s = {
    level: lvl.level, hard: lvl.hard,
    buses: lvl.buses.map((b) => ({ ...b, status: 'field', filled: 0, bay: -1, seq: -1 })),
    tunnels: lvl.tunnels.map((t) => ({ ...t, next: 0 })),
    belt: lvl.belt ? { slots: lvl.belt.slots.slice(), off: 0 } : null,
    queue: lvl.queue, qi: 0,
    bays: new Array(BAY_COUNT).fill(-1),
    open: Array.from({ length: BAY_COUNT }, (_, i) => i >= 1 && i <= NORMAL_BAYS),
    seq: 0, won: false,
  };
  for (const t of s.tunnels) {
    t.ids.forEach((id, k) => { s.buses[id].status = k === 0 ? 'field' : 'wait'; });
    t.next = 1;
  }
  return s;
}

export function cloneState(s) {
  return {
    ...s,
    buses: s.buses.map((b) => ({ ...b })),
    tunnels: s.tunnels.map((t) => ({ ...t })),
    belt: s.belt ? { slots: s.belt.slots.slice(), off: s.belt.off } : null,
    bays: s.bays.slice(), open: s.open.slice(),
  };
}

// Förderband
const beltLoop = () => BELT.slots * BELT.spacing;
export function beltX(s, slot) {
  const L = beltLoop();
  const x0 = -(L - FW) / 2;
  let x = (slot * BELT.spacing + s.belt.off) % L;
  if (x < 0) x += L;
  return x0 + x;
}
export function advanceBelt(s, dt) { if (s.belt) s.belt.off = (s.belt.off + BELT.speed * dt) % beltLoop(); }
export const beltVisible = (x) => x > BELT.x0 + 0.35 && x < BELT.x1 - 0.35;

// aktuelle Position eines Busses
export function posOf(s, b) {
  if (b.kind === 'belt') return { x: beltX(s, b.slot), y: BELT.y };
  return { x: b.x, y: b.y };
}

export function onField(s) { return s.buses.filter((b) => b.status === 'field'); }

// Wer blockiert den Weg? -> { by, dist } (by < 0: Depot -by-1) oder null
export function blockerOf(s, id) {
  const b = s.buses[id];
  const p = posOf(s, b);
  const path = busPath(b, p.x, p.y);
  const [ux, uy] = DIR8[b.dir];
  const fx = p.x + ux * b.len / 2, fy = p.y + uy * b.len / 2;
  let best = null;
  const consider = (body, by) => {
    if (!overlap(path, body)) return;
    // Abstand von der Busfront bis zur nächsten Ecke des Hindernisses
    let d = Infinity;
    for (const [cx, cy] of corners(body)) d = Math.min(d, (cx - fx) * ux + (cy - fy) * uy);
    d = Math.max(0, d);
    if (!best || d < best.dist) best = { by, dist: d };
  };
  for (const o of s.buses) {
    if (o.id === id || o.status !== 'field') continue;
    if (o.kind === 'belt' && b.kind === 'belt') continue;
    const q = posOf(s, o);
    consider(busBody(o, q.x, q.y), o.id);
  }
  s.tunnels.forEach((t, i) => consider(tunnelBody(t), -1 - i));
  return best;
}

export function tappable(s, id) {
  const b = s.buses[id];
  if (b.status !== 'field') return false;
  if (b.kind === 'belt') return beltVisible(beltX(s, b.slot));
  return true;
}

function freeBay(s) {
  for (let i = 1; i < BAY_COUNT; i++) if (s.open[i] && s.bays[i] < 0) return i;
  return -1;
}

function leaveField(s, b, bay) {
  const from = posOf(s, b);
  b.status = 'bay';
  b.bay = bay;
  b.seq = s.seq++;
  b.hidden = false;
  b.fromX = from.x; b.fromY = from.y;
  s.bays[bay] = b.id;
  let spawned = -1;
  if (b.kind === 'belt') s.belt.slots[b.slot] = -1;
  if (b.kind === 'tunnel') {
    const t = s.tunnels[b.tunnel];
    if (t.next < t.ids.length) { spawned = t.ids[t.next++]; s.buses[spawned].status = 'field'; }
  }
  return spawned;
}

// Bus antippen: { blocked } | { full } | { bay, spawned }
export function tap(s, id) {
  const b = s.buses[id];
  if (s.won || !tappable(s, id)) return null;
  const blk = blockerOf(s, id);
  if (blk) return { blocked: blk };
  const bay = freeBay(s);
  if (bay < 0) return { full: true };
  return { bay, spawned: leaveField(s, b, bay) };
}

// Booster: Kran hebt jeden Bus auf den Express-Platz
export function crane(s, id) {
  const b = s.buses[id];
  if (s.won || b.status !== 'field' || s.bays[VIP] >= 0) return null;
  if (b.kind === 'belt' && !beltVisible(beltX(s, b.slot))) return null;
  return { bay: VIP, spawned: leaveField(s, b, VIP) };
}

// Booster: Zusatzplatz öffnen
export function openExtra(s) {
  for (let i = 1 + NORMAL_BAYS; i < BAY_COUNT; i++) if (!s.open[i]) { s.open[i] = true; return i; }
  return -1;
}
export const extrasLeft = (s) => s.open.slice(1 + NORMAL_BAYS).filter((o) => !o).length;

// Booster: Farben gleich großer Busse so tauschen, dass freie Busse die
// Farben bekommen, die in der Schlange zuerst gebraucht werden.
export function shuffle(s, seed = 1) {
  const r = rng(seed);
  const rest = s.buses.filter((b) => b.status === 'field' || b.status === 'wait');
  if (rest.length < 2) return [];
  const firstNeed = {};
  // Bedarf, der nicht schon durch Busse in den Buchten gedeckt ist
  const inBay = {};
  for (const id of s.bays) if (id >= 0) { const b = s.buses[id]; inBay[b.color] = (inBay[b.color] || 0) + b.cap - b.filled; }
  for (let i = s.qi; i < s.queue.length; i++) {
    const c = s.queue[i];
    if (inBay[c] > 0) { inBay[c]--; continue; }
    if (firstNeed[c] === undefined) firstNeed[c] = i;
  }
  const changed = [];
  for (const cap of [4, 8, 12]) {
    const group = rest.filter((b) => b.cap === cap);
    if (group.length < 2) continue;
    const isFree = (b) => b.status === 'field' && tappable(s, b.id) && !blockerOf(s, b.id);
    const order = group.map((b) => ({ b, k: (isFree(b) ? 0 : b.status === 'field' ? 1 : 2) + r() * 0.5 }))
      .sort((a, b) => a.k - b.k).map((o) => o.b);
    const colors = group.map((b) => b.color)
      .map((c) => ({ c, k: (firstNeed[c] ?? 1e9) + r() }))
      .sort((a, b) => a.k - b.k).map((o) => o.c);
    order.forEach((b, i) => { if (b.color !== colors[i]) { b.color = colors[i]; changed.push(b.id); } });
  }
  return changed;
}

// verdeckte Busse aufdecken, sobald ihr Weg frei ist
export function revealFree(s) {
  const out = [];
  for (const b of s.buses) if (b.hidden && b.status === 'field' && !blockerOf(s, b.id)) { b.hidden = false; out.push(b.id); }
  return out;
}

// Bus, in den die vorderste Person einsteigen würde (oder -1)
export function frontMatch(s) {
  if (s.qi >= s.queue.length) return -1;
  const c = s.queue[s.qi];
  let best = -1;
  for (const id of s.bays) if (id >= 0 && s.buses[id].color === c && (best < 0 || s.buses[id].seq < s.buses[best].seq)) best = id;
  return best;
}

// Eine Person einsteigen lassen. Liefert { id, departed, bay } oder null.
export function boardOne(s) {
  const id = frontMatch(s);
  if (id < 0) return null;
  const b = s.buses[id];
  b.filled += 1;
  s.qi++;
  const bay = b.bay;
  let departed = false;
  if (b.filled >= b.cap) { s.bays[bay] = -1; b.status = 'gone'; departed = true; }
  if (s.qi >= s.queue.length) s.won = true;
  return { id, departed, bay };
}

export function settle(s) { while (boardOne(s)); return s; }

export function isStuck(s) {
  if (s.won || frontMatch(s) >= 0) return false;
  for (let i = 1; i < BAY_COUNT; i++) if (s.open[i] && s.bays[i] < 0) return false;
  return true;
}
