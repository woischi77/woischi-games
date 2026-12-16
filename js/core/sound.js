// Kleine synthetische Soundeffekte (keine Audiodateien nötig).
import { settings } from './storage.js';

let ctx = null;
function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { dur = 0.12, type = 'sine', vol = 0.18, slide = 0, delay = 0 } = {}) {
  if (!settings.get('sound', true)) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tap() { tone(520, { dur: 0.07, type: 'triangle', vol: 0.12 }); },
  pick() { tone(440, { dur: 0.1, type: 'triangle', slide: 1.5 }); },
  drop() { tone(330, { dur: 0.12, type: 'sine', slide: 0.7, vol: 0.22 }); },
  error() { tone(180, { dur: 0.15, type: 'square', vol: 0.06 }); },
  complete() { [660, 880, 1100].forEach((f, i) => tone(f, { dur: 0.14, type: 'triangle', delay: i * 0.07 })); },
  honk() { tone(392, { dur: 0.09, type: 'square', vol: 0.05 }); tone(392, { dur: 0.12, type: 'square', vol: 0.05, delay: 0.12 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.22, type: 'triangle', vol: 0.16, delay: i * 0.1 })); },
};

export function haptic() {
  if (settings.get('vibration', true) && navigator.vibrate) navigator.vibrate(12);
}
