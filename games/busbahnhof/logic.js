// Spiellogik "Einsteigen, bitte!" (ohne Grafik, damit testbar).
// Busse (2–5 Felder lang = 16/24/32/40 Plätze) stehen auf dem Busparkplatz und fahren
// nur in Pfeilrichtung. Ist der Weg frei, fährt der Bus in eine freie Haltebucht (4 Stück).
// Die Fahrgäste stehen in Vierergruppen in einer Schlange; die vorderste Gruppe steigt
// in den (zuerst angekommenen) Bus ihrer Farbe. Voller Bus fährt ab, die Bucht wird frei.
// Sind alle Buchten belegt und kein Bus passt zur vordersten Gruppe, ist das Level verloren.

export const GROUP = 4;
export const BAYS = 4;
export const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
export const capOf = (len) => len * 8; // 2→16, 3→24, 4→32, 5→40

export function levelConfig(level) {
  return {
    cols: Math.min(5 + Math.floor(level / 4), 7),
    rows: Math.min(6 + Math.floor(level / 3), 8),
    buses: Math.min(4 + Math.floor(level / 2), 13),
    colors: Math.min(2 + Math.floor(level / 2), 6),
    lens: level < 3 ? [2, 2, 3] : level < 7 ? [2, 3, 3, 4] : [2, 3, 3, 4, 4, 5],
    // freie Reserve-Buchten bei der Erzeugung: 1 = gutmütig, 0 = knifflig
    slack: level <= 4 ? 1 : level <= 10 ? (level % 2) : (level % 3 === 0 ? 1 : 0),
  };
}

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

const horiz = (b) => b.dir === 'L' || b.dir === 'R';

export function busCells(b) {
  const out = [];
  for (let i = 0; i < b.len; i++) out.push(horiz(b) ? [b.x + i, b.y] : [b.x, b.y + i]);
  return out;
}

function front(b) {
  const cells = busCells(b);
  return b.dir === 'R' || b.dir === 'D' ? cells[cells.length - 1] : cells[0];
}

// Felder vor dem Bus bis zum Rand
export function pathCells(b, cols, rows) {
  const [dx, dy] = DIRS[b.dir];
  let [x, y] = front(b);
  const out = [];
  for (;;) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= cols || y >= rows) return out;
    out.push([x, y]);
  }
}

// ---------- Level-Erzeugung ----------
// Busse nacheinander so platzieren, dass der Weg des neuen Busses frei ist.
// Rückwärts ausgefahren (zuletzt platzierter zuerst) ist der Parkplatz damit immer lösbar.
function placeBuses(r, cols, rows, target, lens) {
  const grid = new Array(cols * rows).fill(-1);
  const buses = [];
  const dirs = ['U', 'D', 'L', 'R'];
  let tries = 0;
  while (buses.length < target && tries < target * 80) {
    tries++;
    let best = null, bestScore = -1;
    for (let k = 0; k < 16; k++) {
      const dir = dirs[Math.floor(r() * 4)];
      const h = dir === 'L' || dir === 'R';
      const len = lens[Math.floor(r() * lens.length)];
      if (len > (h ? cols : rows)) continue;
      const b = {
        id: buses.length, dir, len,
        x: Math.floor(r() * (h ? cols - len + 1 : cols)),
        y: Math.floor(r() * (h ? rows : rows - len + 1)),
      };
      if (busCells(b).some(([x, y]) => grid[y * cols + x] >= 0)) continue;
      if (pathCells(b, cols, rows).some(([x, y]) => grid[y * cols + x] >= 0)) continue;
      const cells = new Set(busCells(b).map(([x, y]) => y * cols + x));
      let blocks = 0;
      for (const o of buses) if (pathCells(o, cols, rows).some(([x, y]) => cells.has(y * cols + x))) blocks++;
      const score = blocks + len * 0.15 + r() * 0.9;
      if (score > bestScore) { bestScore = score; best = b; }
    }
    if (!best) continue;
    buses.push(best);
    for (const [x, y] of busCells(best)) grid[y * cols + x] = best.id;
  }
  return buses;
}

