// Spiellogik "Paket-Sortierer" (ohne Grafik, damit testbar).
// Ein Stapel ist ein Array von Farbnummern: Index 0 = unten, letzter = oben.

export const CAPACITY = 4;

export function levelConfig(level) {
  const colors = Math.min(3 + Math.floor((level - 1) / 3), 10);
  const empty = 2;
  return { colors, empty, capacity: CAPACITY };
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

export function topRun(stack) {
  if (!stack.length) return 0;
  const c = stack[stack.length - 1];
  let n = 0;
  for (let i = stack.length - 1; i >= 0 && stack[i] === c; i--) n++;
  return n;
}

// Wie viele Pakete würden von a nach b wandern? 0 = Zug nicht erlaubt.
export function moveCount(tubes, from, to, cap = CAPACITY) {
  if (from === to) return 0;
  const a = tubes[from], b = tubes[to];
  if (!a.length || b.length >= cap) return 0;
  const c = a[a.length - 1];
  if (b.length && b[b.length - 1] !== c) return 0;
  return Math.min(topRun(a), cap - b.length);
}

export function applyMove(tubes, from, to, count) {
  for (let i = 0; i < count; i++) tubes[to].push(tubes[from].pop());
}

export function isDone(stack, cap = CAPACITY) {
  return stack.length === cap && stack.every((c) => c === stack[0]);
}

export function isWon(tubes, cap = CAPACITY) {
  return tubes.every((t) => t.length === 0 || isDone(t, cap));
}

// Tiefensuche: liefert eine Zugfolge [[from,to],...] oder null.
export function solve(start, cap = CAPACITY, limit = 150000) {
  const tubes = start.map((t) => t.slice());
  const seen = new Set();
  const path = [];
  let nodes = 0;
  const key = () => tubes.map((t) => t.join(',')).sort().join('|');

  function dfs() {
    if (isWon(tubes, cap)) return true;
    if (++nodes > limit) return false;
    const k = key();
    if (seen.has(k)) return false;
    seen.add(k);

    const moves = [];
    let emptyTried = false;
    for (let f = 0; f < tubes.length; f++) {
      const a = tubes[f];
      if (!a.length || isDone(a, cap)) continue;
      const run = topRun(a);
      for (let t = 0; t < tubes.length; t++) {
        const n = moveCount(tubes, f, t, cap);
        if (!n) continue;
        const b = tubes[t];
        if (!b.length) {
          if (run === a.length) continue; // ganzer einfarbiger Stapel in leeren Platz bringt nichts
          moves.push([f, t, n, 1]);
        } else {
          // bevorzugt: Züge, die den Stapel komplett frei räumen
          moves.push([f, t, n, n === run ? 0 : 0.5]);
        }
      }
    }
    moves.sort((x, y) => x[3] - y[3]);
    for (const [f, t, n, prio] of moves) {
      if (prio === 1) {
        if (emptyTried) continue; // leere Plätze sind gleichwertig
        emptyTried = true;
      }
      applyMove(tubes, f, t, n);
      path.push([f, t]);
      if (dfs()) return true;
      path.pop();
      applyMove(tubes, t, f, n);
    }
    return false;
  }

  if (nodes > limit) return null;
  return dfs() ? path.slice() : null;
}

export function generateLevel(level) {
  const { colors, empty, capacity } = levelConfig(level);
  for (let attempt = 0; attempt < 200; attempt++) {
    const r = rng(level * 7919 + attempt * 104729 + 17);
    const pool = [];
    for (let c = 0; c < colors; c++) for (let i = 0; i < capacity; i++) pool.push(c);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const tubes = [];
    for (let c = 0; c < colors; c++) tubes.push(pool.slice(c * capacity, (c + 1) * capacity));
    for (let e = 0; e < empty; e++) tubes.push([]);
    // keine fertigen oder fast fertigen Stapel am Start
    if (tubes.some((t) => t.length && topRun(t) >= 3)) continue;
    if (solve(tubes, capacity)) return tubes;
  }
  // Notfall: zusätzlicher leerer Platz
  const fallback = generateLevel(Math.max(1, level - 3));
  fallback.push([]);
  return fallback;
}
