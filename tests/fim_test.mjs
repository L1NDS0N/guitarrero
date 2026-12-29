// Músicas do fim da partida (tools/end_sfx.py): estéreo de verdade, sem estourar, inteiras no alto-falante de um celular e curtas o bastante para o SoundPool.
// node tests/fim_test.mjs [pasta dos .ogg do aplicativo]
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../web/assets/', import.meta.url)), app = process.argv[2];
for (const f of ['fim', 'cem'].flatMap(n => [`${web}${n}.mp3`, ...(app ? [`${app}/${n}.ogg`] : [])])) {
  const rate = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', f]), channels = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=channels', '-of', 'csv=p=0', f]);
  assert.strictEqual(channels, 2, `${f}: não é estéreo`);
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }), x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  let top = 0, mid = 0, side = 0, all = 0;
  for (let i = 0; i < x.length; i += 2) {
    const l = x[i], r = x[i + 1];
    top = Math.max(top, Math.abs(l), Math.abs(r)); mid += ((l + r) / 2) ** 2; side += ((l - r) / 2) ** 2; all += (l * l + r * r) / 2;
  }
  const wide = Math.sqrt(side / mid), lost = 10 * Math.log10(mid / all), bytes = x.length * 2;
  assert(top < 0.99, `${f}: estoura (${top.toFixed(2)})`);
  assert(wide > 0.25, `${f}: os dois lados são quase iguais (${wide.toFixed(2)})`);
  assert(lost > -3, `${f}: num alto-falante só, perde ${-lost.toFixed(1)} dB`);
  if (f.endsWith('.ogg')) assert(bytes < 1 << 20, `${f}: ${bytes} bytes abertos não cabem no SoundPool`);
  console.log(`  ok   ${f.split('/').pop()}: ${(x.length / 2 / rate).toFixed(1)} s, lados ${wide.toFixed(2)} do meio, pico ${top.toFixed(2)}, ${lost.toFixed(1)} dB num alto-falante só`);
}