export function generateLevel(level) {
  const cfg = levelConfig(level);
  let best = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const r = rng(level * 7919 + attempt * 104729 + 977);
    const buses = placeBuses(r, cfg.cols, cfg.rows, cfg.buses, cfg.lens);
    if (!best || buses.length > best.buses.length) best = { buses, r };
    if (buses.length >= cfg.buses) break;
  }
  const { buses, r } = best;
  const colors = Math.min(cfg.colors, buses.length);

  // Farben verteilen: jede Farbe mind. einmal
  const cols = buses.map((_, i) => (i < colors ? i : Math.floor(r() * colors)));
  for (let i = cols.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cols[i], cols[j]] = [cols[j], cols[i]];
  }
  buses.forEach((b, i) => { b.color = cols[i]; b.cap = capOf(b.len); });

  // Fahrgast-Schlange passend zu einer gültigen Lösung erzeugen.
  // Simulation nach denselben Regeln wie im Spiel (Gruppe geht in den zuerst angekommenen Bus ihrer Farbe).
  const order = buses.map((b) => b.id).reverse();
  const k = BAYS - cfg.slack;
  const active = []; // { id, color, left }
  const queue = [];
  let idx = 0;
  for (;;) {
    while (active.length < k && idx < order.length) {
      const b = buses[order[idx++]];
      active.push({ id: b.id, color: b.color, left: b.cap / GROUP });
      // gelegentlich nicht sofort auffüllen -> mehr Abwechslung
      if (active.length >= 2 && r() < 0.25) break;
    }
    if (!active.length) break;
    const c = active[Math.floor(r() * active.length)].color;
    const t = active.find((a) => a.color === c);
    queue.push(c);
    if (--t.left === 0) active.splice(active.indexOf(t), 1);
  }

  return { cols: cfg.cols, rows: cfg.rows, buses, queue };
}

// ---------- Spielzustand ----------
export function createState(lvl) {
  return {
    cols: lvl.cols, rows: lvl.rows,
    buses: lvl.buses.map((b) => ({ ...b, gone: false, left: false, filled: 0, bay: -1, seq: -1 })),
    queue: lvl.queue.slice(), qi: 0,
    bays: new Array(BAYS).fill(-1),
    seq: 0, won: false,
  };
}

export function cloneState(s) {
  return { ...s, buses: s.buses.map((b) => ({ ...b })), queue: s.queue, bays: s.bays.slice() };
}

export function blockerOf(s, id) {
  const b = s.buses[id];
  const g = new Array(s.cols * s.rows).fill(-1);
  for (const o of s.buses) if (!o.gone) for (const [x, y] of busCells(o)) g[y * s.cols + x] = o.id;
  const path = pathCells(b, s.cols, s.rows);
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i];
    const o = g[y * s.cols + x];
    if (o >= 0) return { by: o, free: i };
  }
  return null;
}

// Bus antippen: { blocked } | { full } | { bay }
export function tap(s, id) {
  const b = s.buses[id];
  if (b.gone || s.won) return null;
  const blk = blockerOf(s, id);
  if (blk) return { blocked: blk };
  const bay = s.bays.indexOf(-1);
  if (bay < 0) return { full: true };
  b.gone = true;
  b.bay = bay;
  b.seq = s.seq++;
  s.bays[bay] = id;
  return { bay };
}

// Bus, in den die vorderste Gruppe einsteigen würde (oder -1)
export function frontMatch(s) {
  if (s.qi >= s.queue.length) return -1;
  const c = s.queue[s.qi];
  let best = -1;
  for (const id of s.bays) if (id >= 0 && s.buses[id].color === c && (best < 0 || s.buses[id].seq < s.buses[best].seq)) best = id;
  return best;
}

// Eine Gruppe einsteigen lassen. Liefert { id, departed, bay } oder null.
export function boardOne(s) {
  const id = frontMatch(s);
  if (id < 0) return null;
  const b = s.buses[id];
  b.filled += GROUP;
  s.qi++;
  const bay = b.bay;
  let departed = false;
  if (b.filled >= b.cap) { s.bays[bay] = -1; b.left = true; departed = true; }
  if (s.qi >= s.queue.length) s.won = true;
  return { id, departed, bay };
}

export function settle(s) { while (boardOne(s)); return s; }

export function isStuck(s) {
  return !s.won && frontMatch(s) < 0 && s.bays.every((id) => id >= 0);
}

// Tipp: nächster sinnvoller Bus (Tiefensuche mit Grenze), sonst null
export function hint(start, limit = 40000) {
  let nodes = 0;
  const seen = new Set();
  const key = (s) => s.buses.map((b) => (b.gone ? 1 : 0)).join('') + '|' + s.qi + '|' +
    s.bays.filter((id) => id >= 0).map((id) => id + ':' + s.buses[id].filled).sort().join(',');

  function dfs(s) {
    if (s.won) return true;
    if (isStuck(s) || ++nodes > limit) return false;
    const k = key(s);
    if (seen.has(k)) return false;
    seen.add(k);
    const c = s.queue[s.qi];
    const free = s.buses.filter((b) => !b.gone && !blockerOf(s, b.id));
    free.sort((a, b) => (a.color === c ? 0 : 1) - (b.color === c ? 0 : 1));
    for (const b of free) {
      const n = cloneState(s);
      tap(n, b.id);
      settle(n);
      if (dfs(n)) { path.push(b.id); return true; }
    }
    return false;
  }
  const path = [];
  if (dfs(settle(cloneState(start)))) return path.length ? path[path.length - 1] : null;
  return null;
}
