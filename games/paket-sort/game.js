// Grafik + Bedienung für "Paket-Sortierer".
import { CAPACITY, generateLevel, moveCount, applyMove, isDone, isWon, solve, topRun } from './logic.js';
import { sfx, haptic } from '../../js/core/sound.js';
import { el, ICONS, toast } from '../../js/core/ui.js';

// Farbe + Symbol je Paketsorte (Symbol hilft bei Farbschwäche)
const PALETTE = [
  { base: '#ff1641', dark: '#c8293b', sym: 'heart' },
  { base: '#008bff', dark: '#1f6fd0', sym: 'circle' },
  { base: '#ffcc33', dark: '#d79e00', sym: 'star' },
  { base: '#21d337', dark: '#1d9a52', sym: 'triangle' },
  { base: '#a628ef', dark: '#7238d6', sym: 'diamond' },
  { base: '#ff8a2b', dark: '#d0600a', sym: 'square' },
  { base: '#ff7cc8', dark: '#d84b9d', sym: 'plus' },
  { base: '#2fd3d0', dark: '#139c9a', sym: 'ring' },
  { base: '#a8743f', dark: '#7a4f25', sym: 'hex' },
  { base: '#e9eef5', dark: '#a9b4c4', sym: 'bars' },
];

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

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
  let tubes, history, selected, anims, particles, shakes, doneFx, hint, usedUndo, usedHint, won, busyUntil;
  let W = 0, H = 0, dpr = 1, L = null;
  let running = true;
  let winTimer;

  function newLevel() {
    clearTimeout(winTimer);
    tubes = generateLevel(level);
    history = [];
    selected = -1;
    anims = [];
    particles = [];
    shakes = {};
    doneFx = {};
    hint = null;
    usedUndo = false;
    usedHint = false;
    won = false;
    busyUntil = 0;
    tubes.forEach((t, i) => { if (isDone(t)) doneFx[i] = 0; });
    setSubtitle(`Level ${level}`);
    layout();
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
    if (!tubes || !W) return;
    const n = tubes.length;
    // Maße relativ zur Paketgröße s; Reihenanzahl so wählen, dass Pakete am größten sind
    const padF = 0.12, gapF = 0.32;
    const unitH = 1.0 /*Hub*/ + CAPACITY * 0.8 + 2 * padF + 0.12 /*Regal*/ + 0.45 /*Abstand*/;
    let rows = 1, perRow = n, s = 0;
    for (let r = 1; r <= 4; r++) {
      const pr = Math.ceil(n / r);
      const sW = W / (pr * (1 + 2 * padF) + (pr + 1) * gapF);
      const sH = H / (r * unitH + 0.2);
      const cand = Math.min(sW, sH, 92);
      if (cand > s + 0.5) { s = cand; rows = r; perRow = pr; }
    }
    const pad = s * padF;
    const tubeW = s + 2 * pad;
    const boxH = s * 0.8;
    const tubeH = CAPACITY * boxH + 2 * pad;
    const rowH = s * unitH;
    const top0 = (H - rows * rowH) / 2 + s * 0.95;

    const rects = [];
    for (let r = 0, i = 0; r < rows; r++) {
      const cnt = Math.min(perRow, n - i);
      const gap = (W - cnt * tubeW) / (cnt + 1);
      const y = top0 + r * rowH;
      for (let c = 0; c < cnt; c++, i++) {
        rects.push({ x: gap + c * (tubeW + gap), y, w: tubeW, h: tubeH });
      }
    }
    L = { s, pad, boxH, tubeW, tubeH, rects, rows, rowH };
  }

  function slotPos(ti, slot) {
    const r = L.rects[ti];
    return { x: r.x + L.pad, y: r.y + r.h - L.pad - (slot + 1) * L.boxH };
  }
  function liftPos(ti, k) {
    const r = L.rects[ti];
    return { x: r.x + L.pad, y: r.y - L.s * 0.85 - k * L.boxH * 0.18 };
  }

  // ---------- Zeichnen ----------
  function rr(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, rad) : ctx.rect(x, y, w, h);
  }

  function symbol(kind, cx, cy, r) {
    ctx.beginPath();
    switch (kind) {
      case 'circle': ctx.arc(cx, cy, r, 0, Math.PI * 2); break;
      case 'ring': ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2, true); break;
      case 'square': ctx.rect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7); break;
      case 'diamond': ctx.moveTo(cx, cy - r * 1.1); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r * 1.1); ctx.lineTo(cx - r, cy); break;
      case 'triangle': ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 1.05, cy + r * 0.8); ctx.lineTo(cx - r * 1.05, cy + r * 0.8); break;
      case 'plus': {
        const a = r * 0.38;
        ctx.rect(cx - a, cy - r, a * 2, r * 2); ctx.rect(cx - r, cy - a, r * 2, a * 2); break;
      }
      case 'hex':
        for (let i = 0; i < 6; i++) {
          const an = Math.PI / 3 * i + Math.PI / 6;
          ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * r, cy + Math.sin(an) * r);
        }
        break;
      case 'bars': ctx.rect(cx - r, cy - r * 0.8, r * 2, r * 0.45); ctx.rect(cx - r, cy - r * 0.2, r * 2, r * 0.45); ctx.rect(cx - r, cy + r * 0.4, r * 2, r * 0.45); break;
      case 'star':
        for (let i = 0; i < 10; i++) {
          const an = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r * 1.1;
          ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * rad, cy + Math.sin(an) * rad);
        }
        break;
      case 'heart':
        ctx.moveTo(cx, cy + r);
        ctx.bezierCurveTo(cx - r * 1.6, cy - r * 0.1, cx - r * 0.6, cy - r * 1.4, cx, cy - r * 0.45);
        ctx.bezierCurveTo(cx + r * 0.6, cy - r * 1.4, cx + r * 1.6, cy - r * 0.1, cx, cy + r);
        break;
    }
    ctx.closePath();
    ctx.fill('evenodd');
  }

  function drawBox(color, x, y, glow = 0) {
    const s = L.s, h = L.boxH - s * 0.04, p = PALETTE[color];
    const rad = s * 0.14;
    // Schatten
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    rr(x + s * 0.02, y + s * 0.06, s, h, rad); ctx.fill();
    if (glow) { ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = s * 0.35 * glow; }
    // Körper
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, p.base); g.addColorStop(0.7, p.base); g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    rr(x, y, s, h, rad); ctx.fill();
    if (glow) ctx.restore();
    // Glanzkante oben
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(x + s * 0.06, y + s * 0.04, s * 0.88, h * 0.18, rad * 0.7); ctx.fill();
    // Klebeband
    ctx.fillStyle = '#51233838';
    ctx.fillRect(x, y + h * 0.24, s, h * 0.035);
    ctx.fillStyle = '#fff2c9bb';
    ctx.fillRect(x + s * 0.43, y, s * 0.14, h * 0.52);
    ctx.fillStyle = '#ffffff88';
    ctx.fillRect(x + s * 0.44, y, s * 0.035, h * 0.52);
    // Versandcode
    ctx.fillStyle = '#25173c66';
    for (const tick of [0, 3, 5, 9, 12, 14, 18]) {
      ctx.fillRect(x + s * (0.68 + tick / 100), y + h * 0.69, s * (tick % 3 ? 0.012 : 0.023), h * 0.13);
    }
    // Etikett mit Symbol
    const lx = x + s * 0.12, ly = y + h * 0.36, lw = s * 0.28, lh = h * 0.46;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    rr(lx, ly, lw, lh, s * 0.05); ctx.fill();
    ctx.fillStyle = p.dark;
    symbol(p.sym, lx + lw / 2, ly + lh / 2, Math.min(lw, lh) * 0.32);
  }

  function drawTube(i, now) {
    const r = L.rects[i];
    let dx = 0;
    const sh = shakes[i];
    if (sh !== undefined) {
      const t = (now - sh) / 350;
      if (t >= 1) delete shakes[i]; else dx = Math.sin(t * Math.PI * 6) * L.s * 0.08 * (1 - t);
    }
    const x = r.x + dx;
    const isHint = hint && (hint.from === i || hint.to === i);
    // Rollcontainer (Glas-Look)
    const glass = ctx.createLinearGradient(x, 0, x + r.w, 0);
    glass.addColorStop(0, '#efffffcc');
    glass.addColorStop(0.13, '#ffffff63');
    glass.addColorStop(0.8, '#2762a93d');
    glass.addColorStop(1, '#fff9');
    ctx.fillStyle = glass;
    rr(x, r.y, r.w, r.h, L.s * 0.2); ctx.fill();
    ctx.lineWidth = Math.max(2, L.s * 0.04);
    ctx.strokeStyle = isHint ? `rgba(255,230,90,${0.6 + 0.4 * Math.sin(now / 120)})` : '#fff';
    if (isHint) ctx.lineWidth *= 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff55';
    rr(x + r.w * 0.08, r.y + r.w * 0.14, r.w * 0.045, r.h * 0.23, r.w * 0.022); ctx.fill();
    // Bodenplatte
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(x - L.s * 0.06, r.y + r.h - L.s * 0.02, r.w + L.s * 0.12, L.s * 0.12, L.s * 0.06); ctx.fill();
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!L) return;

    // Regalbretter je Reihe
    for (let r = 0; r < L.rows; r++) {
      const rowRects = L.rects.filter((q) => Math.abs(q.y - L.rects[0].y - r * L.rowH) < 1);
      if (!rowRects.length) continue;
      const y = rowRects[0].y + L.tubeH + L.s * 0.08;
      const g = ctx.createLinearGradient(0, y, 0, y + L.s * 0.22);
      g.addColorStop(0, '#ffdc94'); g.addColorStop(0.32, '#ffba68');
      g.addColorStop(0.36, '#c97c49'); g.addColorStop(1, '#904034');
      ctx.fillStyle = g;
      rr(L.s * 0.15, y, W - L.s * 0.3, L.s * 0.2, L.s * 0.08); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(L.s * 0.3, y + L.s * 0.2, W - L.s * 0.6, L.s * 0.08);
    }

    // Stapel
    const incoming = {};
    for (const a of anims) incoming[a.to] = (incoming[a.to] || 0) + 1;
    tubes.forEach((t, i) => {
      drawTube(i, now);
      const r = L.rects[i];
      const visible = t.length - (incoming[i] || 0);
      const liftN = i === selected ? topRun(t) : 0;
      for (let k = 0; k < visible; k++) {
        const lifted = k >= visible - liftN;
        const p = lifted ? liftPos(i, k - (visible - liftN)) : slotPos(i, k);
        const bob = lifted ? Math.sin(now / 180) * L.s * 0.03 : 0;
        const sh = shakes[i] !== undefined ? Math.sin((now - shakes[i]) / 350 * Math.PI * 6) * L.s * 0.08 * Math.max(0, 1 - (now - shakes[i]) / 350) : 0;
        drawBox(t[k], p.x + sh, p.y + bob, lifted ? 0.6 : 0);
      }
      // Deckel + Haken, wenn fertig sortiert
      if (doneFx[i] !== undefined && isDone(t)) {
        const tt = Math.min(1, (now - doneFx[i]) / 400);
        const e = easeOut(tt);
        const lidY = r.y - L.s * 0.18 - (1 - e) * L.s * 0.8;
        ctx.globalAlpha = e;
        const g = ctx.createLinearGradient(0, lidY, 0, lidY + L.s * 0.22);
        g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2b705');
        ctx.fillStyle = g;
        rr(r.x - L.s * 0.05, lidY, r.w + L.s * 0.1, L.s * 0.22, L.s * 0.08); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(r.x + r.w / 2, lidY - L.s * 0.12, L.s * 0.2, 0, Math.PI * 2); ctx.fillStyle = '#34c759'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = L.s * 0.06; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        const cx = r.x + r.w / 2, cy = lidY - L.s * 0.12;
        ctx.moveTo(cx - L.s * 0.09, cy); ctx.lineTo(cx - L.s * 0.02, cy + L.s * 0.07); ctx.lineTo(cx + L.s * 0.1, cy - L.s * 0.07);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });

    // fliegende Pakete
    for (const a of anims) {
      const t = Math.max(0, Math.min(1, (now - a.t0) / a.dur));
      const e = easeOut(t);
      const cx = (a.p0.x + a.p1.x) / 2;
      const cy = Math.min(a.p0.y, a.p1.y) - L.s * 0.9;
      const x = (1 - e) * (1 - e) * a.p0.x + 2 * (1 - e) * e * cx + e * e * a.p1.x;
      const y = (1 - e) * (1 - e) * a.p0.y + 2 * (1 - e) * e * cy + e * e * a.p1.y;
      drawBox(a.color, x, y);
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
    // Animationen abschließen
    anims = anims.filter((a) => {
      if (now - a.t0 < a.dur) return true;
      if (a.last) { sfx.drop(); haptic(); afterMove(a.to, now); }
      return false;
    });
    for (const p of particles) {
      p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt; p.life -= dt * 0.8;
    }
    particles = particles.filter((p) => p.life > 0 && p.y < H + 50);
    if (hint && now > hint.until) hint = null;
  }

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
  function tubeAt(px, py) {
    for (let i = 0; i < L.rects.length; i++) {
      const r = L.rects[i];
      const m = L.s * 0.18;
      if (px >= r.x - m && px <= r.x + r.w + m && py >= r.y - L.s * 1.2 && py <= r.y + r.h + L.s * 0.3) return i;
    }
    return -1;
  }

  function onTap(e) {
    if (won || !L) return;
    const now = performance.now();
    if (now < busyUntil) return;
    const b = canvas.getBoundingClientRect();
    const i = tubeAt(e.clientX - b.left, e.clientY - b.top);
    if (i < 0) { if (selected >= 0) { selected = -1; sfx.tap(); } return; }

    if (selected < 0) {
      if (!tubes[i].length || isDone(tubes[i])) { shakes[i] = now; sfx.error(); return; }
      selected = i; sfx.pick(); return;
    }
    if (i === selected) { selected = -1; sfx.tap(); return; }

    const n = moveCount(tubes, selected, i);
    if (!n) {
      shakes[i] = now; sfx.error();
      // direkt anderen Stapel wählen, wenn sinnvoll
      if (tubes[i].length && !isDone(tubes[i])) { selected = i; sfx.pick(); }
      return;
    }
    doMove(selected, i, n, now);
  }

  function doMove(from, to, n, now) {
    const runStart = tubes[from].length - topRun(tubes[from]);
    const fromLen = tubes[from].length;
    const toLen = tubes[to].length;
    const color = tubes[from][fromLen - 1];
    const wasLifted = selected === from;
    for (let k = 0; k < n; k++) {
      const srcIndex = fromLen - 1 - k;
      const p0 = wasLifted ? liftPos(from, srcIndex - runStart) : slotPos(from, srcIndex);
      const p1 = slotPos(to, toLen + k);
      anims.push({ color, to, p0, p1, t0: now + k * 70, dur: 330, last: k === n - 1 });
    }
    applyMove(tubes, from, to, n);
    history.push([from, to, n]);
    selected = -1;
    hint = null;
    busyUntil = now + 330 + (n - 1) * 70;
  }

  function afterMove(to, now) {
    if (isDone(tubes[to]) && doneFx[to] === undefined) {
      doneFx[to] = now;
      sfx.complete();
      const r = L.rects[to];
      burst(r.x + r.w / 2, r.y, 26, [PALETTE[tubes[to][0]].base, '#fff', '#ffe066']);
    }
    if (!won && isWon(tubes)) {
      won = true;
      const stars = usedHint ? 1 : usedUndo ? 2 : 3;
      const best = store.get('stars', {});
      best[level] = Math.max(best[level] || 0, stars);
      store.set('stars', best);
      store.set('level', level + 1);
      winTimer = setTimeout(() => {
        sfx.win();
        for (let k = 0; k < 4; k++) burst(W * (0.2 + 0.2 * k), H * 0.4, 40, PALETTE.map((p) => p.base));
        showWin(stars);
      }, 450);
    }
  }

  function undo() {
    if (won || !history.length || anims.length) return;
    const [from, to, n] = history.pop();
    applyMove(tubes, to, from, n);
    if (!isDone(tubes[to])) delete doneFx[to];
    selected = -1;
    usedUndo = true;
    sfx.tap();
  }

  function showHint() {
    if (won || anims.length) return;
    const sol = solve(tubes, CAPACITY, 60000);
    if (!sol || !sol.length) {
      toast(screen, 'Sackgasse – mach einen Zug rückgängig');
      sfx.error();
      return;
    }
    usedHint = true;
    selected = -1;
    hint = { from: sol[0][0], to: sol[0][1], until: performance.now() + 2200 };
    sfx.tap();
  }

  function showWin(stars) {
    const ov = el(`
      <div class="overlay"><div class="panel">
        <div class="stars">${[1, 2, 3].map((k) => `<span class="${k <= stars ? '' : 'off'}">⭐</span>`).join('')}</div>
        <h2>Geschafft!</h2>
        <p>Level ${level} in ${history.length} Zügen sortiert</p>
        <div class="actions"><button class="big-btn" data-act="next">Weiter</button></div>
      </div></div>`);
    ov.querySelector('[data-act=next]').addEventListener('click', () => {
      sfx.tap();
      ov.remove();
      level += 1;
      newLevel();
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
  tools.querySelector('[data-act=restart]').addEventListener('click', () => { sfx.tap(); newLevel(); });

  stage.__debug = () => ({ tubes, L, won }); // für automatische Tests

  newLevel();
  resize();
  requestAnimationFrame(loop);

  return {
    destroy() {
      clearTimeout(winTimer);
      running = false;
      ro.disconnect();
    },
  };
}
