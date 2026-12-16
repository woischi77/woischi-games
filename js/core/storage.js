// Speichert Fortschritt und Einstellungen lokal auf dem Gerät.
const KEY = 'woischi-games.v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

let data = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* z. B. privater Modus */ }
}

export const settings = {
  get(name, fallback) { return data.settings?.[name] ?? fallback; },
  set(name, value) { data.settings = { ...data.settings, [name]: value }; save(); },
};

// Eigener Speicherbereich pro Spiel
export function gameStore(gameId) {
  return {
    get(name, fallback) { return data.games?.[gameId]?.[name] ?? fallback; },
    set(name, value) {
      data.games = data.games || {};
      data.games[gameId] = { ...data.games[gameId], [name]: value };
      save();
    },
  };
}
