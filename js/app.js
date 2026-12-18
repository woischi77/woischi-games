// App-Rahmen: Startmenü, Spielstart, Einstellungen.
import { GAMES } from './games.js';
import { settings, gameStore } from './core/storage.js';
import { sfx } from './core/sound.js';
import { el, ICONS, toast } from './core/ui.js';

const app = document.getElementById('app');
let current = null; // laufendes Spiel

function clear() {
  if (current?.destroy) current.destroy();
  current = null;
  app.innerHTML = '';
}

function showMenu() {
  clear();
  const screen = el(`
    <div class="screen">
      <div class="menu-head">
        <div class="logo">Woischi Games<small>Puzzle-Sammlung · ohne Werbung</small></div>
        <button class="round-btn" data-act="settings" aria-label="Einstellungen">${ICONS.settings}</button>
      </div>
      <div class="game-list"></div>
    </div>`);
  const list = screen.querySelector('.game-list');

  for (const g of GAMES) {
    const level = gameStore(g.id).get('level', 1);
    const card = el(`
      <button class="game-card ${g.comingSoon ? 'soon' : ''}" style="--c1:${g.colors[0]};--c2:${g.colors[1]}">
        <div class="icon">${g.icon}</div>
        <div>
          <h2>${g.title}</h2>
          <p>${g.desc}</p>
          <span class="badge">${g.badge ?? (g.comingSoon ? 'Demnächst' : `Level ${level}`)}</span>
        </div>
      </button>`);
    card.addEventListener('click', () => {
      sfx.tap();
      if (g.comingSoon) return toast(app, 'Kommt bald!');
      openGame(g);
    });
    list.appendChild(card);
  }
  screen.querySelector('[data-act=settings]').addEventListener('click', () => { sfx.tap(); showSettings(screen); });
  app.appendChild(screen);
}

async function openGame(g) {
  clear();
  const screen = el(`
    <div class="screen" data-game="${g.id}">
      <div class="game-bar">
        <button class="round-btn" data-act="back" aria-label="Zurück">${ICONS.back}</button>
        <div class="title"><b>${g.title}</b><span></span></div>
        <button class="round-btn" data-act="settings" aria-label="Einstellungen">${ICONS.settings}</button>
      </div>
      <div class="game-stage"></div>
    </div>`);
  app.appendChild(screen);
  screen.querySelector('[data-act=back]').addEventListener('click', () => { sfx.tap(); if (!current?.back?.()) showMenu(); });
  screen.querySelector('[data-act=settings]').addEventListener('click', () => { current?.pause?.(); sfx.tap(); showSettings(screen); });
  const sub = screen.querySelector('.title span');

  const mod = await g.load();
  // Während des Imports kann der Spieler bereits zurück im Menü sein.
  if (!screen.isConnected) return;
  current = mod.start({
    screen,
    stage: screen.querySelector('.game-stage'),
    store: gameStore(g.id),
    setSubtitle: (t) => { sub.textContent = t; },
  });
}

function showSettings(parent) {
  const row = (key, label, def) => `
    <div class="toggle-row"><span>${label}</span>
      <button class="switch ${settings.get(key, def) ? 'on' : ''}" data-key="${key}" data-def="${def}"></button></div>`;
  const ov = el(`
    <div class="overlay"><div class="panel">
      <h2>Einstellungen</h2>
      ${row('sound', 'Töne', true)}
      ${navigator.vibrate ? row('vibration', 'Vibration', true) : ''}
      <div class="actions"><button class="big-btn secondary" data-act="close">Fertig</button></div>
    </div></div>`);
  ov.querySelectorAll('.switch').forEach((sw) => sw.addEventListener('click', () => {
    const key = sw.dataset.key;
    const val = !settings.get(key, sw.dataset.def === 'true');
    settings.set(key, val);
    sw.classList.toggle('on', val);
    sfx.tap();
  }));
  ov.querySelector('[data-act=close]').addEventListener('click', () => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  parent.appendChild(ov);
}

// Offline-Fähigkeit (nur über https bzw. localhost)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Doppeltipp-Zoom in iOS verhindern
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

showMenu();
