// Cordas da esteira: a linha de cada pista vibra no acerto, engrossa na nota segurada, fica frouxa no erro e arrebenta quando uma sequência grande acaba.
import { sway } from './tilt.js';
export const PLUCK = 1, LIMP = 2, SNAP = 3;                 // o que aconteceu por último na corda (Play.cord)
const FAR = Math.log(4.17), N = 48, SNAP_MS = 620;
const Z = Array.from({ length: N + 1 }, (_, i) => Math.exp(FAR * i / N));
const sin = Math.sin, PI = Math.PI;

const waves = tom => 2 + Math.round(6 * tom), beat = (tom, t) => Math.cos(2 * PI * (7 + 7 * tom) * t / 1000);

/** tom: 0 (grave) a 1 (aguda). Grave faz onda larga e lenta; aguda, miúda e rápida. */
export function shape(kind, t, tom) {
  if (kind === PLUCK) {
    const e = Math.exp(-t / 170), a = (6.5 - 2.5 * tom) * e;
    if (e < 0.05) return null;
    const k = waves(tom), w = beat(tom, t);
    return { light: e, blur: a, parts: [Z.map((z, i) => [a * w * sin(PI * k * i / N), z])], swing: i => sin(PI * k * i / N) };
  }
  if (kind === LIMP && t < 480) {
    const e = Math.min(1, t / 60) * Math.min(1, (480 - t) / 320);
    return { gray: e, parts: [Z.map((z, i) => { const s = sin(PI * i / N); return [e * (13 * s * s + 4 * sin(5 * PI * i / N) * s) * Math.min(1.5, Math.sqrt(z)), z]; })] };
  }
  if (kind === SNAP && t < SNAP_MS) {                       // duas pontas que se enrolam
    const a = Math.min(1, t / 190), len = 0.47 - 0.18 * a, end = side => Array.from({ length: 29 }, (_, i) => {
      const q = i / 28, z = Math.exp(FAR * (side ? 1 - q * len : q * len));
      return [(side ? 30 : -30) * a * q ** 2.2 * Math.cos(5 * q * a) * Math.min(1.6, Math.sqrt(z)), z];
    });
    return { gray: Math.min(1, (SNAP_MS - t) / 200), parts: [end(0), end(1)] };
  }
  return null;
}

function ribbon(c, p, x0, pts, w, color) {
  c.fillStyle = color; c.beginPath();
  pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](...p(x0 + x - w, z)));
  for (let i = pts.length; i--;) c.lineTo(...p(x0 + pts[i][0] + w, pts[i][1]));
  c.fill();
}

/** Nota segurada: a corda grossa, com brilho, vibrando sem parar dos alvos até ze, onde a nota acaba. */
export function heldLine(t, tom, ze, bend = 0) {
  const a = (8 - 2.5 * tom) * beat(tom, t), k = waves(tom), n = Math.max(2, Math.ceil(N * Math.log(ze) / FAR));
  return Array.from({ length: n + 1 }, (_, i) => { const z = ze ** (i / n), q = Math.log(z) / FAR; return [a * sin(PI * k * q) + sway(bend, t, q), z]; });
}
export function drawHeld(c, p, x0, cord, now, tom, rgb, ze, bend) {
  if (ze < 1.005) return;
  const pts = heldLine(now - cord.t, tom, ze, bend);
  c.globalCompositeOperation = 'lighter';
  for (const [w, a] of [[21, 0.07], [16, 0.09], [11.5, 0.13], [8, 0.24]]) ribbon(c, p, x0, pts, w, `rgba(${rgb},${a})`);
  c.globalCompositeOperation = 'source-over';
  ribbon(c, p, x0, pts, 5.6, `rgb(${rgb})`);
  ribbon(c, p, x0, pts, 2, 'rgba(255,255,255,.92)');
}

/** p(x, z) leva da esteira para a tela; x0: meio da pista; rgb: cor do acerto; bend: quanto a pessoa ondula a nota segurada (tilt.js). false = corda parada, quem chama desenha a linha comum. */
export function drawString(c, p, x0, cord, now, tom, rgb, bend = 0) {
  const s = cord.kind ? shape(cord.kind, now - cord.t, tom) : null;
  if (bend) { ribbon(c, p, x0, Z.map((z, i) => [sway(bend, now - cord.t, i / N), z]), 1.2, `rgba(${rgb},.75)`); return true; }
  if (!s) return false;
  const fill = (pts, w, color) => ribbon(c, p, x0, pts, w, color);
  if (s.gray === undefined) {
    c.fillStyle = `rgba(${rgb},${0.16 * s.light})`; c.beginPath();      // rastro da vibração
    Z.forEach((z, i) => c[i ? 'lineTo' : 'moveTo'](...p(x0 + s.blur * s.swing(i), z)));
    for (let i = N; i >= 0; i--) c.lineTo(...p(x0 - s.blur * s.swing(i), Z[i]));
    c.fill();
    for (const pts of s.parts) { fill(pts, 2.6, `rgba(${rgb},${0.28 * s.light})`); fill(pts, 1.2, `rgba(${rgb},${0.5 + 0.5 * s.light})`); }
  } else for (const pts of s.parts) fill(pts, 1.7, `rgba(196,188,184,${0.9 * s.gray})`);
  return true;
}
