// Spiellogik "Parkplatz-Chaos" (ohne Grafik, damit testbar).
// Raster mit Autos (je 2 Felder lang). Jedes Auto fährt nur in seine Pfeilrichtung.
// Ist der Weg frei, verlässt es den Parkplatz und fährt zum Transporter seiner Farbe
// (3 Plätze). Passt die Farbe nicht, wartet es im Wartebereich (5 Plätze).
// Ist der Wartebereich voll, ist das Level verloren.

export const BUS_CAP = 3;
export const WAIT_SLOTS = 5;
export const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };

export function levelConfig(level) {
  return {
    cols: Math.min(4 + Math.floor((level + 1) / 3), 7),
    rows: Math.min(5 + Math.floor(level / 2), 9),
    buses: Math.min(2 + Math.floor(level / 2), 8),
    colors: Math.min(2 + Math.floor((level - 1) / 2), 6),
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

const horiz = (c) => c.dir === 'L' || c.dir === 'R';

export function carCells(c) {
  const out = [];
  for (let i = 0; i < c.len; i++) out.push(horiz(c) ? [c.x + i, c.y] : [c.x, c.y + i]);
  return out;
}

function front(c) {
  const cells = carCells(c);
  return c.dir === 'R' || c.dir === 'D' ? cells[cells.length - 1] : cells[0];
}

// Felder vor dem Auto bis zum Rand
export function pathCells(c, cols, rows) {
  const [dx, dy] = DIRS[c.dir];
  let [x, y] = front(c);
  const out = [];
  for (;;) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= cols || y >= rows) return out;
    out.push([x, y]);
  }
}

function occupancy(cars, cols, rows) {
  const g = new Array(cols * rows).fill(-1);
  for (const c of cars) if (!c.gone) for (const [x, y] of carCells(c)) g[y * cols + x] = c.id;
  return g;
}

// ---------- Level-Erzeugung ----------
// Autos werden nacheinander so platziert, dass der Weg des neuen Autos frei ist.
// Rückwärts ausgeparkt (zuletzt platziertes zuerst) ist das Level damit immer lösbar.
function placeCars(r, cols, rows, target) {
  const grid = new Array(cols * rows).fill(-1);
  const cars = [];
  const dirs = ['U', 'D', 'L', 'R'];
  let tries = 0;
  while (cars.length < target && tries < target * 60) {
    tries++;
    let best = null, bestScore = -1;
    for (let k = 0; k < 14; k++) {
      const dir = dirs[Math.floor(r() * 4)];
      const h = dir === 'L' || dir === 'R';
      const c = {
        id: cars.length, dir, len: 2,
        x: Math.floor(r() * (h ? cols - 1 : cols)),
        y: Math.floor(r() * (h ? rows : rows - 1)),
      };
      if (carCells(c).some(([x, y]) => grid[y * cols + x] >= 0)) continue;
      if (pathCells(c, cols, rows).some(([x, y]) => grid[y * cols + x] >= 0)) continue;
      // bevorzugt Plätze, die anderen Autos den Weg versperren
      const cells = new Set(carCells(c).map(([x, y]) => y * cols + x));
      let blocks = 0;
      for (const o of cars) if (pathCells(o, cols, rows).some(([x, y]) => cells.has(y * cols + x))) blocks++;
      const score = blocks + r() * 0.9;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (!best) continue;
    cars.push(best);
    for (const [x, y] of carCells(best)) grid[y * cols + x] = best.id;
  }
  return cars;
}

// Wartebereich-Bedarf für eine feste Ausparkreihenfolge
function simulate(colorSeq, buses) {
  let bus = 0, load = 0, maxWait = 0;
  const waiting = [];
  const loadOne = () => { if (++load === BUS_CAP) { bus++; load = 0; return true; } return false; };
  for (const col of colorSeq) {
    if (bus < buses.length && buses[bus] === col) {
      if (loadOne()) {
        for (let changed = true; changed && bus < buses.length;) {
          changed = false;
          const i = waiting.indexOf(buses[bus]);
          if (i >= 0) { waiting.splice(i, 1); changed = true; loadOne(); }
        }
      }
    } else waiting.push(col);
    maxWait = Math.max(maxWait, waiting.length);
  }
  return maxWait;
}

export function generateLevel(level) {
  const cfg = levelConfig(level);
  let best = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const r = rng(level * 7919 + attempt * 104729 + 31);
    let cars = placeCars(r, cfg.cols, cfg.rows, cfg.buses * BUS_CAP);
    const n = Math.floor(cars.length / BUS_CAP) * BUS_CAP;
    if (n < 6) continue;
    cars = cars.slice(0, n); // zuletzt platzierte weglassen – bleibt lösbar
    if (!best || n > best.cars.length) best = { cars, r };
    if (n === cfg.buses * BUS_CAP) break;
  }
  const { cars, r } = best;
  const nb = cars.length / BUS_CAP;
  const colors = Math.min(cfg.colors, nb);

  // Transporter-Farben: jede Farbe mind. einmal
  const buses = [];
  for (let i = 0; i < nb; i++) buses.push(i < colors ? i : Math.floor(r() * colors));
  for (let i = buses.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [buses[i], buses[j]] = [buses[j], buses[i]];
  }

  // Farben in Lösungsreihenfolge verteilen und etwas durchmischen
  const seq = buses.flatMap((c) => [c, c, c]);
  const swaps = 4 + level * 3;
  const limit = level <= 2 ? 2 : 3;
  for (let k = 0; k < swaps; k++) {
    const i = Math.floor(r() * seq.length);
    const j = Math.min(seq.length - 1, i + 1 + Math.floor(r() * 5));
    [seq[i], seq[j]] = [seq[j], seq[i]];
    if (simulate(seq, buses) > limit) [seq[i], seq[j]] = [seq[j], seq[i]];
  }
  const order = cars.map((c) => c.id).reverse();
  order.forEach((id, i) => { cars[id].color = seq[i]; });

  return { cols: cfg.cols, rows: cfg.rows, cars: cars.map((c) => ({ ...c, gone: false })), buses };
}

