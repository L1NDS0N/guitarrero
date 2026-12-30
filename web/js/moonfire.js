// O fogo que as luas do toque acendem (#164): labaredas subindo pelos trilhos da esteira. Laranja, pequeno; verde, médio; roxo, o verde junto com a garrafa, o mais forte. O azul é o de sempre, da garrafa.
// Só brilho. Quem diz qual está aceso é Moons, em moons.js. Igual a MoonFire.java.
import { glow, spr, sprGreen, detail } from './art.js';
import { ORANGE, GREEN, PURPLE } from './moons.js';

const LOOK = { [ORANGE]: { rgb: '255,130,40', far: 0.30, tall: 56, n: 4, tint: 0.07 }, [GREEN]: { rgb: '60,235,80', far: 0.46, tall: 76, n: 5, tint: 0.12 }, [PURPLE]: { rgb: '176,70,255', far: 1, tall: 140, n: 9, tint: 0.24 } };
const WAVE = 620;                                            // ms do clarão que corre a esteira quando o fogo pega
/** A cor do fogo na mesa, no trilho e na fogueira do fundo, ou null no azul e sem fogo. */
export const hue = kind => LOOK[kind]?.rgb ?? null;

/** v: { half, at(x, z, up), trap(x0, x1, za, zb, cor), zFar, depth, still }, medidas da esteira (view.js). age: ms desde que pegou; heat: de 0 a 1, quanto está aceso. */
export function drawFire(c, kind, age, heat, now, v) {
  const f = LOOK[kind];
  if (!f || heat <= 0) return;
  const { half, at, trap, zFar, depth, still } = v, n = detail > 1 ? Math.ceil(f.n / 2) : f.n;
  trap(-half, half, 0.8, zFar, `rgba(${f.rgb},${f.tint * heat})`);
  c.globalCompositeOperation = 'lighter';
  if (!still && age < WAVE) { const q = age / WAVE, z = 1 + depth * f.far * q; trap(-half, half, z, z + 0.16 * z, `rgba(${f.rgb},${0.55 * (1 - q)})`); }
  for (let j = n - 1; j >= 0; j--) for (const s of [-1, 1]) {         // de trás para a frente, mais juntas lá longe
    const k = j / n, z = 0.94 + depth * f.far * k * (0.45 + 0.55 * k), beat = still ? 1 : 0.86 + 0.14 * Math.sin(now / 83 + j * 2.1 + s), h = f.tall * heat * beat * (j % 2 ? 0.78 : 1) / z, w = h * 0.72, [x, y] = at(s * (half + 5), z, 4), i = still ? j * 3 & 7 : (now / 62 + j * 3 + (s > 0 ? 5 : 0)) & 7;
    glow(c, x, y - h * 0.25, h * 0.62, f.rgb, 0.34 * heat);
    c.globalAlpha = 0.92 * Math.min(1, heat * 1.4);
    if (kind === GREEN) sprGreen(c, i, x - w / 2, y - h, w, h); else spr(c, `FLAME${kind === PURPLE ? '_RX' : ''}${i}`, x - w / 2, y - h, w, h);
    c.globalAlpha = 1;
    if (!still && detail < 2) for (let e = 0; e < 2; e++) { const t = (now / (620 + 90 * e) + j * 0.37 + e * 0.5 + (s > 0 ? 0.21 : 0)) % 1, r = (1 - t) * 6 / z + 1; c.globalAlpha = (1 - t) * heat; glow(c, x + Math.sin(j * 2.4 + t * 5 + e) * 13 / z, y - h * (0.5 + t * 0.9), r, f.rgb, 1); c.globalAlpha = 1; }      // brasas da cor do fogo
  }
  c.globalCompositeOperation = 'source-over';
}
