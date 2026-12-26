// ============================================================
//  SPIELE-LISTE
//  Neues Spiel hinzufügen:
//   1. Ordner unter /games/<id>/ mit game.js anlegen
//      (game.js exportiert start({ screen, stage, store, setSubtitle }))
//   2. Hier einen Eintrag ergänzen – fertig, das Menü zeigt es an.
// ============================================================

export const GAMES = [
  {
    id: 'tanja', title: 'Tanjas Spielewelt ❤️', badge: 'Zur Spielewelt',
    desc: 'Deine kleine Auszeit', colors: ['#c95787', '#7055bb'],
    load: () => import('../games/tanja/game.js'),
    icon: `<svg viewBox="0 0 64 64"><path fill="#ffb5ce" stroke="white" stroke-width="3" d="M32 56C-20 21 18 2 32 19C46 2 84 21 32 56Z"/><path fill="#fff4b1" d="M49 1Q50 12 60 13Q50 14 49 25Q48 14 38 13Q48 12 49 1M9 34l3 7 7 3-7 2-3 8-2-8-7-2 7-3Z"/></svg>`,
  },
  {
    id: 'paket-sort',
    title: 'Paket-Sortierer',
    desc: 'Stapel die Pakete nach Farben',
    colors: ['#ffb341', '#ff6a3d'],
    load: () => import('../games/paket-sort/game.js'),
    icon: `<svg viewBox="0 0 64 64">
      <rect x="6" y="36" width="24" height="22" rx="5" fill="#4fa3ff"/><rect x="16" y="36" width="4" height="22" fill="#2f7fd8"/>
      <rect x="34" y="36" width="24" height="22" rx="5" fill="#ff5a6e"/><rect x="44" y="36" width="4" height="22" fill="#d63c52"/>
      <rect x="20" y="10" width="24" height="22" rx="5" fill="#ffd43b"/><rect x="30" y="10" width="4" height="22" fill="#e0a800"/>
    </svg>`,
  },
  {
    id: 'parkplatz',
    title: 'Parkplatz-Chaos',
    desc: 'Park aus und belade die Transporter',
    colors: ['#5ad1ff', '#4a6cff'],
    load: () => import('../games/parkplatz/game.js'),
    icon: `<svg viewBox="0 0 64 64">
      <rect x="8" y="14" width="48" height="26" rx="8" fill="#ffd43b"/><rect x="14" y="19" width="10" height="9" rx="2" fill="#bfe9ff"/>
      <rect x="27" y="19" width="10" height="9" rx="2" fill="#bfe9ff"/><rect x="40" y="19" width="10" height="9" rx="2" fill="#bfe9ff"/>
      <circle cx="19" cy="42" r="6" fill="#333"/><circle cx="45" cy="42" r="6" fill="#333"/>
      <rect x="12" y="48" width="18" height="10" rx="4" fill="#ff5a6e"/><rect x="34" y="48" width="18" height="10" rx="4" fill="#4fd17a"/>
    </svg>`,
  },
  {
    id: 'busbahnhof',
    title: 'Einsteigen, bitte!',
    desc: 'Busse ausparken, Fahrgäste einsteigen lassen',
    colors: ['#4fe08f', '#12a39b'],
    load: () => import('../games/busbahnhof/game.js'),
    icon: `<svg viewBox="0 0 64 64">
      <rect x="6" y="8" width="52" height="30" rx="8" fill="#ff4d5e"/><rect x="6" y="8" width="52" height="8" rx="4" fill="#ff8a96"/>
      <rect x="11" y="18" width="9" height="9" rx="2" fill="#fff1c9"/><rect x="23" y="18" width="9" height="9" rx="2" fill="#fff1c9"/>
      <rect x="35" y="18" width="9" height="9" rx="2" fill="#2a3550"/><rect x="47" y="18" width="7" height="14" rx="2" fill="#2a3550"/>
      <circle cx="18" cy="39" r="5" fill="#333"/><circle cx="46" cy="39" r="5" fill="#333"/>
      <circle cx="14" cy="49" r="4" fill="#ffd7b0"/><rect x="9" y="52" width="10" height="9" rx="4" fill="#3d9bff"/>
      <circle cx="26" cy="49" r="4" fill="#ffd7b0"/><rect x="21" y="52" width="10" height="9" rx="4" fill="#3d9bff"/>
      <circle cx="38" cy="49" r="4" fill="#ffd7b0"/><rect x="33" y="52" width="10" height="9" rx="4" fill="#ff4d5e"/>
      <circle cx="50" cy="49" r="4" fill="#ffd7b0"/><rect x="45" y="52" width="10" height="9" rx="4" fill="#ff4d5e"/>
    </svg>`,
  },
  {
    id: 'sudoku', title: 'Sudoku', badge: '4 Schwierigkeitsgrade',
    desc: 'Zahlenrätsel mit Notizen und Tipps', colors: ['#348c82', '#235462'],
    load: () => import('../games/sudoku/game.js'),
    icon: `<svg viewBox="0 0 64 64"><rect x="5" y="5" width="54" height="54" rx="8" fill="#e1fff6"/><path d="M23 5v54M41 5v54M5 23h54M5 41h54" stroke="#285b59" stroke-width="2"/><g fill="#285b59" font-size="13" font-weight="800" text-anchor="middle" font-family="sans-serif"><text x="14" y="19">5</text><text x="32" y="37">9</text><text x="50" y="55">3</text></g></svg>`,
  },
];