// ---------- Spielzustand ----------
export function createState(lvl) {
  return {
    cols: lvl.cols, rows: lvl.rows,
    cars: lvl.cars.map((c) => ({ ...c })),
    buses: lvl.buses.slice(),
    bus: 0, onBus: [], waiting: [],
    failed: false, won: false,
  };
}

export function cloneState(s) {
  return { ...s, cars: s.cars.map((c) => ({ ...c })), buses: s.buses.slice(), onBus: s.onBus.slice(), waiting: s.waiting.slice() };
}

export function blockerOf(s, id) {
  const c = s.cars[id];
  const g = occupancy(s.cars, s.cols, s.rows);
  const path = pathCells(c, s.cols, s.rows);
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i];
    const o = g[y * s.cols + x];
    if (o >= 0) return { by: o, free: i };
  }
  return null;
}

export function isFree(s, id) {
  return !s.cars[id].gone && !blockerOf(s, id);
}

// Auto antippen. Liefert { blocked } oder { events } (Reihenfolge der Bewegungen).
export function tap(s, id) {
  const c = s.cars[id];
  if (c.gone || s.failed || s.won) return null;
  const b = blockerOf(s, id);
  if (b) return { blocked: b };
  c.gone = true;
  const events = [];
  const load = (cid, from) => {
    events.push({ id: cid, to: 'bus', bus: s.bus, slot: s.onBus.length, from });
    s.onBus.push(cid);
    if (s.onBus.length === BUS_CAP) { s.bus++; s.onBus = []; return true; }
    return false;
  };
  if (s.bus < s.buses.length && s.buses[s.bus] === c.color) {
    if (load(id, 'lot')) {
      for (let changed = true; changed && s.bus < s.buses.length;) {
        changed = false;
        const i = s.waiting.findIndex((w) => s.cars[w].color === s.buses[s.bus]);
        if (i >= 0) {
          const w = s.waiting.splice(i, 1)[0];
          changed = true;
          load(w, 'wait');
        }
      }
    }
  } else if (s.waiting.length < WAIT_SLOTS) {
    s.waiting.push(id);
    events.push({ id, to: 'wait', from: 'lot' });
  } else {
    s.failed = true;
    events.push({ id, to: 'fail', from: 'lot' });
  }
  if (s.bus >= s.buses.length) s.won = true;
  return { events };
}

// Tipp: nächstes sinnvolles Auto (Tiefensuche mit Grenze), sonst null
export function hint(start, limit = 30000) {
  let nodes = 0;
  const seen = new Set();
  const key = (s) => s.cars.map((c) => (c.gone ? 1 : 0)).join('') + '|' + s.bus + '|' + s.onBus.length + '|' +
    s.waiting.map((w) => s.cars[w].color).sort().join(',');

  function dfs(s) {
    if (s.won) return true;
    if (s.failed || ++nodes > limit) return false;
    const k = key(s);
    if (seen.has(k)) return false;
    seen.add(k);
    const free = s.cars.filter((c) => !c.gone && !blockerOf(s, c.id));
    const match = free.filter((c) => c.color === s.buses[s.bus]);
    const cand = match.length ? [match[0]] : free;
    for (const c of cand) {
      const n = cloneState(s);
      tap(n, c.id);
      if (dfs(n)) { path.push(c.id); return true; }
    }
    return false;
  }
  const path = [];
  if (dfs(cloneState(start))) return path[path.length - 1];
  return null;
}
