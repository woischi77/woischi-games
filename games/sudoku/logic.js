export const LEVELS = ['Leicht', 'Mittel', 'Schwer', 'Experte'];
const TARGETS = [35, 43, 50, 54];
export const PEERS = Array.from({length: 81}, (_, i) =>
  Array.from({length: 81}, (_, j) => j).filter(j => i !== j &&
    (Math.floor(i / 9) === Math.floor(j / 9) || i % 9 === j % 9 ||
    (Math.floor(i / 27) === Math.floor(j / 27) && Math.floor(i % 9 / 3) === Math.floor(j % 9 / 3)))));

function shuffle(a, random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function countSolutions(board) {
  if (!Array.isArray(board) || board.length !== 81 ||
    board.some((n, i) => !Number.isInteger(n) || n < 0 || n > 9 || (n && PEERS[i].some(j => board[j] === n)))) return 0;
  const a = [...board];
  let total = 0;
  function visit() {
    if (total >= 2) return;
    let best = -1, mask = 0, bestCount = 10;
    for (let i = 0; i < 81; i++) if (!a[i]) {
      let m = 511;
      for (const j of PEERS[i]) if (a[j]) m &= ~(1 << (a[j] - 1));
      let c = 0;
      for (let b = m; b; b &= b - 1) c++;
      if (!c) return;
      if (c < bestCount) { best = i; mask = m; bestCount = c; if (c === 1) break; }
    }
    if (best < 0) { total++; return; }
    for (let n = 1; n <= 9; n++) if (mask & (1 << (n - 1))) {
      a[best] = n; visit(); a[best] = 0;
      if (total >= 2) return;
    }
  }
  visit();
  return total;
}

export function generate(level, random = Math.random) {
  const order = () => shuffle([0, 1, 2], random).flatMap(g => shuffle([0, 1, 2], random).map(x => g * 3 + x));
  const rows = order(), cols = order(), digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random);
  const solution = rows.flatMap(r => cols.map(c => digits[(r * 3 + Math.floor(r / 3) + c) % 9]));
  const given = [...solution];
  let removed = 0;
  for (const i of shuffle(Array.from({length:81}, (_, i) => i), random)) {
    const old = given[i]; given[i] = 0;
    if (countSolutions(given) !== 1) given[i] = old;
    else if (++removed >= TARGETS[level]) break;
  }
  return {solution, given};
}

export function newGame(level, random) {
  const p = generate(level, random);
  return {...p, level, values:[...p.given], notes:Array.from({length:81}, () => []),
    selected:p.given.findIndex(n => !n), note:false, errors:0, hints:3, elapsed:0,
    paused:false, won:false, history:[]};
}

export function editable(s) {
  return !s.paused && !s.won && Number.isInteger(s.selected) && s.selected >= 0 && s.selected < 81 && !s.given[s.selected];
}

function snapshot(s) {
  s.history.push({values:[...s.values], notes:s.notes.map(a => [...a]), selected:s.selected});
  if (s.history.length > 100) s.history.shift();
}

// Fehler und verbrauchte Hinweise werden durch Rückgängig nicht zurückerstattet.
export function enter(s, n, {check = true, tip = false} = {}) {
  if (!editable(s) || !Number.isInteger(n) || n < 0 || n > 9) return null;
  const i = s.selected;
  if (tip && (!s.hints || s.values[i] === s.solution[i] || n !== s.solution[i])) return null;
  if (s.note && !tip && n) {
    if (s.values[i]) return 'filled';
    snapshot(s);
    const a = s.notes[i];
    s.notes[i] = a.includes(n) ? a.filter(x => x !== n) : [...a, n];
    return 'note';
  }
  if (s.values[i] === n && !s.notes[i].length) return null;
  snapshot(s);
  s.values[i] = n;
  s.notes[i] = [];
  if (tip) s.hints--;
  if (n && n === s.solution[i] && (check || tip)) {
    for (const j of PEERS[i]) s.notes[j] = s.notes[j].filter(x => x !== n);
  } else if (n && n !== s.solution[i] && check) s.errors++;
  s.won = s.values.every((v, j) => v === s.solution[j]);
  return s.won ? 'won' : tip ? 'tip' : !n ? 'erase' : check && n !== s.solution[i] ? 'wrong' : 'set';
}

export function undo(s) {
  if (s.paused || s.won || !s.history.length) return false;
  Object.assign(s, s.history.pop());
  return true;
}
