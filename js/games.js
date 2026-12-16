// ============================================================
//  SPIELE-LISTE
//  Neues Spiel hinzufügen:
//   1. Ordner unter /games/<id>/ mit game.js anlegen
//      (game.js exportiert start({ screen, stage, store, setSubtitle }))
//   2. Hier einen Eintrag ergänzen – fertig, das Menü zeigt es an.
// ============================================================

export const GAMES = [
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
    desc: 'Fahr die Busse raus – die Fahrgäste steigen ein',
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
];
