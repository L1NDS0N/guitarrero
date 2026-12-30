set -e
A=web/assets/ouvido; nproc
S=tests/songs/songs/rock-da-mula-sem-cabeca.mp3; ffmpeg -v error -y -stream_loop 4 -i $S -t 240 -f f32le -ac 2 -ar 44100 lab/longa.f32
sed "s|  const t = performance.now(), out = await run(\['guitarra'\]);|  globalThis.gc?.(); const rss = () => +/VmRSS:\\\\s+(\\\\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1] / 1024, was = rss(); let top = 0; from.watch = setInterval(() => { top = Math.max(top, rss()); }, 20); const t = performance.now(), out = await run(['guitarra'], () => {}); console.log('memória a mais no pico, MB:', Math.round(top - was));|" tests/band_test.mjs >tests/band_lab.mjs
grep -c 'a mais no pico' tests/band_lab.mjs
for c in 3 4; do echo "== hoje, $c trabalhadores"; node --expose-gc tests/band_lab.mjs $PWD/lab/longa.f32 $c; done
# a mesma página, com os trechos já feitos pelo nativo: o que ela gasta além do motor
sed 's|await run(.*, () => {})|await hearBand({ mix: mix.slice(), left: left.slice(), right: right.slice() }, ["guitarra"], 1500, () => {}, undefined, null, null, null, null, null, null, FAR)|; s|^if (file) {$|const fd = fs.openSync(file + ".bin"), where = [0]; const FAR = { has: () => true, begin: async () => true, split: () => {}, far: async s => { const h = Buffer.alloc(4); fs.readSync(fd, h, 0, 4, where[s]); const k = h.readInt32LE(0) * 16, b = new Float32Array(k / 4); fs.readSync(fd, b, 0, k, where[s] + 4); where[s + 1] = where[s] + 4 + k; return b; } };\n&|;' tests/band_lab.mjs >tests/band_far.mjs
clang -O2 -ffp-contract=fast -fno-math-errno -w -Ishared/ouvido lab/prova.c -lm -lpthread -o lab/p32
for k in "1 1" "4 1" "4 2"; do echo "== nativo, núcleos e lote: $k"; ./lab/p32 $A lab/longa.f32 - $k; done
./lab/p32 $A lab/longa.f32 lab/longa.f32.bin 4 2 >/dev/null; echo "== a página, com o motor à parte"; node --expose-gc tests/band_far.mjs $PWD/lab/longa.f32 3
ffmpeg -v error -y -ss 10 -t 58 -i $S -f f32le -ac 2 -ar 44100 lab/rock.f32
node tests/motor_test.mjs $PWD/lab/rock.f32
