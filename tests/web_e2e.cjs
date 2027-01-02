#!/usr/bin/env node
// Versão web no Chromium: node tests/web_e2e.cjs [pasta das fotos]
// CASO=letra roda só esse caso. Com --android, só as salas entre a web e o aplicativo (rode antes tests/android_test.sh)
const { chromium } = require('playwright');
const { split, mute } = require('./web_partes.cjs');
const mine = new (require('node:async_hooks').AsyncLocalStorage)();        // janelas abertas por cada caso
const assert = require('node:assert');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), WEB = path.join(ROOT, 'web'), ANDROID = process.argv.includes('--android'), OUT = process.argv.slice(2).find(a => a[0] !== '-') || path.join(ROOT, 'build/shots/web');
const GEN = +/export const GEN = (\d+)/.exec(fs.readFileSync(path.join(WEB, 'js/transcribe.js'), 'utf8'))[1];      // o gerador de agora: música nova ou refeita tem de sair com ele
const SONGS = path.join(ROOT, 'tests/songs');             // cinco músicas da casa, só dos testes: as partidas abaixo contam com as notas delas
process.env.GUITARRERO_SONGS = '../tests/songs/';
fs.mkdirSync(OUT, { recursive: true });

// Servidor estático com os mesmos cabeçalhos do vercel.json, para a política de segurança ser testada
const conf = JSON.parse(fs.readFileSync(path.join(WEB, 'vercel.json')));
conf.headers[0].headers.forEach(h => { h.value = h.value.replace('wss://*.onrender.com', 'wss://*.onrender.com ws://127.0.0.1:* http://127.0.0.1:*'); });
const headers = Object.fromEntries(conf.headers[0].headers.map(h => [h.key, h.value]));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.webp': 'image/webp', '.wasm': 'application/wasm', '.mjs': 'text/javascript' };
const server = http.createServer((q, r) => {
  const u = path.normalize(decodeURIComponent(q.url.split('?')[0])), test = !/[?&]site/.test(q.headers.referer ?? '') && /^\/(data\/(charts|catalog)|songs\/)/.test(u);
  let f = path.join(WEB, u);
  if (test) f = path.join(SONGS, u.replace('/data/', '/'));
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(test ? SONGS : WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const b = fs.readFileSync(f);
  r.writeHead(200, { ...headers, 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream', 'Content-Length': b.length });
  r.end(b);
});

function data() {                                           // notas válidas e cópia igual à fonte
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/catalog.json')));
  for (const f of ['catalog.json', 'server.json', 'phrases.json', 'nomes.json', 'apresenta.json', 'vida.json', 'pedais.json', 'oficina.json', 'quintal.json', 'treino.json', 'causo.json', 'causo-bonecos.json', 'causo-arquivos.json', ...cat.songs.map(s => s.chart)])
    assert.deepStrictEqual(fs.readFileSync(path.join(ROOT, 'shared', f)), fs.readFileSync(path.join(WEB, 'data', f)), `${f}: web/data diferente de shared`);
  for (const s of cat.songs) {
    const ch = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared', s.chart)));
    ch.notes.forEach((d, i) => {
      assert.strictEqual(d.length, s.notes[i]);
      for (const n of d) cat.lanes.forEach((w, k) => assert(n[3 + k] > 0 && n[3 + k] < 1 << w, `${s.id}: nota fora das ${w} pistas`));
    });
    cat.lanes.forEach((w, k) => { for (let l = 0; l < w; l++) assert(ch.notes[3].some(n => n[3 + k] >> l & 1), `${s.id}: pista ${l + 1} de ${w} nunca usada`); });
  }
  const sum = require('node:crypto').createHash('sha256');
  for (const f of ['src/scene.c', 'src/pets.c', 'src/legends.c', 'src/scene_int.h', 'src/scene.h', 'shared/cena/gpu.c', 'shared/cena/web.c', 'shared/cena/numeros.c', 'shared/cena/roda.c', 'shared/cena/feira.c', 'shared/cena/feira_gen.h', 'shared/cena/encruzilhada.c', 'shared/cena/encruzilhada_gen.h']) sum.update(fs.readFileSync(path.join(ROOT, f)));
  assert.strictEqual(fs.readFileSync(path.join(WEB, 'assets/cena.sum'), 'utf8').trim(), sum.digest('hex'), 'cenário da web velho: rode tools/build_cena.sh');
  const ink = require('node:crypto').createHash('sha256');
  for (const f of ['tinta.c', 'estilos.c', 'letras_gen.h']) ink.update(fs.readFileSync(path.join(ROOT, 'shared/oficina', f)));
  assert.strictEqual(fs.readFileSync(path.join(WEB, 'assets/oficina/tinta.sum'), 'utf8').trim(), ink.digest('hex'), 'motor da Oficina velho: rode tools/build_oficina.sh');
  const ls = d => fs.readdirSync(path.join(ROOT, d)).sort().map(f => `${d}/${f}`), pak = require('node:crypto').createHash('sha256');
  for (const f of [...ls('src').filter(f => f.endsWith('.c')), ...ls('src').filter(f => f.endsWith('.h')), 'CMakeLists.txt', 'shared/phrases.json', 'tools/common.py', 'tools/build_phrases.py', 'tools/build_sfx.py', ...ls('assets/sfx'), ...ls('web/assets/gritos'), 'web/assets/taca.mp3', 'web/assets/azul.mp3', 'web/assets/TEX.PAK']) pak.update(fs.readFileSync(path.join(ROOT, f)));
  assert.strictEqual(fs.readFileSync(path.join(WEB, 'assets/ps1.sum'), 'utf8').trim(), pak.digest('hex'), 'molde do disco de PS1 velho: rode tools/build_molde.sh');
  const tema = fs.readFileSync(path.join(WEB, 'assets/tema.mp3')), theme = fs.readFileSync(path.join(ROOT, 'android/src/br/guitarrero/DeviceTheme.java'), 'utf8'), snd = fs.readFileSync(path.join(WEB, 'js/sound.js'), 'utf8');
  assert(theme.includes(`SIZE = ${tema.length};`) && theme.includes(`"${require('node:crypto').createHash('sha256').update(tema).digest('hex')}"`), 'trilha do menu: SIZE ou SUM de DeviceTheme.java não é o de web/assets/tema.mp3');
  assert.deepStrictEqual(/VOLUME = \{(.*?)\}.*?LAP = (.*?), SPARE = (.*?);/s.exec(theme).slice(1).map(x => x.replace(/f\b|\.0\b/g, '')), /THEME = \[(.*?)\], LAP = (.*?), SPARE = (.*?);/.exec(snd).slice(1), 'volumes ou volta da trilha diferentes na web e no Android');
  const hud = JSON.parse(fs.readFileSync(path.join(WEB, 'assets/hud.json'))), z = hud.marks.Z, trunk = hud.at.Z_BODY[0] + hud.pos.Z_BODY[2] / 2;
  assert(hud.pos.DALE && !hud.pos.USE, 'a plaquinha da garrafa cheia diz DALE');
  assert(Math.abs((z.leg0[0] + z.leg1[0]) / 2 - trunk) < 1.5 && z.leg1[0] - z.leg0[0] > hud.pos.Z_LEG[2], `pernas de Seu Zé fora do tronco: ${z.leg0[0]} e ${z.leg1[0]}, tronco em ${trunk}`);
  return `${cat.songs.length} músicas com notas válidas em 2, 4, 5 e 6 trilhas; a de 3 sai da de 5`;
}

const PHRASES = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/phrases.json')));
const subject = (p, id) => p.click(`#assunto-${id}`);         // um assunto de Opções
const flip = async (p, name) => { await subject(p, await p.evaluate(n => document.querySelector(`#opcoes [role=switch][aria-label="${n}"]`).closest('[data-assunto]').dataset.assunto, name)); await p.getByRole('switch', { name, exact: true }).click(); };
const option = async (p, where, name) => { await p.locator(`${where} .abrir-opcoes`).click(); await flip(p, name); await p.click('#fechar-opcoes'); };
const said = (kinds, s) => {                                // a frase saiu de um molde de um destes grupos
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), any = k => PHRASES[k].map(esc).join('|');
  return kinds.some(k => PHRASES[k].some(t => new RegExp(`^${t.split(/([\^*@])/).map(x => x === '^' ? `(?:(?:${any('open')}|${any('hail')}), )?` : x === '*' ? `(?:${any('punch')})` : x === '@' ? `(?:, (?:${any('voc')}))?` : esc(x)).join('')}$`).test(s)));
};
let browser, base, srv;
const HELLO = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/apresenta.json')));
const SEEN = { diff: 1, lanes: 5, intro: true, folk: true, tips: [...Object.keys(HELLO.tips), 'cv.causo'] };         // o que fica guardado de quem já viu a apresentação e as dicas
/** Os sons do menu (#189), em toda tela por onde qualquer caso passe: botão tocado tem som, e na partida não. Quem confere qual deles é, e que é um só, é o caso "sons do menu". */
const rang = new Set(), rung = () => {
  const rings = { seen: { push: k => sons4test('ouvido', k) }, bad: { push: k => sons4test('mudo', k) } };      // direto para fora da página: recarregar não apaga o que já se ouviu
  let last = -1e9, n = 0, turn = 0;
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (window.guitarrero?.navOf?.(this.buffer)) { n++; last = performance.now(); } return start.apply(this, a); };
  const where = () => [...document.querySelectorAll('dialog[open]')].at(-1)?.id || guitarrero.screen, quiet = () => ['jogo', 'aula', 'cena', 'assistindo'].includes(guitarrero.screen) || document.querySelector('#afinar')?.open || guitarrero.screen === 'editor' && guitarrero.sounding();     // com a música soando, o editor também se cala
  addEventListener('click', e => {
    const b = e.target.closest?.('button, a[href], [role=button], summary, input[type=checkbox], input[type=radio]'), g = window.guitarrero;
    if (!e.isTrusted || !b || !g?.navOf?.ready() || performance.now() - last < 90) return;
    const from = where(), hush = quiet(), had = n, me = ++turn, mute = !+(JSON.parse(localStorage.guitarrero || '{}').clicks ?? 2);
    setTimeout(() => {
      if (me !== turn || mute || !+(JSON.parse(localStorage.guitarrero || '{}').clicks ?? 2)) return;
      if (hush && quiet()) { if (n > had && from === 'jogo' && guitarrero.screen === 'jogo') rings.bad.push(`som na partida: ${b.id || b.textContent.trim()}`); return; }
      if (hush || quiet()) return;
      if (n > had) rings.seen.push(from); else rings.bad.push(`sem som em ${from}: ${b.id || b.textContent.trim().slice(0, 30)}`);
    }, 80);
  }, true);
};
/** Muda opções guardadas e recarrega. Vai por último, na saída da página: até lá o jogo ainda pode gravar as dele por cima. */
async function reopen(p, change) {
  await p.evaluate(c => addEventListener('pagehide', () => { localStorage.guitarrero = JSON.stringify({ ...JSON.parse(localStorage.guitarrero), ...c }); }), change);
  await p.reload(); await p.waitForSelector('.abrir-opcoes');
}
async function open(query = '', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts }), p = await ctx.newPage();
  mine.getStore()?.push(ctx);
  // Fechar a última janela volta um passo no histórico 60 ms depois (voltar.js); recarregar bem nessa hora aborta um dos dois
  const again = p.reload.bind(p);
  p.reload = async o => { await p.waitForFunction(() => !history.state?.fundo || document.querySelector('dialog[open]') || window.guitarrero?.screen !== 'menu'); return again(o); };
  p.errors = []; p.urls = []; p.mute = new Set();
  await p.exposeFunction('sons4test', (kind, k) => { kind === 'ouvido' ? rang.add(k) : p.mute.add(k); });
  p.on('console', m => m.type() === 'error' && !m.location().url.startsWith('https://lrclib.net') && p.errors.push(m.text()));
  if (process.env.CASO) p.on('console', m => m.type() !== 'log' && !/GL Driver/.test(m.text()) && console.log('    navegador:', m.text().slice(0, 300)));
  p.on('pageerror', e => p.errors.push(process.env.CASO ? e.stack : e.message));
  p.on('request', r => p.urls.push(new URL(r.url()).pathname));
  await p.route('https://lrclib.net/**', r => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, json: {} }));     // nenhum teste usa a internet
  // Travadas da tela ou do relógio da música, para explicar uma nota perdida: [momento, tela parou, relógio pulou]
  await p.addInitScript(() => { window.gaps = []; let l = 0, m = 0; const f = t => { const now = window.guitarrero?.play ? guitarrero.now() : 0; if (l && now && m && (t - l > 90 || now - m > 90)) gaps.push([now, t - l, now - m].map(Math.round)); l = t; m = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  if (!opts.fresh) await p.addInitScript(o => { localStorage.guitarrero ??= JSON.stringify(o); }, opts.kept ?? SEEN);      // fresh: aparelho que nunca abriu o jogo
  await p.addInitScript(rung);
  if (opts.before) await opts.before(p);
  await p.goto(`${base}${query || '?'}&servidor=http://127.0.0.1:${srv.port}`);
  await p.waitForFunction(s => window.guitarrero?.screen === s, opts.fresh ? 'intro' : 'menu', { timeout: 20000 });
  return p;
}
const songs = async p => { if (await p.evaluate(() => guitarrero.screen) === 'menu') await p.click('#abrir-musicas'); };
/** Um dos três passos da escolha (#192), pelos botões da tela, de onde quer que se esteja. */
const step = async (p, to) => {
  await songs(p);
  const at = () => p.getAttribute('#menu', 'data-passo'), order = ['capas', 'perfil', 'instrumento', 'dificuldade'];
  for (let i = order.indexOf(await at()); i > order.indexOf(to); i--) await p.click('#voltar-menu');
  if (await at() === 'capas' && to !== 'capas') await p.click('#lista [aria-current=true]');
  if (await at() === 'perfil' && order.indexOf(to) > 1) await p.click('#avancar');
  if (await at() === 'instrumento' && to === 'dificuldade') await p.click('#op-part [aria-pressed=true]:not(#com-mao)');
  assert.strictEqual(await at(), to);
};
const lanesNow = p => p.textContent('#op-lanes [aria-pressed=true]'), partNow = async p => { await step(p, 'instrumento'); return p.textContent('#op-part [aria-pressed=true]:not(#com-mao) b'); };
/** Em Minhas Músicas (#192): de volta à lista, de onde quer que se esteja; a janela Mais; e a de arrumar uma música, pelo caminho da pessoa: a lista, o perfil, Arrumar. */
const shelf = async p => {
  for (const d of ['mais-minhas', 'arrumar']) if (await p.evaluate(d => document.getElementById(d).open, d)) await p.click(`#fechar-${d.split('-')[0]}`);
  if (!await p.evaluate(() => document.querySelector('#estudio').open)) await p.click('#voltar-menu');
  await p.waitForFunction(() => document.querySelector('#estudio').open);
};
const more = async (p, sel) => { await shelf(p); await p.click('#estudio-mais'); if (sel) await p.click(sel); };
const fixer = async (p, who = 'Coco') => {
  const box = p.locator('#arrumar'), named = () => p.evaluate(() => document.querySelector('#arrumar').open && document.querySelector('#arrumar input').value);
  if (await named() === who) return box;
  if (!['menu', 'musicas'].includes(await p.evaluate(() => guitarrero.screen))) { await p.waitForFunction(() => guitarrero.screen === 'pausa'); await p.evaluate(() => document.querySelector('#abrir-arrumar').click()); } else {
    if (!await p.locator('#perfil .nome-de', { hasText: who }).isVisible()) { await shelf(p); await p.locator('#estudio-lista button', { hasText: who }).first().click(); }
    if (!await named()) await p.click('#abrir-arrumar');      // sem notas não há perfil: a lista já abre a janela
  }
  assert.strictEqual(await named(), who);
  return box;
};
const erase = async (p, who) => { await (await fixer(p, who)).getByRole('button', { name: /^Apagar/ }).click(); await p.click('#pergunta [type=submit]'); await p.waitForFunction(() => !document.querySelector('#arrumar').open); };
const leaveSongs = async p => { await step(p, 'capas'); await p.click('#voltar-menu'); };
const pick = async (p, id, label) => {                       // um toque no valor basta
  if (id === '#op-aba') { await step(p, 'capas'); const b = p.locator('#op-aba').getByRole('button', { name: label, exact: true }); if (await b.count()) return b.click(); await p.click('#op-aba [data-v=abas]'); return p.locator('#abas-lista').getByRole('button', { name: label, exact: true }).click(); }
  if (id === '#op-diff') { await step(p, 'dificuldade'); await p.locator('#op-diff button', { hasText: label }).click(); return assert.strictEqual(await p.textContent('#op-diff [aria-pressed=true] b'), label); }
  if (['capas'].includes(await p.getAttribute('#menu', 'data-passo'))) await step(p, 'perfil');
  await p.click('#abrir-ajustes');
  await p.locator(id).getByRole('button', { name: label.replace(' cordas', ''), exact: true }).click();
  assert.strictEqual(await p.textContent(`${id} [aria-pressed=true]`), label.replace(' cordas', ''));
  await p.click('#ajustes-pronto');
};
const song = async (p, title) => { await step(p, 'capas'); await p.locator('#lista').getByRole('button', { name: title }).click(); assert.strictEqual(await p.getAttribute('#menu', 'data-passo'), 'perfil', 'um toque escolhe a música'); };
/** Da página da pessoa, em Personalizar: 'pedaleira' ou 'botoes'. */
async function custom(p, k) { await p.click('#abrir-vida'); await p.click('[data-aba=personalizar]'); await p.click(`#abrir-${k}`); await p.waitForSelector(`#${k}[open]`); }
async function begin(p, title, diff, lanes, speed = '1.0x') {
  await song(p, title);
  await pick(p, '#op-lanes', `${lanes} cordas`); await pick(p, '#op-speed', speed); await pick(p, '#op-diff', diff);
  await p.click('#tocar');
  await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
}
const part = (id, x) => { const raw = fs.readFileSync(path.join(SONGS, `songs/${id}.mp3`)); return raw.subarray(0, Math.floor(raw.length * x)); };      // só o começo: converte mais depressa
const at = (p, ms) => p.waitForFunction(t => guitarrero.now() > t && guitarrero.play?.now > t - 300, ms, { timeout: 70000 });      // as duas: antes da largada, o relógio do som ainda não é o da música
const sung = async (p, ms) => (await p.waitForFunction(t => guitarrero.now() > t && [guitarrero.lyric], ms, { timeout: 70000 })).jsonValue().then(l => l[0]);      // o verso, lido no mesmo instante em que a hora chega
/** Cada texto dentro da largura e inteiro, e nada por cima de nada: o que a foto mostraria. */
const tidy = (p, root) => p.evaluate(root => {
  const top = document.querySelector(root), bad = [], box = e => e.getBoundingClientRect(), who = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : e.className ? `.${e.className}` : ''} "${e.textContent.trim().slice(0, 24)}"`, r = box(top);
  const seen = [...top.querySelectorAll('*')].filter(e => e.checkVisibility() && box(e).width && box(e).height);
  for (const e of seen) {
    const b = box(e);
    if (b.left < r.left - 2 || b.right > r.right + 2) bad.push(`sai da largura: ${who(e)}`);
    if (!e.children.length && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push(`texto cortado: ${who(e)}`);
  }
  for (const e of [top, ...seen]) {
    const kids = [...e.children].filter(k => seen.includes(k) && k.tagName !== 'I' && !['absolute', 'fixed'].includes(getComputedStyle(k).position) && getComputedStyle(k).display !== 'inline');
    kids.forEach((a, i) => kids.slice(i + 1).forEach(c => { const x = box(a), y = box(c), w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 3 && h > 3 && a.tagName !== 'CANVAS' && c.tagName !== 'CANVAS') bad.push(`em cima: ${who(a)} e ${who(c)}`); }));
  }
  return bad.slice(0, 8);
}, root);
/** As folhas com o Voltar preso no alto (.topo): medidas do começo, porque roladas elas passam por baixo dele. */
const neatly = async (p, root) => { await p.evaluate(r => { document.querySelector(r).scrollTop = 0; }, root); return tidy(p, root); };
/** Os dedos do treino dos gestos: com window.fingers, fazem na esteira o que os polegares desenhados mostram. */
const drills = p => p.evaluate(async () => {
  const { strokes, pose } = await import('/js/drill.js'), { laneX } = await import('/js/view.js'), art = await import('/js/art.js'), { toward } = await import('/js/thumbs.js'), { startOf, wayOf } = await import('/js/moons.js');
  const cv = document.querySelector('#jogo'), on = [null, null]; let id = 100;
  window.poke = (t, i, x, y) => { const r = cv.getBoundingClientRect(), k = Math.min(r.width / (art.W + 2 * art.side()), r.height / art.H); cv.dispatchEvent(new PointerEvent(t, { pointerId: i, clientX: r.left + r.width / 2 + (x - art.W / 2) * k, clientY: r.top + r.height / 2 + (y - art.H / 2) * k, bubbles: true, cancelable: true })); };
  const f = () => {
    requestAnimationFrame(f);
    const d = guitarrero.treino.drill, all = d && strokes(d.play.notes), base = art.tall() ? art.H - 158 : 300;
    for (const s of [0, 1]) {
      const q = !window.fingers || !d || d.rest || d.stage === 0 || d.over ? null : d.gate ? d.hands()[s] : pose(all, s, d.now), l = on[s];
      if (l && (!q?.down || l.lane !== q.l)) { poke('pointerup', l.id, l.x, l.y); on[s] = null; }
      if (!q?.down) continue;
      const r = q.moon ? 34 : 0, a = (startOf(q.arc) - 1) * Math.PI / 2 + wayOf(q.arc) * q.turn, [dx, dy] = q.dir ? toward(q.dir, s) : [0, 0];
      const x = laneX(q.l, 4) * (1 - q.k) + laneX(q.to, 4) * q.k + dx * q.drag * 40 + Math.cos(a) * r, y = base + dy * q.drag * 40 + Math.sin(a) * r;
      if (!on[s]) { on[s] = { id: id++, lane: q.l }; poke('pointerdown', on[s].id, laneX(q.l, 4), base); }
      poke('pointermove', on[s].id, x, y); Object.assign(on[s], { x, y });
    }
  };
  f();
});
const press = (p, lane) => p.evaluate(async l => { const { laneX } = await import('/js/view.js'), { H, tall } = await import('/js/art.js'), y = tall() ? H - 158 : 300; poke('pointerdown', 99, laneX(l, 4), y); await new Promise(r => setTimeout(r, 80)); poke('pointerup', 99, laneX(l, 4), y); }, lane);
const shot = (p, n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
// Segura a conversão no começo, para o teste agir durante ela; free() deixa seguir. Sem isso, numa máquina rápida ela acaba antes
const hold = p => p.evaluate(() => { const W = Worker, wait = []; let held = true; window.Worker = class extends W { postMessage(...a) { if (held) wait.push(() => super.postMessage(...a)); else super.postMessage(...a); } }; window.free = () => { held = false; window.Worker = W; for (const go of wait) go(); }; });
const free = p => p.evaluate(() => window.free());
async function together(a, b, mode, song, before) {
  const name = (p, n) => p.click(`#abrir-${mode}`).then(() => p.fill('#apelido', n));
  await name(a, 'Zeca'); await a.click('#criar');
  await a.waitForFunction(() => guitarrero.screen === 'sala');
  await name(b, 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
  await b.waitForFunction(() => guitarrero.screen === 'sala');
  await a.selectOption('#sala-musica', { label: song });
  await a.waitForFunction(m => document.querySelector('#sala-modo [aria-pressed=true]').textContent === m, mode === 'dupla' ? 'Dupla' : 'Duelo');      // o que se escolheu no menu
  await a.locator('#sala-trilhas').getByRole('button', { name: '6' }).click();
  await b.waitForFunction(() => document.querySelector('#sala-trilhas [aria-pressed=true]').textContent === '6');
  await a.click('#sala-pronto');
  await before?.();
  await b.click('#sala-pronto');
  await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 })));
}
/** A sala de mentira, na página: o que o jogo toca volta pelo microfone 200 ms depois, com uma voz (voice, o volume dela; tone, o tom) por cima; back é a volta. live(): microfones abertos. */
function echoed() {
  const all = [], got = [], plug = AudioNode.prototype.connect;
  window.asked = 0; window.live = () => got.filter(t => t.readyState === 'live').length;
  window.AudioContext = class extends AudioContext {
    constructor(o) {
      super(o);
      const d = this.createDelay(1), m = this.createMediaStreamDestination(), v = this.createOscillator(), g = this.createGain();
      d.delayTime.value = 0.2; v.frequency.value = 220; g.gain.value = 0; plug.call(d, m); plug.call(v, g); plug.call(g, m); v.start();
      this.room = { d, m, g, v }; all.push(this);
    }
  };
  AudioNode.prototype.connect = function (to, ...a) { if (to === this.context.destination && this.context.room) plug.call(this, this.context.room.d); return plug.call(this, to, ...a); };
  navigator.mediaDevices.getUserMedia = async () => { asked++; const r = all.at(-1).room; window.voice = r.g; window.tone = r.v; window.back = r.d; const s = r.m.stream.clone(); got.push(...s.getTracks()); return s; };
}
/** Um tom de 300 Hz no lugar do microfone, e como ouvi-lo: live() microfones abertos, heard(trilha) o tom, behind(som, trilha) o atraso em ms. */
const tone = p => p.addInitScript(() => {
  let osc; const open = [];
  window.asked = 0; window.live = () => open.filter(t => t.readyState === 'live').length;
  navigator.mediaDevices.getUserMedia = async () => {
    asked++;
    osc ??= (() => { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 300; g.gain.value = 0.15; o.connect(g); o.start(); window.voz = { c, g, o }; return { c, g }; })();
    const d = osc.c.createMediaStreamDestination(); osc.g.connect(d); open.push(d.stream.getAudioTracks()[0]);
    return d.stream;
  };
  window.heard = async (track, first) => {                 // first: o rádio abafa o grave, e a terceira harmônica pode passar dele
    const c = new AudioContext(), a = c.createAnalyser(), f = new Float32Array(16384), sum = new Float64Array(8192); a.fftSize = 16384; a.smoothingTimeConstant = 0;
    c.createMediaStreamSource(new MediaStream([track])).connect(a);
    for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, i ? 90 : 450)); a.getFloatFrequencyData(f); for (let k = 0; k < 8192; k++) sum[k] += 10 ** (f[k] / 10) || 0; }
    let best = 0, at = 0; for (let k = 20; k < 400; k++) if (sum[k] > best) { best = sum[k]; at = k; }
    if (first) at = sum.findIndex((v, k) => k >= 20 && v > best * 0.1 && v >= sum[k + 1] && v >= sum[k - 1]);
    const hz = Math.round(at * c.sampleRate / 16384); c.close(); return hz;
  };
  window.behind = async (one, two) => {                       // o tom liga e desliga; compara quando cada caminho sobe
    const c = new AudioContext(), m = c.createChannelMerger(2), rec = c.createScriptProcessor(1024, 2, 1), x = [[], []];
    c.createMediaStreamSource(one).connect(m, 0, 0); c.createMediaStreamSource(new MediaStream([two])).connect(m, 0, 1);
    rec.onaudioprocess = e => { for (const k of [0, 1]) x[k].push(...e.inputBuffer.getChannelData(k)); }; m.connect(rec).connect(c.destination);
    const t0 = voz.c.currentTime + 0.3;
    for (let i = 0; i < 4; i++) { voz.g.gain.setValueAtTime(0, t0 + i * 0.9); voz.g.gain.setValueAtTime(0.15, t0 + i * 0.9 + 0.7); }
    await new Promise(r => setTimeout(r, 4000));
    const step = c.sampleRate / 1000, env = x.map(v => { const r = []; for (let i = 0; i + step <= v.length; i += step) { let s = 0; for (let k = i | 0; k < i + step; k++) s = Math.max(s, Math.abs(v[k])); r.push(s); } return r; });
    const ups = env.map(e => { const top = [...e].sort((a, b) => b - a)[e.length >> 3] * 0.3, r = []; let low = 0; e.forEach((v, i) => { if (v < top) low++; else { if (low > 250) r.push(i); low = 0; } }); return r; });
    c.close();
    const d = ups[1].map(t => t - Math.max(...ups[0].filter(u => u <= t + 5))).filter(Number.isFinite).sort((a, b) => a - b);
    return d[d.length >> 1] ?? NaN;
  };
});
// Dedos de verdade: a música com notas soltas, compridas, vizinhas juntas e três de arrastar
const lean = q => q.addInitScript(() => { const parse = Response.prototype.json; Response.prototype.json = async function () {
  const j = await parse.call(this);
  if (/charts\//.test(this.url) && j.notes) { let last = 0; j.notes[3] = j.notes[3].filter(n => n[0] - last >= 420 && (last = n[0])).map((n, i) => [n[0], i % 7 === 3 ? 300 : 0, i < 6 ? 1 : 0, 3, [1, 12, 2, 8, 3, 14, 4][i % 7], [1, 24, 2, 16, 3, 28, 4][i % 7], [1, 48, 2, 32, 24, 56, 4][i % 7]]); }
  return j;
}; });
const fingers = p => p.evaluate(async () => {           // um dedo por pino ou botão, na hora de cada nota; só os de arrastar andam
  const [view, art, { sideOf, toward, source, HAMMER, PULL }, { wayOf }] = await Promise.all(['view', 'art', 'thumbs', 'moons'].map(f => import(`./js/${f}.js`))), cv = document.querySelector('#jogo'), did = new Set();
  const u = () => Math.min(innerWidth / art.W, innerHeight / art.H), at = (l, n) => { const [x, y] = view.spot(l, n); return [innerWidth / 2 + (x - art.W / 2) * u(), innerHeight / 2 + (y - art.H / 2) * u()]; };
  const ev = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  let id = 10;
  const f = () => { requestAnimationFrame(f); const p = guitarrero.play; if (guitarrero.screen !== 'jogo' || window.halt) return; for (const n of p.notes) if (!did.has(n) && guitarrero.now() >= n.ms - 25) { did.add(n); if (guitarrero.now() > n.ms + 80 || n.from && n.tie !== HAMMER) continue;      // na chegada do slide e no pull-off, o dedo já está lá
    for (let l = 0; l < p.lanes; l++) if (n.mask >> l & 1) { const k = id++, [x, y] = at(l, p.lanes), s = sideOf(l, p.lanes), d = n.pull?.[s]; ev('pointerdown', k, x, y);
      if (d) setTimeout(() => ev('pointermove', k, x + toward(d, s)[0] * 40, y + toward(d, s)[1] * 40), 50);
      if (n.moon) for (let j = 1; j <= (n.moon === 2 ? 14 : 8); j++) setTimeout(() => ev('pointermove', k, x + wayOf(n.turn[s]) * Math.sin(j / 2) * 40, y - Math.cos(j / 2) * 40), j * 40);       // a lua: a volta em torno do pino
      if (n.to && !n.to.tie) for (let j = 1; j <= 10; j++) setTimeout(() => { const [z, v] = at(31 - Math.clz32(n.to.mask), p.lanes); ev('pointermove', k, x + (z - x) * j / 10, y + (v - y) * j / 10); }, (n.to.ms - n.ms) * (0.2 + j * 0.06));
      setTimeout(() => ev('pointerup', k, x, y), n.to?.tie === PULL && l === source(n.to) ? n.to.ms - guitarrero.now() : n.to ? n.to.ms - n.ms + n.to.sus + 60 : n.moon ? 700 : d ? 250 : n.sus + 60); } } };
  f();
});
const names = p => p.evaluate(async () => (await import('./js/perfil.js')).setNames(await (await fetch('data/nomes.json')).json()));      // os rostos
const stat = p => p.evaluate(() => { const g = guitarrero.play; return { hits: g.hits, misses: g.misses, total: g.notes.length, score: g.score, rock: g.rock, combo: g.combo, travadas: gaps.slice(-4) }; });

const cases = {
  async 'três trilhas'() {                                  // quem chega começa em 4, no Médio; quem já escolheu fica com a escolha; a música inteira sai certa
    const a = await open('', { kept: { intro: true, tips: Object.keys(HELLO.tips) } }), b = await open('');
    assert.deepStrictEqual(await a.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return [o.lanes, o.diff]; }), [4, 1]); assert.strictEqual(await b.evaluate(() => JSON.parse(localStorage.guitarrero).lanes), 5);
    await step(a, 'perfil'); assert.match(await a.textContent('#perfil-como'), /4 cordas/);
    await a.click('#abrir-ajustes'); assert.deepStrictEqual(await a.locator('#op-lanes button').allTextContents(), ['2', '3', '4', '5', '6']); assert.strictEqual(await lanesNow(a), '4');
    for (const n of [5, 6, 2, 3]) { await a.click(`#op-lanes [data-v="${n}"]`); assert.strictEqual(await lanesNow(a), `${n}`); assert.match(await a.textContent('#perfil-como'), new RegExp(`${n} cordas`)); }
    await a.keyboard.press('Escape'); assert.deepStrictEqual(await a.evaluate(() => [document.querySelector('#ajustes').open, document.querySelector('#menu').dataset.passo]), [false, 'perfil'], 'Esc fecha só a janela');
    const p = await open('?auto'); await begin(p, 'Coco do Lobisomem', 'Expert', 3); await at(p, 16000); await shot(p, '3-trilhas');
    const s = await stat(p); assert(s.misses === 0 && s.hits > 20, JSON.stringify(s));
    return [p, `${s.hits} notas em 3 trilhas`];
  },
  async 'lista de salas'() {                                // pública entra com um toque, privada pede as letras; a ligação direta espera o sim dos dois
    const a = await open(''), b = await open('', { viewport: { width: 780, height: 360 } }), nick = (p, n) => p.click('#abrir-dupla').then(() => p.fill('#apelido', n));
    await nick(b, 'Bia'); await b.click('#ver-salas'); await b.waitForFunction(() => /Ninguém esperando/.test(document.querySelector('#salas-aviso').textContent)); await shot(b, 'salas-vazia');
    await nick(a, 'Ana'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    assert.strictEqual(await a.textContent('#sala-entrada [aria-pressed=true]'), 'Só com o código');
    const row = b.locator('#salas-lista button'), code = await a.textContent('#sala-codigo');
    await b.waitForFunction(() => /Ana.*Privada/s.test(document.querySelector('#salas-lista').textContent)); assert(!(await b.innerHTML('#salas-lista')).includes(code), 'o código não sai');
    await shot(b, 'salas-privada'); await row.click(); await b.waitForFunction(() => document.activeElement.id === 'codigo' && /peça as quatro letras/.test(document.querySelector('#online-aviso').textContent));
    await a.click('#sala-entrada button:has-text("Qualquer")'); await b.click('#ver-salas'); await b.waitForFunction(() => /Pública/.test(document.querySelector('#salas-lista').textContent));
    await shot(a, 'sala-publica'); await shot(b, 'salas'); await row.click(); await b.waitForFunction(() => guitarrero.screen === 'sala');
    await a.waitForFunction(() => /Toque em Voz para ligar/.test(document.querySelector('#sala-voz').textContent)); assert(!await a.isVisible('#abrir-bloco') && !await a.isVisible('#sala-entrada'));
    await a.waitForTimeout(1500); assert.deepStrictEqual(await Promise.all([a, b].map(p => p.evaluate(() => !!guitarrero.voice.talk.pc))), [false, false], 'sem ligação direta entre desconhecidos'); await shot(b, 'sala-encontro');
    await a.click('#abrir-voz'); await a.click('#fechar-voz'); await a.waitForFunction(() => /Falta a outra pessoa/.test(document.querySelector('#sala-voz').textContent));
    await b.waitForFunction(() => /quer ligar a voz/.test(document.querySelector('#sala-voz').textContent)); await b.click('#abrir-voz'); await b.click('#fechar-voz');
    await a.waitForFunction(() => guitarrero.voice.talk.pc); await a.waitForFunction(() => document.querySelector('#abrir-bloco').offsetParent);
    await b.click('#sala-sair'); await a.click('#sala-sair');
    await b.evaluate(() => document.querySelector('#abrir-duelo').click()); await b.click('#ver-salas'); await b.click('#salas-criar'); await b.waitForFunction(() => guitarrero.screen === 'sala');
    assert.strictEqual(await b.textContent('#sala-entrada [aria-pressed=true]'), 'Qualquer pessoa'); await b.waitForFunction(() => document.querySelector('#sala-modo [aria-pressed=true]').textContent === 'Duelo');
    return [b, 'pública num toque, privada só com as letras, e voz só com o sim dos dois'];
  },
  async 'meu progresso'() {
    const song = 'coco-do-lobisomem', own = { score: 10, stars: 1, pct: 5 }, prized = (id, frag) => JSON.stringify({ prize: { v: 1, frag, got: [id], day: 0, met: [], wear: [] } }), prize = p => p.evaluate(() => { const { got, frag } = guitarrero.vida.prize; return [...got].sort().concat(frag); });
    const a = await open('', { kept: { ...SEEN, speed: 2, offset: 120, tab: 'Minha aba', causo: 3, campanha: { songs: ['meu-abc1'], won: { 'meu-abc1': 3 } }, best: { [`${song}/1/5/2`]: { score: 9000, stars: 3, pct: 81 }, [`${song}/0/5`]: { score: 700, stars: 4, pct: 70 }, 'meu-abc1/1/5/2': own } }, before: p => p.addInitScript(o => { localStorage.vida ??= o; }, prized('estreia', 3)) });
    const sent = []; a.on('request', r => { if (r.url().includes('/conta/')) sent.push({ url: r.url(), key: r.headers().authorization, body: r.postData() }); });
    assert.strictEqual((await kept(a)).conta, null, 'só liga quem quer');
    await vault(a); await shot(a, 'conta-fora'); await a.click('#nuvem-ligar'); await told(a, /Pronto/); await shot(a, 'conta-dentro');
    const one = await kept(a), key = one.conta.key;
    assert.match(key, /^[\w-]{43}$/); assert(one.opt.name.length >= 2, 'ganhou nome'); assert(!JSON.stringify(one.opt).includes(key));
    assert(sent.every(r => r.key === `Bearer ${key}` && !r.url.includes(key) && !r.body.includes(key)));
    assert(!/offset|Minha aba|vlevel|calm/.test(sent[0].body), sent[0].body);
    // Outro aparelho entra com o código digitado de qualquer jeito: recorde maior de cada lado, ajuste da conta, atraso dele
    await a.click('#nuvem-outro');
    const code = await reading(a); await shot(a, 'conta-codigo');
    const b = await open('', { viewport: { width: 780, height: 360 }, kept: { ...SEEN, name: 'Outra', speed: 0, offset: -30, best: { [`${song}/1/5/2`]: { score: 8000, stars: 5, pct: 78 }, [`${song}/3/5/2`]: { score: 50, stars: 1, pct: 20 } } }, before: p => p.addInitScript(o => { localStorage.vida ??= o; }, prized('cem', 7)) });
    await vault(b); await b.fill('#nuvem-codigo', 'AAAA-AAAA'); await b.click('#nuvem-entrar button'); await told(b, /não vale/); await shot(b, 'conta-celular-fora');
    await b.fill('#nuvem-codigo', ` ${code.toLowerCase().replace('-', ' ')}`); await b.click('#nuvem-entrar button'); await told(b, /Pronto/); await shot(b, 'conta-celular');
    const two = (await kept(b)).opt;
    assert.deepStrictEqual([two.name, two.speed, two.offset, two.best[`${song}/1/5/2`], two.best[`${song}/3/5/2`].score, two.best[`${song}/0/5`].stars], [one.opt.name, 2, -30, { score: 9000, stars: 5, pct: 81 }, 50, 4]);
    assert(!('meu-abc1/1/5/2' in two.best), 'recorde de música que este aparelho não tem espera na conta');
    assert.deepStrictEqual(two.campanha, { songs: [], won: { 'meu-abc1': 3 } }, 'o que foi vencido na campanha vai na conta; a lista é de cada aparelho'); assert.strictEqual(two.causo, 3, 'e a história vai junto dela, sem uma apagar a outra');
    assert.deepStrictEqual(await prize(b), ['cem', 'estreia', 7], 'conquista da conta chega, e os fragmentos são de cada aparelho');
    await quiet(b);
    // Os dois mudam sem se ver: ajuste diferente em cada um, e nada se perde
    await b.click('#fechar-nuvem'); await b.click('#fechar-opcoes'); await option(b, '#itens', 'Cor do acorde'); await b.evaluate(() => dispatchEvent(new Event('visibilitychange')));
    await a.evaluate(k => navigator.clipboard.writeText = async t => { window.copied = t; }); await a.click('#nuvem-chave'); await a.waitForFunction(() => document.querySelector('#nuvem-valor').textContent.length === 34); await a.click('#nuvem-copiar'); await shot(a, 'conta-recuperacao');
    const rescue = await a.evaluate(() => window.copied);
    await a.click('#fechar-nuvem'); await a.waitForFunction(() => document.querySelector('#nuvem-valor').textContent === '', null, { timeout: 2000 });      // a chave some da página
    await a.click('#fechar-opcoes');
    await option(a, '#itens', 'Letra');
    await b.reload(); await b.waitForFunction(() => window.guitarrero?.screen === 'menu'); await b.waitForTimeout(2500); await quiet(b);
    await a.reload(); await a.waitForFunction(() => window.guitarrero?.screen === 'menu' && !JSON.parse(localStorage.guitarrero).tint, null, { timeout: 20000 }); await quiet(a);
    assert.deepStrictEqual(await prize(a), ['cem', 'estreia', 3]);
    assert.strictEqual((await kept(a)).opt.lyrics, false); assert.strictEqual((await kept(a)).opt.best[`${song}/3/5/2`].score, 50);
    // Mudou e fechou antes de o jogo olhar: ao abrir, vale o que a pessoa fez, e não o que estava na conta
    await a.evaluate(() => { addEventListener('pagehide', () => { const o = JSON.parse(localStorage.guitarrero); o.strings = false; localStorage.guitarrero = JSON.stringify(o); }); }); await a.reload(); await a.waitForFunction(() => window.guitarrero?.screen === 'menu'); await a.waitForTimeout(2500);
    assert.strictEqual((await kept(a)).opt.strings, false);
    // Sem servidor o jogo segue e avisa; o recorde da partida vai quando ele volta
    await a.route('**/conta/**', r => r.abort());
    await option(a, '#itens', 'Acordes'); await a.evaluate(() => dispatchEvent(new Event('visibilitychange')));
    await vault(a); await a.click('#nuvem-outro'); await told(a, /Sem conexão/); await a.click('#fechar-nuvem'); await a.click('#fechar-opcoes');
    a.errors = a.errors.filter(e => !/ERR_FAILED/.test(e)); await a.unroute('**/conta/**');
    // Desligar os outros: b sai, fica com tudo, e a chave velha não vale
    await vault(a); await a.click('#nuvem-outros'); await a.click('#nuvem-outros'); await told(a, /Só este/);
    await b.reload(); await b.waitForFunction(() => window.guitarrero?.screen === 'menu' && !localStorage.guitarreroConta, null, { timeout: 20000 });
    assert.strictEqual((await kept(b)).opt.best[`${song}/1/5/2`].score, 9000);
    b.errors = b.errors.filter(e => !/40[34]/.test(e));
    await vault(b); assert.match(await b.textContent('#nuvem-aviso'), /desligado da conta/);
    await b.fill('#nuvem-codigo', rescue); await b.click('#nuvem-entrar button'); await told(b, /não vale/);
    // Apagar pergunta antes e não leva nada daqui; desistir não apaga
    await a.click('#nuvem-apagar'); await shot(a, 'conta-certeza'); await a.click('#pergunta .botoes button:not(.principal)'); assert((await kept(a)).conta && !await a.isVisible('#pergunta'));
    await a.click('#nuvem-apagar'); await a.click('#pergunta .principal'); await told(a, /Conta apagada/);
    assert.deepStrictEqual([(await kept(a)).conta, (await kept(a)).opt.best[`${song}/1/5/2`].score], [null, 9000]);
    assert(!(await a.evaluate(() => JSON.stringify(localStorage) + document.documentElement.outerHTML)).includes(key));
    a.errors.push(...b.errors.filter(e => !/40[34]/.test(e)));
    return [a, 'cria, liga outro aparelho, junta, aguenta ficar sem rede, desliga e apaga'];
  },
  async publicada() {                                       // o site como vai ao ar: uma música só, com as notas e o som dela
    const p = await open('?auto&site');
    await songs(p);
    assert.deepStrictEqual(await p.locator('#lista button:not(#convite) > span').allTextContents(), ['Na Gruta do Rei da Montanha']);
    await begin(p, 'Na Gruta do Rei da Montanha', 'Expert', 5);
    await at(p, 9000);
    const s = await stat(p);
    assert(s.hits > 12 && s.misses === 0 && s.total === 260, JSON.stringify(s));
    assert(p.urls.includes('/songs/na-gruta-do-rei-da-montanha.mp3'));
    await shot(p, 'publicada');
    return [p, `só a música de fábrica, ${s.hits} notas certas`];
  },
  async 'fileira das capas'() {                              // outro redesenho não puxa a fileira do dedo, não tira o foco do grupo, e no convite não há o que tocar
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
    await p.click('#abrir-musicas'); await p.waitForFunction(() => document.querySelector('#lista [aria-current=true]')); await p.waitForTimeout(400);
    const left = () => p.evaluate(() => document.querySelector('#lista').scrollLeft), picked = () => p.evaluate(() => document.querySelector('#lista [aria-current=true]').dataset.id), start = await left(), was = await picked();
    const bump = whole => p.evaluate(whole => { for (let i = 0; i < 3; i++) whole ? guitarrero.steps.list() : guitarrero.steps.draw(); }, whole);
    const finger = await p.context().newCDPSession(p), touch = (type, x) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 150 }] });
    await touch('touchStart', 600);
    for (let x = 590; x >= 300; x -= 10) { await touch('touchMove', x); await p.waitForTimeout(16); if (x % 50 === 0) await bump(x % 100 === 0); }
    const moved = await left() - start; assert(moved > 240, `300 pontos de dedo andaram ${moved}`);
    await touch('touchEnd'); await p.waitForTimeout(700); assert.notStrictEqual(await picked(), was, 'a capa do meio é a escolhida');
    // Até o convite: Tocar apaga, e redesenhar não traz a fileira de volta; a capa ao lado o acende
    const end = async () => { await p.evaluate(() => { const l = document.querySelector('#lista'); l.dispatchEvent(new Event('touchstart')); l.scrollTo({ left: 1e5, behavior: 'instant' }); }); await p.waitForFunction(() => document.querySelector('#tocar').disabled); };
    await end(); const far = await left(); await bump(false); await bump(true); await p.waitForTimeout(500); assert(Math.abs(await left() - far) < 3, 'o convite saiu do meio'); assert(await p.isDisabled('#tocar'));
    await p.focus('#convite'); await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => !document.querySelector('#tocar').disabled); assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.id), await picked());
    await p.waitForTimeout(700); assert(await p.isEnabled('#tocar'), 'voltou ao convite sozinha');
    await end(); await p.click('#lista li:nth-last-child(2) button'); assert(await p.isEnabled('#tocar'), 'no perfil se toca'); await p.click('#trocar');
    // O foco no grupo do alto
    await p.focus('#op-aba [data-v=minhas]'); await bump(false); assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.v), 'minhas', 'o grupo do alto perdeu o foco');
    return [p, `300 pontos de dedo com redesenhos: ${Math.round(moved)}; no convite, Tocar apagado; o grupo guarda o foco`];
  },
  async menu() {                                           // teclado e mouse no menu; e o cenário sem placa de vídeo
    const p = await open('?nitido&auto'), on = () => p.evaluate(() => document.activeElement.textContent.trim());
    assert(await p.evaluate(() => guitarrero.yardGL()), 'cenário sem WebGL');
    const key = async (...l) => { for (const k of l) await p.keyboard.press(k); };
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('[id]:not([id=""])')].map(e => e.id).filter((x, i, l) => l.indexOf(x) !== i)), [], 'id repetido na página');
    assert.strictEqual(await on(), 'Jogo Rápido');
    await key('ArrowUp'); assert.strictEqual(await on(), 'Opções');
    await key('ArrowDown', 'ArrowDown', 'ArrowDown'); assert.strictEqual(await on(), 'Duelo de Viola');
    assert.match(await p.textContent('#dica'), /feitiço/);
    await p.hover('#abrir-ranking'); assert.strictEqual(await on(), 'Ranking');
    // O voltar do navegador anda uma tela: fecha a janela, depois a lista; no Início não sobra entrada para sair do jogo
    const deep = () => p.evaluate(() => [history.length, !!history.state?.fundo]), settle = v => p.waitForFunction(v => !!history.state?.fundo === v, v);
    const [n0] = await deep(); await settle(false);
    await p.click('#abrir-musicas'); await settle(true); await p.click('#lista button'); await p.click('#abrir-recordes'); await p.goBack(); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await settle(true);
    assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'musicas', 'voltar fechou a janela e a tela de uma vez');
    for (const to of ['perfil', 'instrumento', 'dificuldade']) await step(p, to);
    for (const to of ['instrumento', 'perfil', 'capas']) { await p.goBack(); await p.waitForFunction(to => document.querySelector('#menu').dataset.passo === to, to); await settle(true); }      // um passo por vez, sem perder a escolha
    await p.goBack(); await p.waitForFunction(() => guitarrero.screen === 'menu'); await settle(false);
    await p.click('#abrir-ranking'); await settle(true); await key('Escape'); await settle(false); assert((await deep())[0] <= n0 + 1, 'o histórico cresceu');
    await p.click('#abrir-musicas');
    await shot(p, 'musicas');
    await key('ArrowRight'); assert.match(await on(), /^Coco do Lobisomem/);
    await key('ArrowUp'); assert.strictEqual(await on(), 'Todas'); await key('ArrowDown'); assert.match(await on(), /^Coco do Lobisomem/, 'do grupo de volta à capa do meio');
    await key('ArrowDown'); assert.strictEqual(await on(), 'C', 'das capas para a letra de agora'); await key('ArrowDown'); assert.strictEqual(await on(), 'Tocar'); await key('ArrowUp', 'ArrowUp'); assert.match(await on(), /^Coco do Lobisomem/); await key('Enter'); assert.strictEqual(await on(), 'Tocar', 'o perfil abre com Tocar na mão');
    await key('ArrowUp'); assert.strictEqual(await on(), 'Avançar'); await key('Enter'); assert.match(await on(), /^Guitarra/);
    await key('Enter'); assert.match(await on(), /^Médio/); await key('ArrowRight', 'Enter'); assert.strictEqual(await on(), 'Tocar'); await shot(p, 'dificuldade');
    assert.strictEqual(await p.textContent('#op-diff [aria-pressed=true] b'), 'Difícil');
    await key('Escape', 'Escape', 'Escape', 'Escape'); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'menu');
    await p.focus('#abrir-musicas'); await key('Enter', 'Enter', 'Enter'); await p.waitForFunction(() => guitarrero.screen === 'jogo');
    await at(p, 9000); await shot(p, 'jogo-em-alta');
    const s = await stat(p); assert(s.hits > 5, JSON.stringify(s));
    await p.keyboard.press('Escape');
    const q = await open();                                 // aqui não há placa de vídeo: o navegador só dá a de mentira a quem insiste
    assert(!await q.evaluate(() => guitarrero.yardGL())); assert(q.urls.includes('/assets/TEX.PAK') && !p.urls.includes('/assets/TEX.PAK'));
    assert(await q.evaluate(() => { const c = document.querySelector('#jogo'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4) lit += d[i] > 40; return lit > d.length / 40; }), 'cenário apagado sem WebGL');
    await shot(q, 'sem-webgl'); assert.deepStrictEqual(q.errors, []);
    return [p, 'setas, Enter, Esc e mouse; sem WebGL o cenário sai como no console'];
  },
  async quintal() {                                         // a turma no menu: mouse, teclado e dedo acham a pessoa certa; a cena e as reações estão em folk_test.mjs
    const p = await open(), tag = q => q.evaluate(() => (document.querySelector('#quem').hidden ? '' : document.querySelector('#quem').textContent));
    const where = (q, w, fy = 0.5) => q.evaluate(([w, fy]) => { const [x, y, a, b] = guitarrero.crowd.box(w), k = guitarrero.screen === 'menu' ? Math.max(innerWidth / 640, innerHeight / 360) : innerHeight / 360; return [(x + (fy > 0.5 ? 26 : a / 2) - 320) * k + innerWidth / 2, (y + b * fy - 180) * k + innerHeight / 2]; }, [w, fy]);
    const said = (q, name) => q.waitForFunction(n => { const e = document.querySelector('#quem'); return n ? !e.hidden && e.textContent === n : e.hidden; }, name, { timeout: 15000 });
    await p.waitForFunction(() => guitarrero.crowd.box(0));
    await p.mouse.move(...await where(p, 1, 0.1)); await said(p, 'Baixista');        // o que não está atrás do papel nem dos atalhos
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'abrir-musicas', 'o mouse no quintal tirou o foco do menu');
    await p.hover('#abrir-ranking'); await said(p, '');
    await p.keyboard.press('ArrowRight'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'seguir'); await p.focus('#abrir-quintal'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => guitarrero.screen === 'quintal');
    const met = new Set();
    for (let i = 0; i < 24; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(40); met.add(await tag(p)); }
    for (const n of ['Cantor', 'Baixista', 'Zabumbeira', 'Sanfoneiro', 'Triângulo', 'Cantora', 'Vó', 'Menino']) assert(met.has(n), `as setas não passaram por ${n}: ${[...met]}`);
    await p.mouse.move(...await where(p, 3)); await said(p, 'Sanfoneiro'); await shot(p, 'quintal');
    const tall = (await p.evaluate(() => guitarrero.crowd.box(3)))[3];
    await p.mouse.down(); await p.mouse.up();
    await p.waitForFunction(h => guitarrero.crowd.box(3)?.[3] > h * 1.15, tall, { timeout: 15000 });
    await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'menu');
    const q = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    await q.tap('#abrir-quintal'); await q.waitForFunction(() => guitarrero.screen === 'quintal' && guitarrero.crowd.box(1));
    await q.touchscreen.tap(...await where(q, 1)); await said(q, 'Baixista'); await shot(q, 'quintal-celular');
    const far = (await q.evaluate(() => guitarrero.crowd.box(7)))[3];
    await q.touchscreen.tap(...await where(q, 1)); await q.waitForTimeout(900);
    assert((await q.evaluate(() => guitarrero.crowd.box(7)))[3] < far * 1.2, 'a câmera andou com menos movimento');
    await said(q, ''); await q.tap('#fechar-quintal'); await q.waitForFunction(() => guitarrero.screen === 'menu');
    assert.deepStrictEqual(q.errors, []);
    return [p, `mouse, setas e dedo; as setas passaram por ${met.size}`];
  },
  async 'perfis gráficos'() {                               // escolhidos em Opções; medidos num celular lento de mentira: tela de celular, processador quatro vezes mais lento e sem placa de vídeo
    (await import('./pace_test.mjs')).check();
    const phone = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, kept: { ...SEEN, graficos: -1, ritmo: [2, 0] } };
    const p = await open('?nitido&auto', phone), names = ['Alto', 'Médio', 'Leve', 'Mínimo'], size = () => p.evaluate(() => ['#quintal', '#jogo'].map(q => document.querySelector(q).width)), seen = [];
    const label = () => p.getAttribute('#graficos', 'aria-label'), turn = async () => { await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho'); await p.click('#graficos'); const now = await label(); await p.waitForTimeout(100); await p.click('#fechar-opcoes'); return now; };
    assert.strictEqual(await label(), 'Gráficos: Automático, agora Leve');
    const dev = await p.context().newCDPSession(p);
    for (const [d, name] of names.entries()) {
      assert.strictEqual(await turn(), `Gráficos: ${name}`);
      assert.strictEqual(await p.evaluate(() => guitarrero.detail), d);
      await begin(p, 'Frevo do Saci', 'Difícil', 4);
      await at(p, 5000);
      await dev.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const ms = await p.evaluate(() => new Promise(ok => { const l = []; let was = 0, end = performance.now() + 5000; const f = t => { guitarrero.play.rock = 700; if (was) l.push(t - was); was = t; if (performance.now() < end) requestAnimationFrame(f); else ok(l.reduce((a, b) => a + b) / l.length); }; requestAnimationFrame(f); }));
      await dev.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await at(p, 14000); await shot(p, `perfil-${d}`);
      const { misses, hits } = await stat(p);
      assert(hits > 5, `${name}: ${hits} certas, ${misses} erradas`);
      seen.push([...await size(), ms, misses]);           // o robô só erra quando a tela demora mais que a janela de acerto
      await p.keyboard.press('Escape'); await p.locator('[data-in="pausa"] .sair').click(); await p.keyboard.press('Escape');
      await p.waitForFunction(() => guitarrero.screen === 'menu');
    }
    assert.strictEqual(await turn(), 'Gráficos: Automático, agora Alto');       // escolher de novo o Automático recomeça do Alto
    assert.deepStrictEqual(await p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return [o.graficos, o.ritmo]; }), [-1, [0, 0]]);
    for (let d = 1; d < 4; d++) assert(seen[d][0] < seen[d - 1][0] && seen[d][1] <= seen[d - 1][1], `telas: ${JSON.stringify(seen)}`);
    const told = seen.map(([yard, notes, ms, lost], d) => `${names[d]} ${Math.round(ms)} ms por quadro e ${lost} notas perdidas (${yard} e ${notes} de largura)`).join(', ');
    assert(seen[3][2] < seen[0][2] * 0.8 && seen[3][3] <= seen[0][3], `o Mínimo não ficou mais rápido: ${told}`);
    return [p, told];
  },
  async inteira() {                                         // carregamento sob demanda e música até o fim; sem a prévia, que baixa a música em que se para
    const p = await open('?auto', { kept: { ...SEEN, sample: false } });
    await shot(p, 'menu');
    assert(!p.urls.some(u => /songs\/|charts\//.test(u)), 'baixou música antes da escolha');
    await begin(p, 'Frevo do Saci', 'Expert', 6, '1.5x');
    const got = p.urls.filter(u => /songs\/|charts\//.test(u));
    assert.deepStrictEqual(got.sort(), ['/data/charts/frevo-do-saci.json', '/songs/frevo-do-saci.mp3']);
    await at(p, 21000); await shot(p, '6-trilhas');
    const fps = await p.evaluate(() => new Promise(ok => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t > 2000 ? ok(n / 2) : requestAnimationFrame(f); }; f(); }));
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 70000 });
    const s = await stat(p);
    await shot(p, 'resultado');
    assert(said(['legend'], await p.textContent('#fim-titulo')), 'frase de lenda');
    assert(said(['star', 'combo'], await p.evaluate(() => guitarrero.saying)), 'frase de fogo ou combo');
    assert.strictEqual(s.hits, s.total); assert.strictEqual(s.misses, 0);
    assert.deepStrictEqual(await p.locator('#fim .cores b').allTextContents(), Array(6).fill('100%'));
    assert.match(await p.textContent('#fim .caminho'), /Nenhum trecho deu trabalho/); assert(await p.textContent('#fim-quem strong'));
    assert(p.urls.includes('/assets/cem.mp3'), 'som dos 100%');
    assert.strictEqual(await p.evaluate(() => localStorage.vida), undefined, 'o robô não conta nas estatísticas');
    return [p, `${s.hits}/${s.total} notas em 6 trilhas a 1.5x, ${fps.toFixed(0)} fps`];
  },
  async teclado() {                                         // teclas de verdade, com três notas puladas; pausa no meio
    const p = await open();
    await begin(p, 'Coco do Lobisomem', 'Médio', 4);
    const robot = () => p.evaluate(() => {
      const keys = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }));
      const g = guitarrero, done = window.done ??= new Set();
      clearInterval(window.robot);
      window.robot = setInterval(() => {
        if (g.screen !== 'jogo') return;
        g.play.notes.forEach((n, i) => {
          if (done.has(i) || n.ms > g.now()) return;
          done.add(i);
          if (i >= 6 && i < 9) return;
          keys.forEach((k, l) => { if (n.mask >> l & 1) { key('keydown', k); setTimeout(() => key('keyup', k), Math.max(50, n.sus - 60)); } });
        });
      }, 5);
    });
    await robot();
    await at(p, 13000);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => guitarrero.screen === 'pausa');
    await shot(p, 'pausa');
    assert(said(['pause'], await p.textContent('#pausa-frase')), 'frase da pausa');
    const before = await stat(p);
    await p.locator('.cartaz .op-speed').getByRole('button', { name: '1.25x' }).click();
    await p.waitForTimeout(700);
    await p.click('#voltar');
    await p.waitForTimeout(400);
    const back = await p.evaluate(() => guitarrero.now());
    assert(back > 12500 && back < 14600, `voltou da pausa em ${back} ms`);
    await at(p, 26000);
    const s = await stat(p);
    assert.strictEqual(before.misses, 3); assert.strictEqual(s.misses, 3, 'errou notas além das puladas');
    assert(s.hits > before.hits + 5);
    return [p, `${s.hits} acertos, ${s.misses} puladas de propósito, pausa e troca de velocidade sem perder o tempo`];
  },
  async parado() {                                          // ninguém toca: a fogueira apaga
    const p = await open();
    await begin(p, 'Rock da Mula sem Cabeça', 'Expert', 5);
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 40000 });
    await shot(p, 'fim-de-jogo');
    assert(said(['over'], await p.textContent('#fim-titulo')), 'frase de fim de jogo');
    assert(said(['danger'], await p.evaluate(() => guitarrero.saying)), 'frase do vermelho');
    const kept = await p.evaluate(() => JSON.parse(localStorage.vida));
    assert(kept.life.n === 1 && !kept.life.done && !kept.life.hits && kept.life.notes > 5 && kept.last[0][2] === 'Rock da Mula sem Cabeça', JSON.stringify(kept));
    assert.match(await p.textContent('#fim .caminho'), /Trecho mais difícil: 0:0\d a/);
    await p.getByRole('button', { name: 'Escolher outra' }).click();
    assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'musicas');
    return [p, 'sem tocar, fim de jogo e volta à lista'];
  },
  async libras() {                                          // a escolinha ensina as letras uma a uma, e a música só pede as que a pessoa sabe
    const p = await open('', { kept: { ...SEEN, diff: 0, handMode: 'libras' }, before: lens });
    await step(p, 'instrumento');
    await p.click('#com-mao'); await p.click('#mao >> text=Ligar a câmera');
    await p.waitForFunction(() => guitarrero.maos.live, null, { timeout: 60000 });
    const learn = async (l, times) => {
      for (let i = 0; i < times; i++) {
        await p.evaluate(l => hand.letter(l), l);
        await p.waitForFunction(([l, i]) => guitarrero.maos.school.good > i || guitarrero.maos.school.known.includes(l), [l, i], { timeout: 9000 }).catch(async () => { throw new Error(`a letra ${l} não valeu: ${await p.textContent('.mao-recado')}`); });
        if (l === 0 && i === 1) await shot(p, 'libras-escola');
        await p.evaluate(() => hand.letter(-1));
        await p.waitForFunction(() => !guitarrero.maos.hands.held, null, { timeout: 5000 });
      }
      await p.waitForFunction(l => guitarrero.maos.school.known.includes(l), l, { timeout: 3000 });
      await p.waitForFunction(l => guitarrero.maos.school.known.length === 6 || guitarrero.maos.school.at !== l, l, { timeout: 5000 });
    };
    for (const l of [0, 1, 2, 3, 4, 5]) await learn(l, 3);
    for (const [w, h, n] of [[844, 390, 'deitado'], [640, 360, 'pequeno'], [390, 844, 'em-pe'], [360, 640, 'pequeno-em-pe']]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await shot(p, `libras-${n}`);
      assert(await p.evaluate(() => { const d = document.querySelector('#mao'), r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && d.scrollWidth <= d.clientWidth + 1 && ['canvas', '.ensino', '.mao-recado'].every(q => d.querySelector(q).getBoundingClientRect().bottom <= r.bottom) && (([a, b]) => b.left >= a.right || b.top >= a.bottom)(['canvas', '.ensino'].map(q => d.querySelector(q).getBoundingClientRect())); }), `escolinha não cabe em ${w}x${h}`);
    }
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.locator('#mao').getByRole('button', { name: 'Pinça' }).click();
    assert.strictEqual(await p.locator('.mao-pinos span').count(), 5, 'a pinça voltou com outro número de cordas');
    await p.locator('#mao').getByRole('button', { name: 'Libras' }).click();
    await p.locator('#mao').getByRole('button', { name: 'Pronto' }).click();
    assert.strictEqual(await p.textContent('#com-mao small'), 'Libras'); assert.strictEqual(await p.getAttribute('#com-mao', 'aria-pressed'), 'true');
    await begin(p, 'Baião do Quintal', 'Difícil', 5);
    await p.evaluate(() => hand.spell());
    await at(p, 12000); await shot(p, 'libras-partida');
    await at(p, 30000);
    const s = await p.evaluate(() => ({ hits: guitarrero.play.hits, misses: guitarrero.play.misses, lanes: guitarrero.play.lanes, two: guitarrero.play.notes.filter(n => n.st && n.mask & n.mask - 1).length })), told = `seis letras aprendidas; na partida, ${s.hits} sinais certos e ${s.misses} perdidos, ${s.two} com as duas mãos`;
    assert(s.lanes === 6 && s.two && s.hits >= 6 && s.hits > s.misses * 3, told);
    return [p, told];
  },
  async mao() {                                             // câmera de mentira, leitor de verdade: os cinco dedos, o tempo e a partida
    const p = await open('', { kept: { ...SEEN, diff: 0 }, before: lens }), read = () => p.evaluate(() => { const c = guitarrero.maos.camera; return { ms: c.cost, fps: Math.round(c.rate), lag: Math.round([...c.ages].sort((a, b) => a - b)[c.ages.length >> 1]) }; });
    await step(p, 'instrumento'); await shot(p, 'mao-musicas');
    await p.evaluate(() => { hand.deny = true; });
    await p.click('#com-mao'); await p.click('#mao >> text=Ligar a câmera');
    await p.waitForFunction(() => /não foi liberada/.test(document.querySelector('.mao-recado').textContent)); await shot(p, 'mao-negada');
    await p.evaluate(() => { hand.deny = false; });
    await p.click('#mao >> text=Ligar a câmera');
    await p.waitForFunction(() => guitarrero.maos.live, null, { timeout: 60000 });
    for (const l of [0, 1, 2, 3, 4]) {                      // cada dedo acende a pista dele, e só ela
      await p.evaluate(l => hand.hold(l), l);
      await p.waitForFunction(l => [...document.querySelectorAll('.mao-pinos span')].every((e, i) => e.classList.contains('aceso') === (i === l)), l, { timeout: 8000 }).catch(() => { throw new Error(`o dedo da pista ${l + 1} não acendeu só ela`); });
      if (l === 1) await shot(p, 'mao-ajuste');
    }
    assert.strictEqual(await p.locator('.mao-pinos .feito').count(), 5, 'todo dedo que valeu fica marcado');
    await p.evaluate(() => { hand.want = () => [[0, 0, 1e9], [3, 0, 1e9]]; });      // as duas de uma vez: um dedo de cada mão
    await p.waitForFunction(() => { const m = guitarrero.maos; return m.hands.held === (1 << 2 | 1 << 3) && m.hands.side.every(s => s.points) && m.camera.eyes.every(e => e.rate > 0); }, null, { timeout: 8000 }).catch(() => { throw new Error('as duas mãos juntas não valeram'); });
    for (const [w, h, n] of [[844, 390, 'deitado'], [390, 844, 'em-pe']]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await shot(p, `mao-${n}`);
      assert(await p.evaluate(() => { const d = document.querySelector('#mao'), r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && d.scrollWidth <= d.clientWidth + 1 && [...d.querySelectorAll('button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 38); }), `ajuste não cabe em ${w}x${h}`);
    }
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.evaluate(() => hand.beat());
    await p.click('text=Acertar o tempo');
    await p.waitForFunction(() => /Tempo acertado|Não deu/.test(document.querySelector('.mao-recado').textContent), null, { timeout: 12000 });
    const fix = await p.evaluate(() => [document.querySelector('.mao-recado').textContent, guitarrero.maos.fix]), eye = await read();
    assert(/acertado/.test(fix[0]) && Math.abs(fix[1]) < 80, `acertar o tempo: ${fix}`);
    await p.evaluate(() => { guitarrero.maos.fix = 0; hand.want = () => null; });      // o que sobra é desta câmera de mentira; a partida mede sem ele
    await p.locator('#mao').getByRole('button', { name: 'Pronto' }).click();
    assert.strictEqual(await p.textContent('#com-mao small'), 'Pinça'); assert.strictEqual(await p.getAttribute('#com-mao', 'aria-pressed'), 'true');
    // Os perfis da câmera (#242): a velocidade medida ali, o fps que vale na hora, e fechar volta às Opções
    await leaveSongs(p); await p.click('#itens .abrir-opcoes'); await subject(p, 'controle'); await p.click('.abrir-olhar');
    const eyes = p.locator('#olhar'), pick = (g, n) => eyes.getByRole('group', { name: g }).getByRole('button', { name: n, exact: true }).click();
    await shot(p, 'olhar-desligada'); await eyes.getByRole('button', { name: 'Ligar a câmera' }).click();
    await p.waitForFunction(() => /Leitura: \d+ por segundo/.test(document.querySelector('#olhar [role=status]').textContent), null, { timeout: 60000 }); await shot(p, 'olhar');
    await pick('Fps da câmera', '10'); await p.waitForFunction(() => { const c = guitarrero.maos.camera; return c.rate > 7 && c.rate < 11.5; }, null, { timeout: 9000 }).catch(async () => { throw new Error(`a 10 por segundo, leu ${await p.evaluate(() => guitarrero.maos.camera.rate)}`); });
    for (const [w, h, n] of [[844, 390, 'deitado'], [390, 844, 'em-pe']]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await shot(p, `olhar-${n}`);
      assert(await p.evaluate(() => { const d = document.querySelector('#olhar'), r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && d.scrollWidth <= d.clientWidth + 1 && d.scrollHeight <= d.clientHeight + 1 && [...d.querySelectorAll('button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 38); }), `perfis não cabem em ${w}x${h}`);
    }
    await p.setViewportSize({ width: 1280, height: 720 });
    await pick('Fps da câmera', 'Auto'); await pick('Tamanho na tela', 'Grande');
    await eyes.getByRole('button', { name: 'Fechar' }).click();
    assert.deepStrictEqual(await p.evaluate(() => [document.querySelector('#opcoes').open, JSON.parse(localStorage.guitarrero).olhar, hand.live()]), [true, '0 0 0', 0], 'fechar volta às Opções e solta a câmera');
    await p.click('#fechar-opcoes');
    await begin(p, 'Baião do Quintal', 'Fácil', 5);
    await p.evaluate(() => { hand.play(); window.off = []; const a = guitarrero.air, put = a.put.bind(a); a.put = (t, h) => { off.push([t - performance.now() + guitarrero.now(), h]); put(t, h); }; });
    await at(p, 12000); await shot(p, 'mao-partida');
    await at(p, 26000);
    const s = await p.evaluate(() => ({ hits: guitarrero.play.hits, misses: guitarrero.play.misses, lag: guitarrero.air.lag, off, notes: guitarrero.play.notes.map(n => [n.ms, n.mask]), calls: hand.asked })), run = await read();
    const late = s.notes.filter(n => n[0] < 25000).flatMap(([ms, m]) => { const d = s.off.filter(o => o[1] & m).map(o => o[0] - ms).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; return Math.abs(d) < 200 ? [d] : []; }).sort((x, y) => x - y);
    const told = `leitor ${run.ms} ms, ${eye.fps} imagens por segundo no ajuste e ${run.fps} na partida; do gesto ao aviso ${eye.lag} e ${run.lag} ms, espera de ${s.lag} ms; toque de ${Math.round(late[0])} a ${Math.round(late.at(-1))} ms da nota, meio ${Math.round(late[late.length >> 1])}; ${s.hits} acertos e ${s.misses} erros`;
    assert(s.hits >= 8 && s.hits > s.misses * 3, told);
    await p.evaluate(() => { guitarrero.maos.camera.ages.fill(300); });      // a leitura fica lenta no meio: a espera acompanha
    await p.waitForFunction(() => guitarrero.air.want > 300, null, { timeout: 3000 });
    await p.evaluate(() => hand.drop());                    // a câmera some no meio: pausa e diz por quê
    await p.waitForFunction(() => guitarrero.screen === 'pausa' && /câmera/.test(document.querySelector('#pausa-frase').textContent));
    await p.click('#voltar');
    await p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.air, null, { timeout: 60000 });
    await p.click('#botao-pausa'); await p.locator('[data-in=pausa] .sair').click();
    await leaveSongs(p);
    assert.strictEqual(await p.evaluate(() => hand.live()), 0, 'a câmera ficou ligada no menu');
    assert(p.urls.every(u => u[0] !== '/' || u === '/' || /^\/(js|css|assets|data|songs|api)\//.test(u) && !/ouvido/.test(u)), `pedido que não é do site: ${p.urls.filter(u => !/^\/(js|css|assets|data|songs)\//.test(u))}`);
    return [p, told];
  },
  async controle() {                                        // Gamepad API: menu e partida
    const p = await open('', { before: q => q.addInitScript(() => {
      const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      window.pad = b;
      navigator.getGamepads = () => [{ buttons: b, axes: [0, 0] }];
    }) });
    const press = async k => { await p.evaluate(k => { pad[k].pressed = true; }, k); await p.waitForTimeout(120); await p.evaluate(k => { pad[k].pressed = false; }, k); await p.waitForTimeout(120); };
    await press(0);                                         // Jogo Rápido
    for (const k of [0, 12]) await press(k);                // o perfil, e de Tocar para cima, Avançar
    for (const k of [14, 14]) await press(k);               // Recordes, Ajustes
    await press(0); assert(await p.isVisible('#ajustes'), 'a janela de ajustes pelo controle');
    await p.focus('#op-lanes [data-v="2"]'); await press(0); assert.strictEqual(await lanesNow(p), '2');
    await press(1); assert.deepStrictEqual(await p.evaluate(() => [document.querySelector('#ajustes').open, document.querySelector('#menu').dataset.passo]), [false, 'perfil'], 'B fecha só a janela');
    await press(1); await press(1); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'menu');
    await press(0); await press(0); await press(0);         // as capas, o perfil e Tocar
    await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    await p.evaluate(() => {
      const g = guitarrero, done = new Set();
      setInterval(() => g.play?.notes.forEach((n, i) => {
        if (done.has(i) || n.ms > g.now()) return;
        done.add(i);
        [4, 5].forEach((k, l) => { if (n.mask >> l & 1) { pad[k].pressed = true; setTimeout(() => { pad[k].pressed = false; }, 60); } });
      }), 5);
    });
    await at(p, 16000); await shot(p, '2-trilhas');
    const s = await stat(p);
    assert(s.hits >= 8 && s.misses === 0, JSON.stringify(s));
    return [p, `${s.hits} notas com L1 e R1, sem erro`];
  },
  async bateria() {                                         // só a bateria abre a esteira de peças; o botão das cordas leva à comum e volta sem mudar nada; uma tecla por peça e recorde à parte
    const { chart } = await import('./kit_test.mjs'), id = 'coco-do-lobisomem', cat = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json'))), own = JSON.parse(fs.readFileSync(path.join(SONGS, `charts/${id}.json`)));
    cat.songs.find(s => s.id === id).parts.bateria = { notes: chart.notes.map(l => l.length) }; own.parts.bateria = { notes: chart.notes };
    const p = await open('?auto', { viewport: { width: 780, height: 360 }, before: async q => { await q.route('**/data/catalog.json', r => r.fulfill({ json: cat })); await q.route(`**/charts/${id}.json`, r => r.fulfill({ json: own })); } });
    await song(p, 'Coco do Lobisomem'); assert.match(await p.textContent('#perfil-como'), /5 cordas/); assert.strictEqual(await p.locator('#op-lanes [data-v=pecas]').count(), 0, 'peças só na bateria');
    await step(p, 'instrumento'); await p.click('#op-part [data-v=bateria]'); assert.match(await p.textContent('#perfil-como'), /peças/); await p.click('#abrir-ajustes'); assert.strictEqual(await lanesNow(p), 'Peças');
    for (const n of [6, 2, 3, 4, 5]) { await p.click(`#op-lanes [data-v="${n}"]`); assert.strictEqual(await lanesNow(p), `${n}`); }
    await p.click('#op-lanes [data-v=pecas]'); assert.strictEqual(await lanesNow(p), 'Peças'); await shot(p, 'bateria-lista'); await p.click('#ajustes-pronto');
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.guitarrero).lanes), 5, 'as cordas dos outros instrumentos ficam como estavam');
    await pick(p, '#op-diff', 'Difícil'); await p.click('#tocar'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    await p.evaluate(() => { window.fx = [0, 0]; const s = guitarrero.strike, go = s.step.bind(s); s.step = (...a) => { go(...a); fx[0] += s.held; fx[1] += s.bend; }; });      // os pedais abrem a cada acerto, e a virada inteira os segura (#205)
    await at(p, 4500); await shot(p, 'bateria-comeco'); await at(p, 19000); await shot(p, 'bateria');
    const s = await stat(p); assert(await p.evaluate(() => guitarrero.play.kit && guitarrero.play.lanes === 5 && !guitarrero.moons.list.length)); assert(s.misses === 0 && s.hits > 50, JSON.stringify(s));
    assert((await p.evaluate(() => fx)).every(n => n > 10), 'os pedais da bateria não abriram');
    await p.evaluate(() => { guitarrero.play.auto = false; });
    for (const [l, k] of ['KeyB', 'KeyD', 'KeyF', 'KeyJ', 'KeyK'].entries()) { await p.keyboard.down(k); await p.waitForFunction(l => guitarrero.play.held === 1 << l, l, { timeout: 3000 }); await p.keyboard.up(k); }
    assert(p.urls.some(u => /bateria\.webp$/.test(u)), 'desenho das peças');
    return [p, `${s.hits} notas nas peças, sem erro`];
  },
  async luas() {                                            // controle de manche: meia-lua com meio giro, a que passa não custa nada, e para cima no giro não é Star Power
    (await import('./moons_test.mjs')).check();
    (await import('./thumbs_test.mjs')).check();
    (await import('./acts_test.mjs')).check();
    const p = await open('', { before: q => q.addInitScript(() => {
      window.pad = { mapping: 'standard', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      const lying = { ...pad, axes: [0, 0, 0, 0], buttons: pad.buttons.map(() => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [window.on ? window.rest ? lying : pad : null];
    }) });
    await begin(p, 'Baião do Quintal', 'Fácil', 5);
    assert.strictEqual(await p.evaluate(() => { const m = guitarrero.moons; return m.list.length === 4 && m.list.every(x => m.of(x.n) === 0); }), true, 'sem controle, as notas são as de sempre');
    await p.evaluate(() => {
      window.on = true; pad.buttons[6].pressed = true; setTimeout(() => { pad.buttons[6].pressed = false; }, 40);
      const g = guitarrero, done = new Set(), real = g.play.star.bind(g.play);
      window.stars = 0; g.play.star = () => { stars++; return real(); };
      setInterval(() => {
        const now = g.now(), m = g.moons, w = m.next;
        for (const n of g.play.notes) if (!done.has(n) && n.ms <= now) { done.add(n); [6, 4, 5, 7, 0].forEach((k, l) => { if (n.mask >> l & 1) { pad.buttons[k].pressed = true; setTimeout(() => { pad.buttons[k].pressed = false; }, 60); } }); }
        const k = w && m.i !== 1 ? (now - w.n.ms - 60) / 400 : -1;      // a segunda passa sem giro
        pad.axes = k > 0 && k < 1.4 ? [Math.sin(Math.min(1, k) * Math.PI), -Math.cos(Math.min(1, k) * Math.PI), 0, 0] : [0, 0, 0, 0];
      }, 4);
    });
    await p.waitForFunction(() => { const m = guitarrero.moons; return m.next && m.next.n.ms - guitarrero.now() < 1200; }, null, { timeout: 40000 }); await shot(p, 'lua-vem');
    assert.match(await p.evaluate(() => guitarrero.saying), /Gire o manche/);
    await p.waitForFunction(() => guitarrero.moons.hand && guitarrero.moons.part > 0.3, null, { polling: 5 }); await shot(p, 'lua-giro');
    await p.waitForFunction(() => guitarrero.moons.count === 1); await shot(p, 'lua-valeu');
    await p.waitForFunction(() => guitarrero.moons.i === 3, null, { timeout: 60000 });
    const s = await stat(p), m = await p.evaluate(() => ({ count: guitarrero.moons.count, stars }));
    assert.deepStrictEqual(m, { count: 2, stars: 0 }); assert(s.misses === 0 && s.hits > 40, JSON.stringify(s));
    assert(p.urls.some(u => /luas\.webp$/.test(u)), 'desenho da lua');
    const moons = on => p.waitForFunction(on => guitarrero.moons.on === on, on, { timeout: 5000 });
    await p.evaluate(() => { window.on = false; }); await moons(false);        // o controle saiu
    await p.evaluate(() => { window.on = true; }); await moons(true);
    await p.evaluate(() => { window.rest = true; }); await p.keyboard.press('KeyS'); await moons(false);      // no teclado, com o controle largado
    return [p, `duas de três, ${s.hits} notas sem erro`];
  },
  async manobras() {                                        // controle de manche: puxada e empurrão enchem a garrafa, a que passa não custa nada, e para cima no meio dela não é Star Power
    (await import('./moves_test.mjs')).check();
    const p = await open('', { viewport: { width: 640, height: 360 }, before: q => q.addInitScript(() => {
      window.pad = { mapping: 'standard', index: 0, connected: true, axes: [0, 0, 0, 0], keys: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        // O jogo lê o controle uma vez por quadro: o aperto novo só vem depois de ele ler o botão solto, senão num computador lento um botão repetido parece seguro
        get buttons() { for (const b of this.keys) { if (b.due && !b.pressed) { b.pressed = true; b.due = false; } else if (b.due || b.off) { b.pressed = false; b.off = false; } } return this.keys; } };
      navigator.getGamepads = () => [window.on ? pad : null];
    }) });
    const there = () => p.evaluate(() => !document.querySelector('[data-opt=moves]').closest('.ajuste').hidden);
    await p.click('#itens .abrir-opcoes'); assert(!await there(), 'sem o manche, a opção não aparece'); await p.click('#fechar-opcoes');
    await p.evaluate(() => { window.on = true; pad.axes = [0.9, 0, 0, 0]; setTimeout(() => { pad.axes = [0, 0, 0, 0]; }, 200); }); await p.waitForTimeout(400);
    await p.click('#itens .abrir-opcoes'); await p.click('#assunto-controle'); assert(await there(), 'com o manche, aparece');
    assert.strictEqual(await p.getAttribute('[data-opt=moves]', 'aria-checked'), 'true'); await shot(p, 'manobra-opcao'); await p.click('#fechar-opcoes');
    await begin(p, 'Baião do Quintal', 'Difícil', 4);
    await p.evaluate(() => {
      const g = guitarrero, done = new Set(), up = [0, 0, 0, 0], real = g.play.star.bind(g.play), trick = g.play.trick.bind(g.play);
      window.stars = 0; window.filled = []; g.play.star = () => { stars++; return real(); };
      g.play.trick = n => { const was = g.play.sp; trick(n); filled.push(g.play.sp - was); };
      setInterval(() => {                                  // solta por um quadro inteiro: numa máquina cheia o jogo não veria 20 ms, e a nota repetida na mesma pista ficaria sem aperto
        const now = g.now(), m = g.moves, w = m.next, t = w ? now - w.n.ms : -1;
        for (const n of g.play.notes) if (!done.has(n) && n.ms <= now) { done.add(n); for (let l = 0; l < 4; l++) if (n.mask >> l & 1) { const b = pad.keys[[6, 4, 5, 7][l]]; up[l] = n.ms + n.sus + 60; b.due = true; b.off = false; } }
        up.forEach((end, l) => { if (end && now >= end + 20) { up[l] = 0; pad.keys[[6, 4, 5, 7][l]].off = true; } });
        const go = w && m.i < 2 && t > 120 && t < 600 ? w.dir : 0;      // a terceira passa sem ninguém mexer no manche
        pad.axes = go ? m.i ? [0, 0, go * 0.7, -0.7] : [go * 0.7, -0.7, 0, 0] : [0, 0, 0, 0];      // na diagonal, para cima também
      }, 4);
    });
    const next = (i, ms) => p.waitForFunction(([i, ms]) => { const m = guitarrero.moves; return m.i === i && m.next && m.next.n.ms - guitarrero.now() < ms; }, [i, ms], { timeout: 60000 }), past = i => p.waitForFunction(i => guitarrero.moves.i === i, i, { timeout: 60000, polling: 5 });
    await next(0, 350); await shot(p, 'manobra-puxada-vem'); assert.match(await p.evaluate(() => guitarrero.saying), /para o lado da nota/);
    await past(1); await shot(p, 'manobra-puxada-valeu');
    await next(1, 350); await shot(p, 'manobra-empurrao-vem');
    await past(2); await shot(p, 'manobra-empurrao-valeu');
    await past(3);
    const s = await stat(p), m = await p.evaluate(() => ({ kinds: guitarrero.moves.list.slice(0, 3).map(x => x.kind), count: guitarrero.moves.count, stars, filled }));
    assert.deepStrictEqual(m.kinds, [1, 3, 1]); assert.strictEqual(m.count, 2); assert.strictEqual(m.stars, 0, 'manche para cima soltou o Star Power');
    assert(m.filled.length === 2 && m.filled[0] === 256, `garrafa: ${m.filled}`); assert(s.misses === 0, JSON.stringify(s));
    return [p, `duas de três, ${s.hits} notas sem erro, e a garrafa um pouco mais cheia`];
  },
  async procurar() {                                       // achar pelo nome e pelo artista, e as letras para pular
    const p = await open('', { viewport: { width: 921, height: 411 }, hasTouch: true, isMobile: true }), passo = () => p.evaluate(() => document.querySelector('#menu').dataset.passo), names = () => p.$$eval('#achados b', l => l.map(b => b.textContent)), now = () => p.textContent('#lista [aria-current=true] span');
    await p.click('#abrir-musicas');
    assert.deepStrictEqual(await p.$$eval('#letras button', l => l.map(b => b.textContent + (b.disabled ? '-' : ''))), ['B', 'C', 'F', 'R', 'X']);
    await p.click('#letras [data-v=X]'); assert.match(await now(), /^Xote/); assert.strictEqual(await passo(), 'capas', 'a letra só pula'); assert.strictEqual(await p.textContent('#letras [aria-pressed=true]'), 'X');
    await p.click('#op-aba [data-v=minhas]'); assert.strictEqual(await p.$$eval('#letras button:enabled', l => l.length), 0, 'letra sem música na aba fica apagada');
    await p.click('#procurar'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'busca-texto', 'abrir já deixa escrever');
    await p.keyboard.type('trio'); assert.deepStrictEqual(await names(), ['Trio Fogueira', 'Baião do Quintal', 'Coco do Lobisomem', 'Frevo do Saci', 'Rock da Mula sem Cabeça', 'Xote da Lua Cheia']); assert.strictEqual(await p.textContent('#busca-conta'), '6 achados'); await shot(p, 'procurar');
    await p.click('#achados button'); assert.strictEqual((await names()).length, 5, 'tocar no artista deixa só as músicas dele');
    await p.fill('#busca-texto', 'zzz'); assert.match(await p.textContent('#achados'), /Nada com esse nome/); await shot(p, 'procurar-nada');
    await p.fill('#busca-texto', 'baiao'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
    assert.strictEqual(await passo(), 'perfil', 'um toque escolhe'); assert.strictEqual(await p.textContent('#perfil .nome-de'), 'Baião do Quintal'); assert.strictEqual(await p.getAttribute('#op-aba [data-v=todas]', 'aria-pressed'), 'true', 'fora da aba, volta a Todas');
    await p.click('#trocar'); await p.click('#procurar'); await p.keyboard.press('Escape'); assert.strictEqual(await passo(), 'capas'); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'musicas', 'Esc fecha só a busca');
    await p.click('#procurar'); await p.goBack(); await p.waitForFunction(() => document.querySelector('#menu').dataset.passo === 'capas'); await p.click('#procurar'); await p.click('#busca-fechar'); assert.strictEqual(await passo(), 'capas');
    for (const [w, h] of [[411, 921], [360, 740], [640, 360], [844, 390]]) {
      await p.setViewportSize({ width: w, height: h }); await p.click('#procurar'); await p.fill('#busca-texto', 'trio'); await p.waitForTimeout(150); await shot(p, `procurar-${w}`);
      assert.deepStrictEqual(await p.evaluate(least => [...document.querySelectorAll('#busca button, #busca input')].map(b => [b.id || b.textContent, b.getBoundingClientRect()]).filter(([, r]) => r.left < 0 || r.right > innerWidth || r.height < least || r.width < least).map(([n]) => n), h < 384 ? 41 : 46), [], `busca em ${w} x ${h}`);
      await p.click('#busca-fechar');
    }
    // Duas abas com as mesmas letras nos mesmos lugares: a letra leva à música da aba em que se está
    const cat = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json')));
    cat.categories.push({ id: 'outra', name: 'Outra' }); [2, 3].forEach((i, k) => Object.assign(cat.songs[i], { title: ['Baile', 'Caju'][k], category: 'outra' })); cat.songs[4].category = 'longe';
    const q = await open('', { before: q => q.route('**/data/catalog.json', r => r.fulfill({ json: cat })) }), chosen = () => q.textContent('#lista [aria-current=true] > span');
    await q.click('#abrir-musicas');
    for (const [tab, name] of [['quintal', 'Coco do Lobisomem'], ['outra', 'Caju']]) { await q.click(`#op-aba [data-v=${tab}]`); await q.click('#letras [data-v=C]'); assert.strictEqual(await chosen(), name); await q.click('#letras [data-v=B]'); }
    return [p, 'música e artista sem acento, letras que pulam, teclado e voltar, em cinco telas'];
  },
  async 'música que não chega'() {                          // #192: diz o que houve e tem Tentar de novo; e as telas de espera, no desenho dos menus
    const phone = { hasTouch: true, isMobile: true };
    for (const [n, width, height] of [['640', 640, 360], ['390', 390, 844]]) {
      let fail = true, asked = 0, free;
      const p = await open('?auto', { ...phone, viewport: { width, height }, kept: { ...SEEN, sample: false }, before: q => q.route(/\/songs\/.*\.mp3$/, async r => { asked++; if (fail) return r.abort(); await new Promise(ok => { free = ok; }); return r.continue(); }) });
      await step(p, 'perfil'); asked = 0; await p.tap('#tocar'); await p.waitForSelector('#de-novo:visible');
      assert.match(await p.textContent('#carga-erro'), /não chegou/); await shot(p, `carga-erro-${n}`);
      for (const id of ['#cancelar', '#de-novo']) { const b = await p.locator(id).boundingBox(); assert(b.height >= 43 && b.x >= 0 && b.x + b.width <= width && b.y + b.height <= height, `${id}: ${JSON.stringify(b)}`); }
      const had = asked; fail = false; await p.tap('#de-novo'); await p.waitForSelector('#de-novo', { state: 'hidden' }); await p.waitForFunction(() => document.querySelector('#carga').offsetParent); await p.waitForTimeout(300);
      assert(asked > had, 'não pediu outra vez'); assert(await p.locator('#carga-erro').isHidden(), 'o erro ficou na tela'); await shot(p, `carregando-${n}`);
      free(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 30000 });
      if (n === '390') { await p.waitForSelector('.vire:visible'); await shot(p, 'vire-o-celular'); }
      p.errors = p.errors.filter(e => !/ERR_FAILED/.test(e)); assert.deepStrictEqual(p.errors, []);
      if (n === '390') return [p, 'música que não chega: o que houve, tentar de novo e a partida; em pé, o aviso de virar'];
      await p.close();
    }
  },
  async 'sons do menu'() {                                  // #189: cada gesto toca o seu som, um só, com o dedo, o teclado e o mouse; na partida, nenhum; desligado, nada
    const spy = q => q.addInitScript(() => { window.heard = []; window.loud = 0; const wire = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to instanceof GainNode) this.gain4test = to; return wire.call(this, to, ...a); }; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { const n = window.guitarrero?.navOf?.(this.buffer); if (n) { heard.push(n); loud = this.gain4test.gain.value; } return start.apply(this, a); }; });
    const p = await open('?auto', { kept: { ...SEEN, sample: false }, before: spy }), names = [];
    await p.mouse.click(4, 4); await p.waitForFunction(() => guitarrero.navOf?.ready());
    const after = async (what, act, want) => {
      await p.waitForTimeout(120); await p.evaluate(() => { heard.length = 0; }); await act(); await p.waitForTimeout(120);
      const got = await p.evaluate(() => heard.map(n => n.replace(/\d$/, ''))); assert.deepStrictEqual(got, want ? [want] : [], `${what}: ${got}`); names.push(want);
    };
    await after('a seta passa de um a outro', () => p.keyboard.press('ArrowDown'), 'passa');
    await p.evaluate(() => { window.held = 0; navigator.getGamepads = () => [{ index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!(window.held >> i & 1), value: window.held >> i & 1 })) }]; });
    const pad = async k => { await p.evaluate(k => { held = 1 << k; }, k); await p.waitForTimeout(90); await p.evaluate(() => { held = 0; }); };
    await pad(13);
    await after('o controle passa de um a outro', () => pad(13), 'passa');
    await after('abrir Opções', () => p.click('.abrir-opcoes'), 'abre');
    await after('trocar de assunto', () => p.click('#assunto-som'), 'muda');
    await after('desligar', () => p.click('[data-opt=cry]'), 'desliga');
    await after('ligar', () => p.click('[data-opt=cry]'), 'liga');
    await after('Controle', () => p.click('#assunto-controle'), 'muda');
    await after('fechar', () => p.click('#fechar-opcoes'), 'fecha');
    await after('fechar pelo teclado', async () => { await p.click('.abrir-opcoes'); await p.waitForTimeout(120); await p.evaluate(() => { heard.length = 0; }); await p.keyboard.press('Escape'); }, 'fecha');
    await after('a página da pessoa', () => p.click('#abrir-vida'), 'abre'); await after('outra aba', () => p.click('[data-aba=personalizar]'), 'muda');
    await after('Meus botões', () => p.click('#abrir-botoes'), 'abre'); await p.waitForSelector('#botoes[open]');
    await after('sair de Meus botões', () => p.click('#fechar-botoes'), 'fecha'); await p.waitForSelector('#vida[open]'); await after('fechar a página', () => p.click('#fechar-vida'), 'fecha');
    // As telas em que nenhum outro caso clica: sair delas também soa
    for (const [id, leave] of [['campanha', '#campanha .voltar'], ['historia', '#historia .voltar']]) {
      await after(`abrir ${id}`, () => p.click(`#abrir-${id}`), 'entra'); assert.strictEqual(await p.evaluate(() => guitarrero.screen), id);
      await after(`sair de ${id}`, () => p.click(leave), 'volta'); await p.waitForFunction(() => guitarrero.screen === 'menu');
    }
    for (const [id, leave] of [['rom', '#fechar-rom'], ['abas', '#abas-fechar'], ['chamado', '#chamado-nao'], ['galeria', '#fechar-galeria']]) {
      await p.evaluate(id => document.getElementById(id).showModal(), id);
      await after(`fechar ${id}`, () => p.click(leave), id === 'galeria' ? 'abre' : 'fecha');      // a dos rostos devolve a pessoa à janela de tocar junto
    }
    await p.evaluate(() => document.querySelector('#online').close());
    await after('entrar', () => p.click('#abrir-musicas'), 'entra');
    await after('outra capa', () => p.click('#lista button:not([aria-current=true])'), 'passa');
    await p.evaluate(() => { const l = [...document.querySelectorAll('#lista button')]; l[0].click(); });
    await step(p, 'perfil');
    await after('os ajustes da partida', () => p.click('#abrir-ajustes'), 'abre');
    await after('Esc fecha', () => p.keyboard.press('Escape'), 'fecha');
    await after('voltar', () => p.click('#voltar-menu'), 'volta');
    await step(p, 'dificuldade');
    await after('Esc desce um passo', () => p.keyboard.press('Escape'), 'volta'); await step(p, 'dificuldade');
    await after('a largada', () => p.click('#tocar'), 'largada');
    await p.waitForFunction(() => guitarrero.screen === 'jogo'); await p.evaluate(() => { heard.length = 0; });
    for (const k of ['ArrowDown', 'ArrowLeft', 'a', 's']) await p.keyboard.press(k);
    await p.waitForTimeout(1500); assert.deepStrictEqual(await p.evaluate(() => heard), [], 'som de menu na partida');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'pausa'); await p.waitForTimeout(150);
    await p.evaluate(() => [...document.querySelectorAll('[data-in=pausa] button')].find(b => /Sair/.test(b.textContent)).click()); await p.waitForFunction(() => guitarrero.screen !== 'pausa');
    await p.evaluate(() => { document.querySelector('.abrir-opcoes').click(); }); await p.click('#assunto-som');
    for (const [name, vol] of [['Alto', 1], ['Desligado', null], ['Baixo', 0.28], ['Médio', 0.7], ['Alto', 1], ['Desligado', null]]) {       // cada nível já se ouve ao trocar
      await after(`volume ${name}`, () => p.click('#op-cliques'), vol ? 'muda' : ''); assert.strictEqual(await p.textContent('#op-cliques b'), name);
      if (vol) assert(Math.abs(await p.evaluate(() => loud) - vol) < 1e-3, `volume ${name}`);
    }
    await shot(p, 'sons-do-menu');
    await after('desligados', async () => { await p.click('#assunto-tela'); await p.waitForTimeout(100); await p.click('#fechar-opcoes'); }, '');
    return [p, `${new Set(names.filter(Boolean)).size} sons, um por gesto; na partida e desligados, nenhum`];
  },
  async 'prévia'() {                                        // a música escolhida toca no menu (#184): uma de cada vez, com a barra, a letra e o acorde no ponto
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, kept: { ...SEEN, lanes: 4 } });
    // Conta quantos tocadores do navegador soam a cada instante, sem depender do que o jogo diz de si
    await p.evaluate(() => { const all = window.players = [], made = window.Audio; window.most = 0; window.Audio = function () { const a = new made(); all.push(a); return a; }; setInterval(() => { most = Math.max(most, all.filter(a => !a.paused).length); }, 20); });
    await p.evaluate(() => { window.tema = new Set(); const go = AudioBufferSourceNode.prototype.start, end = AudioBufferSourceNode.prototype.stop; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop && this.buffer.duration > 60) tema.add(this); return go.apply(this, a); }; AudioBufferSourceNode.prototype.stop = function (...a) { tema.delete(this); return end.apply(this, a); }; });
    const theme = n => p.waitForFunction(n => tema.size === n, n, { timeout: 15000 });      // a música do menu: toca ou não
    const now = () => p.evaluate(() => ({ on: guitarrero.peeking(), id: guitarrero.previa.id, at: guitarrero.previa.pos(), made: players.length, most })), heard = () => p.waitForFunction(() => guitarrero.previa.pos() > 200 && guitarrero.peeking(), null, { timeout: 15000 });
    const row = await p.evaluate(async () => (await (await fetch('data/catalog.json')).json()).songs.map(s => s.id));
    await step(p, 'capas'); await p.focus('#lista [aria-current=true]');
    for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(120); }
    await heard(); let s = await now(); assert.deepStrictEqual([s.id, s.made, s.most], [row[3], 1, 1], 'rolar a lista só toca a última');
    // Três trocas com cada uma já abrindo ou tocando: a de antes se cala na hora
    await step(p, 'perfil');
    for (const [b, id] of [['#previa-depois', row[4]], ['#previa-depois', row[0]], ['#previa-depois', row[1]]]) { await p.click(b); assert.equal((await now()).on, false, 'trocar cala na hora'); await p.waitForFunction(id => guitarrero.previa.id === id && guitarrero.previa.state >= 2, id); }
    await heard(); s = await now(); assert.deepStrictEqual([s.id, s.most], [row[1], 1]);
    // A barra leva a letra e o acorde ao ponto certo
    const chart = await p.evaluate(async id => (await (await fetch(`data/charts/${id}.json`)).json()), row[1]), lead = 2000, line = chart.lyrics[4], t = (line[0] + line[1]) / 2 - lead, box = await p.locator('#previa-barra').boundingBox(), long = await p.evaluate(() => guitarrero.previa.length);
    await theme(0); await p.click('#previa-toca'); assert.equal((await now()).on, false); await theme(1);       // a prévia cala a música do menu, que volta com a pausa
    await p.mouse.click(box.x + 7.5 + (box.width - 15) * t / long, box.y + box.height / 2);
    s = await now(); assert(Math.abs(s.at - t) < long * 0.02, `barra em ${s.at}, e não em ${t}`);
    await p.waitForFunction(() => document.querySelector('#previa-letra .agora'));
    const said = await p.evaluate(() => [...document.querySelectorAll('#previa-letra > *')].map(e => e.textContent)), chord = at => chart.chords.filter(c => c[0] <= at + lead).at(-1)[1];
    assert.equal(said[0], chord(s.at)); assert(line[2].startsWith(said[1]) && said[1], `letra errada: ${said}`);
    assert.equal(await p.textContent('#previa-tempo span'), `${Math.floor(s.at / 60000)}:${String(Math.floor(s.at / 1000) % 60).padStart(2, '0')}`);
    await p.click('#previa-toca'); await p.waitForFunction(t => guitarrero.previa.pos() > t + 300 && guitarrero.peeking(), s.at); await theme(0);
    // O aparelho toma o gesto no meio do arrasto: a barra volta a seguir a música
    await p.evaluate(() => { const b = document.querySelector('#previa-barra'); b.value = 0; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('touchcancel')); });
    await p.waitForFunction(() => Math.abs(document.querySelector('#previa-barra').value - guitarrero.previa.pos()) < 1000, null, { timeout: 3000 });
    await p.focus('#previa-barra'); await p.keyboard.press('ArrowRight'); assert((await now()).at > s.at + 5000, 'a seta avança 5 s'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowLeft');
    // Os ajustes não a param; outra tela e a partida, sim. Música sem letra mostra só o acorde
    await p.click('#abrir-ajustes'); await p.waitForTimeout(150); assert((await now()).on); await p.click('#ajustes-pronto');
    await p.screenshot({ path: `${OUT}/previa-perfil.png` });
    await p.click('#previa-depois'); await heard(); assert(!await p.isVisible('#previa-letra .agora'), 'frevo não tem letra'); await p.waitForFunction(() => document.querySelector('#previa-letra b').textContent);
    await p.click('#previa-antes'); await heard();
    for (const [w, h] of [[640, 360], [800, 360], [915, 412], [1280, 720], [390, 844], [412, 732], [360, 640]]) for (const to of ['perfil', 'instrumento']) {
      await p.setViewportSize({ width: w, height: h }); await step(p, to); await p.waitForTimeout(150);
      const bad = await p.evaluate(() => { const box = document.querySelector('#perfil').getBoundingClientRect(), foot = document.querySelector('#menu > footer').getBoundingClientRect(); return [...document.querySelectorAll('#previa button, #previa-barra, #perfil .botoes button')].filter(b => b.getClientRects().length).flatMap(b => { const r = b.getBoundingClientRect(); return r.left < box.left || r.right > box.right + 1 || r.bottom > Math.min(box.top + document.querySelector('#perfil').clientTop + document.querySelector('#perfil').clientHeight, foot.top) + 1 || b.matches('#previa button') && r.width < 47 ? [`${b.id} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`] : []; }); });
      await p.screenshot({ path: `${OUT}/previa-${to}-${w}x${h}.png` });
      assert.deepStrictEqual(bad, [], `${to} em ${w}x${h}`);
    }
    await p.setViewportSize({ width: 800, height: 360 });
    await p.click('#tocar'); await p.waitForFunction(() => guitarrero.screen !== 'musicas'); assert.equal((await now()).on, false, 'a partida cala a prévia');
    await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); assert.equal((await now()).most, 1);
    // Desligada em Opções, só toca no botão
    const q = await open('', { kept: { ...SEEN, sample: false } }); await step(q, 'perfil'); await q.waitForTimeout(1800); assert.equal(await q.evaluate(() => guitarrero.peeking()), false);
    await q.click('#previa-toca'); await q.waitForFunction(() => guitarrero.peeking()); await q.click('#voltar-menu'); await q.click('#voltar-menu'); await q.waitForFunction(() => guitarrero.screen === 'menu'); assert.equal(await q.evaluate(() => guitarrero.peeking()), false, 'no Início ela para');
    return [p, 'só a última música toca, a barra leva letra e acorde, e a partida a cala; cabe em sete telas'];
  },
  async 'letra e cifra'() {                                 // a folha por cima da capa (#184): fechada de início, inteira, rola, segue a música e vale com a prévia desligada
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, kept: { ...SEEN, lanes: 4, sample: false, lyrics: false } });
    const shut = () => p.locator('#folha').isHidden(), tab = n => p.click(`#capa-abas button:nth-child(${n})`), text = () => p.evaluate(() => [...document.querySelectorAll('#folha [data-ms]')].map(r => [...r.children].map(e => [e.querySelector('b')?.textContent ?? '', e.lastChild.nodeName === '#text' ? e.lastChild.data : ''])));
    await step(p, 'capas'); await song(p, /Coco do Lobisomem/); assert(await shut(), 'começa fechada'); await shot(p, 'letra-fechada');
    const id = await p.evaluate(async () => (await (await fetch('data/catalog.json')).json()).songs.find(s => s.title === 'Coco do Lobisomem').id), chart = await p.evaluate(async id => (await (await fetch(`data/charts/${id}.json`)).json()), id);
    await tab(2); await p.waitForSelector('#folha [data-ms]'); assert.equal(await p.evaluate(() => guitarrero.peeking()), false, 'abrir a folha não toca nada');
    const rows = await text(), chords = chart.chords.map(c => c[1]).filter((c, i, l) => c !== l[i - 1]);
    assert.deepStrictEqual(rows.map(r => r.map(x => x[1]).filter(Boolean).join(' ')).filter(Boolean).join(' '), chart.lyrics.map(l => l[2]).join(' '), 'a letra inteira'); assert.deepStrictEqual(rows.flat().map(x => x[0]).filter(Boolean), chords, 'a cifra inteira, na ordem');
    // Rola até o fim com o dedo; e, tocando, acompanha a música até a pessoa rolar
    const ends = await p.evaluate(() => { const f = document.querySelector('#folha'); f.scrollTop = 1e6; const r = f.lastElementChild.getBoundingClientRect(), b = f.getBoundingClientRect(); return [f.scrollHeight > f.clientHeight * 1.5, r.bottom <= b.bottom + 1, f.scrollWidth <= f.clientWidth]; });
    assert.deepStrictEqual(ends, [true, true, true]);
    await tab(1); assert(await shut()); await tab(2); await p.waitForSelector('#folha [data-ms]'); await p.click('#previa-toca'); await p.waitForFunction(() => guitarrero.peeking());
    const line = chart.lyrics.at(-2); await p.evaluate(ms => guitarrero.previa.seek(ms), line[0] - 2000 + 100);
    await p.waitForFunction(t => document.querySelector('#folha .agora')?.dataset.ms === t, String(line[0]));
    await p.waitForFunction(() => { const r = document.querySelector('#folha .agora').getBoundingClientRect(), b = document.querySelector('#folha').getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; }); await shot(p, 'letra-aberta');
    await p.evaluate(async () => { const f = document.querySelector('#folha'); for (let was = -1; was !== f.scrollTop;) { was = f.scrollTop; await new Promise(ok => setTimeout(ok, 150)); } });      // parou de rolar
    await p.evaluate(() => { const f = document.querySelector('#folha'); f.dispatchEvent(new PointerEvent('pointerdown')); f.scrollTop = 0; guitarrero.previa.seek(0); }); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => document.querySelector('#folha').scrollTop), 0, 'depois de rolar, não puxa de volta');
    // Teclado e controle rolam e saem na ponta; a música seguinte troca a letra; e o perfil abre fechado de novo
    await p.focus('#folha'); await p.keyboard.press('ArrowDown'); assert.equal(await p.evaluate(() => document.querySelector('#folha').scrollTop > 40 && document.activeElement.id), 'folha');
    for (let i = 0; i < 40; i++) await p.keyboard.press('ArrowDown'); assert.notEqual(await p.evaluate(() => document.activeElement.id), 'folha', 'na ponta, sai');
    await p.click('#previa-depois'); await p.waitForFunction(old => { const r = document.querySelector('#folha [data-ms]'); return r && r.parentNode.textContent !== old; }, await p.textContent('#folha')); assert(!await shut(), 'trocar de música não fecha');
    await p.click('#voltar-menu'); await song(p, /Frevo do Saci/); assert(await shut()); await tab(2); await p.waitForSelector('#folha .so-cifra'); assert.match(await p.textContent('#folha'), /Sem letra/);
    await song(p, /Coco do Lobisomem/);
    for (const [w, h] of [[640, 360], [800, 360], [915, 412], [1280, 720], [390, 844], [412, 732], [360, 640]]) {
      await p.setViewportSize({ width: w, height: h }); await tab(2); await p.waitForSelector('#folha [data-ms]'); await p.waitForTimeout(150);
      const bad = await p.evaluate(() => { const box = e => e.getBoundingClientRect(), all = ['#folha', '#capa-abas', '#perfil', '#menu > footer', '#rumo'].map(s => [s, box(document.querySelector(s))]), out = []; for (const [n, r] of all.slice(0, 2)) if (r.left < 0 || r.top < 0 || r.right > innerWidth + 1) out.push(`${n} fora da tela`); for (const [n, r] of all.slice(0, 2)) for (const [m, q] of all.slice(1)) if (n !== m && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(`${n} em cima de ${m}`); if (box(document.querySelector('#folha')).height < 64) out.push('folha baixa demais'); for (const b of document.querySelectorAll('#capa-abas button')) if (box(b).height < 47.5 || b.scrollWidth > b.clientWidth + 1) out.push(b.textContent); const f = document.querySelector('#folha'); if (f.scrollWidth > f.clientWidth) out.push('rola de lado'); const last = [...document.querySelectorAll('#perfil .botoes button')].filter(b => b.offsetParent).at(-1); if (box(last).bottom > box(document.querySelector('#menu > footer')).top + 1) out.push('botões embaixo do pé'); return out; });
      await p.screenshot({ path: `${OUT}/letra-${w}x${h}.png` }); assert.deepStrictEqual(bad, [], `${w}x${h}`); await tab(1);
    }
    return [p, `${rows.length} linhas, ${chords.length} acordes; fechada de início, segue a música até a pessoa rolar; cabe em sete telas`];
  },
  async 'minhas músicas'() {                                // a tela nova (#192): todas, por artista, o artista, as letras, a busca, setas, voltar, e nada pequeno ou fora em cinco telas
    const p = await open('', { viewport: { width: 921, height: 411 }, hasTouch: true, isMobile: true, kept: { ...SEEN, up: true } }), list = () => p.$$eval('#estudio-lista b', l => l.map(b => b.textContent)), look = () => p.getAttribute('#estudio', 'data-vista'), enter = () => p.click('#abrir-estudio');
    await enter(); assert.strictEqual(await look(), 'vazia'); assert(await p.isVisible('#estudio-primeira')); await shot(p, 'minhas-vazia');
    await p.evaluate(async ([chart, l]) => {
      const s = await import('/js/studio.js');
      for (const [i, [t, a]] of l.entries()) { const x = await s.receive({ file: `${i}.mp3|1`, ms: 50000 + i * 3000, title: t, artist: a }, new Blob([new Uint8Array(400)]), chart, i); await s.save({ ...x, tab: 'Minhas músicas', title: t, artist: a }); }
    }, [JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))), [['Alecrim Dourado','Dona Zefa'],['Baião do Quintal','Trio Fogueira'],['Boi da Cara Preta','Zé do Fole'],['Coco do Lobisomem','Trio Fogueira'],['Escravos de Jó','Banda da Praça'],['Frevo do Saci','Trio Fogueira feat. Ana'],['Gravação 003',''],['Marinheiro Só','Banda da Praça'],['Meu Limão, Meu Limoeiro','Dona Zefa'],['Mulher Rendeira','Dona Zefa'],['Peixe Vivo','Banda da Praça'],['Rock da Mula sem Cabeça','trio fogueira'],['Samba Lelê','Banda da Praça'],['Sapo Cururu','Coral da Vó'],['Xote da Lua Cheia','Trio Fogueira']]]);
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await enter();
    const all = await list(); assert.deepStrictEqual([all.length, all[0], all.at(-1), all], [15, 'Alecrim Dourado', 'Xote da Lua Cheia', [...all].sort((a, b) => a.localeCompare(b, 'pt'))]);
    const lit = () => p.textContent('#estudio-letras [aria-pressed=true]'); assert.strictEqual(await lit(), 'A', 'a letra de agora acesa');
    await p.click('#estudio-letras [data-v=X]'); assert.strictEqual(await lit(), 'X'); assert(await p.locator('#estudio-lista li').last().evaluate(e => e.getBoundingClientRect().top < innerHeight - 60), 'a letra leva até a música');
    // Por artista: as pilhas, e embaixo quem tem uma música só; o Voltar desce um passo de cada vez
    await p.click('#estudio-modo [data-v=artista]'); assert.match(await p.textContent('#estudio-titulo'), /3 artistas/); assert.match(await p.textContent('#estudio-lista'), /Uma música só/);
    await p.locator('#estudio-lista .pilha', { hasText: 'Trio Fogueira' }).click(); assert.strictEqual(await look(), 'aberto'); assert.strictEqual((await list()).length, 5, 'grafias e convidados na mesma pilha'); await shot(p, 'minhas-artista');
    await p.locator('#estudio-lista button').nth(1).click(); assert.strictEqual(await p.textContent('#perfil .nome-de'), 'Coco do Lobisomem');
    await p.click('#voltar-menu'); await p.waitForFunction(() => document.querySelector('#estudio').open); assert.strictEqual(await look(), 'aberto', 'do perfil, volta ao artista');
    await p.goBack(); await p.waitForFunction(() => document.querySelector('#estudio').dataset.vista !== 'aberto'); assert(await p.evaluate(() => document.querySelector('#estudio').open), 'voltar do navegador fecha só o artista');
    // Teclado: setas andam para o botão vizinho, Enter abre, Esc volta
    await p.click('#estudio-modo [data-v=todas]'); await p.keyboard.press('ArrowDown'); assert(await p.evaluate(() => document.querySelector('#estudio-lista').contains(document.activeElement)), 'a seta desce para a lista');
    await p.keyboard.press('Enter'); assert.strictEqual(await p.getAttribute('#menu', 'data-passo'), 'perfil'); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#estudio').open);
    await p.click('#estudio-procurar'); await p.keyboard.type('TRIO'); assert.strictEqual(await p.textContent('#estudio-conta'), '6 achados'); await p.fill('#estudio-texto', 'zzz'); assert.match(await p.textContent('#estudio-lista'), /Nada com esse nome/); await p.keyboard.press('Escape'); assert.strictEqual(await look(), 'todas');
    // Quem veio da Campanha volta a ela, até passando pelo perfil de uma música; e a lista fica onde estava ao sair do artista e da busca
    await p.click('#fechar-estudio'); await p.waitForFunction(() => !document.querySelector('#estudio').open); await p.click('#abrir-campanha'); await p.evaluate(() => document.querySelector('#abrir-estudio').click()); await p.locator('#estudio-lista button').first().click(); assert.strictEqual(await p.getAttribute('#menu', 'data-passo'), 'perfil');
    await p.click('#voltar-menu'); await p.waitForFunction(() => document.querySelector('#estudio').open); await p.click('#fechar-estudio'); await p.waitForFunction(() => !document.querySelector('#estudio').open); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'campanha', 'o Voltar perdeu a Campanha');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'menu'); await enter(); await p.setViewportSize({ width: 640, height: 360 });
    const top = () => p.evaluate(() => document.querySelector('#estudio-corpo').scrollTop), roll = y => p.evaluate(y => { document.querySelector('#estudio-corpo').scrollTop = y; }, y);
    await roll(150); const rolled = await top(); assert(rolled > 60); await p.click('#estudio-procurar'); await p.keyboard.type('zzz'); await p.click('#estudio-largar'); assert.strictEqual(await top(), rolled, 'fechar a busca mexeu na lista');
    await p.click('#estudio-modo [data-v=artista]'); await roll(60); const piles = await top(); assert(piles > 10); await p.locator('#estudio-lista .pilha').first().evaluate(b => b.click()); await roll(0); await p.click('#fechar-estudio'); assert.strictEqual(await top(), piles, 'sair do artista mexeu nas pilhas'); await p.setViewportSize({ width: 921, height: 411 });
    // Trocar o nome guarda os convidados, e só mexe no artista
    const kept = () => p.evaluate(async () => (await (await import('/js/studio.js')).list()).map(({ artist, place, ...s }) => [artist, JSON.stringify(s)])), was = await kept();
    await p.click('#estudio-modo [data-v=artista]'); await p.locator('#estudio-lista .pilha', { hasText: 'Trio Fogueira' }).click(); await p.click('#estudio-artista button'); await p.fill('#pergunta input', 'Trio da Lua'); await p.click('#pergunta [type=submit]'); await p.waitForFunction(() => document.querySelector('#estudio-titulo').textContent === 'Trio da Lua');
    const now = await kept(); assert.deepStrictEqual(now.map(s => s[1]), was.map(s => s[1]), 'mudar o nome mexeu em mais coisa'); assert.deepStrictEqual(now.map(s => s[0]), was.map(([a]) => a.replace(/^trio fogueira/i, 'Trio da Lua')));
    await p.click('#fechar-estudio'); await p.click('#estudio-modo [data-v=todas]');
    // Em cada tela: nada cortado, fora ou pequeno demais para o dedo
    for (const [w, h] of [[411, 921], [360, 740], [640, 360], [844, 390], [1280, 720]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
      const check = async (box, name) => {
        await p.waitForTimeout(150); await shot(p, `minhas-${name}-${w}`);
        assert.deepStrictEqual(await p.evaluate(([box, least]) => [...document.querySelectorAll(`${box} button, ${box} input, ${box} select`)].map(b => [b.id || b.getAttribute('aria-label') || b.textContent, b.getBoundingClientRect(), b]).filter(([, r, b]) => r.width && b.checkVisibility() && !b.closest('#estudio-letras') && (r.left < -1 || r.right > innerWidth + 1 || r.height < least || r.width < least || (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1))).map(([n, r]) => `${n}: ${Math.round(r.left)} a ${Math.round(r.right)}, ${Math.round(r.height)} de alto`), [box, h < 384 ? 41 : 43.5]), [], `${name} em ${w} x ${h}`);
      };
      await check('#estudio', 'todas'); await p.click('#estudio-modo [data-v=artista]'); await check('#estudio', 'artistas'); await p.locator('#estudio-lista .pilha').last().click(); await check('#estudio', 'aberto'); await p.click('#fechar-estudio'); await p.click('#estudio-modo [data-v=todas]');
      await p.click('#estudio-procurar'); await p.keyboard.type('a'); await check('#estudio', 'busca'); await p.click('#estudio-largar');
      await p.click('#estudio-mais'); await check('#mais-minhas', 'mais'); await p.click('#fechar-mais');
      await fixer(p, 'Peixe Vivo'); await check('#arrumar', 'arrumar'); await p.locator('#arrumar .principal').click({ trial: true }); await shelf(p);
    }
    return [p, 'todas, pilhas, artista, letras, busca, nome trocado, setas e Voltar; cinco telas'];
  },
  async celular() {                                         // toque na esteira, tela de celular deitada e em pé
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await shot(p, 'celular-menu');
    assert(await p.evaluate(() => [...document.querySelectorAll('#itens .linha, #seguir')].every(e => { const r = e.getBoundingClientRect(); return r.height >= 47.5 && r.bottom < innerHeight && r.right < innerWidth; })), 'botões do menu fora da tela ou pequenos');
    await begin(p, 'Baião do Quintal', 'Fácil', 4);
    for (let i = 0; i < 3 && !(await stat(p)).hits; i++) {    // três notas: o toque sai por fora do jogo e pode atrasar numa máquina ocupada; na trilha errada, nenhuma vale
      const [ms, x] = await p.evaluate(() => {                // posição calculada antes, para sobrar só o toque na hora certa
        const n = guitarrero.play.notes.find(n => n.ms > guitarrero.now() + 400), l = Math.log2(n.mask & -n.mask) | 0, k = Math.min(innerWidth / 640, innerHeight / 360);
        return [n.ms, innerWidth / 2 + (l - 1.5) * 66 * k];
      });
      await p.waitForFunction(t => guitarrero.now() >= t - 60, ms, { polling: 5 });
      await p.touchscreen.tap(x, 325);
      await p.waitForTimeout(150);
    }
    const s = await stat(p);
    await shot(p, 'celular');
    assert.strictEqual(s.hits, 1, JSON.stringify(s));
    const q = await open('', { viewport: { width: 390, height: 844 } });
    await shot(q, 'celular-em-pe');
    assert(await q.evaluate(() => document.querySelector('#menu').scrollWidth <= innerWidth), 'menu passa da largura');
    // Nos quatro passos, em cada tela: nada cortado, nenhum alvo abaixo de 48 (em 640 x 360, que é menor que qualquer celular de hoje, 42) e o pé sem cobrir o resto
    for (const [w, h] of [[390, 844], [360, 740], [640, 360], [844, 390], [921, 411]]) {
      await q.setViewportSize({ width: w, height: h });
      for (const to of ['capas', 'perfil', 'instrumento', 'dificuldade']) {
        await step(q, to); await q.waitForTimeout(250); await shot(q, `passo-${to}-${w}`);
        const bad = await q.evaluate(least => {
          const foot = document.querySelector('#menu > footer').getBoundingClientRect(), out = [];
          for (const b of document.querySelectorAll('#menu button')) {
            const r = b.getBoundingClientRect(), side = b.closest('#lista, .cartoes, #passos');
            if (!b.checkVisibility() || !r.width) continue;
            const name = b.id || b.title || b.textContent;
            if (!side && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) out.push(`sai da tela: ${name}`);
            if (r.height < least || r.width < least) out.push(`${name}: ${Math.round(r.width)} x ${Math.round(r.height)}`);
            if (!b.closest('footer, #lista, .cartoes, #rumo') && r.bottom > foot.top + 1) out.push(`embaixo do pé: ${name}`);
            if (b.scrollWidth > b.clientWidth + 1 && !b.closest('#lista')) out.push(`texto cortado: ${name}`);
          }
          return out;
        }, h < 384 ? 41 : 46);
        assert.deepStrictEqual(bad, [], `${to} em ${w} x ${h}`);
      }
      await q.click('#abrir-ajustes'); await q.waitForTimeout(100); await shot(q, `passo-ajustes-${w}`); assert.deepStrictEqual(await tidy(q, '#ajustes'), []); await q.click('#fechar-ajustes');
    }
    assert.deepStrictEqual(q.errors, []);
    return [p, 'toque acerta a nota; menu cabe deitado e em pé'];
  },
  async entrada() {                                         // corre antes do som, pula sem valer como nota, e o recomeço é curto
    (await import('./entrance_test.mjs')).check();
    const p = await open(''), now = q => q.evaluate(() => guitarrero.now()), busy = q => q.evaluate(() => document.body.hasAttribute('data-entrada'));
    await begin(p, 'Baião do Quintal', 'Expert', 5);
    assert(await now(p) < -1000 && await busy(p), 'a entrada não correu antes do som');
    await shot(p, 'entrada');
    await p.keyboard.press('KeyF');
    await p.waitForFunction(() => guitarrero.now() > -700);
    assert.strictEqual((await stat(p)).misses, 0);
    const largada = await p.evaluate(() => new Promise(done => {     // quanto o relógio da música pula de um quadro para o outro
      let t0 = 0, n0 = 0, leap = 0, hole = 0;
      requestAnimationFrame(function f(t) {
        const n = guitarrero.now();
        if (t0) { leap = Math.max(leap, Math.abs(n - n0 - (t - t0))); hole = Math.max(hole, t - t0); }
        t0 = t; n0 = n;
        if (n < 4000) requestAnimationFrame(f); else done([Math.round(leap), Math.round(hole)]);
      });
    }));
    await at(p, 800);
    assert(!await busy(p), 'os botões não voltaram antes da primeira nota');
    await p.keyboard.press('Escape');
    await p.locator('[data-in=pausa] .recomecar').click();
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    const again = await now(p);
    assert(again > -1200, `recomeço com a entrada inteira: ${again}`);
    const q = await open('', { reducedMotion: 'reduce' });
    await begin(q, 'Baião do Quintal', 'Expert', 5);
    assert(await now(q) > -1200, 'menos movimento com a entrada inteira');
    assert(await q.evaluate(async () => (await import('./js/view.js')).shown.still), 'menos movimento com faísca e fumaça');
    assert.deepStrictEqual(q.errors, []);
    return [p, `antes do som, pula sem errar nota, recomeço curto e menos movimento; largada: salto de ${largada[0]} ms, quadro de ${largada[1]} ms`];
  },
  async pinos() {                                           // o dedo no próprio pino, em pé e deitado: notas soltas, compridas, vizinhas juntas e três de arrastar; girar pausa
    const phone = (width, height) => open('', { viewport: { width, height }, hasTouch: true, isMobile: true, before: lean }), said = [];
    const run = async ([name, w, h, lanes, pins]) => {
      const p = await phone(w, h);
      const key = `[data-opt=${pins ? 'pins' : 'up'}]`; await p.tap('.abrir-opcoes'); await subject(p, pins ? 'jogo' : 'tela'); await p.locator(key).tap(); assert.strictEqual(await p.getAttribute(key, 'aria-checked'), 'true'); await p.tap('#fechar-opcoes');
      await begin(p, 'Baião do Quintal', 'Expert', lanes);
      await fingers(p);
      await at(p, 9000); await shot(p, `pinos-${name}`); await at(p, 15000);
      const s = await stat(p), near = await p.evaluate(() => { const p = guitarrero.play, l = p.notes.filter(n => n.ms < guitarrero.now() - 400); return [l.filter(n => n.worth === 2 && n.st === 1).length, l.filter(n => n.pull && n.st === 1).length, l.length]; });
      assert(s.misses <= 1 + s.travadas.length && s.hits >= near[2] - 2 - s.travadas.length, `${name}: ${JSON.stringify(s)}`);
      assert(near[0] > 1 && near[1] > 1, `${name}: vizinhas ${near[0]}, de arrastar ${near[1]}`);
      const wide = await p.evaluate(async () => { const v = await import('./js/view.js'), a = await import('./js/art.js'); return (v.laneX(1, guitarrero.play.lanes) - v.laneX(0, guitarrero.play.lanes)) * Math.min(innerWidth / a.W, innerHeight / a.H); });
      assert(wide >= 48, `${name}: pino de ${wide} pontos`);
      said.push(`${name} ${s.hits} de ${near[2]}`);
      if (name === 'em-pe-pequeno') {                      // o alto da tela solta o Star Power; entre ele e os pinos, nada
        const high = y => p.evaluate(y => { const p = guitarrero.play; p.sp = 4096; p.spOn = false; document.querySelector('#jogo').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 900, clientX: innerWidth / 2, clientY: y, bubbles: true })); return new Promise(r => setTimeout(() => r(guitarrero.play.spOn), 150)); }, y);
        assert.strictEqual(await high(340), false, 'o meio da esteira soltou o Star Power'); assert.strictEqual(await high(120), true, 'o cenário não soltou o Star Power');
      }
      return p;
    };
    const list = [['em-pe', 390, 844, 3], ['em-pe-pequeno', 360, 640, 6], ['deitado', 844, 390, 5, true], ['deitado-pequeno', 640, 360, 4, true]], all = await Promise.all(list.slice(0, 2).map(run));
    // girar vem logo, com a música ainda pela metade: os outros aparelhos demoram mais que ela numa máquina ocupada
    const p = all[0], place = () => p.evaluate(() => [guitarrero.play.score, guitarrero.play.hits]);
    await p.evaluate(() => { window.halt = true; });
    const was = await place();
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForFunction(() => guitarrero.screen === 'pausa'); await shot(p, 'pinos-girou');
    assert((await place())[0] >= was[0], 'girar perdeu pontos');
    await p.click('[data-in=pausa] [data-foco]');
    await p.waitForFunction(() => guitarrero.screen === 'jogo'); await p.evaluate(() => { window.halt = false; });
    await p.waitForFunction(h => guitarrero.play.hits > h + 2, was[1], { timeout: 15000 });
    all.push(...await Promise.all(list.slice(2).map(run)));
    const keys = await phone(844, 390), four = ['slide', 'tie', 'moon', 'arrow'], flip = async list => { await keys.tap('.abrir-opcoes'); for (const k of list) if (k !== 'arrow') await keys.locator(`[data-opt=${k}]`).tap(); else for (const now of ['Em todas', 'Desligado']) { await keys.tap('#op-setas'); assert.strictEqual(await keys.textContent('#op-setas'), now); } if (list.length === 4) { await keys.locator('#op-setas').scrollIntoViewIfNeeded(); await shot(keys, 'opcoes-gestos'); } await keys.tap('#fechar-opcoes'); };      // cada gesto tem a sua chave (#145)
    const count = async () => { await begin(keys, 'Baião do Quintal', 'Difícil', 4); const n = await keys.evaluate(() => { const l = guitarrero.play.notes; return [l.filter(n => n.to && !n.to.tie).length, l.filter(n => n.tie).length, l.filter(n => n.moon).length, l.filter(n => n.pull).length]; }); await keys.reload(); await keys.waitForSelector('.abrir-opcoes'); return n; };
    const all4 = await count(); assert(all4.every(n => n), `gestos na música: ${all4}`); await flip(four); assert.deepStrictEqual(await count(), [0, 0, 0, 0], 'todos desligados'); await flip(['tie']); const tie = await count(); assert(tie[1] && !tie[0] && !tie[2] && !tie[3], `só as ligadas: ${tie}`); all.push(keys);
    const still = await phone(390, 844); await begin(still, 'Baião do Quintal', 'Médio', 4); await shot(still, 'pinos-sem-escolher');      // sem escolher, o celular em pé mostra a partida deitada e diz como mudar
    assert(await still.evaluate(() => { const cv = document.querySelector('#jogo'); return cv.width > cv.height; }), 'ficou em pé sem ninguém escolher'); assert(await still.locator('p.vire[data-in~=jogo]').isVisible()); all.push(still);
    for (const x of all) assert.deepStrictEqual(x.errors, []);
    return [p, said.join('; ') + '; girar pausa sem perder nada'];
  },
  async 'botões na tela'() {                                // #157: fliperama, lado a lado e livre; arrastar, guardar, tocar uma música em cada um e mexer pela pausa
    const phone = (width, height) => open('', { viewport: { width, height }, hasTouch: true, isMobile: true, before: lean }), pads = p => p.evaluate(() => guitarrero.pads.map(q => q.map(Math.round))), kept = p => p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return [o.botoes, o.lugares?.[4] ?? '']; });
    const enter = async p => { await subject(p, 'controle'); await p.locator('#abrir-arranjo').tap(); await p.waitForFunction(() => guitarrero.screen === 'arranjo'); await p.waitForTimeout(100); };
    const pick = async (p, name) => { await p.locator('#arranjo').getByRole('button', { name, exact: true }).tap(); await p.waitForTimeout(150); };
    const drag = (p, l, x, y, end = 'pointerup') => p.evaluate(async ([l, x, y, end]) => {
      const cv = document.querySelector('#jogo'), k = Math.min(innerWidth / 640, innerHeight / 360), vw = innerWidth / k, [a, b] = guitarrero.pads[l], ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x * k, clientY: innerHeight / 2 + (y - 180) * k, bubbles: true, cancelable: true }));
      if (vw > 860) throw new Error('tela larga demais para esta conta');
      ev('pointerdown', a, b); for (let i = 1; i <= 8; i++) { ev('pointermove', a + (x - a) * i / 8, b + (y - b) * i / 8); await new Promise(requestAnimationFrame); }
      ev(end, x, y); await new Promise(r => setTimeout(r, 100));
    }, [l, x, y, end]);
    const p = await phone(844, 390), vw = 844 / 390 * 360, near = (a, x, y, what) => assert(Math.hypot(a[0] - x, a[1] - y) < 2.5, `${what}: em ${a}, e não em ${[x, y]}`);
    await p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); o.lanes = 4; localStorage.guitarrero = JSON.stringify(o); }); await p.reload(); await p.waitForSelector('.abrir-opcoes');
    await p.tap('.abrir-opcoes'); await enter(p); await shot(p, 'botoes-fliperama');
    const first = await pads(p); assert.deepStrictEqual(first.map(q => q[1]), [226, 290, 290, 226], 'o padrão é o fliperama'); assert.deepStrictEqual(await kept(p), [0, '']);
    await drag(p, 1, 250, 170); assert.deepStrictEqual(await pads(p), first, 'só no Livre se arrasta');
    await pick(p, 'Lado a lado'); await shot(p, 'botoes-lado-a-lado'); const row = await pads(p); assert(row.every(q => q[1] === 290), `fileira: ${JSON.stringify(row)}`);
    await pick(p, 'Livre'); assert.deepStrictEqual(await pads(p), row, 'o Livre começa de onde estava');
    await drag(p, 1, 250, 170); await drag(p, 0, -50, 900); await drag(p, 3, vw - 60, 150, 'pointercancel'); let now = await pads(p);
    near(now[1], 250, 170, 'arrastado'); near(now[0], 41, 319, 'para na beira'); near(now[3], vw - 60, 150, 'dedo tirado pelo sistema');
    await drag(p, 0, 250, 170); now = await pads(p); assert(Math.hypot(now[0][0] - 250, now[0][1] - 170) > 78, 'um em cima do outro'); await drag(p, 0, 60, 290); await shot(p, 'botoes-livre'); now = await pads(p);
    await p.locator('#arranjo .principal').tap(); assert(await p.locator('#opcoes').evaluate(e => e.open), 'Pronto volta para Opções'); await shot(p, 'opcoes-botoes'); assert.match(await p.textContent('#opcoes-valor'), /Livre/);
    await p.reload(); await p.waitForSelector('.abrir-opcoes'); await p.tap('.abrir-opcoes'); await enter(p); assert.deepStrictEqual(await pads(p), now, 'guardado depois de reabrir'); await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert(await p.locator('#opcoes').evaluate(e => e.open), 'Esc volta para Opções'); await p.tap('#fechar-opcoes');
    // Uma música em cada arranjo, com setas, luas, slides e ligadas; pela pausa, os botões mudam sem perder a partida
    const said = [], play = async (q, kind) => {
      if (kind < 2) await reopen(q, { lanes: 4, botoes: kind });
      const name = ['fliperama', 'lado-a-lado', 'livre'][kind];
      await begin(q, 'Baião do Quintal', 'Expert', 4); await fingers(q); await at(q, 9000); await shot(q, `botoes-${name}-na-musica`); await at(q, 14000);
      const s = await stat(q), n = await q.evaluate(() => guitarrero.play.notes.filter(n => n.ms < guitarrero.now() - 400).length);
      assert(s.misses <= 1 + s.travadas.length && s.hits >= n - 2 - s.travadas.length, `${name}: ${JSON.stringify(s)}`); said.push(`${name} ${s.hits} de ${n}`);
    }, more = [await phone(844, 390), await phone(800, 360)];
    await Promise.all([play(p, 2), play(more[0], 0), play(more[1], 1)]);
    await p.evaluate(() => { window.halt = true; }); const hits = (await stat(p)).hits; await p.tap('#botao-pausa'); await p.waitForFunction(() => guitarrero.screen === 'pausa');
    await p.tap('[data-in~=pausa] .abrir-opcoes'); await enter(p); await pick(p, 'Voltar ao padrão'); assert.deepStrictEqual(await pads(p), first); assert.deepStrictEqual(await kept(p), [0, '']);
    await p.locator('#arranjo .principal').tap(); await p.tap('#fechar-opcoes'); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'pausa'); await p.click('[data-in=pausa] [data-foco]'); await p.waitForFunction(() => guitarrero.screen === 'jogo'); await p.waitForTimeout(100);      // o quadro seguinte é que alarga a tela
    assert.deepStrictEqual(await pads(p), first); await p.evaluate(() => { window.halt = false; }); await p.waitForFunction(h => guitarrero.play.hits > h + 2, hits, { timeout: 15000 });
    // Em pé se toca nos pinos: sem botões, e a linha some de Opções
    const up = more[0]; await up.setViewportSize({ width: 390, height: 844 }); await reopen(up, { up: true });
    await up.tap('.abrir-opcoes'); assert.strictEqual(await up.locator('#abrir-arranjo').evaluate(e => e.hidden), true, 'arranjo em pé'); await up.tap('#fechar-opcoes'); await begin(up, 'Baião do Quintal', 'Fácil', 4); assert.deepStrictEqual(await pads(up), []); await at(up, 3000); await shot(up, 'botoes-em-pe');
    for (const x of [p, ...more]) assert.deepStrictEqual(x.errors, []);
    return [p, `${said.join('; ')}; arrastar, guardar, reabrir, mudar pela pausa e voltar ao padrão`];
  },
  async arrastar() {                                        // combinações com dois dedos de verdade: aperta e arrasta
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await p.evaluate(() => { const parse = Response.prototype.json; Response.prototype.json = async function () {      // as músicas do projeto não têm combinação grande
      const j = await parse.call(this);
      if (/charts\//.test(this.url) && j.notes) { let last = 0; j.notes[3] = j.notes[3].filter(n => n[0] - last >= 1500 && (last = n[0])).map((n, i) => [n[0], 0, 0, 3, 15, (8 << i % 3) - 1, 63]); }
      return j;
    }; });
    await option(p, '#inicio', 'Luas');              // aqui a combinação é só de setas: com as luas, uma delas viraria dupla
    await begin(p, 'Baião do Quintal', 'Expert', 5);
    const dev = await p.context().newCDPSession(p), send = (type, pts) => dev.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    // O toque sai daqui e, com a máquina ocupada, pode chegar tarde: a página anota a hora da música em que cada um chegou. O que chegou a tempo tem de valer; o atrasado repete na nota seguinte
    await p.evaluate(() => { window.felt = []; for (const k of ['touchstart', 'touchend']) addEventListener(k, () => felt.push(guitarrero.now()), true); });
    const got = [], none = []; let late = 0, seen = false;
    const kinds = () => new Set(got.map(g => g[0]));
    while (got.length < 6 || kinds().size < 3 || none.length < 2) {              // nas duas últimas, só toca: não pode valer
      const drag = got.length < 6 || kinds().size < 3;
      assert(late < 14, `${late} toques atrasados`);
      await p.evaluate(() => { felt.length = 0; });
      const [ms, pts, pull] = await p.evaluate(() => {
        const n = guitarrero.play.notes.find(n => n.ms > guitarrero.now() + 400), k = Math.min(innerWidth / 640, innerHeight / 360);
        return [n.ms, [0, 1, 2, 3, 4].filter(l => n.mask >> l & 1).map(l => [innerWidth / 2 + (l - 2) * 60 * k, 325]), n.pull];
      });
      await p.waitForFunction(t => guitarrero.now() >= t - 40, ms, { polling: 5 });
      await send('touchStart', pts);
      if (!seen) { seen = true; await shot(p, 'arrastar'); await send('touchEnd', []); continue; }      // a foto para a tela no meio do arrasto: esta combinação não conta
      for (const d of drag ? [15, 40] : [4, 9]) await send('touchMove', pts.map(([x, y], s) => [x + (pull[s] === 1 ? d : pull[s] === 3 ? -d : 0) * (s ? -1 : 1), y + (pull[s] === 4 ? d : pull[s] === 2 ? -d : 0)]));
      await send('touchEnd', []);
      await p.waitForFunction(t => guitarrero.play.notes.find(n => n.ms === t).st % 3, ms);
      const [worth, st, [down, up]] = await p.evaluate(t => { const n = guitarrero.play.notes.find(n => n.ms === t); return [n.worth, n.st, felt]; }, ms);
      if (Math.abs(down - ms) > 90 || up - down > 200) { late++; continue; }
      (drag ? got : none).push([worth, st]);
    }
    assert.deepStrictEqual(kinds(), new Set([3, 4, 5]));
    assert.deepStrictEqual(none.map(g => g[1]), [2, 2]);
    assert(got.every(g => g[1] === 1), JSON.stringify(got));
    return [p, `${got.length} combinações de 3 a 5 notas com dois dedos`];
  },
  async 'luas no toque'() {                                 // o dedo aperta e dá a volta no botão; quem só aperta perde a nota
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await begin(p, 'Xote da Lua Cheia', 'Difícil', 4);
    const kinds = await p.evaluate(async () => {
      const { sideOf } = await import('./js/thumbs.js'), { wayOf } = await import('./js/moons.js');
      const g = guitarrero, cv = document.querySelector('#jogo'), did = new Set(), k = Math.min(innerWidth / 640, innerHeight / 360), list = g.moons.list;
      const ev = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      window.kept = [];
      const f = () => {
        if (g.screen !== 'jogo') return;
        g.play.rock = 500;                                  // só as luas são tocadas: a fogueira não pode apagar
        list.forEach((m, i) => {
          if (did.has(i) || g.now() < m.n.ms - 10) return;
          did.add(i);
          for (let l = 0; l < 4; l++) if (m.n.mask >> l & 1) {
            const x = innerWidth / 2 + (l - 1.5) * 66 * k, y = 325, id = 50 + i * 4 + l, t0 = performance.now(), all = (m.kind === 2 ? 330 : 160) * Math.PI / 180, way = wayOf(m.n.turn[sideOf(l, 4)]);
            ev('pointerdown', id, x, y);
            const go = () => { const q = Math.min(1, (performance.now() - t0) / 350); if (i !== 1) ev('pointermove', id, x + way * Math.sin(all * q) * 34, y - 34 + 34 * (1 - Math.cos(all * q))); if (q < 1) requestAnimationFrame(go); else setTimeout(() => ev('pointerup', id, x, y), 700); };
            requestAnimationFrame(go);
          }
        });
        requestAnimationFrame(f);
      };
      f();
      return list.map(m => m.n.turn.filter(t => t).length);
    });
    assert(kinds.join() === '1,1,2', `luas da música: ${kinds}`);
    // A foto trava a tela por mais de meio segundo numa máquina lenta: por isso as duas são da segunda lua, que é para perder mesmo
    const near = k => p.waitForFunction(k => { const m = guitarrero.moons; return m.i === k && m.next.n.ms - guitarrero.now() < 1100; }, k, { polling: 5, timeout: 60000 });
    await p.waitForFunction(() => /Meia-lua/.test(guitarrero.saying), null, { polling: 5, timeout: 60000 }); assert.strictEqual(await p.evaluate(() => guitarrero.moons.i), 0, 'o aviso vem antes da primeira');
    await near(1); await shot(p, 'lua-toque-vem');
    await p.waitForFunction(() => guitarrero.moons.hand || guitarrero.moons.i === 2, null, { polling: 5, timeout: 60000 }); await shot(p, 'lua-toque');
    await p.waitForFunction(() => guitarrero.moons.i === 3, null, { timeout: 60000 }); assert.strictEqual(await p.evaluate(() => guitarrero.moons.fire), 2, 'a dupla acende o fogo verde'); await shot(p, 'fogo-verde');
    assert.deepStrictEqual(await p.evaluate(() => guitarrero.moons.list.map(m => m.n.st)), [1, 2, 1], 'a volta vale, e só apertar perde a nota');
    return [p, 'a volta vale, as duas da dupla acendem o fogo verde, e só apertar perde a nota'];
  },
  async 'slide no toque'() {                                // o dedo aperta, segura e vai para o botão vizinho; quem fica parado perde a chegada
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await begin(p, 'Xote da Lua Cheia', 'Difícil', 4);
    const many = await p.evaluate(() => {
      const g = guitarrero, cv = document.querySelector('#jogo'), did = new Set(), k = Math.min(innerWidth / 640, innerHeight / 360), list = window.slides = g.play.notes.filter(n => n.to && !n.to.tie);
      const ev = (t, id, x) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: 325, bubbles: true, cancelable: true })), at = n => innerWidth / 2 + (Math.log2(n.mask) - 1.5) * 66 * k;
      const f = () => {
        if (g.screen !== 'jogo') return;
        g.play.rock = 500;                                  // só os slides são tocados: a fogueira não pode apagar
        list.forEach((n, i) => {
          if (did.has(i) || g.now() < n.ms - 10) return;
          did.add(i);
          const id = 80 + i, x0 = at(n), x1 = at(n.to);
          ev('pointerdown', id, x0);
          const go = () => { const q = Math.min(1, Math.max(0, (g.now() - n.ms) / (n.to.ms - n.ms))); if (i !== 1) ev('pointermove', id, x0 + (x1 - x0) * q); if (g.now() < n.to.ms + 150) requestAnimationFrame(go); else ev('pointerup', id, x0); };
          requestAnimationFrame(go);
        });
        requestAnimationFrame(f);
      };
      f();
      return list.length;
    });
    assert(many >= 3, `slides da música: ${many}`);
    await p.waitForFunction(() => slides[0].ms - guitarrero.now() < 350, null, { timeout: 60000, polling: 5 }); await shot(p, 'slide-vem');
    await p.waitForFunction(() => guitarrero.play.glide && guitarrero.now() > slides[0].ms + 150, null, { polling: 5 });
    assert.match(await p.evaluate(() => guitarrero.saying), /arraste até o anel/); await shot(p, 'slide');
    await p.waitForFunction(() => slides[2].to.st, null, { timeout: 60000 });
    assert.deepStrictEqual(await p.evaluate(() => slides.slice(0, 3).map(n => [n.st, n.to.st])), [[1, 1], [1, 2], [1, 1]], 'arrastar vale, e ficar parado perde só a chegada');
    return [p, 'arrastar até o vizinho vale sem apertar de novo; parado, perde só a chegada'];
  },
  async 'slide duplo'() {                                   // slide de acorde (#250): um dedo em cada mão, juntos; um só não chega
    const id = 'xote-da-lua-cheia', own = JSON.parse(fs.readFileSync(path.join(SONGS, `charts/${id}.json`))), list = [0, 1, 2].flatMap(i => [[6000 + i * 3000, 800, 0, 5, 5, 5, 5], [6900 + i * 3000, 400, 0, 5, 5, 5, 5]]);
    own.notes = [list, list, list, list]; own.moves = [0, 1, 2].map(i => [6000 + i * 3000, 6900 + i * 3000, 1, i % 2 ? -2 : 2]); delete own.parts;
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, before: q => { q.addInitScript(() => { localStorage.guitarrero = JSON.stringify({ ...JSON.parse(localStorage.guitarrero ?? '{}'), moon: false }); }); return q.route(`**/charts/${id}.json`, r => r.fulfill({ json: own })); } });
    await begin(p, 'Xote da Lua Cheia', 'Difícil', 4);
    const legs = await p.evaluate(async () => {
      const { legs } = await import('./js/thumbs.js'), g = guitarrero, cv = document.querySelector('#jogo'), k = Math.min(innerWidth / 640, innerHeight / 360), list = window.slides = g.play.notes.filter(n => n.to), did = new Set();
      const ev = (t, id, x) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: 325, bubbles: true, cancelable: true })), at = l => innerWidth / 2 + (l - 1.5) * 66 * k;
      const f = () => {
        if (g.screen !== 'jogo') return;
        list.forEach((n, i) => {
          if (did.has(i) || g.now() < n.ms - 10) return;
          did.add(i);
          legs(n.to).forEach(([a, b], s) => {
            const id = 80 + i * 2 + s; ev('pointerdown', id, at(a));
            const go = () => { const q = Math.min(1, Math.max(0, (g.now() - n.ms) / (n.to.ms - n.ms))); if (i !== 1 || !s) ev('pointermove', id, at(a) + (at(b) - at(a)) * q); if (g.now() < n.to.ms + 150) requestAnimationFrame(go); else ev('pointerup', id, at(b)); };
            requestAnimationFrame(go);
          });
        });
        requestAnimationFrame(f);
      };
      f();
      return list.map(n => legs(n.to).length);
    });
    assert.deepStrictEqual(legs, [2, 2, 2]);
    await p.waitForFunction(() => guitarrero.play.glide && guitarrero.now() > slides[0].ms + 300, null, { timeout: 60000, polling: 5 }); await shot(p, 'slide-duplo');
    await p.waitForFunction(() => slides[2].to.st, null, { timeout: 60000 });
    assert.deepStrictEqual(await p.evaluate(() => slides.map(n => [n.st, n.to.st, n.worth])), [[1, 1, 2], [1, 2, 2], [1, 1, 2]], 'os dois dedos chegam; com um só, perde a chegada');
    return [p, 'os dois polegares arrastam juntos; com um só, a chegada se perde'];
  },
  async 'ligadas no toque'() {                              // hammer-on: segura uma e bate na outra; pull-off: aperta as duas e solta a primeira
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, kept: { ...SEEN, graficos: 3 } });      // desenho mínimo e dedos fora do quadro: na máquina lenta do GitHub, o dedo soltava atrasado
    await begin(p, 'Baião do Quintal', 'Difícil', 4);
    const kinds = await p.evaluate(async () => {
      const { sideOf } = await import('./js/thumbs.js'), { wayOf } = await import('./js/moons.js');
      const g = guitarrero, cv = document.querySelector('#jogo'), k = Math.min(innerWidth / 640, innerHeight / 360), list = window.tied = g.play.notes.filter(n => n.to?.tie), seen = [0, 0, 0], todo = [];
      const ev = (t, id, l) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: innerWidth / 2 + (l - 1.5) * 66 * k, clientY: 325, bubbles: true, cancelable: true }));
      const lanes = m => [0, 1, 2, 3].filter(l => m >> l & 1);
      list.forEach((a, i) => {                              // a segunda de cada tipo, de propósito errada: solta cedo no hammer-on, não solta no pull-off
        const b = a.to, id = 90 + i * 4, bad = seen[b.tie]++ === 1, late = b.ms + 200;
        const [one] = lanes(a.mask & ~b.mask), [two] = lanes(b.mask);
        todo.push([a.ms, 'pointerdown', id, one], [b.tie === 1 ? bad ? a.ms + 50 : b.ms + 60 : bad ? late : b.ms, 'pointerup', id, one]);
        todo.push([b.tie === 1 ? b.ms : a.ms, 'pointerdown', id + 1, two], [late, 'pointerup', id + 1, two]);
      });
      todo.sort((x, y) => x[0] - y[0]);
      const f = () => { if (g.screen !== 'jogo') return clearInterval(clock); g.play.rock = 500; while (todo.length && g.now() >= todo[0][0]) ev(...todo.shift().slice(1)); }, clock = setInterval(f, 4);      // só as ligadas são tocadas: a fogueira não pode apagar
      f();
      return list.map(n => n.to.tie);
    });
    assert(kinds.filter(k => k === 1).length === 2 && kinds.filter(k => k === 2).length === 2, `ligadas da música: ${kinds}`);
    for (const [tie, name, how] of [[2, 'pull-off', /Solte na barra/], [1, 'hammer-on', /bata na outra/]]) {
      await p.waitForFunction(t => { const n = tied.find(n => n.to.tie === t); return guitarrero.now() > n.ms - 900; }, tie, { timeout: 60000, polling: 5 });      // a foto para o desenho por um instante: longe da hora de soltar
      await shot(p, `${name}-vem`);
      await p.waitForFunction(([t, how]) => { const n = tied.find(n => n.to.tie === t); if (new RegExp(how).test(guitarrero.saying)) return true; if (guitarrero.now() > n.to.ms + 1500) throw new Error(`sem o aviso ${how}`); }, [tie, how.source], { polling: 5 });
    }
    await p.waitForFunction(() => tied.every(n => n.to.st), null, { timeout: 60000 });
    for (const tie of [1, 2]) assert.deepStrictEqual(await p.evaluate(t => tied.filter(n => n.to.tie === t).map(n => [n.st, n.to.st]), tie), [[1, 1], [1, 2]], `ligada ${tie}: certa e errada; travadas: ${JSON.stringify(await p.evaluate(() => gaps.slice(-20)))}`);
    return [p, 'hammer-on e pull-off certos valem; soltar cedo, ou não soltar, perde só a segunda'];
  },
  async dupla() {                                           // duas janelas na mesma sala, com queda de conexão no meio
    const [a, b] = await Promise.all([open('?auto'), open('?auto')]);
    await together(a, b, 'dupla', 'Frevo do Saci', async () => {      // guitarra para quem criou, baixo para quem entrou
      await a.waitForFunction(() => /^Zeca.*: Guitarra, Médio, pronto.*Maria: Baixo, Médio, escolhendo/s.test(document.querySelector('#sala-gente').textContent), null, { timeout: 5000 });
      await shot(b, 'sala-partes');
      await a.setViewportSize({ width: 640, height: 360 }); await shot(a, 'sala-partes-640'); await a.setViewportSize({ width: 1280, height: 720 });
    });
    const parts = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json'))).songs.find(s => s.id === 'frevo-do-saci');
    assert.deepStrictEqual(await Promise.all([a, b].map(p => p.evaluate(() => guitarrero.play.notes.length))), [parts.notes[1], parts.parts.baixo.notes[1]]);
    await Promise.all([at(a, 9000), at(b, 9000)]);
    const gap = await Promise.all([a, b].map(p => p.evaluate(() => [guitarrero.now(), Date.now()])));
    const diff = Math.abs((gap[0][0] - gap[0][1]) - (gap[1][0] - gap[1][1]));
    assert(diff < 60, `largada com ${diff} ms de diferença`);
    await b.evaluate(() => guitarrero.net.ws.close());
    await at(b, 14000);
    // Numa máquina ocupada o robô perde uma nota ou outra: espera a sequência dos dois lados, em vez de olhar um instante qualquer
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.duo.souls.every(s => s.combo > 5), null, { timeout: 12000 }).catch(() => {})));
    const duo = await Promise.all([a, b].map(p => p.evaluate(() => ({ who: guitarrero.duo.who.map(w => `${w.name} ${w.part}`), hues: guitarrero.duo.hues, combo: guitarrero.duo.souls.map(s => s.combo), hit: performance.now() - guitarrero.duo.souls[1].hit }))));
    assert.deepStrictEqual(duo.map(d => d.who), [['Zeca guitarra', 'Maria baixo'], ['Maria baixo', 'Zeca guitarra']], 'cada um com o seu músico, o de cá primeiro');
    assert(duo[0].hues[0] === duo[1].hues[1] && duo.every(d => d.combo[0] > 5 && d.combo[1] > 5 && d.hit < 5000), `o músico da outra pessoa não acompanha: ${JSON.stringify(duo)}`);
    await shot(a, 'dupla'); await shot(b, 'dupla-outro');
    await a.setViewportSize({ width: 640, height: 360 }); await a.waitForTimeout(300); await shot(a, 'dupla-640'); await a.setViewportSize({ width: 1280, height: 720 });
    const m = await a.evaluate(() => [guitarrero.mate.online, guitarrero.mate.score, guitarrero.play.rock]);
    assert(m[0] && m[1] > 800 && m[2] > 600, `placar da outra pessoa: ${m}`);
    await Promise.all([a, b].map(p => p.waitForFunction(() => /dupla/.test(document.querySelector('#fim-titulo').textContent), null, { timeout: 70000 })));
    assert.match(await a.textContent('#fim-dupla'), /Zeca, guitarra.*Maria, baixo/s);
    await shot(a, 'dupla-fim');
    await a.click('#fim-voltar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    await a.click('#sala-sair');
    await song(a, 'Frevo do Saci');
    await pick(a, '#op-lanes', '6 cordas'); await pick(a, '#op-diff', 'Médio');
    await leaveSongs(a);
    await a.click('#abrir-ranking'); await a.click('#aba-turma'); await a.click('#ranking-jeito >> text=A dois');
    await a.waitForFunction(() => /Ninguém da turma/.test(document.querySelector('#ranking-vazio').textContent));      // na guitarra, só eu
    await a.click('#ranking-parte >> text=Baixo'); assert.strictEqual(await a.textContent('#ranking-parte [aria-pressed=true]'), 'Baixo');
    await a.locator('#ranking-lista tr').waitFor(); assert.match(await a.textContent('#ranking-lista'), /^1ºMaria[\d.]+%hoje$/, 'a outra pessoa entra na turma; o robô, não');
    await shot(a, 'recordes-turma');
    await a.click('#aba-global');
    await a.locator('#ranking-lista th').first().waitFor();
    const top = () => a.locator('#ranking-lista th').allTextContents();
    assert.deepStrictEqual(await top(), ['Maria'], 'o ranking do baixo só tem quem tocou baixo');
    await shot(a, 'ranking-baixo');
    await a.click('#ranking-parte >> text=Guitarra'); await a.locator('#ranking-lista th', { hasText: 'Zeca' }).waitFor();
    assert.deepStrictEqual(await top(), ['Zeca']);
    await shot(a, 'ranking');
    assert.deepStrictEqual(b.errors, []);
    return [a, `mesma música nas duas janelas (${diff.toFixed(0)} ms de diferença), queda e volta, cada um com o seu instrumento e o seu ranking`];
  },
  async 'guitarra e baixo'() {                              // a escolha na lista, o recorde e o ranking de cada instrumento, e música que só tem guitarra
    const id = 'coco-do-lobisomem', cat = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json'))).songs.find(s => s.id === id), chart = JSON.parse(fs.readFileSync(path.join(SONGS, cat.chart)));
    const p = await open('', { kept: { ...SEEN, name: 'Zeca', diff: 1, lanes: 4, best: { [`${id}/1/4/2`]: { score: 4321, stars: 5, pct: 99 }, [`${id}/1/4`]: { score: 99, stars: 2, pct: 50 } } } });
    await song(p, 'Coco do Lobisomem');
    assert.strictEqual(await partNow(p), 'Guitarra', 'sem escolher, é guitarra');
    assert.match(await p.textContent('#resumo'), /Recorde 4.321/, 'o recorde da guitarra é o de sempre');
    await shot(p, 'parte-guitarra');
    await p.click('#op-part [data-v=baixo]'); assert.strictEqual(await p.getAttribute('#menu', 'data-passo'), 'dificuldade', 'escolher o instrumento avança');
    assert.deepStrictEqual(await p.locator('#op-diff small').allTextContents(), cat.parts.baixo.notes.map(n => `${n} notas`), 'cada dificuldade diz quantas notas tem');
    assert.strictEqual(await partNow(p), 'Baixo');
    assert.match(await p.textContent('#resumo'), new RegExp(` ${cat.parts.baixo.notes[1]} notas`), 'o baixo começa sem recorde');
    assert.strictEqual(await p.locator('#lista [aria-current=true] small').textContent(), '', 'as estrelas da guitarra apareceram no baixo');
    await shot(p, 'parte-baixo');
    await p.setViewportSize({ width: 640, height: 360 }); await shot(p, 'parte-baixo-640');
    assert.deepStrictEqual(await tidy(p, '#perfil'), []);
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.click('#tocar'); await p.waitForFunction(() => guitarrero.screen === 'jogo');
    assert.deepStrictEqual(await p.evaluate(() => guitarrero.play.notes.map(n => n.ms)), chart.parts.baixo.notes[1].map(n => n[0]), 'as notas da partida são as do baixo');
    await p.evaluate(() => { guitarrero.play.auto = true; });
    await at(p, 9000); await shot(p, 'jogo-baixo');
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 70000 });
    await p.waitForFunction(() => /lugar no ranking/.test(document.querySelector('#fim-ranking').textContent), null, { timeout: 5000 });
    const { score, hits } = await stat(p), best = await p.evaluate(() => JSON.parse(localStorage.guitarrero).best);
    assert.strictEqual(hits, cat.parts.baixo.notes[1]);
    assert.deepStrictEqual([best[`${id}~0.baixo/1/4/2`].score, best[`${id}/1/4/2`].score, best[`${id}/1/4`].score], [score, 4321, 99]);
    // Música só com guitarra: a escolha some; voltando a uma com baixo, o baixo continua escolhido
    const f = await (await p.context().newPage()), only = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json')));
    delete only.songs.find(s => s.id === 'frevo-do-saci').parts;
    await f.route('**/data/catalog.json', r => r.fulfill({ json: only }));
    await f.goto(p.url()); await f.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await song(f, 'Frevo do Saci');
    assert.strictEqual(await partNow(f), 'Guitarra'); assert.strictEqual(await f.locator('#op-part [data-v=baixo]').count(), 0, 'escolha numa música sem baixo');
    assert.match(await f.textContent('#resumo'), /84 notas/);
    await song(f, 'Coco do Lobisomem');
    assert.strictEqual(await partNow(f), 'Baixo');
    // Servidor de antes disto: não confirma o instrumento, e o placar não vai parar no ranking da guitarra; o ranking do baixo avisa
    await f.evaluate(() => {
      const { net } = guitarrero, on = net.on, say = net.send; window.sent = [];
      net.on = (t, m) => { if (t !== 'begin') { delete m?.part; m?.players?.forEach(q => delete q.part); on(t, m); } };
      net.send = m => { sent.push(m.t); say.call(net, m); };
    });
    await f.click('#tocar'); await f.waitForFunction(() => guitarrero.screen === 'jogo');
    await f.evaluate(() => { guitarrero.play.auto = true; });
    await f.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 70000 });
    assert.deepStrictEqual(await f.evaluate(() => sent.filter(t => t === 'begin' || t === 'score')), ['begin']);
    await f.click('#fim-recordes'); await f.click('#aba-global');
    await f.waitForFunction(() => /ainda não tem ranking deste instrumento/.test(document.querySelector('#ranking-vazio').textContent), null, { timeout: 5000 });
    return [p, `${hits} notas do baixo; recorde, ranking e música sem baixo; servidor antigo não mistura`];
  },
  async 'músico da frente'() {                              // no baixo, o baixista vai para o microfone, espera lá na pausa e volta no menu; as contas estão em folk_test.mjs
    const x = (q, w) => q.evaluate(w => { const [a, , b] = guitarrero.crowd.box(w); return a + b / 2; }, w);
    let last;
    for (const calm of [false, true]) {
      const p = last = await open('?auto', { kept: { ...SEEN, diff: 1, lanes: 4, calm, inst: { 'coco-do-lobisomem': 'baixo' } } });
      await p.waitForFunction(() => guitarrero.crowd.box(0));
      const mic = await x(p, 0), seat = await x(p, 1);
      await song(p, 'Coco do Lobisomem');
      if (await partNow(p) !== 'Baixo') await p.click('#op-part [data-v=baixo]');
      await p.click('#tocar'); await p.waitForFunction(() => guitarrero.screen === 'jogo');
      await at(p, 6000); await shot(p, calm ? 'baixista-calmo' : 'baixista');
      await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'pausa'); await p.waitForTimeout(200);
      assert(Math.abs(await x(p, 1) - mic) < 40 && Math.abs(await x(p, 0) - seat) < 40, `baixista em ${await x(p, 1)}, microfone em ${mic}; cantor em ${await x(p, 0)}, canto em ${seat}`);
      assert.deepStrictEqual(p.errors, []);
    }
    return [last, 'o baixista no microfone e o cantor no lugar dele, com e sem menos movimento'];
  },
  async 'câmera do quintal'() {                             // chega perto no solo e volta; parada (o desligado de antes) ou em menos movimento, nunca; no plano fixo da fogueira, fica. As contas estão em lens_test.mjs
    const spy = p => p.addInitScript(() => {                // o que a página pede à lente da cena
      const make = WebAssembly.instantiate.bind(WebAssembly); window.lens = [];
      WebAssembly.instantiate = async (...a) => { const r = await make(...a), e = r.instance?.exports; return e?.closeup ? { instance: { exports: { ...e, closeup: k => { lens.push(k - 4096); e.closeup(k); }, gaze: k => { window.gaze = k; e.gaze(k); } } } } : r; };
    });
    const runs = await Promise.all([{}, { cam: false }, { calm: true }, { cam: 3 }].map(async (o, i) => {
      const p = await open('?auto', { before: spy, kept: { ...SEEN, diff: 2, lanes: 4, ...o } });
      await begin(p, 'Frevo do Saci', 'Difícil', 4);
      await at(p, 20500); await shot(p, `camera-${['solo', 'parada', 'calmo', 'fogueira'][i]}`);
      await at(p, 25500);
      return { p, ...await p.evaluate(() => ({ most: Math.max(...lens), last: lens.at(-1), gaze: window.gaze, slow: guitarrero.detail > 1 || !guitarrero.yardGL() })) };
    }));
    assert.deepStrictEqual(runs.slice(0, 3).map(r => r.last), [0, 0, 0], 'não abriu de volta'); assert(runs[3].slow || runs[3].last === 1024 && runs[3].gaze === 1, `plano fixo: ${runs[3].last}, ${runs[3].gaze}`);
    assert(runs[0].most === 1024 || runs[0].slow, `a câmera chegou a ${runs[0].most}`); assert.deepStrictEqual([runs[1].most, runs[2].most], [0, 0]);
    for (const r of runs.slice(1)) assert.deepStrictEqual(r.p.errors, []);
    return [runs[0].p, runs[0].slow ? 'máquina lenta: parada, como deve' : 'perto no solo, de volta depois; parada quando a pessoa quer'];
  },
  async voz() {                                             // ligação direta entre duas páginas, com microfone falso (um bipe por segundo)
    const [a, b] = await Promise.all([open('?auto'), open('?auto')]), tap = (p, sel) => p.locator('#voz ' + sel).click();
    const link = (p, how) => p.waitForFunction(h => guitarrero.voice.how === h, how, { timeout: 20000 });
    const says = (p, on) => p.waitForFunction(v => guitarrero.voice.talk.says.hear?.includes(v), String(on), { timeout: 5000 });
    for (const p of [a, b]) { await names(p); await p.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.asked = 0; navigator.mediaDevices.getUserMedia = o => { asked++; return g(o); }; }); }
    await together(a, b, 'duelo', 'Frevo do Saci', async () => {
      await Promise.all([link(a, 'direta'), link(b, 'direta')]);        // ninguém clicou em nada de voz, e o microfone não foi pedido
      for (const p of [a, b]) assert.deepStrictEqual(await p.evaluate(() => [asked, guitarrero.voice.conf.mode, guitarrero.voice.talk.mic ?? null, document.querySelector('#falar').hidden]), [0, 'off', null, true]);
      assert.match(await a.textContent('#sala-voz'), /a outra pessoa pode ver o endereço da sua internet/);
      await shot(a, 'sala-voz');
      await a.click('#abrir-voz');
      await tap(a, '[data-modo=ptt]');
      await a.waitForFunction(() => guitarrero.voice.talk.mic);
      await b.waitForTimeout(1500);
      assert.strictEqual(await b.evaluate(() => /true/.test(guitarrero.voice.talk.says.hear ?? '')), false, 'som passou sem apertar para falar');
      await shot(a, 'voz');
      await a.click('#fechar-voz');
      await a.keyboard.down('v'); await says(b, true);      // b ouve sem nunca ter aberto o microfone
      assert.deepStrictEqual(await b.evaluate(() => [asked, guitarrero.voice.talk.audio.muted, guitarrero.voice.talk.audio.paused]), [0, false, false]);
      await b.locator('#sala-gente .falando').waitFor();
      await a.keyboard.up('v'); await says(b, false);
      // Desligar só fecha o microfone: a ligação fica de pé, e ligar de novo não a refaz
      await a.evaluate(() => { window.first = guitarrero.voice.talk.pc; });
      await a.click('#abrir-voz'); await tap(a, '[data-modo=off]');
      assert.deepStrictEqual(await a.evaluate(() => [guitarrero.voice.talk.mic, guitarrero.voice.how, first === guitarrero.voice.talk.pc]), [null, 'direta', true]);
      await tap(a, '[data-modo=auto]');
      await a.waitForFunction(() => guitarrero.voice.talk.gate.open); await says(b, true);
      await a.locator('#voz-limiar').fill('-15');           // o bipe falso fica abaixo do limiar mais alto?
      const loud = await a.evaluate(async () => { let m = -90; const t = guitarrero.voice.talk; for (let i = 0; i < 100; i++) { t.meter.getFloatTimeDomainData(t.buf); m = Math.max(m, 10 * Math.log10(t.buf.reduce((s, v) => s + v * v, 0) / t.buf.length + 1e-9)); await new Promise(r => setTimeout(r, 20)); } return m; });
      if (loud < -15) { await says(b, false); await b.waitForTimeout(1300); assert(!await b.evaluate(() => /true/.test(guitarrero.voice.talk.says.hear)), 'abaixo do limiar, não passa'); }
      await a.locator('#voz-limiar').fill('-60');
      await says(b, true);
      const sdp = await b.evaluate(() => guitarrero.voice.talk.pc.remoteDescription.sdp);
      for (const x of ['usedtx=1', 'useinbandfec=1', 'maxaveragebitrate=28000']) assert(sdp.includes(x), x);
      await b.click('#abrir-voz'); await tap(b, '[data-voz=vmute]');
      await b.waitForFunction(() => guitarrero.voice.talk.audio.muted);
      await says(b, false); await says(b, true);            // silenciada, o sinal de quem fala continua
      // "Voz nas salas" desligada: nada de ligação dos dois lados, e o microfone não abre; religada, volta sozinha
      await tap(b, '[data-voz=vroom]');
      await b.waitForFunction(() => !guitarrero.voice.talk.pc && guitarrero.voice.how === 'fechada'); await link(a, 'espera');
      assert(await b.locator('#voz [data-modo=ptt]').isDisabled() && !await a.evaluate(() => guitarrero.voice.talk.pc));
      await shot(b, 'voz-desligada');
      await tap(b, '[data-voz=vroom]');
      await Promise.all([link(a, 'direta'), link(b, 'direta')]);
      assert.strictEqual(await b.evaluate(() => asked), 0);
      await a.locator('[data-filtro=lobisomem]').click();   // a partida segue com o filtro ligado
      await b.waitForFunction(() => /voz de Lobisomem/.test(document.querySelector('#sala-voz').textContent));
      await b.click('#fechar-voz'); await a.click('#fechar-voz');
    });
    await Promise.all([at(a, 9000), at(b, 9000)]);
    const m = await a.evaluate(() => [guitarrero.ghost.n, guitarrero.now() - guitarrero.ghost.at, guitarrero.mate.score, guitarrero.match.slip]), slipB = await b.evaluate(() => guitarrero.match.slip);
    assert(m[2] > 500 && m[1] < 400, `placar pela ligação direta: ${m}`);
    assert(Math.abs(m[3] - slipB) < 60, `músicas separadas por ${m[3] - slipB} ms`);
    await b.waitForFunction(() => guitarrero.mate.talking && guitarrero.mate.voice === 'Lobisomem', null, { timeout: 5000 });
    await shot(b, 'voz-partida-quem-ouve'); await shot(a, 'voz-partida');
    const key = await a.evaluate(() => { const r = document.querySelector('#falar').getBoundingClientRect(); return [document.querySelector('#falar').classList.contains('falando'), Math.round(r.width), Math.round(r.height)]; });
    assert(key[0] && key[1] < 130 && key[2] < 90, `falando, o botão da voz não cobre a esteira: ${key}`);
    await a.click('#filtro'); await b.waitForFunction(() => guitarrero.voice.mask === 'Saci');         // trocar sem sair da música
    const use = await a.evaluate(async () => { const f = async () => { const s = [...(await guitarrero.voice.talk.pc.getStats()).values()], o = s.find(x => x.type === 'outbound-rtp'); return [o.bytesSent + o.headerBytesSent, performance.now()]; }; const x = await f(); await new Promise(r => setTimeout(r, 4000)); const y = await f(); return (y[0] - x[0]) * 8 / (y[1] - x[1]); });
    assert(use < 45, `voz gastando ${use} kbps`);
    // Quadros por segundo com o filtro ligado e com o microfone fechado, na mesma partida
    const fps = () => a.evaluate(() => new Promise(ok => { const t0 = performance.now(); let n = 0; const f = t => { n++; if (t - t0 < 3000) requestAnimationFrame(f); else ok(n * 1000 / (t - t0)); }; requestAnimationFrame(f); }));
    const heavy = await fps(); await a.evaluate(() => guitarrero.voice.talk.set({ mode: 'off' })); const light = await fps();
    assert(heavy > light * 0.8, `a voz com filtro derrubou os quadros: ${heavy.toFixed(0)} contra ${light.toFixed(0)}`);
    await b.evaluate(() => guitarrero.voice.talk.pc.close());                          // cai a ligação: o servidor segura o placar
    const n = await a.evaluate(() => guitarrero.ghost.n);
    await a.waitForTimeout(1500);
    assert(await a.evaluate(() => guitarrero.ghost.n) > n + 5, 'sem a ligação direta, o servidor não assumiu');
    await a.evaluate(() => guitarrero.voice.talk.set({ mode: 'ptt' })); await a.waitForFunction(() => guitarrero.voice.talk.mic);
    await b.evaluate(() => guitarrero.net.leave());
    await a.waitForFunction(() => !guitarrero.voice.talk.mic && guitarrero.voice.conf.mode === 'off' && !guitarrero.voice.talk.pc, null, { timeout: 5000 });    // sem a outra pessoa, o microfone fecha
    assert.deepStrictEqual(b.errors, []);
    return [a, `liga sem clique e sem microfone, silenciar e desligar, ${use.toFixed(0)} kbps falando, ${heavy.toFixed(0)} quadros/s com filtro e ${light.toFixed(0)} sem voz, músicas a ${Math.abs(m[3] - slipB).toFixed(0)} ms, e o servidor assume na queda`];
  },
  async 'filtros de voz'() {                                  // o código do filtro fora do navegador e, nele, com um tom conhecido no lugar do microfone
    const a = await open('?auto', { before: tone }), b = await open('?auto', { before: tone });
    const pcm = await a.evaluate(async b => { const c = new OfflineAudioContext(1, 48000, 48000), d = await c.decodeAudioData(Uint8Array.from(b).buffer); return [...d.getChannelData(0)]; }, [...fs.readFileSync(path.join(ROOT, 'assets/sfx/go.mp3'))]);       // a voz da casa, sem filtro
    await new Promise((ok, no) => {                          // noutro processo: são segundos de conta, e o servidor das salas mora neste
      const j = require('node:child_process').spawn(process.execPath, [path.join(__dirname, 'filters_test.mjs'), '-'], { stdio: ['pipe', 'ignore', 'pipe'] });
      let bad = ''; j.stderr.on('data', d => { bad += d; }); j.on('close', c => c ? no(new Error(bad)) : ok()); j.stdin.end(Buffer.from(Float32Array.from(pcm).buffer));
    });
    await names(a);
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    // "Ouvir como fico", ainda sozinho na sala: abre o microfone, solta, toca só aqui
    await a.click('#abrir-voz'); await a.click('[data-filtro=saci]');
    assert.strictEqual(await a.evaluate(() => asked), 0);
    await a.click('#voz-ouvir'); await a.waitForFunction(() => /Fale agora/.test(document.querySelector('#voz-ouvir').textContent));
    await shot(a, 'voz-ouvir');
    await a.waitForFunction(() => /Você fica assim/.test(document.querySelector('#voz-ouvir').textContent), null, { timeout: 6000 });
    assert.deepStrictEqual(await a.evaluate(() => [asked, live(), guitarrero.voice.talk.pc ?? null]), [1, 0, null], 'o microfone tinha de estar solto quando a voz toca');
    await a.waitForFunction(() => /Ouvir como fico/.test(document.querySelector('#voz-ouvir').textContent), null, { timeout: 6000 });
    await a.click('#voz-ouvir'); await a.waitForFunction(() => live() === 1); await a.click('#fechar-voz');          // fechar a tela para a gravação
    await a.waitForFunction(() => live() === 0 && !guitarrero.voice.talk.trial);
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    for (const p of [a, b]) await p.waitForFunction(() => guitarrero.voice.how === 'direta', null, { timeout: 20000 });
    await a.click('#abrir-voz'); await a.click('#voz [data-modo=ptt]');
    await a.waitForFunction(() => guitarrero.voice.talk.box);
    await a.evaluate(() => { const t = guitarrero.voice.talk; t.press(true); window.sdp = t.pc.localDescription.sdp; window.first = t.pc; t.pc.onsignalingstatechange = () => { window.again = true; }; });
    // Do outro lado da ligação, com Opus e tudo: 300 Hz viram o tom de cada filtro. E o atraso a mais até a trilha que é enviada
    // Uma travada da máquina enche a fila de entrada do navegador, e ela não esvazia mais: medir de novo dá o mesmo. Reabrir o microfone começa outra fila; filtro atrasado de verdade reprova nas três
    const reopen = async () => { await a.evaluate(() => { const t = guitarrero.voice.talk; return t.set({ clean: !t.conf.clean }); }); await a.waitForFunction(() => guitarrero.voice.talk.box?.open, null, { timeout: 8000 }); await a.waitForTimeout(500); };
    const seen = {}, late = {};
    for (const [id, want] of [['normal', 300], ['lobisomem', 198], ['saci', 450], ['papagaio', 396], ['alma', 300], ['et', 336], ['boitata', 240], ['radio', 300]]) {
      await a.click(`[data-filtro=${id}]`);
      await b.waitForFunction(n => (guitarrero.voice.mask || 'normal') === n, id === 'normal' ? id : await a.textContent(`[data-filtro=${id}] span`));
      await b.waitForTimeout(700);
      seen[id] = await b.evaluate(first => heard(guitarrero.voice.talk.receiver.track, first), id === 'radio');
      assert(Math.abs(seen[id] / want - 1) < 0.08, `${id}: do outro lado chegou ${seen[id]} Hz, esperava ${want}`);
      if (id === 'normal') continue;
      // Passou do teto, mede de novo até duas vezes, com o microfone reaberto. Filtro mais lento de verdade passa do teto nas três
      const got = [];
      do { if (got.length) await reopen(); got.push(await a.evaluate(() => behind(guitarrero.voice.talk.mic, guitarrero.voice.talk.box.track))); } while (!(got.at(-1) > -5 && got.at(-1) <= 40) && got.length < 3);
      late[id] = got.at(-1); assert(late[id] > -5 && late[id] <= 40, `${id}: ${got.join(', ')} ms a mais`);
    }
    assert(await a.evaluate(() => first === guitarrero.voice.talk.pc && !window.again && sdp === guitarrero.voice.talk.pc.localDescription.sdp), 'trocar de filtro renegociou a ligação');
    await shot(a, 'voz-filtros');
    await a.setViewportSize({ width: 780, height: 360 }); await shot(a, 'voz-celular'); await a.setViewportSize({ width: 1280, height: 720 });
    // Soltou o botão: a Alma penada ainda ecoa, e depois a trilha cala
    await a.click('[data-filtro=alma]'); await a.waitForTimeout(400); await a.evaluate(() => guitarrero.voice.talk.press(false)); await a.waitForTimeout(500);
    assert(await a.evaluate(() => guitarrero.voice.talk.box.track.enabled), 'o eco foi cortado'); await a.waitForFunction(() => !guitarrero.voice.talk.box.track.enabled, null, { timeout: 3000 });
    // Gravando para ouvir, nada vai para a outra pessoa
    await a.evaluate(() => guitarrero.voice.talk.press(true)); await b.waitForFunction(() => /true/.test(guitarrero.voice.talk.says.hear));
    await a.click('#voz-ouvir'); await b.waitForFunction(() => /false/.test(guitarrero.voice.talk.says.hear), null, { timeout: 4000 });
    await b.waitForTimeout(3000); assert(/false/.test(await b.evaluate(() => guitarrero.voice.talk.says.hear)), 'a gravação de teste foi parar no outro lado'); await a.click('#voz-ouvir');
    // O filtro quebra no meio: a voz segue, normal, e a pessoa é avisada
    await a.evaluate(() => guitarrero.voice.talk.box.node.onprocessorerror());
    await a.waitForFunction(() => guitarrero.voice.talk.using === 0 && /não faz os filtros/.test(document.querySelector('#voz-aviso').textContent));
    await b.waitForFunction(() => !guitarrero.voice.mask); await b.waitForTimeout(500);
    assert(Math.abs(await b.evaluate(() => heard(guitarrero.voice.talk.receiver.track)) - 300) < 10);
    // Aparelho sem AudioWorklet: só a voz normal, sem filtro à vista
    const c = await open('?auto', { before: async p => { await tone(p); await p.addInitScript(() => { delete window.AudioWorkletNode; localStorage.guitarrero = JSON.stringify({ ...JSON.parse(localStorage.guitarrero), vfx: 'saci' }); }); } });
    await b.click('#sala-sair'); await a.waitForFunction(() => guitarrero.voice.conf.mode === 'off');
    await c.click('#abrir-dupla'); await c.fill('#apelido', 'Bento'); await c.fill('#codigo', await a.textContent('#sala-codigo')); await c.getByRole('button', { name: 'Entrar' }).click();
    await c.waitForFunction(() => guitarrero.voice.how === 'direta', null, { timeout: 20000 });
    await c.click('#abrir-voz'); assert(!await c.locator('#voz-filtros').isVisible() && !await c.locator('#voz-ouvir').isVisible());
    await c.click('#voz [data-modo=ptt]'); await c.waitForFunction(() => guitarrero.voice.talk.mic); await c.evaluate(() => guitarrero.voice.talk.press(true)); await a.waitForTimeout(700);
    assert(Math.abs(await a.evaluate(() => heard(guitarrero.voice.talk.receiver.track)) - 300) < 10);
    assert.deepStrictEqual([...b.errors, ...c.errors], []);
    a.errors = a.errors.filter(e => !/filtro/.test(e));
    return [a, `300 Hz chegam como ${Object.values(seen).join(', ')}; no navegador, até ${Math.max(...Object.values(late))} ms a mais (${Object.entries(late).map(x => x.join(' ')).join(', ')}); ouvir como fico só aqui; sem suporte, voz normal`];
  },
  async 'voz do aplicativo'() {                               // a página que o Android abre no WebView, na origem e com a política dela, conversando com a web
    const a = await open('?auto');
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    const { said, lost, ws, run, got, p: page } = await talker(`ws://127.0.0.1:${srv.port}`, { t: 'join', name: 'Chico', room: await a.textContent('#sala-codigo') });
    await got('direta', m => m.how === 'direta');
    assert((await got('endereço', m => m.t === 'addr')).shown);
    await run({ k: 'set', o: { mode: 'auto', level: -60, filter: 1 } });
    await a.waitForFunction(() => guitarrero.voice.talk.says.hear?.includes('true') && guitarrero.voice.mask === 'Lobisomem', null, { timeout: 8000 });      // o filtro também carrega ali
    await run({ k: 'hear', on: true }); await got('gravando', m => m.t === 'trial' && m.how === 'grava'); await run({ k: 'hear', on: false }); await got('parou', m => m.t === 'trial' && m.how === '');
    assert(!said.some(m => m.t === 'hear' && m.on));
    // Cantando na sala (#76), a voz vem do microfone do jogo, aos pedaços de 20 ms, e chega do outro lado com a folga combinada; no fim, silêncio
    await run({ k: 'set', o: { mode: 'off' } }); await run({ k: 'sing', on: true }); await a.evaluate(() => guitarrero.voice.hold(new Map([[undefined, 200]])));
    const loud = () => a.evaluate(async () => { const c = (await import('/js/sound.js')).context(), n = c.createAnalyser(), b = new Float32Array(2048); let top = 0; c.createMediaStreamSource(guitarrero.voice.talk.audio.srcObject).connect(n); for (let i = 0; i < 60; i++) { n.getFloatTimeDomainData(b); top = Math.max(top, ...b.map(Math.abs)); await new Promise(r => setTimeout(r, 20)); } return top; });
    await page.evaluate(() => { let k = 0; const t0 = performance.now(); window.feed = setInterval(() => { while (k * 20 < performance.now() - t0) { const b = new Int16Array(882).map((_, i) => 12000 * Math.sin(2 * Math.PI * 440 * (k * 882 + i) / 44100)); pcm(btoa(String.fromCharCode(...new Uint8Array(b.buffer)))); k++; } }, 10); });
    await a.waitForTimeout(1200); const sung = await loud(); assert(sung > 0.15, `a voz de quem canta não chegou: ${sung}`); assert.strictEqual(await a.evaluate(() => guitarrero.voice.talk.receiver.jitterBufferTarget > 100), true);
    await run({ k: 'sing', on: false }); await page.evaluate(() => clearInterval(feed)); await a.evaluate(() => guitarrero.voice.hold(null)); await a.waitForTimeout(700); assert(await loud() < 0.02, 'a voz continuou depois da música'); assert.strictEqual(await a.evaluate(() => guitarrero.voice.talk.receiver.jitterBufferTarget), null);
    await a.click('#abrir-voz'); await a.locator('#voz [data-modo=ptt]').click(); await a.waitForFunction(() => guitarrero.voice.talk.mic); await a.click('#fechar-voz');
    await a.keyboard.down('v'); await got('fala', m => m.t === 'hear' && m.on); await a.keyboard.up('v');
    await a.evaluate(() => guitarrero.voice.state('7,100,200,3,1,500'));
    assert.strictEqual((await got('placar', m => m.t === 'state')).s, '7,100,200,3,1,500');
    assert(await a.evaluate(() => guitarrero.memes.near({ f: 'galo.mp3', title: 'Galo' }))); assert.deepStrictEqual(await got('meme', m => m.e === 'meme'), { t: 'files', e: 'meme', f: 'galo.mp3', title: 'Galo' });
    await run({ k: 'meme', f: 'bode.mp3', title: 'Bode' }); await a.locator('#meme-pede').waitFor(); assert.match(await a.textContent('#meme-pede'), /Bode.*Chico mandou um meme/s); await a.click('#meme-nao');
    ws.close();
    assert.deepStrictEqual(lost, []);
    return [a, 'abre na origem do WebView, liga sozinha, fala com filtro, escuta e passa o placar'];
  },
  async 'voz com a versão 0.20'() {                           // quem ainda não atualizou: lá, a ligação só abre quando a pessoa liga a voz
    const a = await open('?auto');
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    const { lost, run, got, said } = await talker(`ws://127.0.0.1:${srv.port}`, { t: 'join', name: 'Chico', room: await a.textContent('#sala-codigo') }, false, true);
    await got('convite', m => m.how === 'convite');          // o aparelho antigo vê que a outra pessoa está disponível
    assert.deepStrictEqual(await a.evaluate(() => [guitarrero.voice.how, !!guitarrero.voice.talk.pc]), ['espera', false]);
    await run({ k: 'set', o: { mode: 'auto', level: -60, agreed: true } });
    await got('direta', m => m.how === 'direta');
    await a.waitForFunction(() => guitarrero.voice.talk.says.hear?.includes('true'), null, { timeout: 8000 });        // ouve sem abrir o microfone
    assert.strictEqual(await a.evaluate(() => guitarrero.voice.talk.mic ?? null), null);
    await a.click('#abrir-voz'); await a.click('[data-filtro=alma]'); await a.click('#voz [data-modo=ptt]'); await a.waitForFunction(() => guitarrero.voice.talk.using === 4); await a.click('#fechar-voz');
    await a.keyboard.down('v'); await got('fala', m => m.t === 'hear' && m.on); await a.keyboard.up('v');
    const from = said.length;
    await run({ k: 'set', o: { mode: 'off' } }); await a.waitForFunction(() => guitarrero.voice.how === 'espera');
    await run({ k: 'set', o: { mode: 'ptt', agreed: true } }); await got('de novo', m => m.how === 'direta', from);
    assert.deepStrictEqual(lost, []);
    return [a, 'convite, ligação, fala com filtro, desligar e ligar de novo'];
  },
  async torneio() {                                          // entre amigos, num servidor só dele: código, roda, queda na espera, chave, plateia e outra vez
    (await import('./cup_test.mjs')).check();
    const { start } = await import('../server/index.js'), { openDb } = await import('../server/db.js');
    const s = await start({ port: 0, db: await openDb('file::memory:'), cup: { rules: { rest: 5000 } } }), at = `servidor=http://127.0.0.1:${s.port}`, bots = [], text = (p, id, re) => p.waitForFunction(([id, re]) => new RegExp(re).test(document.querySelector(id).textContent), [id, re], { timeout: 90000 });
    try {
      const [a, b, c] = [await open(`?auto&${at}`), await open(`?${at}`, { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }), await open(`?${at}`, { viewport: { width: 390, height: 844 } })], neat = async (p, what) => assert.deepStrictEqual((await neatly(p, '#torneio')).filter(x => !/botoes/.test(x)), [], what);       // os botões ficam presos embaixo, por cima do que rola
      await shot(a, 'torneio-menu');
      for (const p of [a, b, c]) { await p.click('#abrir-torneio'); await p.click('#torneio-amigos'); await text(p, '#torneio-fala', 'Abra um torneio'); }
      await shot(b, 'torneio-amigos'); await neat(b, 'abrir ou entrar');
      await a.fill('#torneio-nome', 'Zeca'); await a.click('#torneio-abrir'); await text(a, '#torneio-fala', 'Passe o código [A-Z]{4}');
      const code = await a.evaluate(() => guitarrero.cups.cup.code), cup = s.cups.all.get(code), join = async (p, name) => { await p.fill('#torneio-nome', name); await p.fill('#torneio-letras', code.toLowerCase()); await p.click('#torneio-codigo button'); };
      assert(await a.locator('#torneio-comecar').isDisabled(), 'sozinho não começa');
      await join(b, 'zeca'); await text(b, '#torneio-aviso', 'Já tem alguém com esse nome');
      await join(b, 'Maria'); await text(b, '#torneio-fala', 'Esperando Zeca começar');
      for (const name of ['Chico', 'Rosa']) {                 // dois que largam e apagam a fogueira
        const w = new WebSocket(`ws://127.0.0.1:${s.port}`), say = m => w.send(JSON.stringify(m)); bots.push(w);
        w.onopen = () => say({ t: 'cup-enter', name, pic: 'saci', code });
        w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'load') say({ t: 'loaded' }); if (m.t === 'go') setTimeout(() => say({ t: 'end', score: 0, hits: 0, misses: 9, best: 0, failed: true }), 9000); };
      }
      await a.waitForFunction(() => document.querySelectorAll('#torneio-gente li').length === 4);
      await a.selectOption('#torneio-ajuste select', 'frevo-do-saci'); await b.waitForFunction(() => document.querySelector('#torneio-ajuste select').value === 'frevo-do-saci');
      assert(await b.locator('#torneio-ajuste select').isDisabled() && await b.locator('#torneio-comecar').isHidden(), 'só quem abriu manda');
      for (const p of [a, b]) await neat(p, 'na roda');
      await shot(a, 'torneio-roda'); await shot(b, 'torneio-roda-celular');
      await a.evaluate(() => guitarrero.net.ws.close());      // caiu na espera: volta sozinho para o mesmo lugar
      await a.waitForFunction(() => guitarrero.net.open && guitarrero.cups.cup?.people[guitarrero.cups.cup.you]?.on);
      assert.strictEqual(cup.people.length, 4);
      await a.waitForFunction(() => guitarrero.cups.cup.you === guitarrero.cups.cup.boss); await a.click('#torneio-comecar');
      await join(c, 'Vó');                                     // chegou depois: assiste
      await a.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 1500, null, { timeout: 40000 });
      assert.strictEqual(await a.evaluate(() => guitarrero.voice.talk?.room ?? null), null, 'torneio não liga voz');
      await c.waitForFunction(() => document.querySelectorAll('#torneio-chave .valendo .ponteiro').length > 0, null, { timeout: 20000 });
      await neat(c, 'chave ao vivo'); await shot(c, 'torneio-chave-em-pe'); await shot(a, 'torneio-partida');
      await a.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 60000 }); await shot(a, 'torneio-venceu');
      assert.match(await a.textContent('#fim-titulo'), /Você venceu/); assert(await a.locator('#fim-sair-sala').isHidden());
      await a.click('#fim-voltar'); await shot(a, 'torneio-espera');
      await text(a, '#torneio-fala', 'Você venceu o torneio'); assert.strictEqual(await a.locator('#torneio-podio li').count(), 4);
      await text(b, '#torneio-fala', 'Zeca venceu o torneio'); assert.match(await b.textContent('#torneio-mais'), /Você ficou em [23]º lugar/);
      assert(!await a.evaluate(() => guitarrero.vida.prize.got.includes('torneio')), 'entre amigos não vale prêmio');
      for (const [p, n] of [[a, 'torneio-fim'], [b, 'torneio-fim-celular'], [c, 'torneio-fim-em-pe']]) { await neat(p, n); await shot(p, n); }
      await a.click('#torneio-denovo'); await text(c, '#torneio-fala', 'Vai começar outro torneio'); await c.click('#torneio-entrar'); await text(c, '#torneio-fala', 'Esperando Zeca');
      await a.click('#torneio-sair'); await text(a, '#torneio-fala', 'Abra um torneio'); await text(b, '#torneio-fala', 'Comece quando quiser');      // saiu quem mandava: passa para a seguinte
      await a.click('#torneio-voltar'); assert.strictEqual(await a.evaluate(() => guitarrero.screen), 'menu');
      a.errors.push(...b.errors, ...c.errors);
      return [a, 'código, quatro na roda, queda na espera, chave ao vivo para quem chegou depois, pódio e outra vez'];
    } finally { for (const w of bots) w.close(); await s.close(); }
  },
  async semana() {                                           // torneio da semana, com o relógio do servidor na mão: sábado, domingo, coroa e ranking
    const { start } = await import('../server/index.js'), { openDb } = await import('../server/db.js'), { weekOf } = await import('../server/week.js'), { songs: all, limit } = await import('../server/songs.js');
    const HOUR = 36e5, sat = weekOf(Date.now()).sunday - 5 * HOUR; let skew = sat - 30 * HOUR - Date.now();
    const s = await start({ port: 0, db: await openDb('file::memory:'), week: { beat: 100, clock: () => Date.now() + skew } }), at = `servidor=http://127.0.0.1:${s.port}`, sockets = [], text = (p, id, re) => p.waitForFunction(([id, re]) => new RegExp(re).test(document.querySelector(id).textContent), [id, re], { timeout: 90000 });
    const bot = async (name, i, k, hits) => {                 // uma tentativa inteira, com a hora andando
      const w = new WebSocket(`ws://127.0.0.1:${s.port}`), key = String(i).repeat(32); sockets.push(w);
      await new Promise((ok, no) => {
        w.onopen = () => w.send(JSON.stringify({ t: 'week-go', key, name, pic: 'saci', k }));
        w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'err') no(new Error(m.text)); if (m.t === 'week-play') { skew += all.get(m.song).length_ms; w.send(JSON.stringify({ t: 'week-end', id: m.id, key, score: hits * 50, hits, misses: limit(m.song, m.diff, m.lanes).notes - hits, best: hits })); } if (m.t === 'week-done') (m.ok ? ok : no)(m); };
      });
    };
    try {
      for (let i = 1; i < 3; i++) await bot(`Gente ${i}`, i, i - 1, 9);          // sexta: duas vagas
      skew = sat - Date.now();
      await bot('Rosa', 4, 1, 12);
      const [a, b, c] = [await open(`?auto&${at}`), await open(`?${at}`, { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }), await open(`?${at}`, { viewport: { width: 390, height: 844 } })], neat = async (p, what) => assert.deepStrictEqual((await neatly(p, '#torneio')).filter(x => !/botoes/.test(x)), [], what);
      for (const p of [a, b, c]) { await p.click('#abrir-torneio'); await text(p, '#torneio-fala', 'os de hoje fecham às'); assert.strictEqual(await p.locator('#torneio-dia > li').count(), 3); assert.strictEqual(await p.locator('#torneio-vagas .rosto').count(), 2); await neat(p, 'torneios do dia'); }
      for (const [p, n] of [[a, 'semana'], [b, 'semana-celular'], [c, 'semana-em-pe']]) await shot(p, n);
      await a.click('#torneio-regras'); assert.strictEqual(await a.locator('#regras-lista li').count(), 7); await shot(a, 'semana-regras'); await a.click('#fechar-regras');
      await b.fill('#torneio-nome', 'rosa'); await b.locator('#torneio-dia button').nth(0).click(); await text(b, '#torneio-aviso', 'Já tem alguém com esse nome');
      await a.fill('#torneio-nome', 'Zeca'); await a.locator('#torneio-dia button').nth(1).click();
      await a.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 1500, null, { timeout: 40000 });
      assert.deepStrictEqual(await a.evaluate(() => [guitarrero.play.diff, guitarrero.play.lanes]), [1, 4]);
      await a.click('#botao-pausa'); await a.waitForTimeout(300); assert.strictEqual(await a.evaluate(() => guitarrero.screen), 'jogo', 'sem pausa no torneio');
      await a.evaluate(() => guitarrero.net.ws.close());      // caiu no meio: a partida segue, e o placar vai no fim
      await a.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 120000 }); await text(a, '#fim-titulo', 'Você está em 1º lugar'); await text(a, '#fim-estrelas', 'Você ainda tem 2 tentativas');
      await a.locator('#fim-ganhos li').first().waitFor(); assert(await a.evaluate(() => guitarrero.vida.prize.got.includes('torneio'))); await shot(a, 'semana-placar');
      await a.click('#fim-voltar'); await text(b, '#torneio-dia', 'Zeca');
      await b.fill('#torneio-nome', 'Bia'); await b.locator('#torneio-dia button').nth(0).click(); await b.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 500, null, { timeout: 40000 });
      await b.evaluate(() => { document.querySelector('#botao-pausa').click(); }); await b.waitForTimeout(400); await b.evaluate(() => { document.querySelector('#botao-pausa').click(); });
      await b.waitForFunction(() => guitarrero.screen === 'torneio' && guitarrero.cups.week.list[0].left === 2);      // saiu no meio: gastou uma
      skew += 6 * HOUR;                                       // domingo
      await text(a, '#torneio-fala', 'já é a sua vez|você e'); await text(c, '#torneio-mais', 'Hoje só joga quem se classificou');
      for (const p of [a, c]) await neat(p, 'chave da semana'); await shot(a, 'semana-domingo'); await shot(c, 'semana-domingo-em-pe');
      for (const [r, limit] of (await a.evaluate(() => guitarrero.cups.week.limits)).entries()) {      // semifinal e final; quem não tocar até o prazo perde
        await a.click('#torneio-jogar'); await a.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 120000 }); await text(a, '#fim-titulo', 'Placar na chave'); await a.click('#fim-voltar');
        skew = limit - Date.now(); await a.waitForFunction(r => guitarrero.cups.week.rounds[r].every(m => m.w !== null), r);
      }
           // 17h: quem não tocou perdeu
      await text(a, '#torneio-fala', 'Você venceu a semana'); await text(b, '#torneio-fala', 'Zeca venceu a semana'); await a.waitForFunction(() => guitarrero.vida.prize.got.includes('campeao') && document.querySelectorAll('#torneio-podio li').length > 1);
      for (const p of [a, b, c]) await neat(p, 'fim da semana'); await shot(a, 'semana-fim'); await shot(c, 'semana-fim-em-pe');
      await a.click('#torneio-ranking'); await a.waitForFunction(() => document.querySelectorAll('#campeoes-lista tr').length === 4);
      assert.match(await a.textContent('#campeoes-lista tr:first-child'), /^1ºZeca ★10 pontos$/); await shot(a, 'torneio-ranking'); await a.click('#fechar-campeoes');
      await a.click('#torneio-voltar'); assert.strictEqual(await a.evaluate(() => guitarrero.screen), 'menu');
      a.errors.push(...b.errors, ...c.errors);
      return [a, 'sábado com três torneios, queda no meio da partida, domingo com prazo, coroa e ranking'];
    } finally { for (const w of sockets) w.close(); await s.close(); }
  },
  async 'conversa no quintal'() {                            // o chat ao vivo: duas telas de verdade e mais seis pessoas; as contas e a cena estão em roda_test.mjs
    const { start } = await import('../server/index.js'), { openDb } = await import('../server/db.js'), { WebSocket } = require('../server/node_modules/ws'), key = () => require('node:crypto').randomBytes(32).toString('base64url');
    const s = await start({ port: 0, db: await openDb('file::memory:'), limits: { calls: 1e4, born: 1e4, bornDay: 1e4 } }), base = `127.0.0.1:${s.port}`, at = `nitido&servidor=http://${base}`, { folk, ...fresh } = SEEN, crowd = [];
    const born = async k => { await fetch(`http://${base}/conta/nova`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k}` }, body: '{"pack":{"v":1}}' }); return k; };
    const make = async p => { await vault(p); await p.click('#nuvem-ligar'); await told(p, /Pronto/); await p.click('#fechar-nuvem'); await p.waitForFunction(() => document.querySelector('#jogadores').open); await p.click('#jogadores-voltar'); await p.click('#fechar-opcoes').catch(() => {}); };
    const seats = (p, n) => p.waitForFunction(n => guitarrero.roda.data.seats.filter(Boolean).length === n, n), neat = async (p, what) => assert.deepStrictEqual(await tidy(p, '#roda'), [], what), puff = (p, t) => p.waitForFunction(t => [...document.querySelectorAll('#roda-baloes p')].some(e => e.textContent.includes(t)), t);
    try {
      const [a, b] = [await open(`?${at}`, { viewport: { width: 1000, height: 450 }, kept: { ...fresh, name: 'Zeca', pic: 'sanfoneiro' } }), await open(`?${at}`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, kept: { ...fresh, name: 'Maria', pic: 'et' } })];
      await a.click('#abrir-quintal'); await shot(a, 'conversa-convite'); await a.click('#roda-entrar'); assert.match(await a.textContent('#roda-aviso'), /numa conta/); await a.keyboard.press('Escape'); assert(await a.isVisible('#roda-entrar')); await a.click('#fechar-quintal');
      for (const p of [a, b]) { await make(p); await p.click('#abrir-quintal'); await p.click('#roda-entrar'); assert.match(await p.textContent('#roda-aviso'), /Nada fica guardado/); assert(await p.evaluate(() => !guitarrero.gente.data.id), 'entrou antes do aviso'); await shot(p, p === a ? 'conversa-aviso' : 'conversa-aviso-em-pe'); await p.click('#roda-sim'); await p.waitForFunction(() => guitarrero.roda.data.inside); }
      await seats(a, 2); assert(await b.evaluate(() => !guitarrero.gente.data.show), 'entrar na conversa não põe ninguém na lista de jogadores');
      for (const [name, pic] of [['Ribamar', 'lobisomem'], ['Dona Zefa', 'vo'], ['Tonho do Riacho', 'radio'], ['Lia', 'cantora'], ['Penada', 'alma'], ['Chico', 'saci']]) {
        const ws = new WebSocket(`ws://${base}`), k = await born(key()); await new Promise(ok => { if (ws.readyState === 1) ok(); else ws.once('open', ok); });
        const say = m => ws.send(JSON.stringify(m)); say({ t: 'me', key: k, name, pic }); await new Promise(ok => ws.on('message', d => { if (JSON.parse(d).t === 'me') ok(); })); say({ t: 'yard-in' }); crowd.push({ ws, say });
      }
      for (const p of [a, b]) await seats(p, 8);
      assert.strictEqual(await a.textContent('#roda-quantos'), '8 pessoas na conversa');
      await a.fill('#roda-texto', 'Boa noite!'); await b.waitForFunction(() => document.querySelector('#roda-baloes .pensa'));
      await a.press('#roda-texto', 'Enter'); await puff(b, 'Boa noite!'); await puff(a, 'Boa noite!'); assert.strictEqual(await a.inputValue('#roda-texto'), '');
      crowd[0].say({ t: 'yard-say', text: 'Auuu! Quem trouxe a sanfona?' }); crowd[4].say({ t: 'yard-dots', on: true }); await puff(a, 'Auuu'); await a.waitForTimeout(2600);
      crowd[2].say({ t: 'yard-say', text: 'Notícia da hora: a fogueira pegou, e a paçoca acabou.' }); crowd[3].say({ t: 'yard-dots', on: true }); await puff(b, 'paçoca'); await a.waitForTimeout(500);
      for (const p of [a, b]) { await neat(p, 'conversa'); await shot(p, p === a ? 'conversa' : 'conversa-em-pe'); }
      const [x, y] = await a.evaluate(() => { const r = [...document.querySelectorAll('#roda-nomes button')].find(e => e.textContent === 'Ribamar').getBoundingClientRect(); return [r.x + r.width / 2, r.y - 40]; });
      await a.mouse.click(x, y); await a.waitForSelector('#roda-quem:not([hidden])'); assert.strictEqual(await a.textContent('#roda-quem h2'), 'Ribamar'); await shot(a, 'conversa-quem');
      await a.click('#roda-denunciar'); assert.strictEqual(await a.textContent('#roda-denunciar'), 'Tem certeza?'); await a.click('#roda-denunciar'); await seats(a, 7); await a.waitForFunction(() => /Denúncia enviada/.test(document.querySelector('#roda-recado').textContent));
      await a.keyboard.press('Escape'); await a.waitForFunction(() => guitarrero.screen === 'menu' && guitarrero.crowd.box(7)); await seats(b, 7);
      await b.tap('#fechar-quintal'); await b.waitForFunction(() => guitarrero.screen === 'menu' && !guitarrero.roda.on);
      assert.deepStrictEqual([...a.errors, ...b.errors], []);
      return [a, 'aviso, bonecos, balões, escrevendo, denúncia e saída'];
    } finally { for (const { ws } of crowd) ws.close(); await s.close(); }
  },
  async jogadores() {                                        // quem joga pela internet, num servidor só dele: aviso, lista, perfil, amizade, conversa, desafio, revanche e bloqueio
    { const t = await import('./pals_test.mjs'); t.check(); t.chat(); }
    const { start } = await import('../server/index.js'), { openDb } = await import('../server/db.js');
    const s = await start({ port: 0, db: await openDb('file::memory:') }), at = `servidor=http://127.0.0.1:${s.port}`, text = (p, id, re) => p.waitForFunction(([id, re]) => new RegExp(re).test(document.querySelector(id)?.textContent ?? ''), [id, re], { timeout: 60000 });
    const neat = async (p, what, root = '#jogadores') => assert.deepStrictEqual(await neatly(p, root), [], what), known = p => p.waitForFunction(() => guitarrero.gente.data.id), row = (p, name) => p.locator('#jogadores [data-id]:visible', { hasText: name });
    const { folk, ...fresh } = SEEN, make = async p => { await vault(p); await p.click('#nuvem-ligar'); await told(p, /Pronto/); await p.click('#fechar-nuvem'); await p.waitForFunction(() => document.querySelector('#jogadores').open); };
    try {
      const [a, b, c] = [await open(`?auto&${at}`, { kept: { ...fresh, name: 'Zeca', pic: 'saci' } }), await open(`?${at}`, { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, kept: { ...fresh, name: 'Maria', pic: 'cantora' } }), await open(`?${at}`, { viewport: { width: 390, height: 844 }, kept: { ...fresh, name: 'Rosa', pic: 'vo' } })];
      await shot(b, 'jogadores-menu'); await neat(b, 'cantos do menu', '#canto');
      await b.click('#abrir-gente'); await neat(b, 'sem conta'); await shot(b, 'jogadores-sem-conta'); assert(await b.isVisible('#jogadores-conta')); await b.click('#jogadores-voltar');
      for (const p of [a, b, c]) { await make(p); await neat(p, 'aviso'); assert(await p.isVisible('#jogadores-novo') && await p.evaluate(() => !guitarrero.gente.data.id), 'antes do aviso ninguém aparece'); }
      await shot(b, 'jogadores-aviso');
      for (const p of [a, b]) { await p.click('#jogadores-aparecer'); await known(p); } await c.click('#jogadores-esconder'); await known(c);
      await text(a, '#jogadores-quantos', '1 pessoa no jogo'); await text(c, '#jogadores-quantos', '2 pessoas.*Você não aparece'); await neat(c, 'lista'); await shot(c, 'jogadores-lista-em-pe');
      await row(a, 'Maria').click(); await a.waitForFunction(() => document.querySelector('#jogadores-amizade')); await neat(a, 'perfil'); await shot(a, 'jogadores-perfil');
      await a.click('#jogadores-amizade'); await text(b, '#abrir-gente', 'Jogadores \\(1\\)'); await b.click('#jogadores-amigos-aba'); await text(b, '#jogadores-lista-amigos', 'Pediu sua amizade'); await neat(b, 'amigos'); await shot(b, 'jogadores-amigos-celular');
      await row(b, 'Zeca').click(); await b.getByRole('button', { name: 'Aceitar amizade' }).click(); await a.waitForFunction(() => document.querySelector('#jogadores-conversar')); await neat(b, 'perfil no celular'); await shot(b, 'jogadores-perfil-celular');
      // conversa: some do "Enviando", chega na hora, e o que vem escrito não vira página
      await a.click('#jogadores-conversar'); await text(a, '#jogadores-falas', 'Diga oi'); await a.fill('#jogadores-texto', 'Oi <b>Maria</b>, bora um desafio?'); await a.keyboard.press('Enter');
      await a.waitForFunction(() => document.querySelectorAll('#jogadores-falas li').length === 1 && !/Enviando/.test(document.querySelector('#jogadores-falas').textContent));
      await b.click('#jogadores-conversar'); await text(b, '#jogadores-falas', 'Oi <b>Maria</b>, bora'); await b.fill('#jogadores-texto', 'k'.repeat(120)); await b.click('#jogadores-escreve button'); await text(a, '#jogadores-falas', 'k{120}');
      for (const [p, n] of [[a, 'jogadores-conversa'], [b, 'jogadores-conversa-celular']]) { await neat(p, 'conversa'); await shot(p, n); }
      const back = p => p.keyboard.press('Escape'); await back(a); await b.click('#jogadores-voltar');
      await b.click('#jogadores-voltar'); await b.click('#jogadores-chat'); await b.waitForFunction(() => document.querySelector('#jogadores-chat').getAttribute('aria-checked') === 'false'); await b.click('#jogadores-voltar');
      await a.click('#jogadores-conversar'); await text(a, '#jogadores-prazo', 'Maria desligou o chat'); assert(!await a.isVisible('#jogadores-escreve')); await back(a);
      // desafio: recusa, aceite, partida sem feitiço, revanche
      if (await a.locator('#jogadores-perfil select').count()) await a.selectOption('#jogadores-perfil select', 'frevo-do-saci');
      await a.click('#jogadores-desafiar'); await b.waitForFunction(() => document.querySelector('#chamado').open); await neat(b, 'convite', '#chamado'); await shot(b, 'jogadores-convite');
      await text(a, '#jogadores-perfil .espera', 'Esperando Maria'); await shot(a, 'jogadores-esperando'); await b.click('#chamado-sim');
      await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 1000, null, { timeout: 40000 }))); assert(!await a.evaluate(() => document.querySelector('dialog[open]')), 'nada por cima da partida');
      await c.evaluate(() => guitarrero.gente.go('lista')); await text(c, '#jogadores-todos', 'Tocando agora'); await shot(a, 'jogadores-partida');
      await a.click('#frases'); await shot(a, 'conversa-frases'); await a.locator('#frases-lista button', { hasText: 'Segura!' }).click(); await b.waitForFunction(() => document.querySelector('#balao').checkVisibility()); assert.strictEqual(await b.textContent('#balao-texto'), 'Zeca: Segura!'); await shot(b, 'conversa-balao-celular');
      await b.tap('#frases'); await shot(b, 'conversa-frases-celular'); await b.locator('#frases-lista button', { hasText: 'Eita!' }).tap(); await text(a, '#balao-texto', 'Maria: Eita!');
      // a lista abre inteira na tela, longe dos pinos, e o botão não fica por cima de outro, também na esteira larga e em pé
      const size = b.viewportSize();
      for (const [mark, w, h] of [['', size.width, size.height], ['data-pinos', size.width, size.height], ['data-em-pe', 412, 915]]) {
        await b.setViewportSize({ width: w, height: h });
        const bad = await b.evaluate(m => {
          if (m) document.body.setAttribute(m, '');
          const l = document.querySelector('#frases-lista'), box = e => e.getBoundingClientRect(), hit = (p, q) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1;
          l.hidden = false;
          const list = box(l), at = box(document.querySelector('#frases')), out = [];
          l.hidden = true;
          for (const [name, r] of [['a lista', list], ['o botão', at]]) if (r.top < 0 || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight * 0.7) out.push(`${name} em ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
          if (hit(list, at)) out.push(`a lista cobre o botão: ${list.left} a ${list.right}, ${at.left} a ${at.right}`);
          l.hidden = false; if ([...l.children].some(e => e.scrollWidth > e.clientWidth)) out.push('frase cortada'); l.hidden = true;
          for (const e of document.querySelectorAll('#botao-pausa, #falar, #filtro, #publico, #meme')) if (e.checkVisibility() && hit(at, box(e))) out.push(`o botão cobre #${e.id}`);
          if (m) document.body.removeAttribute(m);
          return out;
        }, mark);
        assert.deepStrictEqual(bad, [], `frases na partida ${mark}`);
      }
      await b.setViewportSize(size);
      await Promise.all([a, b].map(p => p.waitForFunction(() => /desafio/.test(document.querySelector('#fim-titulo').textContent), null, { timeout: 90000 })));
      assert.strictEqual(await a.textContent('#fim-titulo'), 'Você venceu o desafio!'); assert.strictEqual(await b.textContent('#fim-titulo'), 'Zeca venceu o desafio'); await shot(a, 'jogadores-venceu'); await shot(b, 'jogadores-perdeu-celular');
      await b.click('#fim-papo'); await b.fill('#papo-texto', 'Essa foi sorte'); await b.click('#papo-escreve button'); await text(b, '#papo-falas', 'Zeca.*Segura!.*Eita!.*Essa foi sorte'); await neat(b, 'conversa da sala', '#papo'); await shot(b, 'conversa-celular'); await b.click('#fechar-papo');
      await text(a, '#fim-papo', 'Conversa \\([12]\\)'); await a.click('#fim-papo'); await text(a, '#papo-falas', 'Essa foi sorte'); await neat(a, 'conversa da sala', '#papo'); await shot(a, 'conversa'); await a.click('#fechar-papo');
      await b.click('#fim-perfil'); await text(b, '#jogadores-perfil', '1 vitória em 1 desafio'); await b.click('#jogadores-voltar'); assert(!await b.isVisible('#jogadores'), 'do perfil de volta ao resultado');
      assert.strictEqual(await a.textContent('#fim-voltar'), 'Revanche'); await a.click('#fim-voltar'); await a.waitForFunction(() => guitarrero.screen === 'sala'); await neat(a, 'sala do desafio', '#sala'); await shot(a, 'jogadores-sala'); await b.click('#fim-voltar');
      await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 40000 })));
      await b.evaluate(() => guitarrero.net.send({ t: 'leave' })); await b.reload(); await b.waitForFunction(() => window.guitarrero?.screen === 'menu', null, { timeout: 20000 }); await known(b);       // quem já escolheu entra sozinho, sem aviso
      assert.strictEqual(await b.evaluate(() => document.querySelector('#jogadores').open), false);
      await a.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 90000 }); if (await a.isVisible('#fim-sair-sala')) await a.click('#fim-sair-sala'); await a.waitForFunction(() => guitarrero.screen === 'menu');
      // bloquear: os dois deixam de se achar
      await b.click('#abrir-gente'); await row(b, 'Zeca').click(); const no = b.getByRole('button', { name: 'Bloquear' }); await no.click(); await b.getByRole('button', { name: 'Tem certeza?' }).click(); await text(b, '#jogadores-aviso', 'não se encontram mais');
      await a.click('#abrir-gente'); await a.click('#jogadores-lista-aba'); await text(a, '#jogadores-quantos', 'Ninguém mais'); await b.click('#jogadores-amigos-aba'); await text(b, '#jogadores-lista-bloqueados', 'Zeca'); await neat(b, 'bloqueados'); await shot(b, 'jogadores-bloqueado');
      const key = await a.evaluate(() => JSON.parse(localStorage.guitarreroConta).key); assert(!(await a.content()).includes(key), 'a chave não aparece na página');
      a.errors.push(...b.errors, ...c.errors);
      return [a, 'aviso, lista, quem se esconde, amizade, conversa, desafio, revanche e bloqueio'];
    } finally { await s.close(); }
  },
  async 'nome e rosto'() {                                    // sorteio, galeria, sala e partida, com o nome mais comprido num celular de 640
    const a = await open('?auto', { before: p => p.addInitScript(() => { localStorage.vida ??= JSON.stringify({ prize: { v: 1, frag: 0, got: ['estreia', 'cheia'], day: 0, met: [], wear: ['palha', 'lua'] } }); }) }), b = await open('');
    await b.setViewportSize({ width: 640, height: 360 });
    await a.click('#abrir-duelo');
    const drawn = await a.inputValue('#apelido');
    assert(drawn.length > 2 && drawn.length <= 20, drawn);
    assert(await a.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return !o.name && o.nick === document.querySelector('#apelido').value; }), 'o sorteado fica guardado, mas só vale lá fora depois de entrar numa sala');
    await a.click('#sortear'); assert.notStrictEqual(await a.inputValue('#apelido'), drawn);
    await a.click('#rosto'); await a.click('[data-rosto=saci]');
    assert.strictEqual(await a.locator('#rostos [aria-pressed=true]').count(), 1);
    assert.match(await a.locator('[data-rosto=saci]').evaluate(e => getComputedStyle(e).backgroundImage), /retratos/);
    await shot(a, 'rostos');
    await a.click('#fechar-galeria');
    await a.fill('#apelido', 'Guitarrista Arretado'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    const seen = l => b.evaluate(l => l.filter(s => { const r = document.querySelector(s).getBoundingClientRect(); const d = document.querySelector(s).closest('dialog').getBoundingClientRect(); return !r.height || r.top < d.top + 8 || r.bottom > d.bottom - 8; }), l);
    await b.click('#abrir-duelo'); await shot(b, 'nome-celular');
    assert.deepStrictEqual(await seen(['#rosto', '#apelido', '#criar', '#codigo', '#entrar button']), [], 'fora da tela sem rolar');
    await b.focus('#rosto'); await b.keyboard.press('Enter');
    const face = () => b.evaluate(() => document.activeElement.dataset.rosto ?? document.activeElement.id);
    await b.focus('#rostos [data-rosto=guitarrista]'); await b.keyboard.press('ArrowRight'); assert.strictEqual(await face(), 'baixista');
    await b.keyboard.press('ArrowDown'); assert(!['baixista', 'zabumbeira', 'fechar-galeria'].includes(await face()), await face());
    await b.evaluate(() => { window.held = 0; navigator.getGamepads = () => [{ index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!(window.held >> i & 1), value: window.held >> i & 1 })) }]; });
    const press = async i => { for (const v of [1 << i, 0]) { await b.evaluate(v => { window.held = v; }, v); await b.waitForTimeout(120); } };       // o mesmo, no controle
    await b.focus('[data-rosto=lobisomem]'); await press(13); await press(12); await press(15); assert.strictEqual(await face(), 'mula');
    await press(0); assert.strictEqual(await b.locator('[data-rosto=mula]').getAttribute('aria-pressed'), 'true');
    await shot(b, 'rostos-celular');
    assert.deepStrictEqual(await seen(['#galeria-titulo', '#rostos [data-rosto=radio]', '#fechar-galeria']), [], 'galeria fora da tela');
    await press(1); await b.waitForFunction(() => document.querySelector('#online').open && document.activeElement.id === 'rosto');
    await b.fill('#apelido', 'Guitarrista Arretado'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.screen === 'sala');
    assert.match(await b.textContent('#sala-gente li:nth-child(2)'), /^Guitarrista Arretado 2 \(você\)/);
    assert.deepStrictEqual(await b.evaluate(() => [1, 2].map(i => { const e = document.querySelector(`#sala-gente li:nth-child(${i}) > :first-child`); return [e.className, e.getAttribute('aria-label')]; })), [['retratinho', 'Saci, Chapéu de palha, Aura de lua'], ['rosto', null]]);       // os adornos vão só pela chave
    await shot(b, 'rostos-sala');
    await a.selectOption('#sala-musica', { label: 'Coco do Lobisomem' });
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    for (const p of [a, b]) await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    await at(b, 4000); assert.deepStrictEqual(await b.evaluate(() => guitarrero.mate.wear), ['palha', 'lua']); await shot(b, 'rostos-jogo');
    await a.waitForFunction(() => /venceu o duelo/.test(document.querySelector('#fim-titulo').textContent), null, { timeout: 90000 });
    await b.waitForFunction(() => /Guitarrista Arretado venceu/.test(document.querySelector('#fim-titulo').textContent));
    assert.deepStrictEqual([await a.locator('#fim-dupla .retratinho').count(), await a.locator('#fim-dupla .rosto').count()], [1, 1]);
    await shot(b, 'rostos-fim');
    await a.reload(); await a.click('#abrir-duelo');
    assert.strictEqual(await a.inputValue('#apelido'), 'Guitarrista Arretado');       // da outra vez é só confirmar
    return [a, 'sorteia, troca, guarda, e aparece na sala, na partida e no resultado'];
  },
  async 'plateia'() {                                         // alguém entra no meio com o código, vê os dois, e a partida refeita bate nota por nota
    const [a, b, c] = [await open('?auto'), await open('?auto'), await open('')];
    await together(a, b, 'dupla', 'Coco do Lobisomem', async () => { await shot(a, 'plateia-sala'); await a.evaluate(() => guitarrero.net.send({ t: 'set', open: true })); });
    assert.strictEqual(await a.evaluate(() => { const k = document.querySelector('#publico'); return k.hidden; }), true, 'sem ninguém assistindo, nada aparece');
    await at(a, 6000);
    await c.setViewportSize({ width: 800, height: 360 });
    await c.click('#abrir-dupla'); await c.fill('#codigo', 'QQQQ'); await c.click('#assistir');
    await c.waitForFunction(() => /Não achei/.test(document.querySelector('#online-aviso').textContent));
    const code = await a.textContent('#sala-codigo');
    // Quem fecha a janela antes de o servidor responder desiste: a plateia não abre depois, por cima do que estiver fazendo
    await c.fill('#codigo', code); await c.evaluate(() => { document.querySelector('#assistir').click(); document.querySelector('#fechar-online').click(); }); await c.waitForTimeout(1500);
    assert.deepStrictEqual(await c.evaluate(() => [guitarrero.screen, !!guitarrero.stands.code]), ['menu', false], 'a plateia abriu depois de a pessoa desistir'); await c.click('#abrir-dupla');
    await c.fill('#codigo', code); await c.click('#assistir');
    await c.waitForFunction(() => guitarrero.screen === 'plateia');
    assert.match(await c.textContent('#plateia'), /Zeca.*Maria, Baixo.*Coco do Lobisomem.*Tocando agora.*Você tem esta música/s);
    assert(!(await c.textContent('body')).includes(`Sala ${code}`), 'o código não aparece para quem assiste');
    await c.waitForFunction(() => /[1-9]/.test(document.querySelector('#plateia-gente b').textContent));       // já com o placar ao vivo
    assert.deepStrictEqual(await tidy(c, '#plateia'), []); await shot(c, 'plateia-folha');
    await c.click('#plateia-ver'); await c.waitForFunction(() => guitarrero.screen === 'assistindo', null, { timeout: 20000 });
    await c.evaluate(() => { window.seen = guitarrero.stands.run; });
    for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('#publico').textContent === '1 assistindo' && !document.querySelector('#publico').hidden);
    await b.evaluate(() => { guitarrero.play.auto = false; setTimeout(() => { guitarrero.play.auto = true; }, 1500); });      // Maria erra umas
    await c.waitForFunction(() => seen.plays[0]?.hits > 15 && seen.plays[1]?.misses > 0, null, { timeout: 15000 });
    const late = await a.evaluate(() => guitarrero.net.now() - guitarrero.match.at) - await c.evaluate(() => seen.now);
    assert(late > 1700 && late < 2600, `atraso de ${late} ms`);
    await shot(c, 'plateia-esteira');
    await c.click('#torcida [data-torcida=palma]');           // a reação chega a quem joga e volta para quem assiste
    for (const p of [a, b]) await p.waitForFunction(() => document.querySelector('#publico').textContent === 'Palmas');
    await c.waitForFunction(() => /Palmas ×1/.test(document.querySelector('#torcida').textContent)); await shot(c, 'plateia-reagir');
    await c.click('#palco-1'); assert.strictEqual(await c.getAttribute('#palco-1', 'aria-pressed'), 'true');
    await c.waitForTimeout(300); await shot(c, 'plateia-outra');
    await c.setViewportSize({ width: 411, height: 850 }); await c.waitForTimeout(400); await shot(c, 'plateia-em-pe');       // em pé, reagir não cobre os pinos nem quem escolher
    assert.deepStrictEqual(await c.evaluate(() => { const r = [...document.querySelectorAll('#palco button, #torcida button')].map(b => b.getBoundingClientRect()); return r.filter((x, i) => x.height < 47 || x.left < 0 || x.right > innerWidth || x.bottom > innerHeight || x.width && [...document.querySelectorAll('#palco button')].some(b => b.scrollWidth > b.clientWidth) || r.some((y, j) => j > i && x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom)).length; }), 0, 'botões por cima uns dos outros');
    await c.setViewportSize({ width: 800, height: 360 });
    // Pela lista: a partida em jogo aparece sem o código, e um toque leva à plateia
    const d = await open('', { viewport: { width: 411, height: 850 }, hasTouch: true, isMobile: true });
    await d.tap('#abrir-dupla'); await d.tap('#ver-salas'); await d.waitForSelector('#salas-lista [data-palco]');
    assert.match(await d.textContent('#salas-lista'), /Zeca e Maria.*Coco do Lobisomem, dupla, 1 assistindo.*Em jogo: assistir/s); assert(!(await d.textContent('#salas')).includes(code), 'o código apareceu na lista');
    assert.deepStrictEqual(await tidy(d, '#salas'), []); await shot(d, 'plateia-lista');
    await d.tap('#salas-lista [data-palco]'); await d.waitForFunction(() => guitarrero.screen === 'plateia'); await d.tap('#plateia-sair'); await d.waitForFunction(() => guitarrero.screen === 'menu'); assert.deepStrictEqual(d.errors, []); await d.close();
    await c.evaluate(() => guitarrero.net.ws.close());        // cai e volta sozinha, sem perder nada
    await c.waitForTimeout(2500); assert.strictEqual(await c.evaluate(() => guitarrero.screen), 'assistindo');
    assert((await a.evaluate(() => Math.abs(guitarrero.match.slip))) < 60, 'a plateia mexeu no relógio de quem joga');
    await c.waitForFunction(() => guitarrero.screen === 'plateia', null, { timeout: 70000 });
    const notes = p => p.evaluate(() => [guitarrero.play.notes.map(n => n.st).join(''), guitarrero.play.score]);
    for (const [i, p] of [a, b].entries()) assert.deepStrictEqual(await c.evaluate(i => [seen.plays[i].notes.map(n => n.st).join(''), seen.plays[i].score], i), await notes(p), `partida ${i}`);
    assert.match(await c.textContent('#plateia'), /100%.*Esperando a próxima/s); await shot(c, 'plateia-fim');
    await a.click('#fim-voltar'); await a.click('#sala-plateia');
    await c.waitForFunction(() => guitarrero.screen === 'menu' && /fechou a plateia/.test(document.querySelector('#online-aviso').textContent));
    await b.click('#fim-voltar'); await b.waitForFunction(() => document.querySelector('#sala-plateia').textContent === 'Plateia fechada');
    await c.click('#assistir'); await c.waitForFunction(() => /está fechada/.test(document.querySelector('#online-aviso').textContent));
    assert.deepStrictEqual([...b.errors, ...c.errors], []);
    return [a, `entra no meio, vê os dois ${Math.round(late)} ms atrás, cai e volta, e a partida refeita bate nota por nota`];
  },
  async 'outra tela'() {                                      // a esteira da outra pessoa: compacta de fábrica, lado a lado, não ver, e a troca no meio
    const [a, b] = [await open('?auto'), await open('?auto')];
    await a.setViewportSize({ width: 800, height: 360 }); await b.setViewportSize({ width: 640, height: 360 });
    await together(a, b, 'dupla', 'Coco do Lobisomem', async () => {
      assert.strictEqual(await a.textContent('#sala-tela'), 'Outra tela: compacta'); await shot(a, 'outra-sala');
      await b.click('#sala-tela'); assert.strictEqual(await b.textContent('#sala-tela'), 'Outra tela: lado a lado');
    });
    for (const p of [a, b]) await p.waitForFunction(() => guitarrero.mate?.rival?.play?.hits > 5, null, { timeout: 30000 });
    const late = await a.evaluate(() => guitarrero.play.now - guitarrero.mate.rival.at);
    assert(late < 600, `atraso de ${late} ms`);
    await shot(a, 'outra-compacta-800');
    assert(await b.evaluate(() => guitarrero.mate.rival.tight && !guitarrero.mate.rival.spot), 'em 640x360 com 4 pistas não cabe lado a lado'); await shot(b, 'outra-aviso-640');
    const press = p => p.evaluate(() => {                     // o dedo na placa dela
      const r = guitarrero.mate.rival, cv = document.querySelector('#jogo'), box = cv.getBoundingClientRect(), s = (box.width / box.height * 360 - 640) / 2, [x, y] = r.on ? r.plate(5 - s, 122) : [5 - s, 122];
      cv.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: box.left + (x + s + 40) * box.height / 360, clientY: box.top + (y + 20) * box.height / 360, bubbles: true }));
    });
    await press(a); await a.waitForFunction(() => guitarrero.mate.rival.spot); await a.waitForTimeout(400); await shot(a, 'outra-lado-800');
    await press(b); await b.waitForFunction(() => !guitarrero.mate.rival.on);       // não ver: para de vir
    await b.waitForTimeout(600); const n = await b.evaluate(() => guitarrero.mate.rival.next); await b.waitForTimeout(600);
    assert.strictEqual(await b.evaluate(() => guitarrero.mate.rival.next), n, 'sem ninguém querendo ver, nada é mandado'); await shot(b, 'outra-nao-ver-640');
    await press(b); await b.waitForFunction(n => guitarrero.mate.rival.next > n && guitarrero.play.now - guitarrero.mate.rival.at < 600, n); await shot(b, 'outra-compacta-640');
    await b.evaluate(() => guitarrero.net.ws.close());        // cai, volta e segue de onde parou
    await b.waitForTimeout(3000); await b.waitForFunction(() => guitarrero.play.now - guitarrero.mate.rival.at < 800);
    const same = await b.evaluate(() => guitarrero.mate.rival.play.notes.filter(n => n.ms < guitarrero.mate.rival.at - 200).map(n => n.st).join('')), hers = await a.evaluate(k => guitarrero.play.notes.slice(0, k).map(n => n.st).join(''), same.length);
    assert(same.length > 10 && same === hers, 'nota por nota');
    // Nota perdida só se explica por uma travada da máquina em cima dela, que o próprio registro mostra (gaps): o relógio pulou de uma vez a janela inteira de acerto
    for (const p of [a, b]) {
      const m = await p.evaluate(() => ({ misses: guitarrero.play.misses, slip: guitarrero.match.slip, lost: guitarrero.play.notes.filter(n => n.st === 2).map(n => n.ms), gaps }));
      const stuck = m.lost.filter(ms => m.gaps.some(([now, , jump]) => jump > 110 && ms > now - jump - 110 && ms + 110 < now));
      assert(m.misses === stuck.length && m.misses < 3 && Math.abs(m.slip) < 60, `mexeu na partida de quem vê: ${JSON.stringify(m)}`);
    }
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [a, `compacta, lado a lado, aviso e não ver, ${Math.round(late)} ms atrás, com queda e volta`];
  },
  async memes() {                                          // o site é imitado: nada aqui vai ao MyInstants
    const sounds = async p => { p.sounds = []; await p.route('https://www.myinstants.com/**', r => { p.sounds.push(new URL(r.request().url()).pathname); return r.fulfill({ status: 200, contentType: 'audio/mpeg', body: fs.readFileSync(path.join(WEB, 'assets/ambience.mp3')) }); }); };
    const [a, b] = await Promise.all([open('?auto', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, before: sounds }), open('?auto', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, before: sounds })]);
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    for (const p of [a, b]) await p.waitForFunction(() => guitarrero.voice.how === 'direta', null, { timeout: 20000 });
    await shot(a, 'memes-sala'); await a.click('#abrir-memes'); await a.locator('#memes-lista li').nth(3).waitFor();
    assert.deepStrictEqual(await tidy(a, '#memes'), []); await shot(a, 'memes-lista'); assert.deepStrictEqual(a.sounds, [], 'ver a lista não pede som');
    await a.locator('#memes-lista li', { hasText: 'Bode' }).getByRole('button', { name: /favoritos/ }).click();
    await a.locator('#memes-lista li', { hasText: 'Porta' }).getByRole('button', { name: /só para mim/ }).click(); await a.waitForFunction(() => guitarrero.memes.line.on !== null);
    assert.deepStrictEqual(a.sounds, ['/media/sounds/porta-rangendo-no-meio-da-noite-escura-do-sert%C3%A3o.mp3']); await a.click('#memes-parar');
    await a.click('[data-lista=busca]'); await a.fill('#memes-palavra', '  Galo '); await a.keyboard.press('Enter'); await a.locator('#memes-lista li').nth(1).waitFor(); await shot(a, 'memes-busca');
    // Pela ligação direta; quem recebe responde antes de qualquer pedido ao site
    await a.evaluate(() => { window.sent = []; const n = guitarrero.net, old = n.send.bind(n); n.send = m => { sent.push(m.t); old(m); }; });
    await a.locator('#memes-lista li', { hasText: 'doido' }).getByRole('button', { name: /^Mandar/ }).click();
    await a.locator('#memes-lista li', { hasText: 'rouco' }).getByRole('button', { name: /^Mandar/ }).click(); await a.evaluate(() => guitarrero.memes.stop()); assert.match(await a.textContent('#memes-aviso'), /^Espere \d s/);      // logo em seguida: são 5 s entre um e outro
    await b.locator('#meme-pede').waitFor(); assert.match(await b.textContent('#meme-pede'), /Galo doido na madrugada.*Zeca mandou um meme.*MyInstants/s); assert.deepStrictEqual(await tidy(b, '#meme-pede'), []); await shot(b, 'memes-pergunta');
    assert.deepStrictEqual(b.sounds, [], 'pediu ao site antes do sim'); assert(!(await a.evaluate(() => sent)).includes('meme'), 'com a ligação direta, não passa pelo servidor');
    await b.click('#meme-sim'); await b.waitForFunction(() => /^Zeca: Galo doido/.test(document.querySelector('#meme-nome').textContent) && guitarrero.memes.line.on !== null); assert.deepStrictEqual(b.sounds, ['/media/sounds/galo-doido-na-madrugada.mp3']);
    await shot(b, 'memes-tocando'); await b.click('#meme-parar'); assert(await b.evaluate(() => !guitarrero.memes.audio && document.querySelector('#meme-toca').hidden));
    await a.click('#fechar-memes');
    // Na partida: botão pequeno, três à mão, fora da esteira e de onde o toque vira nota
    await a.click('#sala-pronto'); await b.click('#sala-pronto'); await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }))); await Promise.all([at(a, 7000), at(b, 7000)]);
    const clear = p => p.evaluate(() => ['#meme', '#meme-lista', '#meme-toca'].map(s => document.querySelector(s)).filter(e => e.checkVisibility()).map(e => { const r = e.getBoundingClientRect(), u = Math.min(innerHeight / 360, innerWidth / 640), y = v => (v - innerHeight / 2) / u + 180, x = v => (v - innerWidth / 2) / u; return [e.id, x(r.left) > 27 + Math.max(0, y(r.bottom) - 135) * 0.56 + 4, e.id === 'meme-toca' || y(r.bottom) <= 151, r.right <= innerWidth]; }).filter(l => l.includes(false)));
    await shot(a, 'memes-partida'); assert.deepStrictEqual(await clear(a), []);
    await a.locator('#meme').tap(); await a.locator('#meme-lista button').nth(2).waitFor(); await shot(a, 'memes-listinha'); assert.deepStrictEqual(await clear(a), []);
    const slip = await b.evaluate(() => guitarrero.match?.slip ?? 0);
    await a.locator('#meme-lista button').first().tap(); await b.waitForFunction(() => /^Zeca: Bode berrando/.test(document.querySelector('#meme-nome').textContent));
    await shot(b, 'memes-chegou'); assert.deepStrictEqual(await clear(b), []); assert.strictEqual(await b.textContent('#meme'), 'Parar');
    await b.waitForTimeout(1500); assert(Math.abs(await b.evaluate(() => guitarrero.match?.slip ?? 0) - slip) < 60, 'o meme mexeu no relógio da música');
    await b.locator('#meme').tap(); assert(await b.evaluate(() => !guitarrero.memes.audio && guitarrero.screen === 'jogo'));
    // Desligado: nada vai ao site, nem pela mão de quem fala outra língua com o jogo
    const had = b.sounds.length;
    await b.evaluate(() => { guitarrero.memes.answer(false); guitarrero.memes.hear({ f: 'x.mp3', title: 'x' }, 'Outro'); guitarrero.memes.answer(true); guitarrero.memes.hear({ f: 'https://outro.example/x.mp3', title: 'x' }, 'Mais um'); });
    assert.strictEqual(b.sounds.length, had);
    assert.deepStrictEqual(b.errors, []);
    return [a, 'lista, busca, prova, envio direto, pergunta, parar, partida em 640 e 800, e desligado não pede nada'];
  },
  async 'bloco com o aplicativo'() {                         // a página do Android recebe da web e envia para ela; os arquivos passam pelo aplicativo
    const a = await open('?auto'), raw = fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')), disk = {};
    await a.getByRole('button', { name: 'Minhas Músicas' }).click();
    await a.setInputFiles('#estudio-arquivos', [{ name: 'Trio - Coco.mp3', mimeType: 'audio/mpeg', buffer: raw.subarray(0, Math.floor(raw.length * 0.4)) }]);
    await a.click('#estudio-instrumentos [type=submit]');
    await a.waitForFunction(() => /pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await a.click('#fechar-estudio'); await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    const { said, heard, lost, ws, run, got } = await talker(`ws://127.0.0.1:${srv.port}`, { t: 'join', name: 'Chico', room: await a.textContent('#sala-codigo') }, false, false, disk);
    await a.waitForFunction(() => document.querySelectorAll('#sala-gente li')[1].textContent.includes('Chico'));
    await a.evaluate(() => { const b = guitarrero.block, send = b.send; b.send = m => { if (m.t === 'list') window.ready = m.list.filter(c => c.file).every(c => b.share.mine.has(`n${c.chart}`) && b.share.mine.has(`a${c.file}`)); return send(m); }; });
    await a.click('#abrir-bloco'); await a.selectOption('#bloco-qual', { label: 'Coco' }); await a.click('#bloco-por'); await a.click('#bloco-sim');
    assert.strictEqual(await a.waitForFunction(() => window.ready !== undefined).then(() => a.evaluate(() => window.ready)), true, 'ao anunciar a música, a ligação direta já pode entregá-la');
    let card;
    for (let i = 0; i < 200 && !(card = heard.filter(m => m.t === 'room').at(-1)?.list.find(c => c.file)); i++) await a.waitForTimeout(25);
    const files = c => [{ f: `n${c.chart}`, size: 0 }, { f: `a${c.file}`, size: c.size }];
    await run({ k: 'set', o: { share: true } }); await run({ k: 'want', files: files(card), cards: [card] });
    for (const k of ['áudio', 'notas']) await got(k, m => m.t === 'files' && m.e === 'got' && m.f[0] === k[0].replace('á', 'a'));      // chegam em qualquer ordem
    assert.strictEqual(disk[`a${card.file}`].length, card.size);
    const chart = JSON.parse(disk[`n${card.chart}`]);
    assert.strictEqual(chart.notes[3].length, card.notes[3]);
    const late = { ...chart, chords: [], beats: chart.beats.map(t => t + 400), notes: chart.notes.map(d => d.map(n => [n[0] + 400, ...n.slice(1)])) }, key = `n${'e'.repeat(64)}`;
    disk[key] = Buffer.from(JSON.stringify(late));            // "tenho a minha gravação", que começa 400 ms depois
    await run({ k: 'fit', f: `n${card.chart}`, mine: key, ms: card.ms + 400 });
    assert.strictEqual((await got('encaixe', m => m.e === 'fit')).off, 400);
    assert.strictEqual(JSON.parse(disk[key]).notes[3][0][0], chart.notes[3][0][0] + 400);
    ws.send(JSON.stringify({ t: 'have', ids: [card.id] }));
    await a.waitForFunction(() => /pronta/.test(document.querySelector('#bloco-lista').textContent));
    // e a volta: uma do aplicativo, sugerida
    const sum = b => require('node:crypto').createHash('sha256').update(b).digest('hex'), sound = raw.subarray(0, Math.floor(raw.length * 0.38)), back = { v: 1, id: 'y', beats: late.beats, bars: late.bars, solos: [], chords: [], notes: late.notes };
    const file = sum(sound), print = sum(JSON.stringify([back.beats, back.bars, back.notes])), mine = { ...card, id: `x${file.slice(0, 12)}${print.slice(0, 12)}`, title: 'Do Chico', ms: card.ms + 400, size: sound.length, file, chart: print };
    disk[`a${file}`] = sound; disk[`n${print}`] = Buffer.from(JSON.stringify(back));
    await run({ k: 'offer', files: [`a${file}`, `n${print}`] }); ws.send(JSON.stringify({ t: 'suggest', song: mine }));
    await a.click('#bloco-ideia button:has-text("Pôr no bloco")'); await a.click('#bloco-receber');      // o botão de baixo da lista tem o mesmo nome, e a sugestão pode demorar
    await a.waitForFunction(id => guitarrero.block.local.has(id), mine.id, { timeout: 15000 });
    await a.waitForFunction(async () => { const s = await import('./js/studio.js'), l = await s.list(); return l.length === 2 && l[1].tab === 'Recebidas' && (await s.open(l[1].id)).chart.notes[3].length === l[1].notes[3]; });
    await run({ k: 'drop' });
    assert.deepStrictEqual([...lost, ...a.errors], []);
    return [a, `música vai e volta, conferida dos dois lados; a gravação do aparelho encaixa em ${said.find(m => m.e === 'fit').off} ms`];
  },
  async bloco() {                                           // duas músicas que só uma pessoa tem: aceite, envio, queda no meio, partida e fim
    const [a, b] = await Promise.all([open('?auto'), open('?auto')]), raw = fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3'));
    const wav = Buffer.alloc(44 + 20 * 176400);              // 3,5 MB: chimbal e bumbo, para o envio passar por dentro da partida
    wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); [[16, 4], [1, 2], [2, 2], [44100, 4], [176400, 4], [4, 2], [16, 2]].reduce((at, [v, n]) => wav.writeUIntLE(v, at, n), 16); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
    for (let i = 0; i < 20 * 44100; i++) { const t = i % 11025, v = Math.round(Math.sin(t * (i % 22050 < 11025 ? 0.012 : 0.3)) * 20000 * Math.exp(-t / 900)); wav.writeInt16LE(v, 44 + i * 4); wav.writeInt16LE(v, 46 + i * 4); }
    await a.getByRole('button', { name: 'Minhas Músicas' }).click();
    await a.setInputFiles('#estudio-arquivos', [{ name: 'Trio - Primeira.mp3', mimeType: 'audio/mpeg', buffer: raw.subarray(0, Math.floor(raw.length * 0.4)) }, { name: 'Trio - Segunda.wav', mimeType: 'audio/wav', buffer: wav }]);
    await a.click('#estudio-instrumentos [type=submit]');
    await a.waitForFunction(() => /2 músicas prontas/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await a.click('#fechar-estudio');
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.screen === 'sala');
    await a.click('#abrir-bloco');
    await a.selectOption('#bloco-qual', { label: 'Primeira' }); await a.click('#bloco-por');
    await a.locator('#bloco-pede').waitFor();
    assert.match(await a.textContent('#bloco-pede p'), /só o que você pode compartilhar.*endereço da sua internet/);
    await a.click('#bloco-sim');
    await a.waitForFunction(() => document.querySelectorAll('#bloco-lista li').length === 2);
    await a.getByRole('button', { name: /^Tirar (?!Primeira)/ }).click();
    await a.selectOption('#bloco-qual', { label: 'Segunda' }); await a.click('#bloco-por');
    await a.waitForFunction(() => document.querySelectorAll('#bloco-lista li').length === 2);
    await b.locator('#receber').waitFor(); await shot(b, 'receber-varias'); await b.click('#receber-nao');
    await b.click('#abrir-bloco');
    await b.waitForFunction(() => /Faltam 2 músicas, \d,\d MB/.test(document.querySelector('#bloco-falta p').textContent));
    assert.deepStrictEqual(await b.evaluate(() => { const k = guitarrero.block; return [k.files.size, k.parts.size, k.share.jobs.size]; }), [0, 0, 0]);       // nada anda antes do sim, mesmo com os aparelhos já ligados
    await shot(b, 'bloco');
    await b.evaluate(() => {                                // a ligação cai com a segunda no meio
      const s = guitarrero.block.share, on = s.on;
      s.on = (t, m) => { on(t, m); if (m.size > 2e6 && m.done > 6e5 && !window.cut) { window.cut = m.done; guitarrero.voice.talk.set({ share: false, rooms: false }); } };
    });
    await b.click('#bloco-receber');
    await b.waitForFunction(() => window.cut && guitarrero.block.local.size === 1, null, { timeout: 20000 });
    await a.click('#fechar-bloco'); await b.click('#fechar-bloco');
    assert.match(await b.textContent('#sala-bloco'), /1 de 2: Primeira \(pronta/);
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 })));
    const [had] = await b.evaluate(() => { guitarrero.voice.talk.set({ share: true, rooms: true }); return [...guitarrero.block.share.jobs.values()].filter(j => !j.over).map(j => j.got.size); });
    await a.waitForTimeout(7000);
    const mid = await Promise.all([a, b].map(p => p.evaluate(() => ({ slip: guitarrero.match.slip, pos: guitarrero.now(), got: [...guitarrero.block.share.jobs.values()].at(-1)?.got.size, link: guitarrero.voice.how, age: guitarrero.now() - guitarrero.ghost.at }))));
    for (const p of [a, b]) await p.waitForFunction(() => guitarrero.screen === 'fim' && /pontos/.test(document.querySelector('#fim-estrelas').textContent), null, { timeout: 60000 });
    assert.match(await a.textContent('#fim-estrelas'), /No bloco/);
    assert.strictEqual(await a.textContent('#fim-voltar'), 'Próxima música');
    await a.click('#fim-voltar'); await b.click('#fim-voltar');
    await b.waitForFunction(() => guitarrero.block.local.size === 2, null, { timeout: 30000 });
    assert.match(await b.textContent('#sala-bloco'), /2 de 2: Segunda/);
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 3000, null, { timeout: 30000 })));
    assert(await b.evaluate(() => guitarrero.play.misses === 0 && guitarrero.play.hits > 0));
    await b.evaluate(() => { const m = guitarrero; window.kept = m.block; });
    await b.keyboard.press('Escape'); await b.waitForTimeout(300); await b.keyboard.press('Escape');
    await b.waitForFunction(() => guitarrero.screen === 'menu', null, { timeout: 5000 });
    assert.deepStrictEqual(await b.evaluate(async () => { const b = window.kept, dbs = await (await import('./js/studio.js')).list(); return [b.local.size, b.files.size, b.parts.size, dbs.map(s => `${s.tab}: ${s.title}`).sort().join()]; }), [0, 0, 0, 'Recebidas: Primeira,Recebidas: Segunda']);
    assert.deepStrictEqual(b.errors, []);
    assert(had >= 3 && mid[1].got > had && mid.every(m => m.link === 'direta' && Math.abs(m.slip) < 60 && m.age < 400), JSON.stringify(mid));
    return [a, `duas músicas recebidas, com queda e volta; na partida com envio (${had} para ${mid[1].got} pedaços), placar com ${mid.map(m => Math.round(m.age)).join(' e ')} ms e som a ${mid.map(m => Math.round(m.slip)).join(' e ')} ms; ficam guardadas`];
  },
  async seletor() {                                        // a própria música direto no seletor da sala, e a mesma dificuldade para os dois
    const [a, b] = await Promise.all([open('?auto'), open('?auto')]), raw = fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3'));
    await a.getByRole('button', { name: 'Minhas Músicas' }).click();
    await a.setInputFiles('#estudio-arquivos', [{ name: 'Trio - Minha.mp3', mimeType: 'audio/mpeg', buffer: raw.subarray(0, Math.floor(raw.length * 0.4)) }]);
    await a.click('#estudio-instrumentos [type=submit]');
    await a.waitForFunction(() => /pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await a.click('#fechar-estudio');
    await a.click('#abrir-duelo'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-duelo'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.screen === 'sala');
    const first = await a.inputValue('#sala-musica');
    await a.selectOption('#sala-musica', { label: 'Minha' }); await a.locator('#bloco-pede').waitFor();
    await a.click('#fechar-bloco');                        // desistiu: nada muda
    await a.waitForFunction(v => document.querySelector('#sala-musica').value === v, first);
    await a.selectOption('#sala-musica', { label: 'Minha' }); await a.click('#bloco-sim');
    await b.locator('#receber').waitFor(); await shot(b, 'receber');       // a pergunta abre sozinha, uma vez
    assert.match(await b.textContent('#receber'), /Receber a música\?\s*Minha\s*Zeca quer tocar com você. São \d,\d MB/);
    await b.click('#receber-nao');
    await b.waitForFunction(() => /^Receber a música, \d,\d MB$/.test(document.querySelector('#sala-pronto').textContent));
    assert(!await b.locator('#receber').isVisible(), 'não insiste');
    assert(await a.evaluate(() => !document.querySelector('#bloco').open && document.querySelector('#sala-musica').selectedOptions[0].textContent === 'Minha' && !document.querySelector('#sala-musica').disabled));
    await shot(b, 'sala-receber');
    await b.click('#sala-pronto');
    await b.waitForFunction(() => document.querySelector('#sala-pronto').textContent === 'Pronto', null, { timeout: 20000 });
    await b.locator('#sala-diff').getByRole('button', { name: 'Expert' }).click();
    await a.getByRole('button', { name: 'Mesma dificuldade para os dois' }).click();
    await b.waitForFunction(() => document.querySelector('#sala-diff [aria-pressed=true]').textContent !== 'Expert' && [...document.querySelectorAll('#sala-diff [aria-pressed=false]')].every(x => x.disabled));
    await a.locator('#sala-diff').getByRole('button', { name: 'Difícil' }).click();
    await b.waitForFunction(() => document.querySelector('#sala-diff [aria-pressed=true]').textContent === 'Difícil');
    await shot(a, 'sala-iguais');
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 2000, null, { timeout: 30000 })));
    assert.deepStrictEqual(await Promise.all([a, b].map(p => p.evaluate(() => [guitarrero.match.diff, guitarrero.play.notes.length]))).then(l => [l[0][0], l[0][1] === l[1][1]]), [2, true]);
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [a, 'música própria escolhida na sala, recebida pelo botão principal, e os dois no Difícil'];
  },
  async 'sempre receber'() {                               // pergunta uma vez, a escolha fica guardada, e a próxima música vem sem nenhum toque
    const a = await open('?auto'), b = await open('?auto'), raw = fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3'));
    await a.getByRole('button', { name: 'Minhas Músicas' }).click();
    await a.setInputFiles('#estudio-arquivos', [{ name: 'Trio - Minha.mp3', mimeType: 'audio/mpeg', buffer: raw.subarray(0, Math.floor(raw.length * 0.4)) }]);
    await a.click('#estudio-instrumentos [type=submit]');
    await a.waitForFunction(() => /pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await a.click('#fechar-estudio'); await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    await a.selectOption('#sala-musica', { label: 'Minha' }); await a.click('#bloco-sim');
    const code = await a.textContent('#sala-codigo'), enter = async (p, name) => { await p.click('#abrir-dupla'); await p.fill('#apelido', name); await p.fill('#codigo', code); await p.getByRole('button', { name: 'Entrar' }).click(); };
    await enter(b, 'Maria'); await b.locator('#receber').waitFor();
    await b.click('#receber-sempre');
    assert.strictEqual(await b.evaluate(() => JSON.parse(localStorage.guitarrero).take), true);
    assert.strictEqual(await b.getAttribute('[data-opt=take]', 'aria-checked'), 'true');
    await b.waitForFunction(() => guitarrero.block.local.size === 1, null, { timeout: 20000 });
    await a.waitForFunction(() => /\(pronta\)/.test(document.querySelector('#sala-bloco').textContent));
    await b.click('#sala-sair'); await a.waitForFunction(() => /Esperando|código/i.test(document.querySelector('#sala-gente').textContent));
    const c = await open('?auto', { kept: { ...SEEN, take: true } });
    await c.evaluate(() => { new MutationObserver(() => { if (document.querySelector('#receber').open) window.asked = true; }).observe(document.querySelector('#receber'), { attributes: true }); });
    await enter(c, 'Bia');
    await c.waitForFunction(() => guitarrero.block.local.size === 1, null, { timeout: 20000 });
    assert(!await c.evaluate(() => window.asked), 'perguntou mesmo assim');
    assert.deepStrictEqual([...b.errors, ...c.errors], []);
    return [a, 'a escolha fica guardada e a música seguinte vem sem toque'];
  },
  async gravacao() {                                       // a mesma música de outro arquivo, que começa antes: vêm só as notas
    const [a, b] = await Promise.all([open('?auto'), open('?auto')]), raw = fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')), part = (x, y) => raw.subarray(Math.floor(raw.length * x), Math.floor(raw.length * y));
    for (const [p, buffer] of [[a, part(0.02, 0.45)], [b, part(0, 0.45)]]) {
      await p.getByRole('button', { name: 'Minhas Músicas' }).click();
      await p.setInputFiles('#estudio-arquivos', [{ name: 'Trio - Coco.mp3', mimeType: 'audio/mpeg', buffer }]);
      await p.click('#estudio-instrumentos [type=submit]');
      await p.waitForFunction(() => /pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
      await p.click('#fechar-estudio');
    }
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-bloco');                         // quem entrou sugere, quem criou aceita e usa a própria gravação
    await b.selectOption('#bloco-qual', { label: 'Coco' }); await b.click('#bloco-por'); await b.click('#bloco-sim');
    await a.click('#abrir-bloco');
    await a.click('#bloco-ideia button:has-text("Pôr no bloco")');
    await a.getByLabel('Tenho a minha gravação de Coco').selectOption('Coco');
    await a.waitForFunction(() => guitarrero.block.local.size === 1, null, { timeout: 20000 });
    assert.strictEqual(await a.evaluate(() => [...guitarrero.block.files.keys()].filter(f => f[0] === 'a').length), 0, 'o áudio não devia vir');
    await a.getByRole('button', { name: /^Tirar (?!Coco)/ }).click();
    await a.click('#fechar-bloco'); await b.click('#fechar-bloco');
    await a.waitForFunction(() => /1 de 1: Coco/.test(document.querySelector('#sala-bloco').textContent));
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.now() > 6000, null, { timeout: 30000 })));
    // a música que foge volta sozinha à hora combinada (#265): aqui, 60 ms de uma vez
    const near = () => b.waitForFunction(() => Math.abs(guitarrero.match.slip) <= 12, null, { timeout: 20000 });
    await near(); await b.evaluate(() => { guitarrero.match.at += 60; }); await b.waitForTimeout(100); assert(await b.evaluate(() => guitarrero.match.slip) > 30, 'a música fugiu'); await near();
    await b.evaluate(() => { guitarrero.match.at -= 60; }); await b.waitForTimeout(100); await near(); await a.waitForFunction(() => Math.abs(guitarrero.match.slip) <= 12, null, { timeout: 20000 });
    const s = await Promise.all([a, b].map(p => p.evaluate(() => ({ off: guitarrero.match.off, slip: guitarrero.match.slip, t: performance.timeOrigin + performance.now() - guitarrero.now(), hits: guitarrero.play.hits, misses: guitarrero.play.misses, first: guitarrero.play.notes[0].t }))));
    assert(s[0].off < -400 && s[1].off === 0 && s.every(m => m.hits > 0 && !m.misses && Math.abs(m.slip) < 60), JSON.stringify(s));
    const together = s[0].t + s[0].off - s[1].t;            // o mesmo trecho da música, na mesma hora
    assert(Math.abs(together) < 40, `${together} ms`);
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [a, `sugestão aceita, só as notas enviadas, gravações com começos a ${-s[0].off} ms tocam a ${Math.round(Math.abs(together))} ms uma da outra`];
  },
  async 'primeira vez'() {                                 // treino no teclado, arquivo ruim, cancelar, a própria música e a primeira partida no Médio
    const p = await open('', { fresh: true }), page = () => p.evaluate(() => guitarrero.intro.page), raw = part('coco-do-lobisomem', 0.4), file = (name, buffer) => p.setInputFiles('#intro-arquivo', { name, mimeType: 'audio/mpeg', buffer });
    const focus = () => p.evaluate(() => document.activeElement.textContent), kept = () => p.evaluate(() => JSON.parse(localStorage.guitarrero ?? '{}'));
    assert.strictEqual(await focus(), 'Vamos tocar'); await shot(p, 'intro-ola');
    assert(!(await kept()).intro, 'só vale como vista depois de pular ou de chegar à música');
    await p.keyboard.press('Enter');
    // Primeiro passo: deixa passar uma vez, e ele se repete; depois toca certo
    await p.waitForFunction(() => guitarrero.intro.lesson.end && !guitarrero.intro.lesson.ok, null, { timeout: 30000 });
    assert.match(await p.textContent('.ordem'), /Quase!/);
    await p.waitForFunction(() => !guitarrero.intro.lesson.end && guitarrero.intro.lesson.at === 0);
    await p.evaluate(() => {                                // aperta cada nota na hora, pelo teclado, e segura as compridas
      const key = (t, code) => dispatchEvent(new KeyboardEvent(t, { code })), KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], did = new Set();
      const f = () => { const l = guitarrero.intro.lesson; if (!l) return; for (const n of l.play.notes) if (!did.has(n) && l.now >= n.ms - 20) { did.add(n); const k = KEYS[Math.log2(n.mask)]; key('keydown', k); const end = n.ms + n.sus; const up = () => (guitarrero.intro.lesson?.now ?? 1e9) > end + 30 || guitarrero.intro.lesson.now < n.ms - 100 ? key('keyup', k) : requestAnimationFrame(up); up(); } requestAnimationFrame(f); };
      f();
    });
    await p.waitForFunction(() => guitarrero.intro.lesson.at === 1, null, { timeout: 30000 }); await shot(p, 'intro-treino');
    assert.match(await p.textContent('.ordem'), /segure/);
    await p.waitForFunction(() => guitarrero.intro.page === 'musica', null, { timeout: 40000 });         // sem dedo, são só dois passos
    assert((await kept()).intro && await focus() === 'Escolher a música'); await shot(p, 'intro-musica');
    await file('nada.mp3', Buffer.from('isto não é música'));
    await p.waitForSelector('#intro [role=alert]');
    assert.match(await p.textContent('#intro [role=alert]'), /não abriu este arquivo/); await shot(p, 'intro-ruim');
    await hold(p); await file('Trio - Coco Novo.mp3', raw);
    await p.waitForFunction(() => guitarrero.intro.page === 'espera'); await shot(p, 'intro-espera');
    await p.getByRole('button', { name: 'Cancelar' }).click();
    await p.waitForFunction(() => guitarrero.intro.page === 'musica'); await free(p);
    assert.strictEqual(await p.locator('#intro [role=alert]').count(), 0, 'cancelar não é erro');
    await p.waitForFunction(() => !document.querySelector('#estudio-escolher').disabled, null, { timeout: 30000 });
    assert.strictEqual(await p.locator('#estudio-lista li').count(), 0, 'cancelada não entra na lista');
    await file('Trio - Coco Novo.mp3', raw);
    await p.waitForFunction(() => guitarrero.intro.page === 'pronta', null, { timeout: 60000 });
    assert.match(await p.textContent('#intro'), /Coco Novo.*Começa no Médio/); await shot(p, 'intro-pronta');
    assert.strictEqual(await focus(), 'Tocar agora');
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    assert.strictEqual(await p.evaluate(() => guitarrero.play.diff), 1, 'a primeira partida é no Médio');
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu', null, { timeout: 20000 });
    await p.click('#abrir-musicas');
    assert.strictEqual(await p.textContent('#convite'), '+ Ponha mais uma música'); assert.strictEqual(await page(), '');
    return [p, 'treino repete até sair, arquivo ruim avisa, cancelar não guarda, a música da pessoa abre no Médio, e não volta sozinha'];
  },
  async 'pular a apresentação'() {                         // três toques até escolher a música; sair no meio; rever em Opções; convite na lista
    const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, fresh: true }, p = await open('', phone);
    await p.tap('text=Vamos tocar'); await p.waitForFunction(() => guitarrero.intro.lesson?.now > 2300);
    assert.strictEqual(await p.locator('.licao li').count(), 3); await shot(p, 'intro-treino-dedo');
    await p.tap('text=Pular treino'); await hold(p);
    const [box] = await Promise.all([p.waitForEvent('filechooser'), p.tap('text=Escolher a música')]);
    await box.setFiles({ name: 'Trio - Coco Novo.mp3', mimeType: 'audio/mpeg', buffer: part('coco-do-lobisomem', 0.4) });
    await p.waitForFunction(() => guitarrero.intro.page === 'espera');
    await p.getByRole('button', { name: 'Pular' }).tap();     // no meio da conversão: ela segue sozinha, e o jogo avisa
    assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'menu'); await free(p);
    await p.waitForSelector('.folheto', { timeout: 150000 }); assert.match(await p.textContent('.folheto'), /Tá pronta!.*Coco Novo/); await shot(p, 'intro-aviso');
    await p.tap('.folheto button'); assert.strictEqual(await p.locator('.folheto').count(), 0);
    const q = await open('', phone);
    await q.tap('text=Pular');                              // direto na primeira tela
    await q.tap('#abrir-musicas'); await shot(q, 'intro-convite');
    await q.tap('#convite'); assert.strictEqual(await q.evaluate(() => guitarrero.intro.page), 'musica');
    await q.keyboard.press('Escape'); assert.strictEqual(await q.evaluate(() => guitarrero.screen), 'musicas', 'volta para onde estava');
    await q.tap('#voltar-menu'); await q.tap('.abrir-opcoes');
    assert.match(await q.textContent('.folheto'), /Do seu jeito/); await shot(q, 'intro-dica');
    await q.tap('.folheto button'); await q.tap('#fechar-opcoes'); await q.tap('.abrir-opcoes');
    assert.strictEqual(await q.locator('.folheto').count(), 0, 'cada dica, uma vez');
    await subject(q, 'jogo'); await q.tap('#rever'); assert.strictEqual(await q.evaluate(() => guitarrero.intro.page), 'ola');
    await q.tap('text=Vamos tocar'); await q.tap('text=Pular treino'); await q.tap('text=Tocar a da casa');
    await q.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    assert.strictEqual(await q.evaluate(() => guitarrero.play.diff), 1);
    assert.deepStrictEqual(q.errors, []);
    return [p, 'três toques até o arquivo, conversão segue sem a tela, convite na lista, rever em Opções'];
  },
  async 'treino com o dedo e o controle'() {
    const p = await open('', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, fresh: true, before: q => q.addInitScript(() => {
      localStorage.guitarrero ??= '{"up":true}';
      const pad = window.pad = { mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [pad];
    }) });
    await shot(p, 'intro-em-pe');
    await p.tap('text=Vamos tocar'); assert(await p.evaluate(() => { const cv = document.querySelector('#jogo'); return cv.height > cv.width; }), 'o treino em pé enche a tela');
    await p.evaluate(() => {                                // os polegares: aperta, segura e arrasta para onde a seta aponta
      const cv = document.querySelector('#jogo'), did = new Set(), at = l => [innerWidth / 2 + (l - 1.5) * 100 * innerWidth / 440, innerHeight - 158 * innerWidth / 440];
      const ev = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      let id = 10;
      const f = () => { const l = window.halt ? null : guitarrero.intro.lesson; if (!l) return; for (const n of l.play.notes) if (!did.has(n) && l.now >= n.ms - 20) { did.add(n);
        for (let i = 0; i < 4; i++) if (n.mask >> i & 1) { const k = id++, [x, y] = at(i), d = n.pull?.[i < 2 ? 0 : 1]; ev('pointerdown', k, x, y); if (d) setTimeout(() => ev('pointermove', k, x + (i < 2 ? 40 : -40), y), 60); setTimeout(() => ev('pointerup', k, x, y), n.pull ? 350 : n.sus + 80); } } requestAnimationFrame(f); };
      f();
    });
    await p.waitForFunction(() => guitarrero.intro.lesson?.at === 2, null, { timeout: 40000 }); await shot(p, 'intro-treino-em-pe');
    await p.waitForFunction(() => guitarrero.intro.page === 'musica', null, { timeout: 40000 }); await shot(p, 'intro-musica-em-pe');
    await p.evaluate(() => { window.halt = true; guitarrero.intro.skip(); });
    await p.tap('.abrir-opcoes'); await p.tap('.folheto button'); await subject(p, 'jogo'); await p.tap('#rever'); await p.tap('text=Vamos tocar');
    await p.evaluate(() => { pad.buttons[6].pressed = true; });
    await p.waitForFunction(() => guitarrero.intro.lesson.mode === 'pad');
    assert.strictEqual(await p.locator('.licao li').count(), 2, 'no controle não há nota de arrastar'); assert.match(await p.textContent('.ordem'), /Aperte a cor/);
    await p.evaluate(() => { pad.buttons[6].pressed = false; pad.buttons[9].pressed = true; });       // Start pula o treino
    await p.waitForFunction(() => guitarrero.intro.page === 'musica');
    await p.evaluate(() => { pad.buttons[9].pressed = false; }); await p.waitForTimeout(100); await p.evaluate(() => { pad.buttons[1].pressed = true; });
    await p.waitForFunction(() => guitarrero.screen === 'menu');
    return [p, 'aperta, segura e arrasta em pé; no controle são dois passos, Start pula e B sai'];
  },
  async 'treino dos gestos'() {                             // deitado, com os dedos fazendo o que os polegares desenhados mostram; da pausa e do resultado, e de volta
    const p = await open('', { viewport: { width: 806, height: 360 }, hasTouch: true, isMobile: true }), now = () => p.evaluate(() => guitarrero.screen), line = () => p.textContent('.frase-aula');
    await shot(p, 'treino-menu');
    await p.tap('#itens .abrir-treino'); assert.strictEqual(await now(), 'treino'); await shot(p, 'treino-lista');
    assert.strictEqual(await p.locator('.aulas button').count() >= 10, true); assert.deepStrictEqual(await tidy(p, '#treino'), [], 'lista');
    assert(await p.evaluate(() => { const b = document.querySelector('#treino .corpo'); return b.scrollHeight <= b.clientHeight + 1; }), 'a lista cabe na tela');
    await drills(p);
    await p.tap('[data-aula=hammer]'); assert.strictEqual(await now(), 'aula');
    await p.waitForFunction(() => guitarrero.treino.drill.now > 2900); await shot(p, 'treino-hammer-veja'); assert.deepStrictEqual(await tidy(p, '#aula .papel'), [], 'lição');
    await p.waitForFunction(() => guitarrero.treino.drill.stage === 1, null, { timeout: 20000 }); assert.strictEqual(await p.textContent('#aula .esq'), 'Ver de novo');
    await p.waitForFunction(() => guitarrero.treino.drill.gate); await press(p, 0); await p.waitForFunction(() => guitarrero.treino.drill.bad); assert.strictEqual(await line(), 'É o outro botão.'); await shot(p, 'treino-errou');
    await p.evaluate(() => { window.fingers = true; });
    await p.waitForSelector('.chave, #treino .botoes', { timeout: 60000 }); assert.match(await p.textContent('#treino'), /Você aprendeu!.*hammer-on/); await shot(p, 'treino-fim'); assert.deepStrictEqual(await tidy(p, '#treino'), [], 'cartão');
    await p.tap('#treino >> text=Próximo: Soltar sem bater');
    for (const id of ['pull', 'slide']) {
      if (id === 'slide') { await p.tap('#treino >> text=Outros'); assert.strictEqual(await p.locator('.aulas i').count(), 2); await p.tap('[data-aula=slide]'); }
      await p.tap('#aula .esq'); await p.waitForFunction(() => guitarrero.treino.drill.gate); await shot(p, `treino-${id}`);
      await p.waitForFunction(() => guitarrero.screen === 'treino', null, { timeout: 60000 });
    }
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.guitarrero).tips.filter(t => /^li/.test(t))), ['li.hammer', 'li.pull', 'li.slide']);
    await p.evaluate(() => { window.fingers = false; }); await p.tap('#treino >> text=Outros'); await p.tap('#treino .voltar'); assert.strictEqual(await now(), 'menu');
    await begin(p, 'Coco do Lobisomem', 'Difícil', 4); await at(p, 3000); await p.evaluate(() => { window.mine = guitarrero.play; mine.rock = 700; });
    await p.tap('#botao-pausa'); await shot(p, 'treino-pausa'); const was = await p.evaluate(() => [mine.score, mine.misses]);
    await p.tap('[data-in=pausa] .abrir-treino'); await p.tap('[data-aula=star]'); await p.tap('#aula .esq'); await p.waitForFunction(() => guitarrero.treino.drill.now >= 1900); await shot(p, 'treino-star');
    await p.keyboard.press('Space'); await p.waitForSelector('#treino .botoes', { timeout: 20000 });
    await p.tap('#treino >> text=Outros'); await p.tap('#treino .voltar'); assert.strictEqual(await now(), 'pausa'); assert.deepStrictEqual(await p.evaluate(() => [mine.score, mine.misses]), was);
    await p.tap('#voltar'); await p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.play === mine, null, { timeout: 20000 });
    await p.evaluate(() => { let n = 0; for (const x of mine.notes) if (!x.st && !x.from && !x.moon && n < 4) { x.pull = [1, 0]; x.soft = false; x.st = 2; n++; } mine.rock = 0; });      // errou as setas quatro vezes, e a fogueira apagou
    await p.waitForSelector('.folheto', { timeout: 20000 }); assert.match(await p.textContent('.folheto'), /Travou nas setinhas/); await shot(p, 'treino-convite');
    await p.tap('.folheto >> text=Treinar'); assert.strictEqual(await p.evaluate(() => guitarrero.treino.drill.lesson.id), 'arrows');
    await p.tap('#aula .dir'); await p.tap('#treino .voltar'); assert.strictEqual(await now(), 'fim'); assert.strictEqual(await p.locator('.folheto').count(), 0, 'um convite só');
    return [p, 'hammer-on, pull-off, slide e fogo azul com os dedos; a música espera na pausa; convite uma vez'];
  },
  async 'treino em pé'() {
    const p = await open('', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, kept: { ...SEEN, up: true, shake: 0 } });
    await shot(p, 'treino-em-pe-menu'); await p.tap('#itens .abrir-treino'); await shot(p, 'treino-em-pe-lista'); assert.deepStrictEqual(await tidy(p, '#treino'), [], 'lista');
    await drills(p); await p.evaluate(() => { window.fingers = true; });
    for (const id of ['arrows', 'full']) {
      await p.tap(`[data-aula=${id}]`); await p.tap('#aula .esq'); await p.waitForFunction(() => guitarrero.treino.drill.gate); await shot(p, `treino-em-pe-${id}`); assert.deepStrictEqual(await tidy(p, '#aula .papel'), [], id);
      await p.waitForSelector('#treino .botoes', { timeout: 60000 }); await p.tap('#treino >> text=Outros');
    }
    await p.tap('[data-aula=star]'); await p.waitForTimeout(400); await shot(p, 'treino-em-pe-star'); await p.tap('#aula .dir');
    await p.tap('[data-aula=sway]'); await p.tap('#aula .esq'); await p.waitForFunction(() => guitarrero.treino.drill.gate); await shot(p, 'treino-em-pe-sway');
    for (let i = 0; i < 60 && await p.evaluate(() => guitarrero.screen === 'aula'); i++) { const k = i % 2 ? 'ArrowLeft' : 'ArrowRight'; await p.keyboard.down(k); await p.waitForTimeout(450); await p.keyboard.up(k); }
    await p.waitForSelector('.chave'); assert.strictEqual(await p.textContent('.chave b'), 'Desligado'); await shot(p, 'treino-em-pe-fim');
    await p.tap('.chave'); assert.strictEqual(await p.textContent('.chave b'), 'Ligado'); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.guitarrero).shake), 2);
    const q = await open(''); await q.click('#itens .abrir-treino'); assert(await q.locator('[data-aula=star]').count() === 1 && await q.locator('[data-aula=hammer]').count() === 0, 'no computador, só o que há no computador'); await shot(q, 'treino-computador'); await q.keyboard.press('Escape'); assert.strictEqual(await q.evaluate(() => guitarrero.screen), 'menu');
    return [p, 'setinhas, lua inteira e ondular em pé; a chave no cartão; no computador, só o que serve lá'];
  },
  async 'história'() {                                      // os capítulos 1 e 2 (#168, #33): a vitória abre a cena, toque, teclado e controle, em pé, e sem os desenhos
    const short = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json')));
    short.songs.find(s => s.id === 'coco-do-lobisomem').length_ms = 5000;      // a música acaba logo
    const p = await open('', { viewport: { width: 806, height: 360 }, hasTouch: true, isMobile: true, before: q => q.route('**/data/catalog.json', r => r.fulfill({ json: short })) });
    const now = q => q.evaluate(() => guitarrero.screen), at = q => q.evaluate(() => guitarrero.historia.causo?.at), kept = q => q.evaluate(() => JSON.parse(localStorage.guitarrero).causo ?? 0), ready = q => q.waitForFunction(() => guitarrero.historia.ready);
    const go = async (q, k, n) => { await q.evaluate(([k, n]) => { const h = guitarrero.historia; h.play(k); while (h.causo.at < n) h.causo.next(); }, [k, n]); await ready(q); await q.waitForTimeout(900); };
    assert(!p.urls.some(u => u.includes('assets/causo')), 'os desenhos só vêm quando a história abre'); assert.deepStrictEqual(await tidy(p, '#canto'), [], 'canto do menu'); await shot(p, 'historia-menu');
    await p.tap('#abrir-historia'); assert.strictEqual(await now(p), 'historia'); assert.deepStrictEqual(await tidy(p, '#historia'), [], 'lista'); await shot(p, 'historia-lista');
    assert.strictEqual(await p.locator('.cenas button:not(:disabled)').count(), 1, 'só a primeira cena'); await p.tap('[data-cena=calcada]'); await ready(p);
    await p.waitForTimeout(1500); await shot(p, 'historia-verso'); assert.deepStrictEqual(await tidy(p, '#cena'), [], 'verso');
    await go(p, 0, 0); await p.tap('#cena .principal'); assert(await p.evaluate(() => !guitarrero.historia.causo.typing) && await at(p) === 0, 'o primeiro toque completa a fala'); await p.tap('#cena .principal'); assert.strictEqual(await at(p), 1);
    await p.tap('#cena .antes'); assert.strictEqual(await at(p), 0); await p.tap('#cena .pula'); assert.strictEqual(await now(p), 'historia'); assert.strictEqual(await kept(p), 1, 'a cena vista fica guardada');
    assert.match(await p.textContent('[data-cena=ensaio]'), /Vença uma música/); await p.tap('#historia .volta'); assert.strictEqual(await now(p), 'menu');
    await begin(p, 'Coco do Lobisomem', 'Fácil', 4); await p.waitForSelector('#fim .folheto', { timeout: 30000 }); assert.match(await p.textContent('#fim .folheto'), /Abriu uma cena/); await shot(p, 'historia-convite');
    await p.tap('#fim .folheto >> text=Assistir'); assert.strictEqual(await now(p), 'cena'); await p.tap('#cena .pula'); assert.strictEqual(await now(p), 'fim', 'da cena, volta ao resultado'); assert.strictEqual(await kept(p), 3);
    for (const [k, n] of [[0, 7], [1, 4], [2, 3], [3, 9], [4, 8], [5, 11], [6, 6], [7, 9], [8, 13], [9, 7]]) { await go(p, k, n); await shot(p, `historia-cena-${k + 1}`); assert.deepStrictEqual(await tidy(p, '#cena'), [], `cena ${k + 1}`); }
    const u = await open('', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, kept: { ...SEEN, up: true, causo: 8 } });
    await shot(u, 'historia-em-pe-menu'); await u.tap('#abrir-historia'); await shot(u, 'historia-em-pe-lista'); assert.deepStrictEqual(await tidy(u, '#historia'), [], 'lista em pé');
    for (const [k, n] of [[0, 0], [1, 4], [4, 9], [5, 9], [9, 1]]) { await go(u, k, n); await shot(u, `historia-em-pe-${k + 1}`); assert.deepStrictEqual(await tidy(u, '#cena'), [], `em pé, cena ${k + 1}`); }
    // Quem acabou o primeiro capítulo: a vitória abre o segundo, a lista abre nele e as setas passam de um ao outro
    const d = await open('', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, kept: { ...SEEN, causo: 10 } }), head = () => d.textContent('#historia h2');
    await d.tap('#abrir-historia'); assert.match(await head(), /^Capítulo 2/); assert.deepStrictEqual(await tidy(d, '#historia'), [], 'lista do capítulo 2'); await d.waitForTimeout(600); await shot(d, 'historia-capitulo-2');
    assert.deepStrictEqual(await d.$$eval('.cenas button', l => l.map(b => !b.disabled)), [true, false, false, false, false]);
    await d.tap('.capitulos button:first-child'); assert.match(await head(), /^Capítulo 1/); assert.strictEqual(await d.locator('.cenas button:not(:disabled)').count(), 5); assert.strictEqual(await d.getAttribute('.capitulos button:first-child', 'aria-disabled'), 'true');
    await d.tap('.capitulos button:last-child'); await d.tap('[data-cena=chegada]'); await d.tap('#cena .pula'); assert.match(await head(), /^Capítulo 2/, 'da cena, volta ao capítulo dela'); assert.strictEqual(await kept(d), 11);
    assert.strictEqual(await d.evaluate(() => { const w = guitarrero.historia.win(); return `${w.k} ${w.text}`; }), '6 2. O almoço');
    const c = await open('', { kept: { ...SEEN, causo: 2 }, before: q => q.addInitScript(() => { window.pad = { mapping: 'standard', index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; }) });
    const pad = async i => { for (const on of [true, false]) { await c.evaluate(([i, on]) => { pad.buttons[i].pressed = on; }, [i, on]); await c.waitForTimeout(250); } };
    await c.click('#abrir-historia'); await shot(c, 'historia-computador'); assert.deepStrictEqual(await tidy(c, '#historia'), [], 'lista no computador'); assert(await c.evaluate(() => { const l = document.querySelector('.cenas'); return l.scrollWidth <= l.clientWidth + 1; }), 'as cinco cenas cabem lado a lado'); await c.keyboard.press('Enter'); assert.strictEqual(await now(c), 'cena', 'o foco já está na cena nova'); await ready(c);
    await c.keyboard.press('ArrowRight'); await c.keyboard.press('ArrowRight'); assert.strictEqual(await at(c), 1); await c.keyboard.press('ArrowLeft'); assert.strictEqual(await at(c), 0);
    await c.focus('#cena .principal'); for (let i = 0; i < 6; i++) await c.keyboard.down('Enter'); await c.keyboard.up('Enter'); assert.strictEqual(await at(c), 1, 'segurar Enter no botão avança uma fala só');
    await c.evaluate(() => { const h = guitarrero.historia; while (h.causo.at < h.causo.scene.steps.length - 1) h.causo.next(); h.causo.next(); }); await c.waitForTimeout(100); for (let i = 0; i < 6; i++) await c.keyboard.down('Enter'); await c.keyboard.up('Enter'); assert.strictEqual(await now(c), 'historia', 'no fim, a tecla presa não abre outra cena');
    await pad(15); await pad(0); assert.strictEqual(await now(c), 'cena'); await ready(c); await pad(0); await pad(0); assert.strictEqual(await at(c), 1); await pad(14); assert.strictEqual(await at(c), 0); await pad(1); await pad(1); assert.strictEqual(await now(c), 'menu');
    // quem nunca abriu a história: a primeira vitória chama para a cena 1; dispensado, o convite não volta
    const newcomer = () => open('', { viewport: { width: 806, height: 360 }, hasTouch: true, isMobile: true, kept: { ...SEEN, tips: Object.keys(HELLO.tips) }, before: q => q.route('**/data/catalog.json', r => r.fulfill({ json: short })) }), n = await newcomer();
    await begin(n, 'Coco do Lobisomem', 'Fácil', 4); await n.waitForSelector('#fim .folheto', { timeout: 30000 }); assert.match(await n.textContent('#fim .folheto'), /A turma tem uma história/); await shot(n, 'historia-chamado');
    await n.tap('#fim .folheto >> text=Depois'); assert.strictEqual(await n.locator('#fim .folheto').count(), 0, 'o convite sai com um toque'); assert.strictEqual(await now(n), 'fim'); assert.strictEqual(await kept(n), 0);
    await n.tap('#fim-solo .recomecar'); await n.waitForFunction(() => guitarrero.screen === 'jogo'); await n.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 30000 }); await n.waitForTimeout(400); assert.strictEqual(await n.locator('#fim .folheto:has-text("A turma tem uma história")').count(), 0, 'e não volta na vitória seguinte');
    const y = await newcomer(); await begin(y, 'Coco do Lobisomem', 'Fácil', 4); await y.waitForSelector('#fim .folheto', { timeout: 30000 });
    await y.tap('#fim .folheto >> text=Assistir'); assert.strictEqual(await now(y), 'cena'); await y.tap('#cena .pula'); assert.strictEqual(await now(y), 'fim'); assert.strictEqual(await kept(y), 1, 'a cena 1 vista');
    const f = await open('', { viewport: { width: 806, height: 360 }, hasTouch: true, isMobile: true, before: q => q.route('**/assets/causo/bonecos-*.webp', r => r.abort()) });
    await f.evaluate(() => guitarrero.historia.play(0)); await f.waitForSelector('#cena .longo'); await shot(f, 'historia-sem-desenho'); assert.deepStrictEqual(await tidy(f, '#cena'), [], 'sem desenho');
    await f.tap('#cena .longo'); await f.tap('#cena .principal'); await f.tap('#cena .principal'); assert.strictEqual(await at(f), 1, 'a história segue só com o texto'); await shot(f, 'historia-so-texto');
    return [p, 'dez cenas, em dois capítulos; a primeira vitória convida uma vez, e a vitória abre a seguinte; toque, teclado, controle, em pé e sem os desenhos'];
  },
  async 'quem já joga'() {                                 // de antes da apresentação: com recorde, nada interrompe; as dicas vêm uma por visita
    const best = { 'coco-do-lobisomem/1/5/2': { score: 900, stars: 3, pct: 80 } }, p = await open('', { kept: { diff: 1, best } });
    assert.strictEqual(await p.evaluate(() => guitarrero.intro.page), ''); assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.guitarrero).intro), true);
    await step(p, 'perfil'); assert.match(await p.textContent('#perfil-como'), /Médio/, 'a dificuldade guardada fica');
    await leaveSongs(p); await p.click('#abrir-dupla');
    assert.match(await p.textContent('#online .folheto'), /quatro letras/); await shot(p, 'dica-letras');
    const sheet = await p.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), a = r('#online > .papel'), b = r('.folheto'); return [a.right <= b.left, b.right <= innerWidth, a.left >= 0]; });
    assert.deepStrictEqual(sheet, [true, true, true], 'a dica não cobre a folha');
    await p.click('#fechar-online'); await p.click('.abrir-opcoes'); assert.strictEqual(await p.locator('.folheto').count(), 0, 'uma dica por visita'); await p.click('#fechar-opcoes');
    // Na sala, com música própria: o convite para o bloco
    const [a, b] = await Promise.all([open('', { kept: { ...SEEN, tips: SEEN.tips.filter(t => t !== 'bloco' && t !== 'voz') } }), open('')]);
    await a.click('#abrir-estudio');
    await a.setInputFiles('#estudio-arquivos', { name: 'Trio - Coco Novo.mp3', mimeType: 'audio/mpeg', buffer: part('coco-do-lobisomem', 0.4) });
    await a.click('#estudio-instrumentos [type=submit]');
    await a.waitForFunction(() => /pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await a.click('#fechar-estudio'); await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
    await a.waitForSelector('#sala .folheto'); assert.match(await a.textContent('.folheto'), /Toquem a sua música.*Em Música/); await shot(a, 'dica-bloco');
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.screen === 'sala'); await a.click('.folheto button'); await a.waitForTimeout(300);
    assert.strictEqual(await a.locator('.folheto').count(), 0); assert.strictEqual(await b.locator('.folheto').count(), 0);
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [p, 'recorde guardado: sem apresentação; dica do lado, uma por visita; a do bloco só com música própria'];
  },
  async recordes() {                                       // Meu, Da turma e Global; recorde sem data; fim da partida; a troca pela ligação direta
    const coco = 'coco-do-lobisomem', kept = { ...SEEN, lanes: 5, best: { [`${coco}/1/5/2`]: { score: 7650, stars: 4, pct: 88 }, [`${coco}/2/5`]: { score: 900, stars: 5, pct: 97 } } };
    const p = await open('', { kept }), list = () => p.textContent('#ranking-lista'), none = () => p.textContent('#ranking-vazio');
    await song(p, 'Coco do Lobisomem');
    assert.deepStrictEqual(await tidy(p, '#perfil'), [], 'o botão não cobre o resumo nem os ajustes');
    await shot(p, 'recordes-botao');
    await p.click('#abrir-recordes'); await p.locator('#ranking-lista tr').waitFor();
    assert.match(await list(), /^1º★★★★7\.65088%sem data$/); await shot(p, 'recordes-meu');
    await p.click('#ranking-diff >> text=Difícil'); await p.waitForFunction(() => /contagem antiga você tem 5 estrelas/.test(document.querySelector('#ranking-vazio').textContent));
    await p.focus('#aba-meu'); await p.keyboard.press('ArrowRight');
    await p.waitForFunction(() => /Seja a primeira pessoa/.test(document.querySelector('#ranking-vazio').textContent)); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'aba-turma');
    await p.keyboard.press('ArrowRight'); await p.waitForFunction(() => /primeiro lugar está livre/.test(document.querySelector('#ranking-vazio').textContent)); assert(!await p.isVisible('#ranking-jeito'));
    await p.click('#fechar-ranking');
    // Fim da partida de quem não toca: convite na música sem ninguém; e o caminho para a mesma tela
    await begin(p, 'Frevo do Saci', 'Fácil', 5); await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 90000 });
    await p.waitForFunction(() => /Seja a primeira pessoa/.test(document.querySelector('#fim-festa').textContent)); await shot(p, 'recordes-convite');
    await p.click('#fim-recordes'); await p.click('#aba-meu'); await p.waitForFunction(() => /ainda não terminou/.test(document.querySelector('#ranking-vazio').textContent));
    assert.strictEqual(await p.inputValue('#ranking-musica'), 'frevo-do-saci'); await p.click('#fechar-ranking'); await p.click('#fim-solo .sair');
    // Na sala, as marcas vão pela ligação direta; o servidor não vê nenhuma
    const b = await open('');
    await p.evaluate(() => { const s = WebSocket.prototype.send; window.sent = []; WebSocket.prototype.send = function (m) { window.sent.push(m); return s.call(this, m); }; });
    await leaveSongs(p); await p.click('#abrir-dupla'); await p.fill('#apelido', 'Zeca'); await p.click('#criar'); await p.waitForFunction(() => guitarrero.screen === 'sala');
    await b.click('#abrir-dupla'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await p.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click();
    await b.waitForFunction(() => guitarrero.records.book.maps.some(m => m[3].some(r => r[0] === 'Zeca' && r[2] === 7650)), null, { timeout: 30000 });
    assert(await b.evaluate(() => /Zeca/.test(localStorage['guitarrero-marcas'])), 'guardado');
    const sent = await p.evaluate(() => window.sent); assert(sent.length && !sent.some(m => /turma|[[,:]7650[\],}]/.test(m)), 'nada das marcas pelo servidor');
    await b.click('#sala-sair'); await song(b, 'Coco do Lobisomem'); await pick(b, '#op-lanes', '5 cordas'); await b.click('#abrir-recordes'); await b.click('#aba-turma');
    await b.locator('#ranking-lista tr').waitFor(); assert.match(await b.textContent('#ranking-lista'), /Zeca7\.650/);
    assert.deepStrictEqual(b.errors, []);
    return [p, 'três abas com teclado, recorde sem data, contagem antiga, convite e troca pela ligação direta'];
  },
  async duelo() {                                           // feitiços, e quem para de tocar perde
    const [a, b] = await Promise.all([open('?auto'), open('')]);
    await together(a, b, 'duelo', 'Coco do Lobisomem', async () => shot(b, 'sala'));
    await at(b, 4500);
    for (const p of ['breu', 'corda', 'susto']) {
      await a.evaluate(k => guitarrero.net.send({ t: 'cast', power: k }), p);
      await b.waitForFunction(k => k === 'corda' ? guitarrero.play.dead >= 0 : guitarrero.play[k] > 0, p, { timeout: 3000 });
      await b.waitForTimeout(500);
    }
    await shot(b, 'duelo');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'fim' && /venceu/.test(document.querySelector('#fim-titulo').textContent), null, { timeout: 60000 })));
    assert.match(await a.textContent('#fim-titulo'), /Você venceu/); assert.match(await b.textContent('#fim-titulo'), /Zeca venceu/);
    assert.deepStrictEqual(b.errors, []);
    return [a, 'três feitiços chegam; quem não toca perde'];
  },
  async 'setas na sala'() {                                 // celular e controle recebem as mesmas setas; o teclado toca sem
    const pad = p => p.addInitScript(() => { window.manche = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.manche]; });
    const [a, b] = await Promise.all([open('?auto', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), open('', { before: pad })]);
    const enter = async (p, n) => { await p.evaluate(() => document.querySelector('#abrir-duelo').click()); await p.fill('#apelido', n); };
    await enter(a, 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    await enter(b, 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click(); await b.waitForFunction(() => guitarrero.screen === 'sala');
    await a.selectOption('#sala-musica', { label: 'Coco do Lobisomem' });
    assert(await b.locator('#sala-setas button').first().isDisabled() || await b.locator('#sala-setas button').nth(1).isDisabled(), 'quem entrou não escolhe');
    await b.locator('#sala-parte').getByRole('button', { name: 'Guitarra' }).click();      // com o mesmo instrumento, tudo igual para os dois
    await a.locator('#sala-setas').getByRole('button', { name: 'Com' }).click();
    await a.waitForFunction(() => /Maria.*sem setas/.test(document.querySelector('#sala-gente').textContent));
    await b.evaluate(() => { manche.axes = [0, 0.9, 0, 0]; }); await b.waitForTimeout(200); await b.evaluate(() => { manche.axes = [0, 0, 0, 0]; });
    await a.waitForFunction(() => !/sem setas/.test(document.querySelector('#sala-gente').textContent)); await shot(a, 'setas-sala'); await shot(b, 'setas-sala-controle');
    for (const p of [a, b]) await p.locator('#sala-diff').getByRole('button', { name: 'Difícil' }).click();
    await a.waitForFunction(() => (document.querySelector('#sala-gente').textContent.match(/Difícil/g) ?? []).length === 2);
    await a.click('#sala-pronto'); await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 })));
    const arrows = p => p.evaluate(() => JSON.stringify(guitarrero.play.notes.map(n => [n.mask, n.pull ?? 0])));
    assert.strictEqual(await arrows(a), await arrows(b), 'as mesmas notas e setas');
    // joga pelo controle, de verdade: botões e manche
    await b.evaluate(async () => {
      const { toward } = await import('./js/thumbs.js'), MAP = [6, 4, 5, 7], done = new Set(); window.puxou = 0;
      let was = null, from = 0;
      window.robo = setInterval(() => {
        const p = guitarrero.play, m = window.manche; if (!p) return;
        const now = p.now, due = p.notes.filter(n => n.ms <= now + 8 && n.ms > now - 60).reduce((a, n) => a | n.mask, 0);
        MAP.forEach((k, l) => { m.buttons[k] = { pressed: !!(due >> l & 1), value: due >> l & 1 }; });
        const n = p.armed;
        if (n !== was) { was = n; from = now; if (n) puxou++; }
        if (!n?.pull) { m.axes = [0, 0, 0, 0]; return; }
        const s = n.pull[0] && (now - from < 110 || !n.pull[1]) ? 0 : 1; m.axes = [...toward(n.pull[s], s).map(v => v * 0.95), 0, 0];
      }, 4);
    });
    await b.waitForFunction(() => guitarrero.play.first > 25, null, { timeout: 60000 }); await shot(b, 'setas-manche');
    const r = await b.evaluate(() => ({ hits: guitarrero.play.hits, misses: guitarrero.play.misses, pulled: puxou, on: guitarrero.play.spOn }));
    assert(r.pulled > 0 && r.hits > r.misses * 4, JSON.stringify(r));
    // troca para o teclado no meio: a seta deixa de pedir o gesto
    await b.evaluate(() => { clearInterval(robo); manche.axes = [0, 0, 0, 0]; manche.buttons = manche.buttons.map(() => ({ pressed: false, value: 0 })); }); await b.keyboard.press('f');
    await b.waitForFunction(() => guitarrero.play.bare);
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [b, `mesmas setas no celular e no controle; ${r.hits} acertos e ${r.misses} erros apontando o manche; o teclado toca sem`];
  },
  async 'guitarra no braço'() {                             // #169: vê as cores no braço, pousa os dedos uma vez, sem aula, e a partida é com quatro notas; os pontos das mãos são inventados
    const p = await open('', { kept: { ...SEEN, diff: 2, lanes: 5 }, before: lens }), base = JSON.parse(fs.readFileSync(path.join(__dirname, 'maos/braco.json')))[0].points.find(Boolean);
    await p.evaluate(base => {                              // up: os dedos no ar, do indicador ao mínimo. A câmera de mentira segue ligada, mas quem fala é esta mão
      window.up = []; const hear = guitarrero.maos.camera.on;
      const hand = up => base.map(([x, y], i) => { const f = i - 5 >> 2, n = (i - 5) % 4, b = base[5 + f * 4]; if (i > 4 && n && up.includes(f)) { x += (b[0] - x) * 0.22 * n; y += (b[1] - y) * 0.22 * n; } return [x, y + 0.05]; });
      const of = (l, k) => l.reduce((s, i) => s + base[i][k] / l.length, 0), w = 4 / 3, x = (of([5, 9, 13, 17], 0) - base[0][0]) * w, y = of([5, 9, 13, 17], 1) - base[0][1], n = Math.hypot(x, y);      // a mão do braço, que atravessa a tela por baixo dos dedos
      const arm = base.map(p => { const a = (p[0] - base[0][0]) * w, b = p[1] - base[0][1]; return [of([8, 12, 16, 20], 0) + ((a * x + b * y) / n + n) / w, of([8, 12, 16, 20], 1) + 0.05 + (b * x - a * y) / n]; });
      guitarrero.maos.camera.on = m => { if (m.lost) hear(m); };
      window.pousada = false; let last = 0; setInterval(() => { const now = performance.now(); if (guitarrero.maos.live && now - last > (guitarrero.screen === 'jogo' ? 20 : 120)) { last = now; hear({ t: performance.now() - 40, hands: [pousada ? hand(up) : null, arm], wide: w }); } }, 25);      // até a partida, oito leituras por segundo, como num celular simples
    }, base);
    await step(p, 'instrumento'); await p.click('#com-mao');
    await p.click('#mao [data-modo=braco]'); await shot(p, 'braco-desenho');
    await p.click('#mao >> text=Ligar a câmera');
    await p.waitForFunction(() => /Agora pouse/.test(document.querySelector('.mao-recado').textContent), null, { timeout: 30000 }); await shot(p, 'braco-pousar');
    assert.strictEqual(await p.evaluate(() => guitarrero.maos.hands.bands(4 / 3).spots.length), 4, 'só com o braço à vista as cores já estão nele');
    await p.evaluate(() => { pousada = true; });
    await p.waitForFunction(() => /Pronto!/.test(document.querySelector('.mao-recado').textContent), null, { timeout: 15000 });
    await p.evaluate(() => { up = [0, 1, 2, 3]; }); await p.waitForTimeout(600);
    await p.evaluate(() => { up = [0, 1, 3]; });
    await p.waitForFunction(() => document.querySelectorAll('.mao-pinos span.aceso').length === 1, null, { timeout: 5000 }); await shot(p, 'braco-toca');
    assert.strictEqual(await p.locator('.mao-pinos span').count(), 4, 'com cinco cordas, são quatro cores');
    const kept = await p.evaluate(() => JSON.parse(localStorage.guitarrero));
    assert(kept.hand && kept.handMode === 'braco' && !kept.arm, 'sem a aula, nada se guarda');
    await p.evaluate(() => { up = [0, 1, 2, 3]; }); await p.locator('#mao').getByRole('button', { name: 'Pronto', exact: true }).click();
    const at = () => p.getAttribute('#menu', 'data-passo');
    assert.strictEqual(await at(), 'dificuldade', 'com a câmera ligada, o passo seguinte é a dificuldade');
    await p.click('#passos >> text=Instrumento'); assert.strictEqual(await at(), 'instrumento'); await shot(p, 'braco-passos');
    await p.click('#passos >> text=Dificuldade'); assert.strictEqual(await at(), 'dificuldade', 'o rodapé também leva para a frente');
    await begin(p, 'Baião do Quintal', 'Difícil', 5);
    await p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.air, null, { timeout: 30000 });
    assert.strictEqual(await p.evaluate(() => guitarrero.play.lanes), 4);
    await p.evaluate(() => setInterval(() => {              // toca cada nota na hora
      const g = guitarrero, t = g.now(), order = g.maos.hands.order, down = new Set();
      for (const n of g.play?.notes ?? []) if (n.ms > t - 10 - Math.max(60, n.sus - 80) && n.ms < t + 10) for (let l = 0; l < 4; l++) if (n.mask >> l & 1) down.add(order[l]);
      up = [0, 1, 2, 3].filter(f => !down.has(f));
    }, 8));
    await p.waitForFunction(() => guitarrero.play.hits > 12 || guitarrero.screen !== 'jogo', null, { timeout: 60000 }); await shot(p, 'braco-partida');
    const got = await p.evaluate(() => [guitarrero.play.hits, guitarrero.play.misses]);
    assert(got[0] > 12 && got[1] <= 3, `acertos e erros: ${got}`);
    return [p, `quatro cores, ${got[0]} acertos e ${got[1]} erros`];
  },
  async 'mão na sala'() {                                   // a câmera liga no Pronto; negada ou caída, a partida segue com os polegares
    const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, before: lens }, [a, b] = await Promise.all([open('', phone), open('?auto')]);
    const enter = async (p, n) => { await p.evaluate(() => document.querySelector('#abrir-dupla').click()); await p.fill('#apelido', n); };
    await a.evaluate(() => { localStorage.guitarrero = JSON.stringify({ ...JSON.parse(localStorage.guitarrero ?? '{}'), handMode: 'libras', signs: [0, 1, 2] }); }); await a.reload(); await a.waitForFunction(() => window.guitarrero?.screen === 'menu');      // sozinho, toca em Libras: na sala é a pinça
    await enter(a, 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    await enter(b, 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click(); await b.waitForFunction(() => guitarrero.screen === 'sala');
    await a.selectOption('#sala-musica', { label: 'Baião do Quintal' });
    await a.locator('#sala-trilhas, #sala-lanes').getByRole('button', { name: '5', exact: true }).click();       // as mãos do teste são as de cinco pistas
    for (const p of [a, b]) await p.locator('#sala-diff').getByRole('button', { name: 'Fácil' }).click();
    await a.locator('#sala-mao').getByRole('button', { name: 'Gestos na câmera' }).click();
    await b.waitForFunction(() => /Zeca.*com gestos/.test(document.querySelector('#sala-gente').textContent));
    assert.strictEqual(await a.evaluate(() => hand.asked), 0, 'a câmera não liga antes do Pronto');
    await a.evaluate(() => { hand.deny = true; }); await a.click('#sala-pronto');
    await b.waitForFunction(() => /Zeca.*com os polegares/.test(document.querySelector('#sala-gente').textContent)); await shot(a, 'mao-sala-negada');
    await a.click('#sala-sair'); await a.waitForFunction(() => guitarrero.screen === 'menu');
    await a.evaluate(() => { hand.deny = false; });
    await enter(a, 'Zeca'); await a.fill('#codigo', await b.textContent('#sala-codigo')); await a.getByRole('button', { name: 'Entrar' }).click(); await a.waitForFunction(() => guitarrero.screen === 'sala');
    await b.waitForFunction(() => /Zeca.*com gestos/.test(document.querySelector('#sala-gente').textContent));
    await a.click('#sala-pronto'); await b.waitForFunction(() => /Zeca.*pronto/.test(document.querySelector('#sala-gente').textContent), null, { timeout: 60000 }); await shot(a, 'mao-sala');
    await b.click('#sala-pronto');
    await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 30000 })));
    assert(await a.evaluate(() => !!guitarrero.air && guitarrero.play.lanes === 5 && JSON.parse(localStorage.guitarrero).handMode === 'libras' && guitarrero.play.notes.every(n => !n.pull && !n.to && !n.moon)), 'notas do modo mão');
    await a.evaluate(() => hand.play());
    await a.waitForFunction(() => guitarrero.play.first > 6, null, { timeout: 40000 }); await shot(a, 'mao-sala-partida');
    const hits = await a.evaluate(() => guitarrero.play.hits); assert(hits > 1, `${hits} acertos com a mão`);
    await a.evaluate(() => hand.drop());
    await a.waitForFunction(() => !guitarrero.air); await a.waitForTimeout(300);
    assert.strictEqual(await a.evaluate(() => guitarrero.screen), 'jogo', 'câmera caída parou a partida da sala');
    assert(!await a.evaluate(() => JSON.parse(localStorage.guitarrero).hand), 'a sala mudou as Opções');
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [a, `${hits} acertos com a mão; negada ou caída, segue com os polegares`];
  },
  async turma() {                                           // sala de oito: uma tela e sete pessoas só na conversa
    const a = await open('?auto'), WebSocket = require(path.join(ROOT, 'server/node_modules/ws')), all = [];
    await a.click('#abrir-duelo'); await a.fill('#apelido', 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    const url = await a.evaluate(() => guitarrero.net.url), room = await a.textContent('#sala-codigo');
    assert.deepStrictEqual(await a.locator('#sala-quantos button').allTextContents(), ['2', '3', '4', '6', '8']);
    await a.locator('#sala-quantos').getByRole('button', { name: '8' }).click(); await a.waitForFunction(() => /Faltam 7/.test(document.querySelector('#sala-gente').textContent));
    assert(await a.isVisible('#abrir-voz') && !await a.isVisible('#abrir-bloco'), 'voz para todos, envio de músicas não'); await a.selectOption('#sala-musica', { label: 'Coco do Lobisomem' });
    for (let i = 1; i < 8; i++) {
      const ws = new WebSocket(url), say = m => ws.readyState === 1 && ws.send(JSON.stringify(m)), one = { ws, say, load: null, crowd: 0 };
      ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'load') { one.load = m; say({ t: 'loaded' }); } if (m.t === 'stands') one.crowd++; if (m.t === 'hurt') one.hurt = m.name; });
      await new Promise(ok => ws.once('open', ok)); all.push(one);
      say({ t: 'join', name: i > 5 ? 'Bia' : `Pessoa ${i}`, room, v: 3, pic: ['saci', 'iara', 'cuca'][i % 3] });
      await a.waitForFunction(n => document.querySelectorAll('#sala-gente .rosto').length === n, i + 1);
      if (i < 7) say({ t: 'ready', on: true });
    }
    await a.waitForFunction(() => document.querySelectorAll('#sala-gente .pronto').length === 6); await shot(a, 'turma-sala');
    all[6].say({ t: 'ready', on: true }); await a.click('#sala-pronto');
    await a.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    let k = 0; const beat = setInterval(() => { k++; all.forEach((o, i) => o.say({ t: 'state', score: 150 * (i + 1) * k, combo: 2, mult: 2, rock: 500, swing: 0 })); }, 200);
    try {
      await at(a, 5000);
      all[0].say({ t: 'leave' }); all[1].say({ t: 'end', score: 150, hits: 3, misses: 2, best: 3, failed: true });
      await a.evaluate(() => guitarrero.net.send({ t: 'cast', power: 'breu' })); await a.waitForTimeout(700); await shot(a, 'turma-duelo');
      all[4].say({ t: 'papo-on', on: true }); await a.waitForFunction(() => document.querySelector('#frases').checkVisibility()); all[4].say({ t: 'papo', text: 'Segura essa parte!' }); await a.waitForFunction(() => document.querySelector('#balao').checkVisibility());
      await shot(a, 'turma-conversa'); await a.click('#frases'); await shot(a, 'turma-frases'); await a.click('#frases');
      assert.strictEqual(all[6].hurt, 'Zeca', 'o feitiço pega quem está na frente'); assert(all.slice(0, 6).every(o => !o.hurt));
      assert.strictEqual(await a.evaluate(() => guitarrero.screen), 'jogo', 'saiu uma, apagou outra, e a partida segue');
    } finally { clearInterval(beat); }
    for (const o of all.slice(2)) o.say({ t: 'end', score: 150, hits: 3, misses: 2, best: 3, failed: true });
    await a.waitForFunction(() => guitarrero.screen === 'fim' && /Você venceu/.test(document.querySelector('#fim-titulo').textContent)); await shot(a, 'turma-fim');
    const rows = await a.locator('#fim-dupla tr').allTextContents();
    assert.strictEqual(rows.length, 8); assert.match(rows[0], /1ºZeca/); assert.match(rows[7], /Pessoa 1.*saiu/); assert(rows.some(r => /Bia 2/.test(r)));
    for (const o of all) o.ws.close();
    assert.deepStrictEqual(a.errors, []);
    return [a, 'oito na mesma partida: uma mensagem de placar para todos, saída no meio e colocação'];
  },
  async 'voz na turma'() {                                  // três páginas, uma ligação para cada par: quem fala aparece, sala grande não manda música, e quem sai não derruba os outros
    const all = await Promise.all([open('?auto'), open('?auto'), open('?auto')]), [a, b, c] = all;
    const enter = async (p, n) => { await p.click('#abrir-duelo'); await p.fill('#apelido', n); }, up = (p, n) => p.waitForFunction(k => { const l = guitarrero.voice.talk.lines; return l.length === k && l.every(x => x.link === 'direta'); }, n, { timeout: 25000 });
    const seen = (p, who, on) => p.waitForFunction(([n, v]) => [...document.querySelectorAll('#sala-gente li')].some(l => l.textContent.startsWith(n) && l.classList.contains('falando')) === v, [who, on], { timeout: 6000 });
    await enter(a, 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    await a.locator('#sala-quantos').getByRole('button', { name: '4' }).click(); await a.waitForFunction(() => /Faltam 3/.test(document.querySelector('#sala-gente').textContent));
    const code = await a.textContent('#sala-codigo');
    for (const [p, n] of [[b, 'Maria'], [c, 'Tonho']]) { await enter(p, n); await p.fill('#codigo', code); await p.getByRole('button', { name: 'Entrar' }).click(); await p.waitForFunction(() => guitarrero.screen === 'sala'); }
    await Promise.all(all.map(p => up(p, 2)));
    assert.match(await a.textContent('#sala-voz'), /Voz para todos.*endereço da sua internet/); assert(!await a.isVisible('#abrir-bloco'));
    assert.deepStrictEqual(await a.evaluate(() => [guitarrero.voice.conf.mode, guitarrero.voice.talk.mic ?? null, guitarrero.voice.talk.state('1')]), ['off', null, false], 'microfone fechado, e o placar pelo servidor');
    await b.click('#abrir-voz'); await b.locator('#voz [data-modo=ptt]').click(); await b.waitForFunction(() => guitarrero.voice.talk.mic);
    assert.match(await b.textContent('#voz-ligacao'), /com todo mundo/); await shot(b, 'voz-turma'); await b.click('#fechar-voz');
    await b.keyboard.down('v'); await Promise.all([seen(a, 'Maria', true), seen(c, 'Maria', true)]); await shot(a, 'voz-turma-sala');
    assert.strictEqual(await a.locator('#sala-gente .falando').count(), 1, 'só ela fala');
    await b.keyboard.up('v'); await Promise.all([seen(a, 'Maria', false), seen(c, 'Maria', false)]);
    // Na partida, o nome de quem fala fica verde; e um sai sem derrubar a ligação dos outros dois
    for (const p of all) await p.click('#sala-pronto');
    await Promise.all(all.map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 30000 })));
    await at(a, 3000); await b.keyboard.down('v'); await a.waitForFunction(() => guitarrero.voice.who.size && guitarrero.mate?.crowd.some(q => q.name === 'Maria' && q.talking), null, { timeout: 6000 }); await shot(a, 'voz-turma-jogo');
    const kept = await a.evaluateHandle(() => guitarrero.voice.talk.lines[0].pc);
    await c.close(); await a.waitForTimeout(3000);       // quem caiu ainda pode voltar: a vaga continua dela
    assert(await a.evaluate(pc => pc.connectionState === 'connected' && guitarrero.voice.talk.lines.some(l => l.pc === pc), kept), 'a ligação dos outros dois segue');
    await b.keyboard.up('v');
    assert.deepStrictEqual([...a.errors, ...b.errors], []);
    return [a, 'três pessoas, uma ligação por par, quem fala aparece na sala e na partida, e quem cai não derruba os outros'];
  },
  async 'cantar na sala'() {                                // uma pessoa canta e a outra toca: com a voz para todos, quem ouve toca um tico atrás, e ela chega no tempo da música
    const kid = require('node:child_process').spawn('node', ['--input-type=module', '-e', `import { start } from './index.js'; import { openDb } from './db.js'; const s = await start({ port: 0, db: await openDb('file::memory:') }); console.log('PORTA ' + s.port);`], { cwd: path.join(ROOT, 'server'), env: { ...process.env, GUITARRERO_SONGS: '../shared/' }, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      const port = await new Promise((ok, no) => { let s = ''; kid.stdout.on('data', d => { s += d; const m = /PORTA (\d+)/.exec(s); if (m) ok(m[1]); }); kid.on('exit', no); });
      const site = `?site&servidor=http://127.0.0.1:${port}`, LAG = 120, before = async q => { await q.addInitScript(echoed); await q.addInitScript(() => { navigator.mediaDevices.enumerateDevices = async () => []; }); };
      const a = await open(site, { kept: { ...SEEN, name: 'Zeca', sing: { '': LAG } }, before }), b = await open(site + '&auto', { kept: { ...SEEN, name: 'Maria' } }), here = p => p.waitForFunction(() => guitarrero.screen === 'sala');
      await a.click('#abrir-duelo'); await a.fill('#apelido', 'Zeca'); await a.click('#criar'); await here(a);
      await b.click('#abrir-duelo'); await b.fill('#apelido', 'Maria'); await b.fill('#codigo', await a.textContent('#sala-codigo')); await b.getByRole('button', { name: 'Entrar' }).click(); await here(b);
      await a.locator('#sala-parte').getByRole('button', { name: 'Cantar' }).click();
      await b.waitForFunction(() => /Zeca: canta/.test(document.querySelector('#sala-gente').textContent)); await a.waitForSelector('#sala-ouvir:visible');
      await a.waitForFunction(() => /não sai deste aparelho/.test(document.querySelector('#sala-dica').textContent)); assert(await b.locator('#sala-ouvir button').last().isDisabled(), 'só quem abriu a sala escolhe'); assert.strictEqual(await a.evaluate(() => asked), 0, 'escolher não abre o microfone');
      await a.locator('#sala-ouvir').getByRole('button', { name: 'Todo mundo' }).click(); await b.waitForFunction(() => /Você vai ouvir quem canta/.test(document.querySelector('#sala-dica').textContent));
      await a.waitForFunction(() => /a sala ouve a sua voz/.test(document.querySelector('#sala-dica').textContent)); await shot(a, 'cantar-sala');
      for (const p of [a, b]) await p.waitForFunction(() => guitarrero.voice.how === 'direta', null, { timeout: 20000 });
      await a.click('#sala-pronto'); await a.waitForFunction(() => document.querySelector('#sala-gente .pronto')); assert.deepStrictEqual(await a.evaluate(() => [asked, live()]), [1, 0], 'o Pronto pede o microfone e o fecha');
      await b.click('#sala-pronto');
      await Promise.all([a, b].map(p => p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 25000 })));
      assert.deepStrictEqual(await a.evaluate(() => [live(), guitarrero.play.lanes, guitarrero.voice.conf.mode]), [1, 2, 'off'], 'cantando, sem abrir a conversa');
      await a.evaluate(() => { setInterval(() => { if (guitarrero.play) guitarrero.play.rock = 900; }, 50); }); await at(a, 3000);      // os toques do teste não são a melodia: a fogueira dele não pode apagar
      // Um toque curto por segundo, no tempo da música, chegando ao microfone LAG ms depois; do outro lado, em que ponto da música ele soa
      await a.evaluate(async lag => { const snd = await import('/js/sound.js'), c = snd.context(), base = c.currentTime - snd.at(c.currentTime) / 1000; try { back.disconnect(); } catch { /* já estava */ } voice.gain.cancelScheduledValues(0); voice.gain.value = 0; tone.frequency.value = 440;
        for (let k = 5; k < 20; k++) { const t = base + k + lag / 1000; if (t < c.currentTime + 0.05) continue; voice.gain.setValueAtTime(0.5, t); voice.gain.setValueAtTime(0, t + 0.12); } }, LAG);
      const far = await b.evaluate(async () => {
        const snd = await import('/js/sound.js'), c = snd.context(), n = c.createAnalyser(), buf = new Float32Array(256), got = []; n.fftSize = 256;
        c.createMediaStreamSource(guitarrero.voice.talk.audio.srcObject).connect(n);
        let on = false, quiet = 0;
        while (guitarrero.now() < 17000) { n.getFloatTimeDomainData(buf); const loud = Math.max(...buf.map(Math.abs)) > 0.05, t = guitarrero.now(); if (loud) { if (!on && t - quiet > 300) got.push((t + 500) % 1000 - 500); on = true; quiet = t; } else on = false; await new Promise(r => setTimeout(r, 4)); }
        return { got, slip: guitarrero.match.slip, late: guitarrero.match.late, held: guitarrero.voice.talk.receiver.jitterBufferTarget };
      });
      await shot(b, 'cantar-sala-ouve'); await shot(a, 'cantar-sala-canta');
      const mid = far.got.slice(3).sort((x, y) => x - y)[far.got.slice(3).length >> 1];
      assert(far.late === 400 && far.held > 100 && far.got.length >= 7 && Math.abs(mid) < 80, JSON.stringify(far));
      assert(await b.evaluate(() => !guitarrero.mate.rival && guitarrero.mate.score >= 0) && await a.evaluate(() => guitarrero.mate.score > 0), 'placar dos dois lados');
      await a.evaluate(() => guitarrero.net.leave()); await b.waitForFunction(() => guitarrero.screen !== 'jogo', null, { timeout: 15000 });
      assert.deepStrictEqual([...a.errors, ...b.errors], []);
      return [a, `a voz chega a ${Math.round(mid)} ms do ponto certo da música; o microfone só abre no Pronto e na partida`];
    } finally { kid.kill(); }
  },
  async cordas() {                                          // vibra no acerto, afrouxa no erro, arrebenta depois de uma sequência grande
    const p = await open('?auto');
    const pure = await p.evaluate(async () => {
      const { Play } = await import('./js/game.js'), { shape, heldLine } = await import('./js/strings.js'), out = {};
      const notes = Array.from({ length: 40 }, (_, i) => { const m = 1 << i % 5; return [1000 + i * 500, 0, 0, m, m, m, m]; });
      const g = new Play({ notes: [notes] }, 0, 5, { auto: true });
      const run = (a, b) => { for (let t = a; t < b; t += 10) g.step(t, 0, 0); };
      run(0, 1010); out.hit = g.cord[0].kind; out.rest = g.cord[1].kind;
      g.auto = false; run(1010, 1700); out.miss = g.cord[1].kind;
      g.auto = true; run(1700, 17600); out.combo = g.combo;
      g.auto = false; run(17600, 18200); out.snap = g.cord[g.notes.find(n => n.st === 2 && n.ms > 10000).mask.toString(2).length - 1].kind;
      out.wide = Math.max(...[0, 1].flatMap(tom => Array.from({ length: 90 }, (_, i) => shape(1, i * 5, tom)?.blur ?? 0)));
      out.ends = [1, 2, 3].map(k => shape(k, 5000, 0)); out.gone = shape(1, 600, 0);
      const held = Array.from({ length: 200 }, (_, i) => heldLine(2000 + i * 5, 0, 2.5).map(q => Math.abs(q[0])));
      out.held = Math.max(...held.flat()); out.foot = Math.max(...held.map(h => h[0]));
      return out;
    });
    assert.deepStrictEqual([pure.hit, pure.rest, pure.miss, pure.snap], [1, 0, 2, 3], JSON.stringify(pure));
    assert(pure.combo >= 30 && pure.wide <= 7, JSON.stringify(pure)); assert.deepStrictEqual(pure.ends, [null, null, null]); assert.strictEqual(pure.gone, null);
    assert(pure.held > 5 && pure.held <= 8 && pure.foot < 1e-9, 'nota segurada: ' + JSON.stringify(pure));
    await begin(p, 'Coco do Lobisomem', 'Difícil', 5);
    const when = async (k, ms, name) => { await p.waitForFunction(([k, ms]) => guitarrero.play?.cord.some((s, l) => s.kind === k && !guitarrero.play.hold[l] && guitarrero.now() - s.t > ms && guitarrero.now() - s.t < ms + 120), [k, ms], { timeout: 40000 }); await shot(p, name); };
    await when(1, 40, 'corda-vibra');
    await p.waitForFunction(() => guitarrero.play.hold.some(h => h && h.sus > 300 && guitarrero.now() - h.ms > 60 && guitarrero.now() - h.ms < 200), null, { timeout: 40000 }); await shot(p, 'corda-segura');
    await p.evaluate(() => { guitarrero.play.auto = false; }); await when(2, 90, 'corda-frouxa'); await p.evaluate(() => { guitarrero.play.auto = true; });
    await p.waitForFunction(() => guitarrero.play.combo >= 32, null, { timeout: 40000 });
    await p.evaluate(() => { guitarrero.play.auto = false; }); await when(3, 150, 'corda-arrebenta');
    return [p, 'vibra, engrossa na nota segurada, afrouxa e arrebenta na hora certa, sem passar da pista'];
  },
  async acordes() {                                         // acordes, cor da esteira, barra de notas e a tela de opções
    const p = await open('?auto'), ch = JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json')));
    const pure = await p.evaluate(async () => {
      const { chordColor, chordAt, boardColor } = await import('./js/chords.js'), L = [[1000, 'C'], [2000, 'Gm'], [3000, 'Bbdim']];
      const all = 'C C# D Eb E F F# G Ab A Bb B'.split(' ').flatMap(n => [n, n + 'm', n + 'dim']).map(n => String(chordColor(n)));
      return { at: [999, 1000, 2500, 9e9].map(t => chordAt(L, t)), none: boardColor(L, 0), fade: boardColor(L, 2000) === String(chordColor('C')), full: boardColor(L, 2200) === String(chordColor('Gm')), n: new Set(all).size, same: String(chordColor('C')) === String(chordColor('C7')) && String(chordColor('Eb')) === String(chordColor('D#')) };
    });
    assert.deepStrictEqual(pure, { at: [-1, 0, 1, 2], none: null, fade: true, full: true, n: 36, same: true });
    assert(ch.chords.length > 5 && ch.chords.every(([t, n], i) => /^[A-G][b#]?(m7|m|7M|7|dim)?$/.test(n) && (!i || t > ch.chords[i - 1][0])));
    await begin(p, 'Coco do Lobisomem', 'Difícil', 5);
    const rail = want => p.evaluate(want => {              // o ponto da borda esquerda, no meio da esteira, mais perto da cor pedida
      const d = document.querySelector('#jogo').getContext('2d').getImageData(208, 226, 14, 10).data;     // várias linhas: o traço do compasso pode cruzar uma delas
      return [...Array(140).keys()].map(x => [...d.slice(x * 4, x * 4 + 3)]).sort((a, b) => Math.hypot(...a.map((v, i) => v - want[i])) - Math.hypot(...b.map((v, i) => v - want[i])))[0];
    }, want);
    const seen = new Set();
    for (const [t, n] of ch.chords.slice(0, 4)) {
      await at(p, t + 350);
      const want = await p.evaluate(async n => (await import('./js/chords.js')).chordColor(n), n), got = await rail(want);
      assert(want.every((v, i) => Math.abs(v - got[i]) < 40), `borda em ${n}: ${got}, esperado ${want}`);
      seen.add(n);
    }
    await p.evaluate(() => { guitarrero.play.auto = false; }); 
    await p.waitForFunction(() => { const n = guitarrero.play.notes; return n.filter((o, i) => o.st === 2 && n[i + 1]?.ms - o.ms > 320 && o.ms - n[i - 1]?.ms > 320).length > 1; }, null, { timeout: 30000 });   // erros longe de outra nota, para ler a cor na barra
    await p.evaluate(() => { guitarrero.play.auto = true; }); await p.waitForTimeout(1500);
    await shot(p, 'acordes');
    // A barra é a música inteira: em cada coluna que já passou, a cor na linha do meio (viva no acerto, apagada no erro); no que falta, nada. As medidas são as de drawBar, em hud.js
    const bar = await p.evaluate(async () => {
      const { play } = guitarrero, { COLS } = await import('./js/past.js'), cat = await (await fetch('data/catalog.json')).json(), len = cat.songs.find(s => s.title === 'Coco do Lobisomem').length_ms;
      const d = document.querySelector('#jogo').getContext('2d').getImageData(0, 11, 640, 1).data, r = { hit: [], miss: [], next: [], empty: [] };
      for (let i = 0; i < COLS; i++) {
        const l = play.notes.filter(n => Math.floor(n.ms / len * COLS) === i), at = (67 + i * 3) * 4, c = [...d.slice(at, at + 3)], sat = Math.max(...c) - Math.min(...c), lum = Math.max(...c);
        if (Math.abs(i / COLS * len - play.now) < 600) continue;       // em cima do cursor
        if (l.some(n => n.sus)) continue;
        if (l.every(n => !n.st)) (l.length ? r.next : r.empty).push(lum); else if (l.every(n => n.st === 1)) r.hit.push(sat); else if (l.every(n => n.st === 2)) r.miss.push([sat, lum]);
      }
      return r;
    });
    assert(bar.hit.length > 5 && bar.miss.length > 0 && bar.next.length > 10 && Math.min(...bar.hit) > 90 && bar.miss.every(([s, l]) => s < 45 && l > 70) && Math.max(...bar.next, ...bar.empty) < 80, `barra: ${JSON.stringify(bar)}`);
    await p.keyboard.press('Escape');
    await p.locator('[data-in=pausa] .abrir-opcoes').click();
    await shot(p, 'opcoes');
    for (const name of ['Barra de notas', 'Acordes', 'Cor do acorde', 'Cordas vibrando', 'Som aberto no fogo azul', 'Gritos no erro']) await flip(p, name);
    await p.keyboard.press('Escape');                       // fecha as opções, não a pausa
    assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'pausa');
    const kept = await p.evaluate(() => JSON.parse(localStorage.guitarrero)); assert.deepStrictEqual([kept.bar, kept.chords, kept.tint, kept.strings, kept.wide, kept.cry], [false, false, false, false, false, false]);
    await p.click('#voltar'); await p.waitForTimeout(1200);
    await shot(p, 'acordes-desligados');
    let wood, got, sp;                                      // o Star Power pode começar entre uma leitura e outra
    do { sp = await p.evaluate(() => guitarrero.play.spOn); wood = sp ? [80, 200, 255] : [226, 140, 70]; got = await rail(wood); } while (sp !== await p.evaluate(() => guitarrero.play.spOn));
    const lit = Math.max(...got) / Math.max(...wood);         // a borda pulsa: vale a cor, não o brilho
    assert(lit > .5 && wood.every((v, i) => Math.abs(v * lit - got[i]) < 40), `borda de madeira: ${got}, Star Power: ${sp}`);
    return [p, `cor certa em ${seen.size} acordes, barra com acerto, erro e o que falta vazio, opções guardadas`];
  },
  async 'opções'() {                                        // assuntos, ajustes e legenda (#45): cabe em pé e deitado, um toque muda, no nome só a legenda, e tudo pelas setas
    (await import('./options_test.mjs')); (await import('./buttons_test.mjs'));
    const p = await open('', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }), kept = () => p.evaluate(() => JSON.parse(localStorage.guitarrero)), text = id => p.textContent(`#opcoes-${id}`);
    await p.tap('#itens .abrir-opcoes');
    for (const [w, h] of [[640, 360], [800, 360], [844, 390], [390, 844], [360, 640], [1024, 768]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120);
      for (const id of ['jogo', 'tela', 'som', 'salas', 'controle', 'aparelho']) {
        await p.tap(`#assunto-${id}`);
        const bad = await p.evaluate(() => {
          const seen = e => e.offsetParent && getComputedStyle(e).visibility === 'visible', box = document.querySelector('#opcoes'), out = [], tall = Math.min(34, innerHeight * .1);
          for (const e of box.querySelectorAll('button, #opcoes-texto, #opcoes-quando')) { if (!seen(e)) continue; const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || e.matches('button') && r.height < tall) out.push(`${e.id || e.textContent} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); }
          for (const s of box.querySelectorAll('.papel')) if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) out.push(`folha ${s.scrollWidth}x${s.scrollHeight} em ${s.clientWidth}x${s.clientHeight}`);
          return out;
        });
        assert.deepStrictEqual(bad, [], `${w}x${h}, ${id}`);
        if (['tela', 'som', 'controle'].includes(id)) await shot(p, `opcoes-${id}-${w}x${h}`);
      }
    }
    await p.setViewportSize({ width: 800, height: 360 }); await p.tap('#assunto-tela');
    await p.tap('.ajuste:has([data-opt=chords]) > span'); assert.strictEqual(await text('nome'), 'Acordes'); assert.strictEqual((await kept()).chords ?? true, true, 'tocar no nome não muda');
    await p.tap('[data-opt=chords]'); assert.strictEqual((await kept()).chords, false, 'um toque muda'); assert.deepStrictEqual([await text('valor'), await text('mudar')], ['Desligado', 'Ligar']);
    await p.tap('#opcoes-mudar'); assert.strictEqual((await kept()).chords, true, 'o botão grande');
    // Setas: do assunto para a lista, dela para o botão, e Esc por passos
    await p.tap('#fechar-opcoes'); await p.tap('#itens .abrir-opcoes'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowDown');
    const at = () => p.evaluate(() => document.activeElement.id || document.activeElement.dataset.opt);
    assert.strictEqual(await at(), 'assunto-tela', 'abre no assunto de antes'); for (const k of ['ArrowDown', 'ArrowRight']) await p.keyboard.press(k);
    assert.strictEqual(await at(), 'op-tema'); await p.keyboard.press('ArrowDown'); assert.strictEqual(await at(), 'cry'); await p.keyboard.press('ArrowDown'); assert.strictEqual(await at(), 'op-cliques'); await p.keyboard.press('ArrowDown'); assert.strictEqual(await at(), 'buzz'); await p.keyboard.press('Enter'); assert.strictEqual((await kept()).buzz, false);
    await p.keyboard.press('ArrowRight'); assert.strictEqual(await at(), 'opcoes-mudar'); await p.keyboard.press('Enter'); assert.strictEqual((await kept()).buzz, true); await shot(p, 'opcoes-teclado');
    await p.keyboard.press('Escape'); assert.strictEqual(await at(), 'assunto-som'); await p.keyboard.press('Escape'); assert(!await p.locator('#opcoes').evaluate(e => e.open), 'Esc no assunto fecha');
    // A lista é a mesma no Início e na pausa; o que troca de tela fica apagado, diz por quê e não abre
    const all = () => p.evaluate(() => [...document.querySelectorAll('#opcoes .ajuste:not([hidden])')].map(e => e.firstChild.textContent));
    await p.tap('#itens .abrir-opcoes'); const home = await all(); await p.tap('#fechar-opcoes');
    await begin(p, 'Coco do Lobisomem', 'Médio', 4); await p.tap('#botao-pausa'); await p.tap('[data-in=pausa] .abrir-opcoes');
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('#opcoes [role=tab]:not([hidden])')].map(e => e.textContent)), ['Jogo', 'Tela', 'Som', 'Salas e voz', 'Controle', 'Aparelho']);
    assert.deepStrictEqual(await all(), home, 'a mesma lista na pausa'); await p.tap('#assunto-aparelho'); await p.tap('#abrir-rom', { force: true }); assert(!await p.locator('#rom').evaluate(e => e.open), 'apagado não abre'); assert.match(await p.textContent('#opcoes-quando'), /^Só fora da música/); await shot(p, 'opcoes-na-pausa');
    return [p, 'seis tamanhos de tela, um toque muda, setas e Esc por passos, e a pausa com a mesma lista do Início'];
  },
  async semouvir() {                                        // luz e vibração na batida, palavra e vibração longa no erro
    const p = await open('?');
    await p.evaluate(() => { window.buzzes = []; Object.defineProperty(navigator, 'vibrate', { value: ms => { buzzes.push([Math.round(guitarrero.now()), ms]); return true; } }); });
    await option(p, '#itens', 'Luzes na batida');
    assert.strictEqual(await p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return [o.buzz, o.hum, o.silent].join(); }), 'true,true,true');
    await p.evaluate(() => { buzzes.length = 0; });
    await shot(p, 'sem-ouvir-menu');
    await begin(p, 'Coco do Lobisomem', 'Fácil', 5);
    await at(p, 2600);
    await p.keyboard.press('a');                            // aperto sem nota
    await at(p, JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))).beats.find(b => b > 2700));
    await shot(p, 'sem-ouvir');
    await at(p, 7000);
    await p.keyboard.press('Escape');
    const all = await p.evaluate(() => buzzes), beats = JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))).beats;
    const pulse = all.filter(b => b[1] === 45 || b[1] === 22), miss = all.filter(b => b[1] === 200);
    assert(pulse.length >= 8 && miss.length >= 1, JSON.stringify(all));
    for (const [t] of pulse) assert(beats.some(b => t >= b - 5 && t - b <= 160), `vibração em ${t} fora da batida`);
    for (let i = 1; i < pulse.length; i++) assert(pulse[i][0] - pulse[i - 1][0] > 180, 'pulsos demais');
    assert(pulse.some(b => b[1] === 45) && pulse.some(b => b[1] === 22), 'compasso igual à batida');
    const fast = await p.evaluate(async () => {             // 240 batidas por minuto: no máximo 3 pulsos por segundo
      const { Feel } = await import('./js/feel.js'); let n = 0; const f = new Feel(() => n++);
      for (let t = 0; t < 10000; t += 16) { const i = Math.floor(t / 250); f.step(i, i * 250, i % 4 === 0, t); }
      return n;
    });
    assert(fast > 15 && fast <= 30, `pulsos em 10 s: ${fast}`);
    const blue = await p.evaluate(async () => {             // no fogo azul, sem buraco maior que um toque; e nada depois dele
      const { Feel } = await import('./js/feel.js'), l = []; let now = 0; const f = new Feel((ms, k) => l.push([now, ms, k]));
      const play = { spOn: false, mult: 1, sp: 2048, cord: [{ kind: 0, t: 0 }], pulled: -1e9, bigAt: -1e9 };
      for (; now < 12000; now += 16) { const on = now > 2000 && now < 9000; Object.assign(play, { spOn: on, mult: on ? 2 : 1, sp: on ? 2000 : 0 }); const i = Math.floor(now / 500); f.step(i, i * 500, i % 4 === 0, now, play); }
      const hum = l.filter(b => b[2] > 0 && b[2] < 0.3); let end = 0, hole = 0;
      for (const [t, ms] of l) if (t > 2000 && t < 9000) { if (end) hole = Math.max(hole, t - end); end = t + ms; }
      return [hum.length, hole, l.filter(b => b[1] === 0).length, hum.some(b => b[0] > 9000)];
    });
    assert(blue[0] > 10 && blue[1] <= 32 && blue[2] === 1 && !blue[3], `zumbido: ${blue}`);
    await option(p, '[data-in=pausa]', 'Vibração');
    assert.strictEqual(await p.evaluate(() => { buzzes.length = 0; return JSON.parse(localStorage.guitarrero).buzz; }), false);
    await p.click('#voltar');
    await at(p, 9500);
    assert.deepStrictEqual(await p.evaluate(() => buzzes), [], 'vibrou desligado');
    return [p, `${pulse.length} batidas no tempo, erro escrito e desliga na pausa`];
  },
  async letra() {                                           // do LRCLIB, guardada para depois, e a que vem com a música
    const asked = [], head = { 'access-control-allow-origin': '*' }, lrc = '[00:01.00]Olha o saci na cerca\n[00:03.00]Um verso comprido, com mais de quarenta e quatro letras, para quebrar\n[00:09.00]\n';
    const hit = { trackName: 'Frevo do Saci', artistName: 'Trio Fogueira', duration: 46, syncedLyrics: lrc };
    const p = await open('?auto', { before: q => q.route('https://lrclib.net/**', r => {
      asked.push(r.request().url());
      return r.fulfill(/api.search/.test(r.request().url()) ? { headers: head, json: [{ ...hit, artistName: 'Outra' }, hit] } : { status: 404, headers: head, json: {} });
    }) });
    await begin(p, 'Frevo do Saci', 'Expert', 5);
    assert.strictEqual(await sung(p, 3400), 'Olha o saci na cerca');
    assert.strictEqual(await sung(p, 5400), 'Um verso comprido, com mais de');
    await shot(p, 'letra-lrclib');
    assert.strictEqual(asked.length, 2, asked.join());
    await p.keyboard.press('Escape');
    await option(p, '[data-in=pausa]', 'Letra');
    assert.strictEqual(await p.evaluate(() => guitarrero.lyric), '');
    await option(p, '[data-in=pausa]', 'Letra');
    await p.locator('[data-in=pausa] .sair').click();
    await p.unroute('https://lrclib.net/**');
    await p.route('https://lrclib.net/**', r => { asked.push('de novo'); return r.abort(); });
    await begin(p, 'Frevo do Saci', 'Expert', 5);
    assert.strictEqual(await sung(p, 3400), 'Olha o saci na cerca');
    await p.keyboard.press('Escape'); await p.locator('[data-in=pausa] .sair').click();
    await begin(p, 'Coco do Lobisomem', 'Expert', 5);
    assert.strictEqual(await sung(p, 9500), 'Vó fechou a janelinha e o coco não parou');
    await shot(p, 'letra');
    assert.strictEqual(asked.length, 2, 'buscou letra que já tinha');
    return [p, 'busca, guarda, desliga na pausa e usa a que vem com a música'];
  },
  async estudio() {                                         // escolhe arquivos, converte, organiza, toca, recarrega e apaga
    const demo = path.join(SONGS, 'songs'), raw = fs.readFileSync(path.join(demo, 'coco-do-lobisomem.mp3'));
    const t = s => Buffer.concat([Buffer.from([3]), Buffer.from(s)]), tag = (id, s) => { const b = t(s), h = Buffer.alloc(10); h.write(id); h.writeUInt32BE(b.length, 4); return Buffer.concat([h, b]); };
    const body = Buffer.concat([tag('TIT2', 'Forró da Vó'), tag('TPE1', 'Zé do Quintal')]), n = body.length;
    const tagged = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, n >> 7, n & 127]), body, raw]);
    const p = await open('?auto');
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'faixa 1.mp3', mimeType: 'audio/mpeg', buffer: tagged }, { name: 'Trio - Frevo_Novo.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(demo, 'frevo-do-saci.mp3')) },
      { name: 'texto.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('isto não é som') }]);
    await p.click('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /2 músicas prontas/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    assert.match(await p.textContent('#estudio-aviso'), /texto: O navegador não abriu/);
    const fields = async () => { const l = []; for (const t of ['Forró da Vó', 'Frevo Novo']) l.push(await (await fixer(p, t)).evaluate(e => [...e.querySelectorAll('label input, label select')].map(f => f.value).join('/'))); await shelf(p); return l; };
    assert.deepStrictEqual(await p.locator('#estudio-lista b').allTextContents(), ['Forró da Vó', 'Frevo Novo']);
    assert.deepStrictEqual(await fields(), ['Forró da Vó/Zé do Quintal//Minhas músicas', 'Frevo Novo/Trio//Minhas músicas']);
    await fixer(p, 'Forró da Vó'); await p.getByLabel('Aba de Forró da Vó').selectOption('Forró do Quintal');
    await fixer(p, 'Frevo Novo'); await p.getByLabel('Aba de Frevo Novo').selectOption('+');
    await p.getByLabel('Nome da aba nova').fill('Festa');
    await p.keyboard.press('Enter');
    await p.getByRole('button', { name: 'Subir Frevo Novo' }).click();
    await p.waitForFunction(() => document.querySelector('#arrumar [aria-label^=Subir]').disabled);
    await shot(p, 'arrumar'); await shelf(p); await shot(p, 'estudio');
    await p.reload();
    await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await songs(p);
    const seen = [];
    seen.push(...await p.locator('#op-aba button').allTextContents());
    assert.deepStrictEqual(seen, ['Todas', 'Forró do Quintal', 'Minhas']);       // uma aba só da pessoa é a mesma coisa que Minhas
    await pick(p, '#op-aba', 'Minhas');
    assert.deepStrictEqual(await p.locator('#lista button:not(#convite) > span').allTextContents(), ['Frevo Novo', 'Forró da Vó'], 'Minhas são todas as da pessoa, até a que ela pôs numa aba da casa');
    await pick(p, '#op-aba', 'Todas');
    await shot(p, 'estudio-menu');
    let fixed, before;
    for (const lanes of [2, 6]) {                           // o robô acerta todas: notas possíveis, na ordem e a tempo
      await begin(p, 'Forró da Vó', 'Expert', lanes);
      await at(p, 9000);
      before ??= await p.evaluate(() => structuredClone(guitarrero.chart.chords));
      const s = await stat(p);
      assert(s.total > 100 && s.hits > 10 && s.misses === 0, JSON.stringify(s));
      if (lanes === 6) await shot(p, 'estudio-jogo');
      await p.keyboard.press('Escape');
      if (lanes === 2) {                                    // corrige o acorde de agora, e nos outros iguais, na pausa; o jogo seguinte abre corrigido
        const name = () => p.textContent('#acerto-qual'), was = (await p.click('#acerto summary'), await name()).split(' ')[0], b = p.locator('#acerto-palpites button').first(), to = await b.textContent();
        await b.click();
        assert.strictEqual((await name()).split(' ')[0], to);
        await shot(p, 'acorde-errado');
        if (await p.locator('#acerto-todos').isVisible()) await p.click('#acerto-todos');
        fixed = [was, to];
        assert(await p.evaluate(([a, b]) => !guitarrero.chart.chords.some(x => x[1] === a) && guitarrero.chart.chords.some(x => x[1] === b), fixed));
      } else {
        assert(await p.evaluate(([a]) => !guitarrero.chart.chords.some(x => x[1] === a), fixed), 'correção guardada');
        // volta ao que era para medir os acordes achados
        await p.evaluate(async was => { guitarrero.chart.chords.splice(0, 1e6, ...was); }, before);
      } await p.locator('[data-in=pausa] .sair').click();
    }
    // O que se ouve bate com as notas: as batidas achadas ficam perto das do chart verdadeiro
    const near = await p.evaluate(async () => {
      const a = guitarrero.chart.beats, b = (await (await fetch('data/charts/coco-do-lobisomem.json')).json()).beats;
      return b.filter(x => x > 4000 && a.some(y => Math.abs(y - 2000 - x) < 50)).length / b.filter(x => x > 4000).length;
    });
    assert(near > 0.9, `batidas no lugar: ${near}`);
    const tone = await p.evaluate(async () => {              // e os acordes têm a raiz certa quase sempre
      const got = guitarrero.chart.chords, c = await (await fetch('data/charts/coco-do-lobisomem.json')).json(), b = c.beats.filter(x => x > 4000);
      const root = (l, t) => l.findLast(x => x[0] <= t)?.[1].match(/^[A-G][#b]?/)[0];
      return b.filter(x => root(got, x + 2150) === root(c.chords, x + 150)).length / b.length;
    });
    assert(tone > 0.8, `acordes certos: ${tone}`);
    await leaveSongs(p);
    await p.locator('#inicio').getByRole('button', { name: 'Minhas Músicas' }).click();
    // Cópia de segurança: guarda, apaga e traz de volta com notas, som e aba
    const save = async (sel, name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]), f = path.join(OUT, name); await d.saveAs(f); return [f, d.suggestedFilename()]; };
    const [copy] = await (await more(p), save('#estudio-guardar', 'copia.zip'));
    await (await fixer(p, 'Forró da Vó')).getByRole('button', { name: /^Apagar/ }).click(); await shot(p, 'apagar'); await p.locator('#pergunta').getByRole('button', { name: 'Cancelar' }).click(); await shelf(p); assert.strictEqual(await p.locator('#estudio-lista li').count(), 2, 'desistir apagou');
    await erase(p, 'Forró da Vó'); await p.waitForFunction(() => document.querySelector('#estudio').open && document.querySelectorAll('#estudio-lista li').length === 1);
    await p.setInputFiles('#estudio-copia', copy);
    await p.waitForFunction(() => /1 música voltou/.test(document.querySelector('#estudio-aviso').textContent));
    assert.deepStrictEqual(await fields(), ['Forró da Vó/Zé do Quintal//Forró do Quintal', 'Frevo Novo/Trio//Festa']);
    await p.setInputFiles('#estudio-copia', { name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('não é cópia nenhuma, só um texto') });
    await p.waitForFunction(() => /não é uma cópia/.test(document.querySelector('#estudio-aviso').textContent));
    // Disco de PS1 com as duas músicas da pessoa e uma do jogo
    await more(p, '#abrir-disco');
    assert.match(await p.textContent('#disco-soma'), /^2 músicas, /);
    await p.getByLabel('Xote da Lua Cheia').check();
    await p.getByLabel('Nome do disco').fill('Forró da Família');
    await shot(p, 'disco');
    await p.click('#disco-fazer');
    await p.waitForSelector('#disco-baixar:not([hidden])', { timeout: 60000 });
    await shot(p, 'disco-pronto');
    const [zip, name] = await save('#disco-baixar', 'disco.zip'), dir = path.join(OUT, 'disco');
    assert.strictEqual(name, 'Forro_da_Familia.zip');
    fs.rmSync(dir, { recursive: true, force: true });
    require('node:child_process').execFileSync('unzip', ['-q', zip, '-d', dir]);          // confere também a soma do .zip
    const bin = fs.readFileSync(path.join(dir, 'Forro_da_Familia.bin')), cue = fs.readFileSync(path.join(dir, 'Forro_da_Familia.cue'), 'utf8');
    assert.strictEqual(bin.length % 2352, 0);
    assert.strictEqual(cue.match(/AUDIO/g).length, 3);
    for (const t of ['GUITAR.EXE;1', 'SONG02.LYR;1', 'Forr\xF3 da Fam\xEDlia', 'Forr\xF3 da V\xF3', 'Festa', 'Xote da Lua Cheia']) assert(bin.includes(Buffer.from(t, 'latin1')), `faltou ${t} no disco`);
    await p.click('#fechar-disco');
    await erase(p, 'Forró da Vó'); await erase(p, 'Frevo Novo');
    await p.waitForFunction(() => !document.querySelector('#estudio-lista li'));
    assert(await p.isVisible('#estudio-primeira'), 'lista vazia sem o botão de pôr música'); await p.locator('#fechar-estudio').click();
    assert.strictEqual(await p.locator('#lista button:not(#convite)').count(), 5);
    assert.strictEqual(await p.evaluate(() => new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => { o.result.transaction('files').objectStore('files').count().onsuccess = e => r(e.target.result); }; })), 0);
    return [p, `tags, nome do arquivo, abas, ordem, jogo e apagar; ${Math.round(near * 100)}% das batidas no lugar`];
  },
  async 'espaço e limpeza'() {                              // o banco, a gaveta e a pasta de verdade; as contas e as falhas estão em clean_test.mjs
    const mark = '/1/5/2', best = Object.fromEntries(['coco-do-lobisomem', 'meu-fica'].map(k => [k + mark, { score: 900, stars: 3, pct: 81 }]));
    const p = await open('', { viewport: { width: 780, height: 360 }, kept: { ...SEEN, name: 'Zeca', best, tint: false, speed: 2, offset: 90, tab: 'Festa' } });
    await p.evaluate(async () => {                          // três músicas: duas que vieram de uma sala e uma da pessoa
      const s = await import('/js/studio.js'), chart = await (await fetch('/data/charts/coco-do-lobisomem.json')).json(), card = (title, c, n) => [{ title, artist: '', ms: 60000, file: c.repeat(64) }, new Blob([new Uint8Array(n)]), chart];
      const got = [await s.receive(...card('Baião', 'a', 900000), 0), await s.receive(...card('Frevo', 'b', 400000), 1), await s.receive(...card('Coco', 'c', 300000), 2)];
      const db = await new Promise(ok => { const r = indexedDB.open('guitarrero-estudio'); r.onsuccess = () => ok(r.result); }), t = db.transaction('songs', 'readwrite');
      t.objectStore('songs').put({ ...got[2], src: 'Trio - Coco.mp3|300000' });
      await new Promise(ok => { t.oncomplete = ok; }); db.close();
      const o = JSON.parse(localStorage.guitarrero); for (const x of got) o.best[`${x.id}/1/5/2`] = { score: 5, stars: 1, pct: 9 }; localStorage.guitarrero = JSON.stringify(o);
      localStorage[`letra:${got[0].id}`] = localStorage[`letra:${got[2].id}`] = '{"at":1,"lrc":""}'; localStorage.outro = 'fica';
      for (const n of ['guitarrero-ouvido', 'outra-gaveta']) await (await caches.open(n)).put('/x', new Response(new Uint8Array(200000)));
    });
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.evaluate(async () => {                          // depois de abrir: abrir já joga fora o disco de outra visita
      const root = await navigator.storage.getDirectory();
      for (const n of ['disco-ps1', 'outra-pasta']) { const w = await (await (await root.getDirectoryHandle(n, { create: true })).getFileHandle('faixa0', { create: true })).createWritable(); await w.write(new Uint8Array(500000)); await w.close(); }
    });
    const all = () => p.evaluate(async () => {
      const s = await import('/js/studio.js'), l = await s.list(), dirs = [];
      for await (const n of (await navigator.storage.getDirectory()).keys()) dirs.push(n);
      return { songs: l.map(x => x.title).sort(), files: (await Promise.all(l.map(x => s.open(x.id)))).filter(f => f?.audio.size && f.chart).length, dirs: dirs.sort(), boxes: (await caches.keys()).sort(), opt: JSON.parse(localStorage.guitarrero), words: Object.keys(localStorage).filter(k => k.startsWith('letra:')).length, other: localStorage.outro };
    });
    const press = name => p.locator('#limpeza').getByRole('button', { name }).click(), told = t => p.waitForFunction(t => document.querySelector('#limpeza-aviso').textContent.includes(t), t, { timeout: 10000 });
    await p.getByRole('button', { name: 'Minhas Músicas' }).click(); await more(p, '.abrir-limpeza');
    await p.waitForSelector('#limpeza-apagar'); await shot(p, 'limpeza');
    const text = await p.textContent('#limpeza'); for (const re of [/Separador de instrumentos0,2 MB/, /Provisórios0,5 MB/, /Baiãorecebida, \d,\d MB/]) assert.match(text, re);
    const before = await all(); assert.deepStrictEqual([before.songs.length, before.files], [3, 3]);
    await press(/^Só as recebidas \(2\)/); await p.click('#limpeza-apagar'); await shot(p, 'limpeza-pergunta');
    await press('Deixar como está'); assert.deepStrictEqual(await all(), before, 'desistir apagou');
    await p.click('#limpeza-apagar'); await press(/^Apagar,/); await told('2 músicas apagadas'); await shot(p, 'limpeza-apagadas');
    let now = await all();
    assert.deepStrictEqual([now.songs, now.files, now.words, Object.keys(now.opt.best).length], [['Coco'], 1, 1, 3]);
    await press('Limpar: Provisórios'); await press(/^Limpar,/); await told('Provisórios'); await press('Apagar: Separador de instrumentos'); await press(/^Apagar,/); await told('Separador');
    await press('Opções ao padrão'); await press('Voltar ao padrão'); await told('Opções');
    now = await all();
    assert.deepStrictEqual([now.dirs, now.boxes, now.other, now.songs], [['outra-pasta'], ['outra-gaveta'], 'fica', ['Coco']]);
    assert.deepStrictEqual([now.opt.tint, now.opt.speed, now.opt.offset, now.opt.name, now.opt.tab, Object.keys(now.opt.best).length], [true, 0, 0, 'Zeca', 'Festa', 3]);
    await press('Apagar recordes'); await press('Apagar os recordes'); await told('Recordes'); assert.deepStrictEqual((await all()).opt.best, {});
    await p.click('#fechar-limpeza'); await p.waitForFunction(() => document.querySelector('#estudio').open); assert.strictEqual(await p.locator('#estudio-lista li').count(), 1); await p.click('#fechar-estudio');
    // Com a conta ligada os recordes voltariam: a tela leva a ela. Por Opções, só no menu
    await vault(p); await p.click('#nuvem-ligar'); await p.waitForFunction(() => /Pronto/.test(document.querySelector('#nuvem-aviso').textContent), null, { timeout: 20000 }); await p.click('#fechar-nuvem');
    await subject(p, 'aparelho'); assert.match(await p.textContent('#abrir-nuvem'), /^Meu progresso/, 'fechar volta para Opções'); await shot(p, 'limpeza-em-opcoes'); await p.click('#opcoes .abrir-limpeza'); await p.waitForSelector('#limpeza .soma'); await press('Apagar recordes'); await shot(p, 'limpeza-conta'); await press('Abrir Meu progresso');
    assert(await p.locator('#nuvem').evaluate(e => e.open)); await p.click('#fechar-nuvem'); await p.click('#fechar-opcoes');
    await begin(p, 'Coco do Lobisomem', 'Fácil', 4); await at(p, 500); await p.keyboard.press('Escape'); await p.click('[data-in=pausa] .abrir-opcoes');
    await subject(p, 'aparelho'); assert(await p.locator('#graficos').isVisible()); for (const [q, d] of [['#abrir-nuvem', '#nuvem'], ['#opcoes .abrir-limpeza', '#limpeza']]) { await p.click(q, { force: true }); assert(!await p.locator(d).evaluate(e => e.open), 'limpeza e conta durante uma partida'); assert.match(await p.textContent('#opcoes-quando'), /^Só fora da música/); assert(await p.locator('#opcoes-mudar').isHidden()); }
    return [p, 'só some o que foi marcado; desistir, conta ligada e partida não apagam'];
  },
  async 'edição'() {                                        // contas do editor, sem tela; Edit.java repete o roteiro
    const p = await open();
    return [p, (await import('./edit_test.mjs')).check()];
  },
  async 'cenas na campanha'() {                             // as cenas da história (#168) entre as músicas da campanha (#167)
    const chart = JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))), sound = [...part('coco-do-lobisomem', 0.1)];
    const p = await open('', { viewport: { width: 921, height: 411 }, hasTouch: true, isMobile: true, kept: { ...SEEN, tips: Object.keys(HELLO.tips), diff: 0, lanes: 4, calm: true, graficos: 3 } }), kept = () => p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero); return [o.causo ?? 0, Object.keys(o.campanha.won).length]; });
    const on = name => p.waitForFunction(n => window.guitarrero?.screen === n, name, { timeout: 40000 });
    await p.evaluate(async ([chart, sound]) => {
      const s = await import('/js/studio.js');
      for (const title of ['Alvorada', 'Boi Manso', 'Ciranda', 'Dança do Bode']) await s.receive({ file: `${title}.mp3|1`, ms: 5000, title, artist: 'Trio' }, new Blob([new Uint8Array(sound)]), { ...chart, notes: chart.notes.map(l => l.filter((n, i) => n[0] < 4000 || !i)) }, 0);
      // Alvorada está no baixo, e o de Boi não tem notas no Expert: se fosse para ele, Boi sairia da campanha
      const all = await s.list(), [a, b] = ['Alvorada', 'Boi'].map(n => all.find(x => x.title.startsWith(n))), f = await s.open(b.id), db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction(['songs', 'files'], 'readwrite'), end = new Promise(r => { t.oncomplete = r; });
      t.objectStore('songs').put({ ...a, part: 'baixo', parts: ['baixo'] }); t.objectStore('songs').put({ ...b, part: 'guitarra', parts: ['guitarra', 'baixo'] });
      t.objectStore('files').put({ ...f, parts: { baixo: { chart: { ...f.chart, notes: f.chart.notes.map((l, d) => (d === 3 ? [] : l)) } } } }, b.id);
      await end; db.close();
    }, [chart, sound]);
    await p.reload(); await on('menu'); await p.tap('#abrir-campanha');
    for (const n of ['Alvorada', 'Boi', 'Ciranda', 'Dança']) await p.locator('#campanha .musicas button', { hasText: n }).tap();
    await p.locator('#campanha .principal').tap(); await p.locator('#campanha .principal').tap();
    for (let i = 0; i < 4; i++) {
      await on('cena'); assert.deepStrictEqual(await kept(), [2 * i, i], `antes da música ${i + 1}, a cena ${i + 1}`);
      if (!i) { await p.waitForFunction(() => guitarrero.historia.ready); await p.waitForTimeout(900); await shot(p, 'campanha-cena'); }
      await p.tap('#cena .pula'); await on('jogo'); assert.deepStrictEqual(await kept(), [2 * i + 1, i], 'da cena direto à música');
      if (i === 1) { await p.tap('#botao-pausa'); await p.locator('[data-in=pausa] .sair').tap(); await on('campanha'); await p.locator('#campanha .principal').tap(); await on('jogo'); assert.deepStrictEqual(await kept(), [3, 1], 'sair e voltar não repete a cena'); }
      await on('fim');
      if (i < 3) { assert.strictEqual(await p.locator('#fim .folheto:has-text("cena")').count(), 0, 'no meio da campanha não há convite'); await p.tap('#fim-proxima'); }
    }
    await p.waitForSelector('#fim .folheto'); assert.match(await p.textContent('#fim .folheto'), /Abriu uma cena/); assert.strictEqual(await p.textContent('#fim-ranking'), 'Campanha completa! Você venceu todas as músicas.'); await shot(p, 'campanha-cena-final');
    await p.tap('#fim .folheto >> text=Assistir'); await on('cena'); await p.tap('#cena .pula'); await on('fim'); assert.deepStrictEqual(await kept(), [9, 4], 'a última cena no resultado');
    // Completa, com a história atrasada: a cena recusada no convite não passa sozinha
    await p.evaluate(() => { localStorage.guitarrero = JSON.stringify({ ...JSON.parse(localStorage.guitarrero), causo: 1 }); }); await p.reload(); await on('menu'); await p.tap('#abrir-campanha');
    await p.locator('#campanha .musicas button').first().tap(); await p.locator('#campanha .principal').tap(); await on('jogo'); await on('fim'); await p.waitForSelector('#fim .folheto'); await p.tap('#fim .folheto >> text=Depois');
    await p.tap('#fim-proxima'); await p.waitForFunction(() => ['jogo', 'cena'].includes(guitarrero.screen)); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'jogo', 'a cena recusada passou sozinha'); assert.deepStrictEqual(await kept(), [2, 4]);
    return [p, 'a primeira cena antes da primeira música, uma entre cada duas e a última no resultado'];
  },
  async 'campanha'() {                                      // a campanha com as músicas da pessoa (#167), e Tocar a próxima no fim de toda partida
    await import('./campanha_test.mjs');
    const phone = { viewport: { width: 921, height: 411 }, hasTouch: true, isMobile: true };
    const chart = JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))), sound = [...part('coco-do-lobisomem', 0.2)];
    const seed = (p, names) => p.evaluate(async ([chart, sound, names]) => {
      const s = await import('/js/studio.js');
      for (const [title, artist] of names) await s.receive({ file: `${title}.mp3|1`, ms: 14000, title, artist }, new Blob([new Uint8Array(sound)]), { ...chart, notes: chart.notes.map(l => l.filter(n => n[0] < 8000)) }, 0);
      // Ciranda está no baixo; Alvorada tem baixo também; o de Dança não tem nota nenhuma no Difícil
      const db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), all = await s.list(), of = n => all.find(x => x.title.startsWith(n)), files = {};
      for (const n of ['Ciranda', 'Alvorada', 'Dança']) files[n] = await s.open(of(n).id);
      const t = db.transaction(['songs', 'files'], 'readwrite'), end = new Promise(r => { t.oncomplete = r; });
      for (const [n, now, other] of [['Ciranda', 'baixo', 'guitarra'], ['Alvorada', 'guitarra', 'baixo'], ['Dança', 'guitarra', 'baixo']]) {
        const { chart: c } = files[n];
        t.objectStore('songs').put({ ...of(n), part: now, parts: ['guitarra', 'baixo'] });
        t.objectStore('files').put({ ...files[n], parts: { [other]: { chart: n === 'Dança' ? { ...c, notes: c.notes.map((l, d) => (d === 2 ? [] : l)) } : c } } }, of(n).id);
      }
      await end; db.close();
    }, [chart, sound, names]);
    const parts = p => p.evaluate(async () => Object.fromEntries((await (await import('/js/studio.js')).list()).map(s => [s.title.split(' ')[0], s.part ?? 'guitarra'])));
    const p = await open('?auto', { ...phone, kept: { ...SEEN, diff: 2, lanes: 4, speed: 1, calm: true, graficos: 3 } }), told = () => p.textContent('#campanha h3'), rows = p.locator('#campanha .musicas button');
    const data = () => p.evaluate(() => JSON.parse(localStorage.guitarrero).campanha), over = () => p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 60000 });
    await shot(p, 'campanha-menu');
    await p.tap('#abrir-campanha');
    assert.match(await p.textContent('#campanha .falta'), /Faltam 4 músicas/); assert(await p.locator('#campanha .principal').isDisabled(), 'começou sem música');
    await shot(p, 'campanha-vazia');
    await seed(p, [['Alvorada', 'Trio Fogueira'], ['Boi Manso', ''], ['Ciranda', 'Dona Zefa'], ['Dança do Bode com um Nome Muito Comprido Mesmo', 'Banda da Praça']]);
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.tap('#abrir-campanha');
    assert.strictEqual(await rows.count(), 4, 'só as da pessoa entram');
    for (const n of ['Ciranda', 'Alvorada', 'Dança']) await rows.filter({ hasText: n }).tap();
    assert.match(await p.textContent('#campanha .falta'), /Falta 1 música/); assert(await p.locator('#campanha .principal').isDisabled(), 'três não bastam');
    await shot(p, 'campanha-escolher'); assert.deepStrictEqual(await tidy(p, '#campanha'), []);
    await rows.filter({ hasText: 'Boi' }).tap(); await p.locator('#campanha .principal').tap();
    assert.strictEqual(await told(), '0 de 4 vencidas');
    assert.deepStrictEqual(await rows.evaluateAll(l => l.map(b => [b.querySelector('strong').textContent.slice(0, 6), b.disabled])), [['Cirand', false], ['Alvora', true], ['Dança ', true], ['Boi Ma', true]], 'na ordem em que marcou, só a primeira aberta');
    await shot(p, 'campanha-comeco'); assert.deepStrictEqual(await tidy(p, '#campanha'), []);
    // Voltar do carregamento e da pausa cai na campanha
    await p.locator('#campanha .principal').tap(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    await p.tap('#botao-pausa'); await p.locator('[data-in=pausa] .sair').tap(); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'campanha');
    await p.locator('#campanha .principal').tap(); await over();
    const next = p.locator('#fim-proxima'), again = p.locator('#fim-solo .recomecar');
    assert.strictEqual(await next.getAttribute('aria-label'), 'Tocar a próxima: Alvorada'); assert(await next.evaluate(b => b.classList.contains('principal') && b === document.activeElement), 'seguir é o principal');
    assert(!await again.evaluate(b => b.classList.contains('principal')), 'dois principais'); assert.strictEqual(await next.innerText(), 'Tocar a próxima', 'na campanha, sem prévia'); assert.strictEqual(await p.textContent('#fim-solo .sair'), 'Campanha');
    await shot(p, 'campanha-venceu'); assert.deepStrictEqual(await tidy(p, '#fim'), []);
    const first = (await data()).songs[0]; assert((await data()).won[first] >= 1);
    // A próxima começa sem passar pelo menu, com os mesmos ajustes
    await next.tap(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    assert.deepStrictEqual(await p.evaluate(() => [guitarrero.play.diff, guitarrero.play.lanes, JSON.parse(localStorage.guitarrero).speed]), [2, 4, 1]);
    assert.strictEqual((await parts(p)).Alvorada, 'baixo', 'o instrumento segue para a próxima');
    await over(); await next.tap(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    assert.strictEqual((await parts(p)).Dança, 'guitarra', 'sem notas no Difícil, fica o instrumento dela');
    await p.tap('#botao-pausa'); await p.locator('[data-in=pausa] .sair').tap();
    assert.strictEqual(await told(), '2 de 4 vencidas'); await shot(p, 'campanha-meio');
    // Tirar da lista e pôr de novo não apaga o que foi vencido
    await p.getByRole('button', { name: 'Mudar as músicas' }).tap(); await rows.filter({ hasText: 'Ciranda' }).tap();
    assert(await p.locator('#campanha .principal').isDisabled()); await rows.filter({ hasText: 'Ciranda' }).tap(); await p.locator('#campanha .principal').tap();
    assert.strictEqual(await told(), '2 de 4 vencidas'); assert(!await rows.nth(3).isDisabled(), 'vencida continua aberta no lugar novo'); assert.strictEqual((await data()).songs[3], first);
    // Pelo teclado: Dança, Boi e o fim
    await p.locator('#campanha .principal').focus(); await p.keyboard.press('Enter'); await over(); await p.keyboard.press('Enter'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); await over();
    assert.strictEqual(await p.textContent('#fim-ranking'), 'Campanha completa! Você venceu todas as músicas.');
    await shot(p, 'campanha-completa'); await next.tap(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });      // a última do lugar novo já estava vencida: segue para ela
    await p.tap('#botao-pausa'); await p.locator('[data-in=pausa] .sair').tap(); assert.strictEqual(await told(), 'Campanha completa!');
    await p.keyboard.press('Escape'); assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'menu');
    // Fora da campanha, a próxima da lista, que dá a volta
    await song(p, 'Dança do Bode'); await p.tap('#tocar'); await over();
    assert(await again.evaluate(b => b.classList.contains('principal')), 'na lista, Tocar de novo é o principal'); assert.strictEqual(await p.textContent('#fim-solo .sair'), 'Escolher outra');
    await shot(p, 'proxima'); assert.deepStrictEqual(await tidy(p, '#fim'), []);
    const want = await next.getAttribute('aria-label'); assert.strictEqual(want, `Tocar a próxima: ${await p.textContent('#fim-proxima strong')}`); assert(await p.evaluate(() => { const i = document.querySelector('#fim-proxima i'); return i.checkVisibility() && i.classList.contains('rosto') && !i.classList.contains('capa'); }), 'sem capa no arquivo, o rosto'); await next.tap(); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
    assert(want.endsWith(await p.evaluate(() => document.querySelector('#carga-nome').textContent.split(',')[0])), want);
    await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => guitarrero.play && document.querySelector('#botao-pausa').click()); await p.locator('[data-in=pausa] .sair').click(); await p.evaluate(() => document.querySelector('#voltar-menu').click());
    await p.evaluate(() => document.querySelector('#abrir-campanha').click());
    for (const [width, height, name] of [[390, 844, 'em-pe'], [640, 360, 'pequena'], [1366, 768, 'mesa']]) { await p.setViewportSize({ width, height }); await shot(p, `campanha-${name}`); assert.deepStrictEqual(await tidy(p, '#campanha'), [], name); }
    // Fora da campanha o botão mostra qual é a próxima: aqui, com nome comprido e a capa que veio no arquivo
    await p.setViewportSize(phone.viewport); await p.evaluate(async () => {
      const s = await import('/js/studio.js'), c = Object.assign(document.createElement('canvas'), { width: 300, height: 300 }), g = c.getContext('2d'), word = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255];
      g.fillStyle = '#285'; g.fillRect(0, 0, 300, 300); g.fillStyle = '#fd4'; g.fillRect(75, 75, 150, 150);
      const pic = new Uint8Array(await (await new Promise(ok => c.toBlob(ok))).arrayBuffer()), n = pic.length + 13, all = n + 10, x = (await s.list()).find(x => x.title.startsWith('Dança')), f = await s.open(x.id);
      const audio = new Blob([new Uint8Array([73, 68, 51, 3, 0, 0, all >> 21 & 127, all >> 14 & 127, all >> 7 & 127, all & 127, ...new TextEncoder().encode('APIC'), ...word(n), 0, 0, 0, ...new TextEncoder().encode('image/png'), 0, 3, 0, ...pic])]);
      const db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction('files', 'readwrite'); t.objectStore('files').put({ ...f, audio }, x.id); await new Promise(r => { t.oncomplete = r; }); db.close();
    });
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await song(p, 'Ciranda'); await p.tap('#tocar'); await over();
    assert.strictEqual(await p.textContent('#fim-proxima strong'), 'Dança do Bode com um Nome Muito Comprido Mesmo'); await p.waitForFunction(() => { const i = document.querySelector('#fim-proxima i'); return i.checkVisibility() && i.className === 'capa' && /^url\("data:image/.test(i.style.backgroundImage); });
    for (const [width, height, name] of [[921, 411, 'deitada'], [390, 844, 'em-pe'], [640, 360, 'pequena'], [1366, 768, 'mesa']]) { await p.setViewportSize({ width, height }); await shot(p, `proxima-${name}`); assert.deepStrictEqual(await tidy(p, '#fim'), [], name); if (width > height) assert(await p.evaluate(() => { const l = [...document.querySelectorAll('#fim-solo button')].map(b => b.getBoundingClientRect()); return l.every(b => b.top < l[0].bottom); }), `${name}: os botões numa linha só`); }
    return [p, 'quatro músicas da pessoa, na ordem dela; vencer abre a próxima, mudar a lista não apaga nada, e Tocar a próxima segue sem menu, com a prévia fora da campanha'];
  },
  async 'por artista'() {                                   // músicas que chegaram sem gênero: lê do som guardado, e cada uma cai na aba sozinha
    (await import('./tags_test.mjs')).check();
    const p = await open(''), names = async () => { const l = []; for (const i of [0, 1, 2, 3]) l.push(await (await fixer(p, `Música ${i}`)).evaluate(e => e.querySelector('label select').selectedOptions[0].textContent)); return l; };
    await p.evaluate(async chart => {
      const s = await import('/js/studio.js'), f = (id, t) => [...new TextEncoder().encode(id), 0, 0, 0, t.length + 1, 0, 0, 0, ...new TextEncoder().encode(t)];
      for (const [i, [artist, genre, tab]] of [['OS PARALAMAS', 'Hard Rock'], ['Os Paralamas', 'Forró'], ['Outra', 'Grunge'], ['Os Paralamas', 'Rock', 'Festa']].entries()) {
        const body = [...f('TPE1', artist), ...f('TCON', genre.replace('ó', 'o'))], x = await s.receive({ file: `${i}.mp3|1`, ms: 50000, title: `Música ${i}`, artist: '' }, new Blob([new Uint8Array([73, 68, 51, 3, 0, 0, 0, 0, 0, body.length, ...body, ...Array(20).fill(0)])]), chart, i);
        await s.save({ ...x, tab: tab ?? 'Minhas músicas' });
      }
    }, JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))));
    await p.reload(); await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    const want = async w => { for (const end = Date.now() + 15000; JSON.stringify(await names()) !== JSON.stringify(w);) { assert(Date.now() < end, JSON.stringify(await names())); await p.waitForTimeout(100); } };
    await want(['OS PARALAMAS (sozinha)', 'OS PARALAMAS (sozinha)', 'Minhas músicas', 'Festa']);
    await shelf(p); await p.click('#estudio-modo [data-v=artista]'); await shot(p, 'por-artista');
    // A pilha junta as grafias; tocar abre as músicas dela; o nome troca em todas, e só com o sim
    assert.deepStrictEqual(await p.locator('#estudio-lista b').allTextContents(), ['OS PARALAMAS', 'Música 2']); await p.locator('#estudio-lista .pilha').click();
    assert.deepStrictEqual(await p.locator('#estudio-lista b').allTextContents(), ['Música 0', 'Música 1', 'Música 3']); await shot(p, 'artista');
    const who = () => p.evaluate(async () => (await (await import('/js/studio.js')).list()).map(s => s.artist)), was = await who(), call = async (yes, name) => { await p.getByRole('button', { name: 'Mudar o nome' }).click(); await p.locator('#pergunta input').fill(name); await p.locator('#pergunta').getByRole('button', { name: yes ? 'Mudar o nome' : 'Cancelar' }).click(); };
    await call(false, 'Outro Nome'); assert.deepStrictEqual(await who(), was, 'desistir mudou o nome');
    await call(true, 'Os Paralamas'); await p.waitForFunction(() => document.querySelector('#estudio-titulo').textContent === 'Os Paralamas'); assert.deepStrictEqual(await who(), ['Os Paralamas', 'Os Paralamas', 'Outra', 'Os Paralamas']);
    await p.keyboard.press('Escape'); assert(await p.isVisible('#estudio-modo'), 'Esc no artista volta à lista'); await p.click('#estudio-modo [data-v=todas]');
    await p.click('#estudio-procurar'); await p.keyboard.type('musica 2'); assert.deepStrictEqual(await p.locator('#estudio-lista b').allTextContents(), ['Música 2']); await p.keyboard.press('Escape');
    await want(['Os Paralamas (sozinha)', 'Os Paralamas (sozinha)', 'Minhas músicas', 'Festa']);
    await more(p, '#estudio-ordem [data-v=genero]'); await shot(p, 'mais');
    await want(['Rock (sozinha)', 'Minhas músicas', 'Rock (sozinha)', 'Festa']);
    await fixer(p, 'Música 1'); await p.getByLabel('Gênero de Música 1').fill('Punk Rock'); await p.getByLabel('Artista de Música 1').selectText(); await p.waitForTimeout(300); assert(await p.evaluate(() => { const f = document.activeElement; return f.value && f.selectionEnd - f.selectionStart === f.value.length; }), 'a janela que se refaz desmarcou o texto'); await p.getByLabel('Artista de Música 1').fill('Os Paralamas do Sítio'); await p.waitForTimeout(300); await p.getByLabel('Artista de Música 1').press('Enter');      // a janela se refaz com outro campo no meio
    await fixer(p, 'Música 0'); await p.getByLabel('Gênero de Música 0').fill('Punk'); await p.getByLabel('Gênero de Música 0').press('Enter');
    assert.strictEqual((await who())[1], 'Os Paralamas do Sítio', 'perdeu o que se escrevia');
    await want(['Punk (sozinha)', 'Punk (sozinha)', 'Minhas músicas', 'Festa']);
    await p.reload(); await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await want(['Punk (sozinha)', 'Punk (sozinha)', 'Minhas músicas', 'Festa']);
    await more(p, '#estudio-ordem [data-v=aba]');
    await want(['Minhas músicas', 'Minhas músicas', 'Minhas músicas', 'Festa']);
    await p.evaluate(async chart => {                        // a capa que veio no arquivo aparece no lugar da turma
      const s = await import('/js/studio.js'), c = Object.assign(document.createElement('canvas'), { width: 300, height: 300 }), g = c.getContext('2d'), word = n => [n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255];
      g.fillStyle = '#c22'; g.fillRect(0, 0, 300, 300); g.fillStyle = '#fff'; g.fillRect(100, 100, 100, 100);
      const pic = new Uint8Array(await (await new Promise(ok => c.toBlob(ok))).arrayBuffer()), n = pic.length + 13, all = n + 10;
      await s.receive({ file: 'capa.mp3|9', ms: 50000, title: 'Com Capa', artist: 'Alguém' }, new Blob([new Uint8Array([73, 68, 51, 3, 0, 0, all >> 21 & 127, all >> 14 & 127, all >> 7 & 127, all & 127, ...new TextEncoder().encode('APIC'), ...word(n), 0, 0, 0, ...new TextEncoder().encode('image/png'), 0, 3, 0, ...pic])]), chart, 9);
    }, JSON.parse(fs.readFileSync(path.join(SONGS, 'charts/coco-do-lobisomem.json'))));
    await p.reload(); await p.getByRole('button', { name: 'Jogo Rápido' }).click();
    const pic = who => p.evaluate(async who => { const e = document.querySelector(who), url = /url\("(data:[^"]+)"\)/.exec(e.style.backgroundImage)?.[1]; if (!url) return 0; const i = new Image(); i.src = url; await i.decode(); return i.naturalWidth; }, who);
    await song(p, /Com Capa/); await p.waitForFunction(() => document.querySelector('#capa-grande i').className === 'capa');
    assert.strictEqual(await pic('#capa-grande i'), 300); await shot(p, 'capa');
    await step(p, 'capas'); await p.waitForFunction(() => document.querySelector('#lista [aria-current=true] i')?.className === 'capa', null, { timeout: 10000 }); assert.strictEqual(await pic('#lista [aria-current=true] i'), 300, 'na fileira, a capa do arquivo no lugar do rosto'); await shot(p, 'capa-fileira');
    await song(p, /Música 1/); await p.waitForFunction(() => document.querySelector('#capa-grande i').className !== 'capa'); assert.strictEqual(await pic('#capa-grande i'), 0);
    return [p, 'artista, gênero, correção à mão, sem organizar; a aba da pessoa não muda; a capa do arquivo no quadro'];
  },
  async 'página da pessoa'() {                               // com meses de jogo guardados: números, treino, conquistas, estante e rosto
    const { steps } = (await import('./life_test.mjs')).check(), k = steps.filter(s => s.want).length - 1, all = steps.slice(0, k + 1).map(s => s.last).reverse().slice(0, 100);
    const now = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000), life = JSON.parse(steps[k].want.life), by = now - steps[k].today, had = JSON.parse(steps[k].want.prize);
    for (const d of life.days) d[0] += by;
    for (const s of life.songs) s[6] += by;
    all.forEach((x, i) => { x[0] = Math.floor(Date.now() / 1000) - i * 20000; });
    const seed = JSON.stringify({ life, last: all, prize: { ...had, frag: 23, day: now, met: [], wear: [] } });
    const p = await open('', { before: p => p.addInitScript(s => { localStorage.vida ??= s; }, seed) }), who = await p.textContent('#abrir-vida span');
    await shot(p, 'menu-rosto');
    for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowRight');
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'abrir-vida');
    await p.keyboard.press('Enter');
    assert.strictEqual(await p.inputValue('#vida input'), who);
    assert.strictEqual(await p.locator('#vida .metas li').count(), 3); assert.strictEqual(await p.locator('#vida .recentes li').count(), 8);
    assert.match(await p.textContent('#vida .fatos'), new RegExp(`Partidas${life.n}`));
    await shot(p, 'vida-jornada'); assert.deepStrictEqual(await tidy(p, '#vida'), [], 'jornada');
    const tab = n => p.getByRole('tab', { name: n }).click();
    await tab('Treino'); assert.strictEqual(await p.locator('#vida .dias i').count(), 28); await shot(p, 'vida-treino'); assert.deepStrictEqual(await tidy(p, '#vida'), [], 'treino');
    await tab('Conquistas'); assert.strictEqual(await p.locator('#vida .metas .feita').count(), had.got.length); await shot(p, 'vida-conquistas'); assert.deepStrictEqual(await tidy(p, '#vida'), [], 'conquistas');
    await tab('Estante'); assert.strictEqual(await p.locator('#vida .estante li:not(.falta)').count(), 4); assert.match(await p.textContent('#vida .estante'), /3 de 5/); await shot(p, 'vida-estante'); assert.deepStrictEqual(await tidy(p, '#vida'), [], 'estante');
    await tab('Rosto');
    await p.locator('[data-adorno=palha]').click(); await p.locator('[data-adorno=couro]').click(); await p.locator('[data-adorno=escuros]').click();       // um chapéu só
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.vida).prize.wear), ['couro', 'escuros']);
    await p.locator('[data-cara=coruja]').click(); await shot(p, 'vida-rosto'); assert.deepStrictEqual(await tidy(p, '#vida'), [], 'rosto');
    assert.match(await p.locator('#abrir-vida canvas').getAttribute('aria-label'), /Coruja, Chapéu de couro, Óculos escuros/);
    await p.fill('#vida input', 'Zé  da<b> Viola'); await p.keyboard.press('Tab');
    assert.strictEqual(await p.textContent('#abrir-vida span'), 'Zé dab Viola'); assert.strictEqual(await p.inputValue('#apelido'), 'Zé dab Viola');
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.guitarrero).name ?? ''), '', 'trocar o nome aqui não o manda para fora');
    await p.click('#fechar-vida'); await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    assert.match(await p.locator('#abrir-vida canvas').getAttribute('aria-label'), /Coruja, Chapéu/);
    for (const [name, width, height] of [['deitado', 640, 360], ['em-pe', 390, 844]]) {
      await p.setViewportSize({ width, height }); await shot(p, `menu-rosto-${name}`);
      const on = await p.evaluate(() => { const a = document.querySelector('#abrir-vida').getBoundingClientRect(); return ['#itens .linha', '#inicio canvas', '#continuar', '#canto button'].flatMap(q => [...document.querySelectorAll(q)]).filter(e => { const b = e.getBoundingClientRect(); return b.width && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top; }).map(e => e.id || e.className || e.tagName); });
      assert.deepStrictEqual(on, [], `${name}: o rosto no menu cobre outra coisa`);
      await p.click('#abrir-vida');
      for (const t of ['Jornada', 'Treino', 'Conquistas', 'Estante', 'Rosto', 'Personalizar']) { await tab(t); await shot(p, `vida-${t.toLowerCase()}-${name}`); assert.deepStrictEqual(await tidy(p, '#vida'), [], `${name}, ${t}`); }
      const wide = await p.evaluate(() => { const m = document.querySelector('#vida .miolo'), d = document.querySelector('#vida'); return m.scrollWidth > m.clientWidth + 1 || d.scrollHeight > d.clientHeight + 1 || m.clientHeight < 120; });
      assert(!wide, `${name}: a página não cabe`);
      assert(await p.evaluate(() => { const m = document.querySelector('#vida .miolo'); return m.scrollHeight <= m.clientHeight + 1; }), `${name}: Personalizar cabe sem rolar`);
      await p.click('#fechar-vida');
    }
    return [p, `${life.n} partidas guardadas, ${had.got.length} conquistas, 4 suvenires, um adorno por lugar, e o nome não sai do aparelho`];
  },
  async 'resumo da partida'() {                              // a mão erra o roxo e atrasa: o resumo diz, a vida guarda e a meta cumpre
    const p = await open('', { kept: { ...SEEN, name: '', nick: 'Bode Arretado', pic: 'saci' } });
    await begin(p, 'Coco do Lobisomem', 'Difícil', 6);
    await p.evaluate(() => { const g = guitarrero, real = g.play.step.bind(g.play); g.play.step = (now, h, d, s) => { let down = 0; for (const n of g.play.notes) if (!n.st && n.ms + 45 <= now && !(n.mask >> 5 & 1)) down |= n.mask; real(now, h | down, d | down, s); }; });
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 70000 });
    await p.waitForTimeout(400);
    await shot(p, 'resumo');
    assert.deepStrictEqual(await tidy(p, '#fim'), [], 'resumo');
    assert.deepStrictEqual(await p.evaluate(() => { const f = document.querySelector('#fim'); return [f.scrollHeight - f.clientHeight > 1, f.clientHeight, f.scrollHeight]; }).then(l => l[0] ? l : []), [], 'na tela cheia cabe sem rolar');
    const got = await p.evaluate(() => ({ hits: guitarrero.play.hits, all: guitarrero.play.notes.length, failed: guitarrero.play.failed, o: JSON.parse(localStorage.vida), worst: document.querySelector('#fim .cores .pior small')?.textContent, text: document.querySelector('#fim').textContent }));
    assert(!got.failed && got.hits < got.all, JSON.stringify(got));
    assert.strictEqual(got.worst, 'roxo'); assert.match(got.text, /Bode Arretado/); assert.match(got.text, /Tarde [1-9]/); assert.match(got.text, /Trecho mais difícil/);
    assert.match(got.text, /Conquista: Primeira lenha/); assert.strictEqual(got.o.life.done, 1); assert(got.o.last[0][9] >= 40 && got.o.last[0][9] < 90, `fora da hora: ${got.o.last[0][9]}`);
    for (const [name, width, height] of [['deitado', 640, 360], ['em-pe', 390, 844]]) {
      await p.setViewportSize({ width, height }); await shot(p, `resumo-${name}`);
      assert.match(await p.locator('#fim .trouxe small').first().innerText(), /Pedal novo: Boca de Sapo/, `o pedal que veio com a conquista, em ${name}`);
      const out = await p.evaluate(() => { const b = document.querySelector('#fim .recomecar').getBoundingClientRect(), f = document.querySelector('#fim'); return [f.scrollWidth - f.clientWidth, b.bottom - innerHeight, f.scrollHeight - f.clientHeight, ...[...f.children].filter(e => e.offsetHeight).map(e => `${e.id} ${Math.round(e.getBoundingClientRect().top)}+${e.offsetHeight}`)]; });
      assert(out[0] <= 1 && (name !== 'deitado' || out[1] <= 0 && out[2] <= 1), `${name}: não cabe: ${out}`);
      const [low, hit] = await p.evaluate(() => { const b = document.querySelector('#fim-solo .recomecar').getBoundingClientRect(), f = document.querySelector('#fim').getBoundingClientRect(); return [b.bottom - Math.min(innerHeight, f.bottom), document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)?.className]; });
      assert(low <= 0 && /recomecar/.test(hit), `${name}: Tocar de novo cortado: ${low}, ${hit}`);
      await p.evaluate(() => { document.querySelector('#fim').scrollTop = 1e6; });       // no fim, os botões não cobrem nada
      assert.deepStrictEqual(await tidy(p, '#fim'), [], name);
    }
    await p.setViewportSize({ width: 1280, height: 720 }); await p.click('#fim-solo .recomecar');
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    return [p, `${got.hits} de ${got.all}, roxo é o pior, ${got.o.last[0][9]} ms atrasado; conquista e meta na hora`];
  },
  async 'instrumentos'() {                                  // a pergunta ao trazer, a troca, o que ficou para depois, a falta de internet e a cópia
    const p = await open(''), row = p.locator('#arrumar'), told = t => p.waitForFunction(t => new RegExp(t).test(document.querySelector('#estudio-aviso').textContent), t, { timeout: 90000 });
    const file = name => ({ name, mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }), cut = r => r.abort();
    const song = i => p.evaluate(async i => { const s = await import('/js/studio.js'), x = (await s.list())[i], f = await s.open(x.id); return { part: x.part, parts: [...x.parts ?? []].filter(k => k !== x.part).sort(), gen: x.gen, n: f.chart.notes[3].length, notes: JSON.stringify(f.chart.notes), map: x.id }; }, i);
    const until = async f => { for (const end = Date.now() + 90000; !f(await song(0));) { assert(Date.now() < end, 'demorou demais'); await p.waitForTimeout(150); } };      // waitForFunction não espera promessa
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.setInputFiles('#estudio-arquivos', [file('Coco.mp3')]);
    const box = p.locator('#estudio-instrumentos');
    await box.locator('input').first().waitFor();
    assert.strictEqual(await box.locator('input').count(), 4, 'a voz não é instrumento de tocar');
    assert.strictEqual((await p.evaluate(async () => (await import('/js/studio.js')).list())).length, 0, 'nada começa antes da resposta');
    await box.getByLabel('Baixo').check();
    await shot(p, 'instrumentos');
    await box.locator('[type=submit]').click(); await told('1 música pronta');
    const guitar = await song(0), lifts = await p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), f = await s.open(x.id); return { has: x.lifts, sings: !x.quiet.includes('voz'), all: Object.entries(f.lifts).map(([k, l]) => [k, l.blob.type, l.blob.size, l.lag, f.audio.size]) }; });
    assert.deepStrictEqual(lifts.has, ['guitarra', 'baixo', 'bateria'], 'a faixa de tudo o que toca fica guardada, e a voz não toca');
    assert(lifts.all.reduce((n, l) => n + l[2], 0) < 1.5e6, 'as faixas de 48 s passam de 1,5 MB');
    for (const [k, type, size, lag] of lifts.all) assert(type === 'audio/ogg' && size > 1e5 && size < 5e5 && Math.abs(lag) < 0.003, `faixa: ${JSON.stringify([k, type, size, lag])}`);
    assert.deepStrictEqual([guitar.part, guitar.gen, guitar.parts], ['guitarra', GEN, ['baixo']]);
    await fixer(p);
    await row.getByLabel(/^Instrumento de/).selectOption('baixo');
    await until(s => s.part === 'baixo');
    const bass = await song(0);
    assert(bass.notes !== guitar.notes && bass.n > 20 && bass.parts.includes('guitarra'), JSON.stringify([bass.part, bass.n, bass.parts]));
    // Somar outro não baixa nem separa nada outra vez, e as batidas são as mesmas
    const nets = []; p.on('request', r => { if (/ouvido\/.*(net|wasm)/.test(r.url())) nets.push(r.url()); });
    const beats = () => p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), f = await s.open(x.id); return [f.chart, ...Object.values(f.parts ?? {}).map(q => q.chart)].map(c => c.beats.slice(0, 40)); });
    await row.locator('summary', { hasText: 'Adicionar instrumento' }).click();
    await shot(p, 'adicionar-instrumento');
    await row.getByRole('button', { name: /de bateria de/ }).click();
    await until(s => s.parts.includes('bateria'));
    assert.strictEqual((await song(0)).part, 'baixo', 'fazer outro não troca o de agora');
    assert.deepStrictEqual(nets, [], 'separou de novo o que já estava separado');
    for (const b of await beats()) assert.deepStrictEqual(b, (await beats())[0], 'os instrumentos seguem as mesmas batidas');
    await p.reload(); await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    assert.deepStrictEqual((await song(0)).parts, ['bateria', 'guitarra']); await fixer(p);
    await row.getByLabel(/^Instrumento de/).selectOption('guitarra');
    await until(s => s.part === 'guitarra');
    assert.strictEqual((await song(0)).notes, guitar.notes, 'a guitarra volta como estava');
    await p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction('songs', 'readwrite'); t.objectStore('songs').put({ ...x, gen: 2 }); await new Promise(r => { t.oncomplete = r; }); db.close(); });
    await p.reload(); await p.getByRole('button', { name: 'Minhas Músicas' }).click();      // notas de um gerador velho: refazer pergunta o instrumento, e um que falta se faz e já fica em uso
    await fixer(p); await row.getByRole('button', { name: /^Atualizar música/ }).click();
    await p.waitForFunction(() => /atualizada/.test(document.querySelector('#arrumar .notas').textContent), null, { timeout: 90000 });
    assert.deepStrictEqual([(await song(0)).gen, nets], [GEN, []], 'atualizar com as faixas guardadas não separa de novo');
    // A lista, na escolha da música: o que há troca na hora, o que falta pergunta, o que não toca diz por quê
    await shelf(p); await p.click('#fechar-estudio'); await songs(p); await pick(p, '#op-aba', 'Todas'); await p.locator('#lista button', { hasText: 'Coco' }).last().click(); await step(p, 'instrumento');
    const list = p.locator('#partes'), line = k => list.locator(`.lista-partes [data-k=${k}]`);
    await p.click('#mais-partes'); await shot(p, 'partes');
    assert.deepStrictEqual(await list.locator('.lista-partes button').evaluateAll(l => l.map(b => b.dataset.k)), ['guitarra', 'baixo', 'bateria', 'teclado', 'voz']);
    assert.match(await line('voz').textContent(), lifts.sings ? /Cantar/ : /Cantar.*Quase não toca/); assert.strictEqual(await line('voz').isDisabled(), !lifts.sings);
    await line('baixo').click(); await until(s => s.part === 'baixo'); assert(!await list.isVisible());
    await step(p, 'instrumento'); await p.click('#mais-partes'); await line('teclado').click();
    assert.match(await list.textContent(), /Fazer as notas de teclado\?.*demora alguns minutos.*jogar enquanto isso/); await shot(p, 'partes-pergunta');
    await list.getByRole('button', { name: 'Agora não' }).click(); assert.doesNotMatch(await list.textContent(), /demora/);
    await line('teclado').click(); await list.getByRole('button', { name: 'Fazer', exact: true }).click(); await p.keyboard.press('Escape');
    await p.click('#tocar'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 30000 });       // joga enquanto a outra anda
    await p.keyboard.press('Escape'); await p.locator('[data-in=pausa] .sair').click();
    const keys = () => p.evaluate(async () => { const [x] = await (await import('/js/studio.js')).list(); return x.quiet?.includes('teclado') ? 'mudo' : x.parts.includes('teclado') ? 'pronto' : ''; });
    let end = ''; for (const late = Date.now() + 90000; !(end = await keys());) { assert(Date.now() < late, 'o teclado não acabou'); await p.waitForTimeout(150); }
    await step(p, 'instrumento'); await p.click('#mais-partes'); if (end === 'mudo') { assert.match(await line('teclado').textContent(), /Quase não toca/); assert(await line('teclado').isDisabled()); }
    await p.keyboard.press('Escape'); await leaveSongs(p); await p.locator('#inicio').getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.evaluate(() => caches.delete('guitarrero-ouvido'));      // sem internet: sai do jeito antigo, e a tela oferece refazer
    await p.route('**/assets/ouvido/*.net*', cut);
    await p.setInputFiles('#estudio-arquivos', [file('Sem rede.mp3')]);
    await told('1 música pronta');                          // a escolha dos instrumentos já foi feita: não pergunta outra vez
    assert.strictEqual((await song(1)).gen, 1);
    assert.match(await (await fixer(p, 'Sem rede')).textContent(), /Atualizar música/);
    p.errors = p.errors.filter(e => !/ERR_FAILED/.test(e));
    return [p, `guitarra ${guitar.n}, baixo ${bass.n}; faixas em Opus de ${lifts.all.map(l => Math.round(l[2] / 1000)).join(' e ')} KB, a ${lifts.all.map(l => (l[3] * 1000).toFixed(2)).join(' e ')} ms da gravação; troca, faz depois, guarda e aguenta sem internet`];
  },
  async 'som dos gestos'() {                                 // #207: o gesto que vale mexe na faixa do instrumento, de um lado e de outro, e vai embora; na partida, cada um chega ao som
    const p = await open('?auto', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, kept: { ...SEEN, diff: 3, lanes: 4 } });
    const got = await p.evaluate(async () => {
      const RATE = 22050, stem = Float32Array.from({ length: RATE * 7 }, (_, i) => 0.2 * Math.sin(2 * Math.PI * 220 * i / RATE) + 0.1 * Math.sin(2 * Math.PI * 660 * i / RATE)), Real = window.AudioContext, L = await import('/js/lift.js'), G = await import('/js/gesto.js');
      const wav = d => { const b = new DataView(new ArrayBuffer(44 + d.length * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.round(v * 32767), true)); return new Blob([b]); };
      const Enc = window.AudioEncoder; window.AudioEncoder = undefined;
      const own = await L.keep(stem, stem); window.AudioEncoder = Enc;
      let turn = 0;
      async function render(on, kind) {
        let made;
        window.AudioContext = class extends OfflineAudioContext { constructor() { super(2, 44100 * 4, 44100); made = this; } get state() { return 'running'; } };
        const snd = await import(`/js/sound.js?g${++turn}`);
        await snd.wake(); await snd.pedalsLoaded(); window.AudioContext = Real;
        snd.setGestures(on); await snd.loadFile(wav(stem), 0, own); snd.start(0);
        made.suspend(1.5).then(() => { if (kind) snd.gesto.gesture(G[kind], 0.8); setTimeout(() => OfflineAudioContext.prototype.resume.call(made), 150); });
        const y = await made.startRendering(); return [y.getChannelData(0), y.getChannelData(1), snd.gesturing()];
      }
      const plain = await render(true), off = await render(false, 'UP'), out = {}, power = (y, a, b) => { let s = 0; for (let i = Math.round(a * 44100); i < b * 44100; i++) s += y(i) ** 2; return Math.sqrt(s / ((b - a) * 44100)); };
      for (const k of ['UP', 'LEFT', 'DIVE']) { const y = await render(true, k), far = i => y[0][i] - plain[0][i]; out[k] = { before: power(far, 0.3, 1.48), on: power(far, 1.7, 2), after: power(far, 2.6, 3.8), l: power(i => y[0][i], 1.8, 2.1), r: power(i => y[1][i], 1.8, 2.1) }; }
      return { out, off: power(i => off[0][i] - plain[0][i], 0.3, 3.8), able: [plain[2], off[2]], whole: power(i => plain[0][i], 1, 3) };
    });
    for (const [k, v] of Object.entries(got.out)) assert(v.before < 1e-5 && v.after < 1e-5 && v.on > 0.3 * got.whole, `${k}: ${JSON.stringify(v)} de ${got.whole}`);
    assert(got.out.LEFT.l > 4 * got.out.LEFT.r && got.off < 1e-6 && got.able[0] && !got.able[1], JSON.stringify(got));
    await p.evaluate(() => { window.rung = []; return import('/js/sound.js').then(s => { s.gesto.gesture = (k, len) => rung.push([k, len]); s.gesto.turn = (part, won) => won && rung.push(['volta', 1]); }); });
    await begin(p, 'Xote da Lua Cheia', 'Expert', 4);
    await p.waitForFunction(() => rung.some(r => r[0] === 10) && rung.some(r => r[0] >= 5 && r[0] <= 6) && rung.some(r => r[0] >= 1 && r[0] <= 4), null, { timeout: 100000 });
    const rung = await p.evaluate(() => rung), moons = rung.filter(r => r[0] === 5 || r[0] === 6).length; assert(rung.filter(r => r[0] === 'volta').length === moons && rung.every(r => r[1] > 0.2 && r[1] <= 2.5), JSON.stringify(rung));
    return [p, `entram e saem sem deixar nada; na partida, ${rung.length - moons} gestos com som`];
  },
  async 'segunda voz'() {                                     // #205: sai da faixa da voz, só enquanto quem canta afina, e a ficha a desliga
    const id = 'na-gruta-do-rei-da-montanha', p = await open('?site&auto', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
    const got = await p.evaluate(async () => {
      const RATE = 22050, stem = Float32Array.from({ length: RATE * 7 }, (_, i) => { let s = 0; for (let h = 1; h < 9; h++) s += 0.12 / h * Math.sin(2 * Math.PI * 220 * h * i / RATE + h); return s; }), Real = window.AudioContext, L = await import('/js/lift.js');
      const wav = d => { const b = new DataView(new ArrayBuffer(44 + d.length * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.round(v * 32767), true)); return new Blob([b]); };
      const Enc = window.AudioEncoder; window.AudioEncoder = undefined; const own = await L.keep(stem, stem); window.AudioEncoder = Enc;
      let turn = 0;
      async function render(on) {
        let made;
        window.AudioContext = class extends OfflineAudioContext { constructor() { super(2, 44100 * 5, 44100); made = this; } get state() { return 'running'; } };
        const snd = await import(`/js/sound.js?c${++turn}`); await snd.wake(); await snd.pedalsLoaded(); window.AudioContext = Real;
        await snd.loadFile(wav(stem), 0, own, true); snd.start(0);
        for (const [t, semi] of [[1.5, on ? 4 : 0], [3, 0]]) made.suspend(t).then(() => { snd.choir(semi); setTimeout(() => OfflineAudioContext.prototype.resume.call(made), 150); });
        const y = await made.startRendering(); return [y.getChannelData(0), y.getChannelData(1), snd.gesturing()];
      }
      const off = await render(false), on = await render(true), far = (a, b) => { let s = 0; for (let i = Math.round(a * 44100); i < b * 44100; i++) s += (on[0][i] - off[0][i]) ** 2; return Math.sqrt(s / ((b - a) * 44100)); };
      // a nota que entrou, por comparação: 4 semitons acima de 220 Hz
      const at = f => { let re = 0, im = 0; for (let i = 2 * 44100; i < 2.8 * 44100; i++) { const v = on[0][i] - off[0][i]; re += v * Math.cos(2 * Math.PI * f * i / 44100); im += v * Math.sin(2 * Math.PI * f * i / 44100); } return Math.hypot(re, im); };
      return { before: far(0.3, 1.45), on: far(1.8, 2.9), after: far(3.5, 4.8), third: at(220 * 2 ** (4 / 12)), same: at(220), side: on[0].every((v, i) => v === on[1][i]), gest: on[2] };
    });
    assert(got.before < 1e-6 && got.after < 1e-6 && got.on > 0.03 && got.third > 5 * got.same && got.side && !got.gest, JSON.stringify(got));
    // Uma música da pessoa, com a faixa da voz guardada
    await p.evaluate(async id => {
      const S = await import('/js/studio.js'), L = await import('/js/lift.js'), cat = await (await fetch('data/catalog.json')).json(), s = cat.songs.find(x => x.id === id), chart = await (await fetch(`data/${s.chart}`)).json(), audio = await (await fetch((await import("/js/config.js")).AUDIO + s.audio)).blob();
      const made = await S.receive({ title: 'Cantiga', artist: 'Da casa', ms: s.length_ms, file: 'x' }, audio, chart, 0), RATE = 22050, stem = new Float32Array(Math.ceil(s.length_ms / 1000 * RATE));
      for (const [ms, d, t] of chart.melody) if (t) for (let i = Math.round(ms * RATE / 1000), n = Math.round(d * RATE / 1000), j = 0; j < n && i + j < stem.length; j++) stem[i + j] = 0.2 * Math.sin(2 * Math.PI * 440 * 2 ** ((t - 69) / 12) * j / RATE);
      const own = await L.keep(stem, stem), db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction(['songs', 'files'], 'readwrite'), one = q => new Promise(r => { q.onsuccess = () => r(q.result); });
      const a = await one(t.objectStore('songs').get(made.id)), f = await one(t.objectStore('files').get(made.id));
      t.objectStore('songs').put({ ...a, melody: chart.melody.length, lifts: ['voz'] }); t.objectStore('files').put({ ...f, lifts: { voz: own } }, made.id); await new Promise(r => { t.oncomplete = r; }); db.close();
    }, id);
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.evaluate(() => { window.sung = []; const post = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...x) { if (m && 'semi' in m) sung.push([Math.round(guitarrero.now()), m.semi]); return post.call(this, m, ...x); }; });
    const sheet = async () => { await song(p, 'Cantiga'); await step(p, 'instrumento'); await p.tap('#com-voz'); };
    await sheet(); assert.strictEqual(await p.getAttribute('#cantar-coro', 'aria-checked'), 'true'); await shot(p, 'segunda-voz'); assert.deepStrictEqual(await tidy(p, '#cantar'), []);
    await p.tap('#cantar-comecar'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); await at(p, 14000);
    const all = await p.evaluate(() => sung.map(v => v[1])), up = all.filter(v => v); assert(up.length > 3 && up.every(v => Math.abs(v) >= 3 && Math.abs(v) <= 5), JSON.stringify(all));
    await p.tap('#botao-pausa'); await p.tap('[data-in="pausa"] .sair'); await p.waitForFunction(() => guitarrero.screen === 'musicas');
    await sheet(); await p.tap('#cantar-coro'); assert.match(await p.textContent('#cantar-coro'), /desligada/); await p.evaluate(() => { sung.length = 0; });
    await p.tap('#cantar-comecar'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); await at(p, 9000); assert.deepStrictEqual(await p.evaluate(() => sung), [], 'desligada, e soou');
    return [p, `a música sai igual sem ela; afinado, entra na terça, com ${up.length} trocas em 14 s; desligada, nada`];
  },
  async 'pedaleira'() {                                      // #202: o pedal só soa com a nota longa na mão, e a tela monta, troca a ordem, ouve e guarda
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
    const got = await p.evaluate(async () => {
      const RATE = 22050, T = guitarrero.rack.table, stem = Float32Array.from({ length: RATE * 7 }, (_, i) => 0.2 * Math.sin(2 * Math.PI * 220 * i / RATE) + 0.1 * Math.sin(2 * Math.PI * 660 * i / RATE)), Real = window.AudioContext, L = await import('/js/lift.js');
      const wav = d => { const b = new DataView(new ArrayBuffer(44 + d.length * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.round(v * 32767), true)); return new Blob([b]); };
      const Enc = window.AudioEncoder; window.AudioEncoder = undefined;
      const own = await L.keep(stem, stem), low = stem.map(v => v * 0.6); window.AudioEncoder = Enc;
      let turn = 0;
      async function render(ids, broken, box = null, again = false) {
        let made;
        window.AudioContext = class extends OfflineAudioContext { constructor() { super(2, 44100 * 5, 44100); made = this; if (broken) this.audioWorklet.addModule = () => Promise.reject(new Error('sem AudioWorklet')); } get state() { return 'running'; } };
        const snd = await import(`/js/sound.js?p${++turn}`);
        await snd.wake(); await snd.pedalsLoaded(); window.AudioContext = Real;
        snd.setPedals(ids.map(id => T.pedais.find(x => x.id === id).chain), box);
        await snd.loadFile(wav(low), 0, own);
        snd.start(0); if (again) { snd.start(3000); snd.stop(); snd.start(0); }      // recomeçar não perde os pedais (#284)
        const later = (t, f) => made.suspend(t).then(() => { f(); setTimeout(() => OfflineAudioContext.prototype.resume.call(made), 150); });       // o recado chega ao pedal antes de o som seguir
        later(1.5, () => snd.sway(true, 0.6)); later(3, () => snd.sway(false, 0));
        return (await made.startRendering()).getChannelData(0);
      }
      const plain = await render([]), wet = await render(['trovoada', 'grota']), twice = await render(['trovoada', 'grota'], false, null, true), broken = await render(['trovoada'], true), P = await import('/js/pedal.js'), loud = await render([], false, P.amp(T, 'radiola', [5, 5, 5]));
      const far = (y, a, b) => { let s = 0; for (let i = Math.round(a * 44100); i < b * 44100; i++) s += (y[i] - plain[i]) ** 2; return Math.sqrt(s / ((b - a) * 44100)); };
      return { amp: far(loud, 0.2, 1.45), rest: far(loud, 3.4, 4.8), before: far(wet, 0.2, 1.45), held: far(wet, 1.7, 2.95), twice: far(twice, 1.7, 2.95), after: far(wet, 3.4, 4.8), broken: far(broken, 0.2, 4.8) };
    });
    assert(got.before < 1e-4 && got.after < 1e-3 && got.held > 0.02 && got.twice > 0.02 && got.broken < 1e-6 && got.amp > 0.02 && got.rest > 0.02, `som: ${JSON.stringify(got)}`);
    // a tela
    const kept = () => p.evaluate(() => (JSON.parse(localStorage.guitarrero).rig ?? []).map(o => o.join(':')).join(' ')), hears = () => p.evaluate(() => guitarrero.rack.demo);
    await p.evaluate(() => guitarrero.vida.prize.got.push('estreia', 'trinta', 'hora', 'cinco'));
    await custom(p, 'pedaleira');
    await p.waitForSelector('#pedaleira[open]');
    assert.strictEqual(await p.locator('.fila-pedais button').count(), 1, 'de início, só a roda');
    assert(await p.locator('[data-pedal=boitata].falta').count() && !await p.locator('[data-pedal=boitata] button', { hasText: 'Pôr' }).count(), 'pedal que falta não se põe');
    await p.tap('[data-pedal=boitata] button'); await p.waitForFunction(() => guitarrero.rack.demo === 1);        // mas se ouve
    await p.tap('[data-ped=prontas]'); assert.strictEqual(await p.locator('.vaga.fechada').count(), 2, 'duas vagas fechadas');
    assert(/mais 1 vaga/.test(await p.textContent('[data-pronta="1"]')) && !await p.locator('[data-pronta="1"] button', { hasText: 'Montar' }).count(), 'sem vaga, não monta');
    await shot(p, 'pedaleira-vagas'); await p.evaluate(() => guitarrero.vida.prize.got.push('sete-dias')); await p.tap('[data-ped=pedais]'); await p.tap('[data-ped=prontas]'); await p.locator('[data-pronta="1"] button', { hasText: 'Montar' }).tap();
    assert.strictEqual(await kept(), 'wah:1 brasa:1 grota:1'); assert.strictEqual(await hears(), 3);
    await p.locator('[aria-label="Mais tarde na fila"]').tap(); assert.strictEqual(await kept(), 'brasa:1 wah:1 grota:1');
    await p.tap('#ped-pisar'); assert.strictEqual(await kept(), 'brasa:1 wah:0 grota:1'); assert.strictEqual(await hears(), 2);
    await p.tap('#ped-limpo'); assert.strictEqual(await hears(), 0); await p.tap('#ped-limpo');
    // o amplificador (#206): ligar, girar, ouvir um que ainda falta
    const box = () => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.guitarrero).amps ?? null)), sounds = () => p.evaluate(() => guitarrero.rack.demoAmp);
    await p.tap('[data-ped=amp]'); assert.strictEqual(await sounds(), ''); await p.tap('#amp-ligar'); assert.strictEqual(await sounds(), 'radio');
    await p.tap('[aria-label="Mais agudo"]'); await p.tap('[aria-label="Mais agudo"]'); await p.tap('[aria-label="Menos grave"]'); assert.strictEqual(await box(), '{"guitarra":{"on":"radio","set":{"radio":[4,5,7]}}}');
    await p.focus('[data-botao="2"] button:last-of-type'); for (let i = 0; i < 3; i++) await p.keyboard.press('Enter');        // no 10 o + se desliga, e o foco passa para o −
    assert.deepStrictEqual(await p.evaluate(() => [document.querySelector('[data-botao="2"] output').textContent, document.activeElement.getAttribute('aria-label')]), ['10', 'Menos agudo']); for (let i = 0; i < 3; i++) await p.keyboard.press('Enter');
    await p.tap('[data-amp=paredao]'); assert.strictEqual(await p.locator('#amp-ligar, .giros').count(), 0, 'o que falta não se usa'); assert(/Vem com a conquista/.test(await p.textContent('.amplificador .ficha')));
    await p.tap('#amp-ouvir'); assert.strictEqual(await sounds(), 'paredao'); await shot(p, 'amplificador-falta'); await p.tap('[data-amp=radio]'); await p.tap('#amp-ligar'); assert.strictEqual(await box(), '{"guitarra":{"on":"","set":{"radio":[4,5,7]}}}', 'tirar não esquece os botões'); await p.tap('#amp-ligar');
    for (const [w, h] of [[640, 360], [800, 360], [390, 844], [360, 640], [1024, 768]]) for (const tab of ['pedais', 'prontas', 'amp']) {
      await p.setViewportSize({ width: w, height: h }); await p.tap(`[data-ped=${tab}]`); await p.waitForTimeout(80);
      const bad = await p.evaluate(() => { const box = document.querySelector('#pedaleira'), out = [], b = box.getBoundingClientRect(); if (box.scrollWidth > box.clientWidth + 1) out.push(`folha ${box.scrollWidth} em ${box.clientWidth}`); if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) out.push('folha fora da tela'); for (const e of box.querySelectorAll('button, .balanco')) { const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || r.width < 34 || r.height < 34) out.push(`${e.textContent} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`); } return out; });
      assert.deepStrictEqual(bad, [], `${w}x${h} ${tab}`);
      if (tab === 'amp' && h === 360) assert.deepStrictEqual(await p.evaluate(() => { const r = document.querySelector('.estante-pedais').getBoundingClientRect(), row = [...document.querySelectorAll('.tablado > .opcoes button')].map(b => b.getBoundingClientRect().top); return [[...document.querySelectorAll('.giros button')].filter(b => b.getBoundingClientRect().bottom > r.bottom + 1).length, [...document.querySelectorAll('.amplificador .opcoes button, .tablado > .opcoes button')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), new Set(row.map(Math.round)).size]; }), [0, [], 1], `${w}: botões do amplificador cortados`);
      if (h !== 640) await shot(p, `pedaleira-${tab}-${w}`);
    }
    // cada instrumento com a sua montagem (#205): começa da guitarra, e mexer numa não mexe na outra
    await p.setViewportSize({ width: 800, height: 360 }); await p.tap('[data-de=teclado]');
    const rigs = () => p.evaluate(() => (JSON.parse(localStorage.guitarrero).rigs?.teclado ?? []).map(o => o.join(':')).join(' ')), first = () => p.evaluate(() => document.querySelector('.colecao li').dataset.pedal);
    await p.tap('[data-ped=pedais]'); assert.strictEqual(await first(), 'fole'); assert.strictEqual(await p.locator('.fila-pedais button').count(), 3, 'começa com a da guitarra');
    await p.evaluate(() => guitarrero.vida.prize.got.push('fole')); await p.tap('[data-vaga="0"]'); await p.getByRole('button', { name: 'Tirar', exact: true }).first().tap();
    await p.locator('[aria-label="Pôr Fole"]').tap(); assert.strictEqual(await rigs(), 'wah:0 grota:1 fole:1'); assert.strictEqual(await kept(), 'brasa:1 wah:0 grota:1');
    await shot(p, 'pedaleira-teclado'); await p.tap('[data-de=baixo]'); assert.strictEqual(await first(), 'zabumba'); assert(!await p.locator('[data-pedal=fole]').count(), 'o fole não é do baixo');
    await p.tap('#fechar-pedaleira'); assert.strictEqual(await hears(), null, 'fechar cala a prévia');
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.rack);
    assert.strictEqual(await kept(), 'brasa:1 wah:0 grota:1');
    return [p, `soa só com a nota longa na mão (${got.held.toFixed(3)} de diferença; fora dela, ${got.after.toFixed(5)}); sem AudioWorklet toca como sempre; tela em cinco tamanhos`];
  },
  async 'adesivos'() {                                       // #206: cola com o dedo, gira com dois, descola e volta; o pedal pintado aparece na pedaleira e continua lá depois de recarregar
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true }), kept = () => p.evaluate(() => JSON.parse(localStorage.oficina ?? '{}').cola ?? {});
    const enter = async () => { await p.waitForFunction(() => window.guitarrero?.rack?.decor); await custom(p, 'pedaleira'); await p.waitForSelector('#pedaleira[open]'); };
    await enter(); assert(!p.urls.some(u => u.includes('oficina/')), 'quem não enfeita não baixa nada da Oficina');
    await p.evaluate(() => { guitarrero.botoes.join(['a.lacrau', 'a.zebu', 'a.aranha', 'e.vhs', 's.tatu']); const o = guitarrero.botoes.state; o.tem.find(t => t[0] === 'a.zebu')[1] = 2; });
    await p.tap('#ped-enfeitar'); await p.waitForSelector('#enfeite[open]'); await shot(p, 'adesivos-fabrica');
    await p.evaluate(() => document.querySelector('[data-cola="a.tatu"]').click()); assert.deepStrictEqual(await kept(), {}, 'o selo não vale de adesivo'); assert.match(await p.textContent('#enfeite .dito'), /^Tatu.*: vem .*num sorteio\.$/);
    await p.tap('[data-cola="a.boi"]'); await p.tap('[data-cola="a.boi"]'); assert.match(await p.textContent('#enfeite .dito'), /já está colado em Roda/);
    await p.tap('[data-cola="a.zebu"]'); await p.tap('[data-cola="a.zebu"]'); let c = (await kept())['p.roda']; assert.deepStrictEqual(c[1].map(a => a[0]), ['boi', 'zebu', 'zebu']);
    await p.tap('[data-cola="a.lacrau"]'); assert.match(await p.textContent('#enfeite .dito'), /Já são 3/); await p.tap('#enf-tirar'); await p.tap('[data-cola="a.lacrau"]');
    // o dedo: arrasta o de cima; dois dedos esticam e giram; o canto também
    const box = await p.locator('.palco-of').boundingBox(), cdp = await p.context().newCDPSession(p), u = box.width / 252, touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x: box.x + x * u, y: box.y + y * u, id })) });
    const spot = async () => (await kept())['p.roda'][1].at(-1); c = await spot(); const at = a => [126 + a[1] * 0.864, 239 - a[2] * 0.864];
    let [x, y] = at(c); await touch('touchStart', [[x, y]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[x + i * 5, y - i * 10]]); await touch('touchEnd', []);
    let d = await spot(); assert(Math.abs(d[1] - c[1] - 46) < 5 && Math.abs(d[2] - c[2] - 93) < 5 && d[3] === c[3], `arrastar: ${c} -> ${d}`);
    [x, y] = at(d); await touch('touchStart', [[x - 20, y]]); await touch('touchStart', [[x - 20, y], [x + 20, y]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[x - 20, y - i * 5], [x + 20, y + i * 5]]); await touch('touchEnd', []);
    let e = await spot(); assert(e[4] > 45 && e[4] < 65 && e[3] > d[3] * 1.6 && Math.abs(e[1] - d[1]) < 8, `dois dedos: ${d} -> ${e}`);
    await p.tap('#enf-esq'); await p.tap('#enf-menor'); d = await spot(); assert(d[4] === e[4] - 10 && d[3] === e[3] - 6, 'botões');
    await p.locator('.palco-of').focus(); await p.keyboard.press('ArrowLeft'); assert.strictEqual((await spot())[1], d[1] - 6);
    await p.tap('[data-enf="e."]'); await p.tap('[data-cola="e.vhs"]'); assert.strictEqual((await kept())['p.roda'][0], 'vhs');
    const still = () => p.waitForFunction(() => { const c = document.querySelector('.palco-of'), k = c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((s, v, i) => (s * 31 + v) | 0, 0), same = k === window.last; window.last = k; return same; }, null, { polling: 700, timeout: 30000 });
    for (const [w, h] of [[640, 360], [800, 360], [390, 844], [360, 640], [1024, 768]]) for (const tab of ['a.', 'e.']) {
      await p.setViewportSize({ width: w, height: h }); await p.tap(`[data-enf="${tab}"]`); await p.waitForTimeout(80); if (w === 800 || h === 844) { await still(); await p.waitForTimeout(1500); }
      const bad = await p.evaluate(() => { const box = document.querySelector('#enfeite'), out = [], b = box.getBoundingClientRect(), s = document.querySelector('.palco-of').getBoundingClientRect(), q = document.querySelector('.palco').getBoundingClientRect(); if (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) out.push('folha rola'); if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) out.push('folha fora da tela'); if (s.width < 90 || s.left < q.left || s.right > q.right || s.top < q.top || s.bottom > q.bottom) out.push(`palco ${s.width}x${s.height}`); for (const e of box.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || r.width < 34 || r.height < 34) out.push(`${e.textContent}: ${r.width}x${r.height}`); } for (const e of box.querySelectorAll('.lado button')) { const r = e.getBoundingClientRect(); if (r.bottom > b.bottom || e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent} cortado`); } if (document.querySelector('.estante-of').clientHeight < 90) out.push(`estante ${document.querySelector('.estante-of').clientHeight}`); return out; });
      assert.deepStrictEqual(bad, [], `${w}x${h} ${tab}`); await shot(p, `adesivos-${tab[0]}-${w}`);
    }
    await p.setViewportSize({ width: 800, height: 360 }); await p.tap('#fechar-enfeite'); await p.waitForSelector('.fila-pedais .pintada canvas'); await p.waitForTimeout(300); await shot(p, 'adesivos-pedaleira');
    // o amplificador, e de volta ao de fábrica: os adesivos voltam
    await p.tap('[data-ped=amp]'); await p.tap('#amp-enfeitar'); await p.waitForSelector('#enfeite[open]'); assert.match(await p.textContent('#enfeite-titulo'), /Enfeitar: /); await p.tap('[data-cola="a.zebu"]'); await p.tap('[data-enf="e."]'); await p.tap('[data-cola="e.vhs"]'); await still(); await shot(p, 'adesivos-amp');
    await p.tap('#fechar-enfeite'); await p.waitForSelector('.ficha .pintada canvas'); await p.waitForTimeout(300); await shot(p, 'adesivos-amp-pedaleira'); await p.tap('#amp-enfeitar'); await p.tap('#enf-casa'); assert.deepStrictEqual(Object.keys(await kept()), ['p.roda']); await p.tap('#fechar-enfeite'); await p.waitForFunction(() => !document.querySelector('.ficha .pintada'));
    // recarregar; e sem internet, o de fábrica, com o aviso
    await p.reload(); await enter(); await p.waitForSelector('.fila-pedais .pintada canvas');
    await p.route('**/assets/oficina/*.webp', r => r.abort()); await p.reload(); await enter(); await p.waitForTimeout(500); assert.strictEqual(await p.locator('.fila-pedais .pintada').count(), 0);
    await p.tap('#ped-enfeitar'); await p.waitForFunction(() => /Sem internet/.test(document.querySelector('#enfeite .dito').textContent), null, { timeout: 15000 }); await p.unroute('**/assets/oficina/*.webp'); p.errors.length = 0;
    await p.tap('#fechar-enfeite'); await p.waitForSelector('.fila-pedais .pintada canvas');
    return [p, 'cola, arrasta, gira com dois dedos, descola e volta; pedal e amplificador pintados na pedaleira; cinco tamanhos; sem internet, o de fábrica'];
  },
  async 'meus botões'() {                                    // #210: a peça cai no fim da partida, monta-se o botão, a esteira muda e tudo continua lá depois de recarregar
    const dressed = async n => { for (let i = 0; i < 300; i++) { const k = await p.evaluate(async () => (await import('/js/art.js')).skins.size); if (k === n) return; await p.waitForTimeout(100); } throw new Error(`botões pintados: não chegou a ${n}`); };
    const kept = () => p.evaluate(() => JSON.parse(localStorage.oficina)), skins = () => p.evaluate(async () => [...(await import('/js/art.js')).skins.keys()].sort().join(' '));
    const p = await open('', { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true });
    assert(!p.urls.some(u => u.includes('oficina/')), 'quem usa os botões do jogo não baixa nada da Oficina');
    // o que cai: conquista dá peça certa; estrelas, metas e sequência, sorteios
    const lines = await p.evaluate(() => { const l = guitarrero.botoes.finish({ got: [{ id: 'cheias' }], met: [{}, {}] }, 20900, 2, 5, 120); guitarrero.vida.award(['cheias']); return l; });
    assert.strictEqual(lines.length, 1 + 2 + 2 + 1, JSON.stringify(lines)); assert(lines.some(l => l[0] === 'Estilo novo: Neon' && /^Lendária/.test(l[1])));
    assert.strictEqual((await kept()).n, 10); assert.strictEqual((await p.evaluate(() => guitarrero.botoes.finish({ got: [], met: [] }, 20900, 5, 5, 120))).length, 0, 'nada pela mesma sequência no mesmo dia');
    await p.evaluate(() => guitarrero.botoes.join(['s.boi', 's.morcego', 'e.vitral', 'e.xilo', 's.nada']));
    await custom(p, 'botoes'); await p.waitForSelector('#botoes[open]');
    await p.evaluate(() => { document.querySelector('[data-peca="e.psico"]').click(); });
    if (!(await kept()).tem.some(t => t[0] === 'e.psico')) { assert.match(await p.textContent('#botoes .dito'), /^Psicodélico: vem com a conquista .*, ou num sorteio\.$/); assert(!(await kept()).use.some(Boolean), 'peça que falta não se põe'); }
    await p.tap('#of-todos'); await p.tap('[data-peca="e.neon"]');
    await dressed(30);
    await p.tap('[data-of=selos]'); await p.tap('[data-peca="s.boi"]'); await p.tap('[data-cor="1"]'); await p.tap('[data-peca="s.morcego"]'); await p.tap('[data-of=estilos]'); await p.tap('#of-todos'); await p.tap('[data-peca="e.vitral"]');
    assert.deepStrictEqual((await kept()).use.map(u => u && u.join('+')), ['boi+neon', 'morcego+vitral', 'cururu+neon', 'cururu+neon', 'cururu+neon', 'cururu+neon']);
    await p.tap('[data-cor="4"]'); await p.tap('#of-casa'); assert.strictEqual((await kept()).use[4], 0); for (let i = 0; i < 50 && /GEM4/.test(await skins()); i++) await p.waitForTimeout(100); assert(!/GEM4/.test(await skins()), 'volta o botão do jogo');      // quem pinta é o worker
    for (const [w, h] of [[640, 360], [800, 360], [390, 844], [360, 640], [1024, 768]]) for (const tab of ['estilos', 'selos', 'sorteio']) {
      await p.setViewportSize({ width: w, height: h }); await p.tap(`[data-of=${tab}]`); await p.waitForTimeout(h === 360 && w === 800 ? 1200 : 80);
      const bad = await p.evaluate(() => { const box = document.querySelector('#botoes'), out = [], b = box.getBoundingClientRect(); if (box.scrollWidth > box.clientWidth + 1) out.push(`folha ${box.scrollWidth} em ${box.clientWidth}`); if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) out.push('folha fora da tela'); for (const e of box.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || r.width < 34 || r.height < 34) out.push(`${e.textContent} ${r.width | 0}x${r.height | 0}`); } return out; });
      assert.deepStrictEqual(bad, [], `${w}x${h} ${tab}`); await shot(p, `botoes-${tab}-${w}`);
    }
    // sem internet: o botão do jogo, e a tela diz por quê; voltou, aparece
    await p.route('**/assets/oficina/*.webp', r => r.abort()); await p.tap('#fechar-botoes'); await p.waitForSelector('#vida[open] #abrir-botoes'); await p.tap('#fechar-vida');
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.botoes); await custom(p, 'botoes');
    await p.waitForFunction(() => /Sem internet/.test(document.querySelector('#botoes .dito').textContent), null, { timeout: 15000 }); assert.strictEqual(await skins(), '');
    await p.unroute('**/assets/oficina/*.webp'); await p.tap('#fechar-botoes'); await p.waitForSelector('#vida[open] #abrir-botoes'); await p.tap('#abrir-botoes'); await dressed(25); p.errors.length = 0;
    // quatro repetidas viram uma mais rara
    await p.setViewportSize({ width: 800, height: 360 }); await p.evaluate(() => { const o = JSON.parse(localStorage.oficina); o.tem = o.tem.filter(t => t[0] !== 'e.couro'); o.tem.push(['e.couro', 5]); localStorage.oficina = JSON.stringify(o); });
    await p.goto(p.url().replace('?', '?auto')); await p.waitForFunction(() => window.guitarrero?.botoes); await dressed(25);
    await custom(p, 'botoes'); await p.tap('[data-of=sorteio]'); const many = (await kept()).tem.reduce((s, t) => s + t[1], 0);
    await p.tap('[data-junta="0"]'); assert.strictEqual((await kept()).tem.reduce((s, t) => s + t[1], 0), many - 3); assert.match(await p.textContent('#botoes .dito'), /^(Estilo|Selo|Adesivo) novo: .*Incomum/);
    await p.tap('#fechar-botoes'); await p.waitForSelector('#vida[open] #abrir-botoes'); await p.tap('#fechar-vida');
    // na esteira, também no Fogo Assombrado, com a onda de cada estilo
    await begin(p, 'Coco do Lobisomem', 'Expert', 5); await at(p, 9000); await shot(p, 'botoes-esteira');
    const round = await p.evaluate(async () => {            // os botões redondos da tela (#157) são os montados; o laranja, que voltou ao do jogo, não
      const { skins } = await import('/js/art.js'), real = CanvasRenderingContext2D.prototype.drawImage, seen = new Set();
      CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) { seen.add(img); return real.call(this, img, ...a); };
      await new Promise(r => setTimeout(r, 300)); CanvasRenderingContext2D.prototype.drawImage = real;
      return [guitarrero.pads.length, [0, 1, 2, 3, 4].map(l => seen.has(skins.get(`PAD${l}`))).join()];
    });
    assert.deepStrictEqual(round, [5, 'true,true,true,true,false'], 'botões da tela');
    await p.evaluate(() => { guitarrero.play.flame.fill(170); }); await p.waitForTimeout(40); await shot(p, 'botoes-onda');
    const same = await p.evaluate(async () => { const { skins } = await import('/js/art.js'), g = k => { const c = skins.get(k), d = c.getContext('2d').getImageData(c.width / 2 - 40, 60, 80, 70).data; let s = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) s[i % 4] += d[i]; return s; }; const a = g('GEM0'), b = g('GEM_SP0'); return [a[1] > a[0] * 1.2 && a[1] > a[2] * 1.2, b[2] > b[0] * 1.2]; });
    assert.deepStrictEqual(same, [true, true], 'cada botão na cor da pista, e no fogo azul, azul');
    // mais estrelas com menos pontos: contam uma vez só, e ficam no recorde; a peça que já se tinha não é nova
    const short = JSON.parse(fs.readFileSync(path.join(SONGS, 'catalog.json')));
    short.songs.find(s => s.id === 'coco-do-lobisomem').length_ms = 5000;
    const q = await open('', { kept: { ...SEEN, best: { 'coco-do-lobisomem/0/4/2': { score: 900000, stars: 4, pct: 88 } } }, before: q => q.route('**/data/catalog.json', r => r.fulfill({ json: short })) });
    await q.evaluate(() => { const b = guitarrero.botoes, f = b.finish.bind(b); window.seen = []; b.finish = (n, day, old, now, best) => { window.seen.push([old, now]); return f(n, day, old, now, best); }; });
    await begin(q, 'Coco do Lobisomem', 'Fácil', 4);
    for (let i = 0; i < 2; i++) {
      await q.evaluate(() => { guitarrero.play.hits = guitarrero.play.notes.length; guitarrero.play.score = 10; });
      await q.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 30000 });
      if (!i) { await q.click('#fim-solo .recomecar'); await q.waitForFunction(() => guitarrero.screen === 'jogo'); }
    }
    assert.deepStrictEqual(await q.evaluate(() => [window.seen, JSON.parse(localStorage.guitarrero).best['coco-do-lobisomem/0/4/2']]), [[[4, 5], [5, 5]], { score: 900000, stars: 5, pct: 88 }], 'as estrelas novas valem uma vez');
    assert.deepStrictEqual(await q.evaluate(() => { const b = guitarrero.botoes; b.join(['e.neon']); return b.finish({ got: [{ id: 'cheias' }], met: [] }, 20900, 0, 0, 0); }), [], 'a conquista não anuncia peça que já era da pessoa');
    return [p, 'peças que caem, botões montados, guardados e na esteira; estrelas que valem uma vez; tela em cinco tamanhos'];
  },
  async 'mais alto'() {                                      // o som que sai de verdade: 25% da faixa, 60% no fogo azul, na mesma amostra que a música, com a faixa em Opus e em ADPCM
    const p = await open(''), got = await p.evaluate(async () => {
      const RATE = 22050, SECONDS = 8, L = await import('/js/lift.js');
      let seed = 9, turn = 0;
      const rnd = () => (seed = Math.imul(seed, 1103515245) + 12345 | 0) / 2 ** 31;
      // cordas dedilhadas, e não chiado: o Opus refaz o chiado do jeito dele, e a conta pela forma da onda não o reconhece
      const tune = () => {
        const d = new Float32Array(RATE * SECONDS);
        for (let at = 0; at < d.length; at += RATE / 5) {
          const f = 220 * 2 ** (Math.round(rnd() * 14) / 12), p = rnd() * 3;
          for (let i = at; i < Math.min(d.length, at + RATE / 2); i++) for (let t = (i - at) / RATE, h = 1; h < 7; h++) d[i] += Math.sin(2 * Math.PI * f * h * t + p * h) / h * Math.exp(-6 * t) * Math.min(1, t * 200) * 0.25;
        }
        return d;
      };
      Math.random = () => 0.5;                                // sem a reverberação do fogo azul, que é a mesma para a música e para a faixa e só atrapalharia a medida
      const stem = tune(), other = tune(), song = stem.map((v, i) => v + other[i] * 0.6), out = {};
      const wav = d => { const b = new DataView(new ArrayBuffer(44 + d.length * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.round(v * 32767), true)); return new Blob([b]); };
      const Real = window.AudioContext;
      // sound.js numa saída de mentira, que guarda o que tocaria: mudo, para sobrar só a faixa
      async function render(own, mix, from, slip = false) {
        let made;
        window.AudioContext = class extends OfflineAudioContext { constructor() { super(2, 44100 * 7, 44100); made = this; } get state() { return 'running'; } };
        const snd = await import(`/js/sound.js?${++turn}`);
        await snd.wake(); window.AudioContext = Real;
        await snd.loadFile(wav(mix), 0, own);
        snd.start(from);
        const later = (t, f) => made.suspend(t).then(() => { f(); OfflineAudioContext.prototype.resume.call(made); });
        later(3.5, () => snd.wide(true));
        if (slip) { snd.shout(false); later(1, snd.miss); later(2.5, snd.unduck); later(4.5, snd.miss); later(6, snd.unduck); }
        return (await made.startRendering()).getChannelData(0);
      }
      // quanto da faixa há na saída entre a e b segundos, e o quanto a saída inteira se afasta dela
      const share = (y, a, b, from) => { let xy = 0, xx = 0; for (let i = Math.round(a * 44100); i < b * 44100; i++) { const t = (i / 44100 - 0.08 + from / 1000) * RATE, k = Math.floor(t), x = stem[k] + (stem[k + 1] - stem[k]) * (t - k); xy += x * y[i]; xx += x * x; } return xy / xx; };
      // quanto há do instrumento e quanto do resto, cada um por si
      const both = (y, a, b) => {
        let ss = 0, oo = 0, so = 0, sy = 0, oy = 0;
        for (let i = Math.round(a * 44100); i < b * 44100; i++) { const t = (i / 44100 - 0.08) * RATE, k = Math.floor(t), f = t - k, s = stem[k] + (stem[k + 1] - stem[k]) * f, o = (other[k] + (other[k + 1] - other[k]) * f) * 0.6; ss += s * s; oo += o * o; so += s * o; sy += s * y[i]; oy += o * y[i]; }
        const d = ss * oo - so * so;
        return [(sy * oo - oy * so) / d / 0.6, (oy * ss - sy * so) / d / 0.6];
      };
      const quiet = new Float32Array(stem.length), Enc = window.AudioEncoder;
      for (const how of ['opus', 'adpcm']) {
        if (how === 'adpcm') window.AudioEncoder = undefined;
        const own = await L.keep(stem, song);
        window.AudioEncoder = Enc;
        const y = await render(own, quiet, 0), late = await render(own, quiet, 1500);
        out[how] = { type: own?.blob.type, size: own?.blob.size, lag: own?.lag * 1000, play: share(y, 0.3, 3.4, 0), blue: share(y, 4.6, 6.9, 0), late: share(late, 0.3, 3.4, 1500) };
      }
      const own = await L.keep(stem, song), low = song.map(v => v * 0.6), a = await render(null, low, 0), b = await render(own, low, 0);      // com a música junto, e folga para ela não descer: a de sempre, mais a faixa
      out.sum = share(b.map((v, i) => v - a[i]), 0.3, 3.4, 0);
      // as medidas do erro fogem do começo da nota errada, que soa por cima
      const slip = await render(await L.keep(stem.map(v => v * 0.6), low), low, 0, true), alone = await render(null, low, 0, true);
      out.miss = { before: both(slip, 0.3, 0.95), gone: both(slip, 1.6, 2.45), back: both(slip, 2.6, 3.4), blueGone: both(slip, 5.1, 5.95), blue: both(slip, 6.1, 6.9), alone: both(alone, 1.1, 2.45) };
      const loud = song.map(v => Math.max(-1, Math.min(1, v * 6))), c = await render({ ...own, lag: own.lag }, loud, 0);
      out.top = c.subarray(0, 44100 * 3).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      out.wrong = await L.keep(other, stem);
      const bad = await render({ blob: new Blob(['nada'], { type: 'audio/ogg' }), lag: 0 }, low, 0); out.bad = bad.every((v, i) => i > 44100 * 3 || Math.abs(v - a[i]) < 1e-6);
      return out;
    }), near = (a, b, e) => Math.abs(a - b) < e, said = JSON.stringify(got);
    assert(got.opus.type === 'audio/ogg' && got.adpcm.type === 'audio/x-adpcm' && got.opus.size < 60000, said);
    for (const k of ['opus', 'adpcm']) assert(near(got[k].play, 0.25, 0.012) && near(got[k].late, 0.25, 0.012) && near(got[k].blue, 0.6, 0.012), `${k}: ${said}`);
    const { before, gone, back, blueGone, blue, alone } = got.miss;       // [instrumento, resto da música], 1 é o volume da gravação
    assert(near(before[1], 1, 0.03) && near(back[1], 1, 0.03) && near(before[0], 1.25, 0.03) && near(back[0], 1.25, 0.03) && near(blue[0], 1.6, 0.03), `o instrumento não voltou: ${said}`);
    for (const g of [gone, blueGone]) assert(near(g[1], 0.7, 0.03) && Math.abs(g[0]) < 0.05, `no erro: ${said}`);
    assert(near(alone[0], 0.45, 0.02) && near(alone[1], 0.45, 0.02), `no erro, sem a faixa: ${said}`);
    assert(near(got.sum, 0.25, 0.012) && got.top > 0.9 && got.top <= 1.0001 && got.wrong === null && got.bad, said);
    return [p, `Opus: ${(got.opus.play * 100).toFixed(1)}% e ${(got.opus.blue * 100).toFixed(1)}%, desvio de ${got.opus.lag.toFixed(2)} ms, ${Math.round(got.opus.size / 1000)} KB em 8 s; ADPCM: ${(got.adpcm.play * 100).toFixed(1)}% e ${(got.adpcm.blue * 100).toFixed(1)}%; no teto não estoura`];
  },
  async 'noite no menu'() {                                 // grilos quase imperceptíveis, fogueira, um bicho de vez em quando; na música, nada disso
    const p = await open('?auto', { before: p => p.addInitScript(sizes => {
      window.shots = []; const read = BaseAudioContext.prototype.decodeAudioData, go = AudioBufferSourceNode.prototype.start, end = AudioBufferSourceNode.prototype.stop, link = AudioNode.prototype.connect, timer = window.setTimeout;
      BaseAudioContext.prototype.decodeAudioData = function (b, ...a) { const n = sizes[b.byteLength]; return read.call(this, b, ...a).then(x => (x.of = n, x)); };
      AudioNode.prototype.connect = function (to, ...a) { if (to instanceof GainNode) this.vol = to.gain; return link.call(this, to, ...a); };
      AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer.of) shots.push(this.shot = { of: this.buffer.of, loop: this.loop, vol: this.vol?.value, cut: false }); return go.apply(this, a); };
      AudioBufferSourceNode.prototype.stop = function (...a) { if (this.shot) this.shot.cut = true; return end.apply(this, a); };
      window.setTimeout = (f, ms, ...a) => timer(f, f.name === 'call' ? ms / 20 : ms, ...a);              // o bicho vem vinte vezes mais cedo
    }, Object.fromEntries(['ambience', 'fogueira', 'coruja', 'angola'].map(n => [fs.statSync(path.join(ROOT, `web/assets/${n}.mp3`)).size, n]))) });
    await p.waitForTimeout(800); await p.evaluate(async () => { const s = await import('/js/sound.js'); await s.wake(); s.ambience(false); shots.length = 0; s.ambience(true); });
    await p.waitForFunction(() => new Set(shots.map(s => s.of)).size === 4, null, { timeout: 15000 });
    const k = await p.evaluate(() => shots.map(s => ({ ...s }))), one = n => k.filter(s => s.of === n);
    assert(one('ambience').length === 1 && one('ambience')[0].loop && one('ambience')[0].vol <= 0.06, `grilos: ${JSON.stringify(one('ambience'))}`);
    assert(one('fogueira').length === 1 && one('fogueira')[0].loop && k.every(s => s.vol < 0.31) && !one('coruja')[0].loop, JSON.stringify(k));
    const away = on => p.evaluate(on => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return shots.filter(s => s.loop && !s.cut).length; }, on);
    assert.deepStrictEqual([await away(true), await away(false)], [0, 2], 'a noite se cala com a página escondida, e volta com ela');
    await begin(p, 'Coco do Lobisomem', 'Expert', 4);
    assert.deepStrictEqual([await away(true), await away(false)], [0, 0], 'voltar à página no meio da música não liga a noite');
    const left = await p.evaluate(async () => { const was = shots.length; await new Promise(r => setTimeout(r, 3000)); return [shots.filter(s => s.loop && !s.cut).length, shots.length - was]; });
    assert.deepStrictEqual(left, [0, 0], 'som da noite com a música tocando');
    return [p, 'grilos quase mudos, fogueira e bichos; calam quando a música começa e com a página escondida'];
  },
  async 'trilha do menu'() {                                // a música do menu (#190): uma só, em laço exato, com volume próprio; cala na partida, na prévia da pedaleira e com a página escondida
    const p = await open('?auto', { before: p => p.addInitScript(() => {
      window.on = new Set(); const go = AudioBufferSourceNode.prototype.start, end = AudioBufferSourceNode.prototype.stop, link = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...a) { if (to instanceof GainNode) this.vol = to.gain; return link.call(this, to, ...a); };
      AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer.duration > 30) { on.add(this); this.addEventListener('ended', () => on.delete(this)); } return go.apply(this, a); };
      AudioBufferSourceNode.prototype.stop = function (...a) { if (on.has(this)) this.bye = a[0] ?? 0; return end.apply(this, a); };
    }) });
    const live = () => p.evaluate(() => [...on].filter(s => s.bye === undefined).map(s => [s.loop, +(s.loopEnd - s.loopStart).toFixed(4)])), many = n => p.waitForFunction(n => [...on].filter(s => s.bye === undefined).length === n, n, { timeout: 15000 });
    const vol = () => p.evaluate(() => [...on].find(s => s.bye === undefined)?.vol.value), at = v => p.waitForFunction(v => Math.abs([...on].find(s => s.bye === undefined)?.vol.value - v) < 0.02, v, { timeout: 15000 });
    await p.click('#itens .abrir-opcoes'); await subject(p, 'som'); await many(1); assert.deepStrictEqual(await live(), [[true, 94.1176]]); await at(0.4);
    const seam = await p.evaluate(() => { const s = [...on][0], d = s.buffer.getChannelData(0), r = s.buffer.sampleRate, a = Math.round(s.loopStart * r), b = Math.round(s.loopEnd * r); let e = 0, w = 0; for (let i = -2000; i < 2000; i++) { e += (d[a + i] - d[b + i]) ** 2; w += d[a + i] ** 2; } return e / w; });
    assert(seam < 0.05, `a volta não emenda: ${seam}`);
    const says = () => p.locator('#op-tema b').textContent(); assert.strictEqual(await says(), 'Média'); await shot(p, 'trilha-opcoes');
    await p.click('#op-tema'); assert.strictEqual(await says(), 'Alta'); await at(0.7);
    await p.click('#op-tema'); assert.strictEqual(await says(), 'Desligada'); await many(0); await p.click('#op-tema'); assert.strictEqual(await says(), 'Baixa'); await many(1); await at(0.2);
    const snd = f => p.evaluate(`import('/js/sound.js').then(s => { ${f} })`);
    await snd('s.lower(true)'); assert.strictEqual((await live()).length, 1); await snd('s.lower(false)');
    await p.click('#fechar-opcoes'); await custom(p, 'pedaleira'); await p.locator('#pedaleira .previa button').first().click(); await many(0); await p.keyboard.press('Escape'); await many(1);
    await p.evaluate(() => { while (document.querySelector('dialog[open]')) document.querySelector('dialog[open]').close(); });
    const away = on => p.evaluate(on => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await away(true); await many(0); await away(false); await many(1);
    await begin(p, 'Coco do Lobisomem', 'Expert', 4); await p.waitForFunction(() => guitarrero.play.now > 1000, null, { timeout: 60000 });
    assert.deepStrictEqual((await live()).filter(l => l[0]), [], 'a trilha tocando na partida'); assert.strictEqual(await p.evaluate(() => [...on].length), 1, 'duas músicas ao mesmo tempo');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'pausa'); assert.strictEqual((await live()).length, 0, 'na pausa, silêncio');
    await p.locator('.sair:visible').click(); await many(1); assert((await live())[0][0]);
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); assert.strictEqual(await says(), 'Baixa', 'a escolha não ficou');
    assert.strictEqual(p.urls.filter(u => u === '/assets/tema.mp3').length, 1, 'o arquivo vem uma vez por visita');
    return [p, 'uma só, volta sem emenda, quatro volumes; cala na partida, na pausa, na prévia dos pedais e com a página escondida'];
  },
  async 'sons do erro'() {                                  // a corda só soa quando arrebenta, um grito não corta o outro, o quarto espera, e a pausa cala tudo
    const p = await open('?auto', { before: p => p.addInitScript(sizes => {
      window.shots = []; const read = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = function (b, ...a) { const n = sizes[new Uint8Array(b).reduce((s, v) => (s * 31 + v) | 0, 0)]; return read.call(this, b, ...a).then(x => (x.of = n, x)); }; const go = AudioBufferSourceNode.prototype.start, end = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.start = function (...a) { const s = { of: this.buffer.of, on: true, in: a[0] - this.context.currentTime }; this.shot = s; shots.push(s); this.addEventListener('ended', () => { s.on = false; }); return go.apply(this, a); };
      AudioBufferSourceNode.prototype.stop = function (...a) { if (this.shot) this.shot.cut = true; return end.apply(this, a); };
    }, Object.fromEntries([...fs.readdirSync(path.join(ROOT, 'web/assets/gritos')).map(f => [`gritos/${f}`, f.slice(0, -4)]), ...['snap', 'wrong', 'azul', 'roxo', 'taca', 'taca-saci', 'taca-et', 'taca-lobisomem', 'uivo', 'gameover'].map(n => [`${n}.mp3`, n])].map(([f, n]) => [fs.readFileSync(path.join(ROOT, 'web/assets', f)).reduce((s, v) => (s * 31 + v) | 0, 0), n]))) });
    await begin(p, 'Coco do Lobisomem', 'Expert', 4);
    const kinds = () => p.evaluate(() => ({ snap: shots.filter(s => s.of === 'snap').length, wrong: shots.filter(s => s.of === 'wrong').length, cry: shots.filter(s => /^miss/.test(s.of)), t: guitarrero.play.combo }));
    await p.waitForFunction(() => guitarrero.play.combo >= 5 && (guitarrero.play.rock = 1000, guitarrero.play.auto = false, true));       // sequência pequena: grito e nota errada, sem corda; com a fogueira cheia, uma travada da máquina não acaba a partida
    await p.waitForFunction(() => guitarrero.play.combo === 0 && guitarrero.play.misses);
    let k = await kinds(); assert(k.snap === 0 && k.wrong > 0 && k.cry.length > 0, JSON.stringify(k));
    await p.evaluate(() => { guitarrero.play.auto = true; });
    await p.waitForFunction(() => guitarrero.play.combo >= 30, null, { timeout: 60000 });
    await p.evaluate(() => { shots.length = 0; guitarrero.play.auto = false; guitarrero.play.rock = 1000; });
    await p.waitForFunction(() => guitarrero.play.combo === 0); k = await kinds(); assert.strictEqual(k.snap, 1, 'a corda, no mesmo quadro');
    const got = await p.evaluate(async () => {               // e com a hora marcada: dois erros com 500 ms entre eles, depois mais
      guitarrero.play.auto = true; await new Promise(r => setTimeout(r, 2500)); shots.length = 0;
      const snd = await import('/js/sound.js'), wait = ms => new Promise(r => setTimeout(r, ms)), cries = () => shots.filter(s => /^miss/.test(s.of)), out = {};
      snd.miss(); snd.miss(); out.gap = cries().length; await wait(500); snd.miss(); await wait(60); out.two = cries().filter(s => s.on).length;
      await wait(2200); out.whole = cries().every(s => !s.on && !s.cut);
      for (let i = 0; i < 4; i++) { snd.miss(); await wait(460); out.most = Math.max(out.most ?? 0, cries().filter(s => s.on).length); }
      await wait(1800); shots.length = 0; snd.shout(false); snd.miss(); out.mute = [shots.length, cries().length]; snd.shout(true);
      out.sum = snd.CRIES.reduce((a, v) => a + v, 0);
      return out;
    });
    assert.deepStrictEqual([got.gap, got.two, got.whole, got.most <= 3, got.sum <= 1, got.mute], [1, 2, true, true, true, [1, 0]], JSON.stringify(got));
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await begin(p, 'Coco do Lobisomem', 'Expert', 4); await at(p, 1500);       // partida nova: numa máquina cheia a de cima já podia ter chegado ao fim, e Escape não seria mais a pausa
    await p.evaluate(async () => { const snd = await import('/js/sound.js'); await new Promise(r => setTimeout(r, 500)); snd.miss(); snd.snap(); snd.star(); });
    await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'pausa');
    await p.waitForFunction(() => shots.every(s => !s.on), null, { timeout: 700 });
    const said = await p.evaluate(async () => { const snd = await import('/js/sound.js'); shots.length = 0; snd.star(); snd.over(); snd.star(true); for (const k of [1, 2, 4]) snd.howl(k); return shots.map(s => [s.of, Math.round(s.in * 10) / 10]); });
    assert.deepStrictEqual(said, [['azul', 0], ['gameover', 0], ['taca', 1], ['roxo', 0], ['taca-saci', 0], ['taca-et', 0], ['uivo', 0], ['uivo', 0], ['taca-lobisomem', 0]], 'cada fogo com a sua voz, e a gravada 1 s depois da pancada');
    return [p, 'dois gritos juntos e inteiros, corda só com 30 seguidas, pausa cala; uma voz para cada fogo, uivo só no roxo, e a gravada no fim de jogo'];
  },
  async 'editor de notas'() {                               // música em branco, editada só com o dedo a 640x360, testada, salva, tocada e no disco de PS1
    const p = await open('?auto', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }), ed = '#editor';
    const hit = name => p.locator(ed).getByRole('button', { name, exact: true }).tap(), box = name => p.locator('#editor-caixa').getByRole('button', { name }).tap();
    const notes = (d = 3) => p.evaluate(d => guitarrero.editor.desk.doc.notes[d], d), says = () => p.textContent('#editor-diz');
    const spot = (tick, lane) => p.evaluate(([t, l]) => { const e = guitarrero.editor, r = document.querySelector('#editor canvas').getBoundingClientRect(); return [r.left + e.w * 0.3 + (t - e.at) * e.beat / 192, r.top + 19 + (l + 0.5) * e.lane]; }, [tick, lane]);
    const tap = async (tick, lane) => { await p.touchscreen.tap(...await spot(tick, lane)); await p.waitForTimeout(30); };
    const drag = async (from, to) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); await p.mouse.move(...to); await p.mouse.up(); await p.waitForTimeout(30); };
    const kept = () => p.evaluate(async () => { const s = await import('/js/studio.js'), [song] = await s.list(), f = await s.open(song.id); return { song, chart: f.chart, prev: f.prev, notes: (await import('/js/edit.js')).open(f.chart).notes }; });
    await p.click('#abrir-estudio');
    const [pick] = await (await more(p), Promise.all([p.waitForEvent('filechooser'), p.click('#estudio-branco')]));
    await pick.setFiles([{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }]);
    await p.waitForFunction(() => /1 música pronta para editar/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    assert.match(await p.textContent('#estudio-lista li'), /Sem notas/);
    await shot(p, 'editor-lista-640');
    const enter = async () => { await (await fixer(p)).getByRole('button', { name: 'Editar as notas de Coco' }).tap(); await p.waitForFunction(() => guitarrero.editor.desk); await p.waitForTimeout(100); };
    await enter();
    assert.match(await says(), /Toque numa corda/);
    await shot(p, 'editor-vazio-640');
    const small = await p.evaluate(() => [...document.querySelectorAll('#editor .fila:not([hidden]) button')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 38 || r.width < 60 || r.right > 640 || r.bottom > 360 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent));
    assert.deepStrictEqual([small, await p.evaluate(() => guitarrero.editor.lane > 32 && document.querySelector('#editor').scrollHeight <= 360)], [[], true], 'botão pequeno, cortado ou fora da tela');
    // Pôr, juntar, escolher, arrastar, esticar, tirar e voltar atrás
    await tap(200, 0); await tap(390, 1); await tap(384, 3); await tap(570, 4);
    assert.deepStrictEqual(await notes(), [[192, 0, 1], [384, 0, 10], [576, 0, 16]]);
    await tap(384, 1);
    assert.match(await says(), /^Compasso 1: vermelho, azul$/);
    await hit('Esticar a nota (tecla mais)');
    assert.deepStrictEqual((await notes())[1], [384, 168, 10]);
    await shot(p, 'editor-notas-640');
    await drag(await spot(384, 1), await spot(780, 2));
    assert.deepStrictEqual(await notes(), [[192, 0, 1], [576, 0, 16], [768, 168, 20]]);
    const end = await spot(768 + 168, 2);
    await drag([end[0] + 34, end[1]], [end[0] + 34 + 96, end[1]]);
    assert.deepStrictEqual((await notes())[2], [768, 384, 20]);
    await hit('Tirar a nota (Delete)');
    assert.deepStrictEqual((await notes())[2], [768, 384, 16]);
    for (let i = 0; i < 3; i++) await hit('Desfazer (Ctrl+Z)');
    assert.deepStrictEqual((await notes())[1], [384, 168, 10]);
    for (let i = 0; i < 3; i++) await hit('Refazer (Ctrl+Y)');
    assert.deepStrictEqual((await notes())[2], [768, 384, 16]);
    // Arrastar o fundo anda na música; a tira de baixo vai longe
    const was = await p.evaluate(() => guitarrero.editor.at), mid = await spot(1100, 0);
    await drag(mid, [mid[0] - 200, mid[1]]);
    assert(Math.abs(await p.evaluate(() => guitarrero.editor.at) - was - 400) < 12, 'arrastar o fundo');
    const r = await p.locator(`${ed} canvas`).first().boundingBox();
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height - 8);
    const [half, all] = await p.evaluate(() => [guitarrero.editor.at, guitarrero.editor.desk.end]);
    assert(Math.abs(half / all - 0.5) < 0.02, `metade da música: ${half} de ${all}`);
    await p.touchscreen.tap(r.x + 2, r.y + r.height - 8);
    // Prender na batida e outra dificuldade
    await hit('Prender na batida (G)'); await p.waitForTimeout(100); await shot(p, 'editor-grade-640'); await box('1/16');
    await p.evaluate(() => { guitarrero.editor.bar(1); });
    await tap(1000, 2);
    assert.deepStrictEqual((await notes()).at(-1), [1008, 0, 4]);
    await hit('Dificuldade (D)'); await p.waitForTimeout(100); await shot(p, 'editor-dificuldade-640'); await box('Refazer as outras três');
    assert((await notes(0)).length && (await notes(2)).length, 'as outras saem do Expert');
    await hit('Dificuldade (D)'); await box('Fácil');
    const easy = await notes(0);
    await tap(1200, 0);
    assert.strictEqual((await notes(0)).length, easy.length + 1);
    assert.strictEqual((await notes(3)).length, 4, 'uma dificuldade não mexe na outra');
    // Copiar o compasso 2 e colar no 4: fica no lugar do que havia, e desfazer volta
    const clip = 'Copiar e colar compassos (Ctrl+C e Ctrl+V)', put = await p.evaluate(() => { const e = guitarrero.editor; e.pick(3); e.at = e.desk.tick = 768; return JSON.stringify(e.desk.doc.notes); });
    await hit(clip); await p.waitForTimeout(100); await shot(p, 'editor-copiar-640'); await box('Copiar 1 compasso');
    await p.evaluate(() => { guitarrero.editor.bar(1); guitarrero.editor.bar(1); });
    await hit(clip); await box(/^Colar \d+ notas? aqui/);
    const two = await notes(), part = from => two.filter(n => n[0] >= from && n[0] < from + 768).map(([t, ...x]) => [t - from, ...x]);
    assert.deepStrictEqual([part(2304), part(2304).length > 1], [part(768), true]);
    assert.strictEqual(await says(), 'Colado no compasso 4. Desfazer volta.');
    await hit('Desfazer (Ctrl+Z)');
    assert.strictEqual(await p.evaluate(() => JSON.stringify(guitarrero.editor.desk.doc.notes)), put);
    // Tocar, devagar, parar e voltar um compasso
    const speed = async () => { const [a, b] = await p.evaluate(async () => { const e = guitarrero.editor, look = () => [performance.now(), e.at]; await new Promise(r => { setTimeout(r, 500); }); const a = look(); await new Promise(r => { setTimeout(r, 1200); }); return [a, look()]; }); return (b[1] - a[1]) / (b[0] - a[0]); };
    await hit('Tocar (Espaço)');
    const fast = await speed();
    await shot(p, 'editor-tocando-640');
    await hit('Velocidade do som (V)'); await hit('Velocidade do som (V)');
    const slow = await speed();
    assert(Math.abs(slow / fast - 0.5) < 0.12, `metade da velocidade: ${slow / fast}`);
    await hit('Tocar (Espaço)');
    const stop = await p.evaluate(() => guitarrero.editor.at);
    await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => guitarrero.editor.at), stop, 'parou');
    await hit('Voltar 1 compasso (Page Up)');
    const at0 = await p.evaluate(() => guitarrero.editor.at);
    assert(at0 % 768 === 0 && stop - at0 > 90 && stop - at0 <= 864, `compasso: ${stop} para ${at0}`);
    // Falta de espaço não muda o que está guardado nem o que se editou
    const before = JSON.stringify(await kept()), edited = JSON.stringify(await p.evaluate(() => guitarrero.editor.desk.doc.notes));
    for (const how of ['files', 'songs']) {
      await p.evaluate(how => { const put = window.realPut ??= IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === how) throw new DOMException('cheio', 'QuotaExceededError'); return put.apply(this, a); }; }, how);
      await hit('Salvar (Ctrl+S)');
      await p.waitForFunction(() => /Não coube/.test(document.querySelector('#editor-diz').textContent));
      await p.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
      assert.strictEqual(JSON.stringify(await kept()), before);
    }
    const leaves = () => p.evaluate(() => !dispatchEvent(new Event('beforeunload', { cancelable: true })));
    assert(await leaves(), 'fechar a página com mudanças avisa');
    await hit('Voltar às Minhas Músicas (Esc)'); await p.waitForTimeout(100); await shot(p, 'editor-sair-640'); await box('Continuar editando');
    assert.strictEqual(JSON.stringify(await p.evaluate(() => guitarrero.editor.desk.doc.notes)), edited);
    await hit('Salvar (Ctrl+S)');
    await p.waitForFunction(() => /^Salvo/.test(document.querySelector('#editor-diz').textContent));
    let k = await kept();
    assert.strictEqual(JSON.stringify(k.notes), edited, 'o que se vê é o que se guardou');
    assert.deepStrictEqual([k.song.rev, k.song.hand, k.song.back, k.prev, k.chart.beats.length > 40, k.chart.chords.length > 2], [1, true, false, undefined, true, true]);
    assert(!await leaves(), 'salvo, não há o que avisar');
    // Testar daqui, com o que ainda não foi salvo: só as notas dali em diante, sem recorde, e volta ao mesmo ponto
    await p.evaluate(() => { const e = guitarrero.editor; e.pick(3); e.at = 700; });
    await p.waitForTimeout(50);
    await tap(1056, 0);
    await hit('Testar daqui: jogar a partir deste ponto (T)');
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    const t = await p.evaluate(() => [guitarrero.play.notes.length, guitarrero.now(), guitarrero.play.notes[0].ms]);
    assert(t[0] === 3 && t[2] - t[1] < 3500, JSON.stringify(t));
    await p.waitForFunction(() => guitarrero.screen === 'editor', null, { timeout: 20000 });
    assert.strictEqual(await says(), 'Teste: 3 de 3 notas.');
    assert.deepStrictEqual(await p.evaluate(() => [guitarrero.editor.at, guitarrero.editor.dirty, Object.keys(JSON.parse(localStorage.guitarrero).best)]), [700, true, []]);
    await hit('Voltar às Minhas Músicas (Esc)'); await box('Sair sem salvar');
    assert.strictEqual(JSON.stringify((await kept()).chart), JSON.stringify(k.chart), 'sair sem salvar não guarda');
    // Tocada como as outras, com as notas dela; e no disco, o mesmo mapa
    await more(p, '#abrir-disco');
    assert(await p.locator('#disco-lista').getByLabel('Coco').first().isChecked());
    await p.click('#disco-fazer');
    await p.waitForSelector('#disco-baixar:not([hidden])', { timeout: 60000 });
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#disco-baixar')]), zip = path.join(OUT, 'editado.zip'), dir = path.join(OUT, 'editado');
    await d.saveAs(zip); fs.rmSync(dir, { recursive: true, force: true });
    require('node:child_process').execFileSync('unzip', ['-q', zip, '-d', dir]);
    const bin = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(f => f.endsWith('.bin')))), cht = Buffer.from((await import('../web/js/disc.js')).chartFile(k.chart, 0, 1000));
    assert(cht.length < 2048 && bin.includes(cht.subarray(16)), 'as notas editadas não estão no disco');
    await p.click('#fechar-disco');
    await (await fixer(p)).getByRole('button', { name: 'Tocar Coco' }).click();
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    assert.strictEqual(await p.evaluate(() => guitarrero.play.notes.length), k.notes[1].length);
    await at(p, k.chart.notes[1][0][0] + 200);
    assert.strictEqual((await stat(p)).misses, 0);
    return [p, `só com o dedo a 640x360: ${k.notes[3].length} notas no Expert, som a ${Math.round(slow / fast * 100)}%, testada, tocada e no disco`];
  },
  async 'editor: teclado, controle e recorde'() {           // música com notas do gerador, um recorde e campos que esta versão não conhece
    const p = await open('?auto'), id = () => p.evaluate(async () => (await (await import('/js/studio.js')).list())[0].id);
    const kept = () => p.evaluate(async () => { const s = await import('/js/studio.js'), [song] = await s.list(), f = await s.open(song.id); return { song, chart: f.chart, prev: f.prev, parts: f.parts }; });
    const best = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.guitarrero).best).filter(k => k.startsWith('meu-')));
    const desk = () => p.evaluate(() => { const { d, tick, lane, doc, dirty, past } = guitarrero.editor.desk; return { d, tick, lane, dirty, past: past.length, notes: doc.notes[d], json: JSON.stringify(doc.notes) }; });
    const says = t => p.waitForFunction(t => document.querySelector('#editor-diz').textContent.startsWith(t), t);
    const box = name => p.locator('#editor-caixa').getByRole('button', { name, exact: true }).click(), quiet = () => p.waitForFunction(() => !document.querySelector('dialog[open]'));
    const enter = async () => { await (await fixer(p)).getByRole('button', { name: 'Editar as notas de Coco' }).click(); await p.waitForFunction(() => guitarrero.editor.desk); };
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }]);
    await p.click('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 90000 });
    const song = await id(), bass = [[[900, 0, 1]], [[900, 0, 1], [1400, 300, 2]], [], [[900, 0, 5]]];
    await p.evaluate(async ([id, bass]) => {
      const db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction(['songs', 'files'], 'readwrite'), s = t.objectStore('files'), l = t.objectStore('songs');
      await new Promise(r => {                              // com notas de baixo guardadas ao lado das de guitarra
        t.oncomplete = r;
        s.get(id).onsuccess = e => { const f = e.target.result; f.parts = { baixo: { chart: { ...f.chart, notes: f.chart.notes.map(d => d.filter((_, i) => i % 2)) }, gen: 2 } }; Object.assign(f.chart, { parts: { bass }, novo: { a: [1, 'dois'] } }); s.put(f, id); };
        l.get(id).onsuccess = e => l.put({ ...e.target.result, parts: ['guitarra', 'baixo'] });
      });
      db.close();
      const o = JSON.parse(localStorage.guitarrero);
      o.best = { [`${id}/1/5/2`]: { score: 5000, stars: 4, pct: 90 }, [`${id}~0.baixo/1/5/2`]: { score: 70, stars: 1, pct: 20 } };
      localStorage.guitarrero = JSON.stringify(o);
    }, [song, bass]);
    await p.reload();
    await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    const first = await kept(), low = `${song}~0.baixo/1/5/2`;
    await enter();
    assert.match(await p.textContent('#editor .quem'), /guitarra/);
    // Abrir e salvar sem mexer não muda nada; pôr e tirar a mesma nota também não
    await p.keyboard.press('Control+s'); await says('Está tudo salvo');
    await p.keyboard.press('Home');
    const free = await p.evaluate(() => { const { doc, d } = guitarrero.editor.desk, had = new Set(doc.notes[d].map(n => n[0])); let t = 0; while (had.has(t) || had.has(t + 192) || had.has(t + 384)) t += 192; return t; });
    await p.evaluate(t => { const e = guitarrero.editor; e.at = e.desk.tick = t; e.desk.lane = 0; }, free);
    const zero = await desk();
    await p.keyboard.press('Enter');
    assert.deepStrictEqual((await desk()).notes.find(n => n[0] === free), [free, 0, 1]);
    await p.keyboard.press('Enter');
    assert.deepStrictEqual([(await desk()).json, (await desk()).dirty], [zero.json, false]);
    assert.deepStrictEqual([JSON.stringify(await kept()), (await best()).length], [JSON.stringify(first), 2]);
    // Teclado: cordas de 1 a 5, combinação, mover, esticar, desfazer e refazer
    const here = async t => (await desk()).notes.find(n => n[0] === t);
    await p.keyboard.press('2'); await p.keyboard.press('4');
    assert.deepStrictEqual(await here(free), [free, 0, 10]);
    await p.keyboard.press('2'); await p.keyboard.press('Shift+ArrowDown');
    assert.deepStrictEqual(await here(free), [free, 0, 16]);
    await p.keyboard.press('Shift+ArrowRight');
    assert.deepStrictEqual([await here(free), await here(free + 192)], [undefined, [free + 192, 0, 16]]);
    await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z');
    assert.deepStrictEqual(await here(free), [free, 0, 8]);
    await p.keyboard.press('Control+y');
    assert.deepStrictEqual(await here(free), [free, 0, 16]);
    await p.keyboard.press('ArrowRight');
    assert.strictEqual((await desk()).tick, free + 192);
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Delete');
    assert.strictEqual(await here(free), undefined);
    await p.keyboard.press(' ');
    await p.waitForFunction(t => guitarrero.editor.at > t + 100, free);
    await p.keyboard.press(' ');
    // Controle: um aperto por vez, na ordem padrão dos botões
    await p.evaluate(() => { window.held = 0; navigator.getGamepads = () => [{ index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!(window.held >> i & 1), value: window.held >> i & 1 })) }]; });
    const push = async (...l) => { for (const b of l) await p.evaluate(b => new Promise(r => { window.held = 1 << b; requestAnimationFrame(() => requestAnimationFrame(() => { window.held = 0; requestAnimationFrame(() => requestAnimationFrame(r)); })); }), b); };
    await p.evaluate(t => { const e = guitarrero.editor; e.at = e.desk.tick = t; e.desk.lane = 0; }, free);
    await push(0, 13);
    assert.deepStrictEqual([(await desk()).lane, await here(free)], [1, [free, 0, 1]]);
    await push(0);
    assert.deepStrictEqual(await here(free), [free, 0, 3]);
    await push(2);
    assert.deepStrictEqual(await here(free), [free, 0, 1]);
    await push(7);
    const ahead = await p.evaluate(() => guitarrero.editor.at);
    await push(6);
    assert(ahead > free && await p.evaluate(() => guitarrero.editor.at) < ahead, 'L2 e R2 andam um compasso');
    await push(13, 13, 13, 13, 13, 13);                      // passa da última corda e chega aos botões
    assert.strictEqual(await p.evaluate(() => document.activeElement.tagName), 'BUTTON');
    await push(1);
    assert.strictEqual(await p.evaluate(() => document.activeElement.tagName), 'CANVAS');
    await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(150); await shot(p, 'editor-1280');
    await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(150); await shot(p, 'editor-em-pe');
    assert.strictEqual(await p.evaluate(() => document.querySelector('#editor').scrollWidth <= innerWidth), true, 'em pé, nada passa da largura');
    await p.setViewportSize({ width: 1280, height: 720 });
    // Com recorde, salvar avisa antes; desistir não muda nada
    await p.keyboard.press('Control+s'); await p.waitForTimeout(100); await shot(p, 'editor-recorde'); await box('Continuar editando'); await quiet();
    assert.deepStrictEqual([JSON.stringify(await kept()), (await best()).length], [JSON.stringify(first), 2]);
    await p.keyboard.press('Control+s'); await box('Salvar e zerar os recordes'); await says('Salvo');
    const now = await kept();
    assert.deepStrictEqual([now.chart.parts, now.chart.novo, now.chart.chords, now.chart.beats], [{ bass }, first.chart.novo, first.chart.chords, first.chart.beats]);
    assert.notDeepStrictEqual(now.chart.notes, first.chart.notes);
    assert.deepStrictEqual([now.song.rev, now.song.hand, now.song.back, await best()], [(first.song.rev ?? 0) + 1, true, true, [`${song}/1/5/2`, low]], 'o recorde das notas de antes fica com elas, e o do baixo é de outras notas');
    assert(!(await best()).some(k => k.startsWith(`${song}~${now.song.rev}/`)), 'as notas editadas começam sem recorde');
    assert.deepStrictEqual(now.parts, first.parts, 'editar a guitarra não mexe no baixo');
    // Outra janela trocou as notas: nada é pisado sem perguntar
    await p.keyboard.press('Home'); await p.keyboard.press('5');
    await p.evaluate(async id => { const s = await import('/js/studio.js'), f = await s.open(id), chart = structuredClone(f.chart); chart.notes[0].pop(); await s.saveNotes(id, chart); }, song);
    const other = JSON.stringify(await kept());
    await p.keyboard.press('Control+s');
    await p.locator('#editor-caixa').getByRole('button', { name: 'Valem as minhas' }).waitFor();
    assert.strictEqual(JSON.stringify(await kept()), other);
    const mine = JSON.parse((await desk()).json);
    await box('Valem as minhas'); await says('Salvo'); await quiet(); await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'menu');
    const last = await kept();
    assert.strictEqual(JSON.stringify(await p.evaluate(async c => (await import('/js/edit.js')).open(c).notes, last.chart)), JSON.stringify(mine));
    assert.deepStrictEqual([last.chart.parts, last.parts], [{ bass }, first.parts]);
    // Outra janela passou para o baixo: as notas de guitarra daqui não caem nele
    await enter(); await p.keyboard.press('Home'); await p.keyboard.press('4');
    await p.evaluate(async id => (await import('/js/studio.js')).usePart(id, 'baixo'), song);
    await p.keyboard.press('Control+s'); await p.locator('#editor-caixa').getByRole('button', { name: 'Valem as minhas' }).waitFor();
    const played = await kept(), again = JSON.parse((await desk()).json);
    assert.deepStrictEqual([played.song.part, played.chart], ['baixo', first.parts.baixo.chart]);
    await box('Valem as minhas'); await says('Salvo'); await quiet(); await p.keyboard.press('Escape'); await p.waitForFunction(() => guitarrero.screen === 'menu');
    const both = await kept();
    assert.deepStrictEqual([both.song.part, both.parts.baixo.chart, await p.evaluate(async c => (await import('/js/edit.js')).open(c).notes, both.chart)], ['guitarra', first.parts.baixo.chart, again]);
    // As do gerador seguem guardadas: voltar traz todas
    await (await fixer(p)).getByRole('button', { name: /^Voltar às notas de antes/ }).first().click();
    const sure = p.locator('#arrumar').getByRole('button', { name: /^Voltar e apagar os recordes/ });
    if (await sure.count()) await sure.click();
    for (const end = Date.now() + 10000; JSON.stringify((await kept()).chart.notes) !== JSON.stringify(first.chart.notes);) { assert(Date.now() < end, 'voltar às do gerador'); await p.waitForTimeout(100); }
    return [p, 'editada só com teclado e só com controle; recorde, outra janela, baixo e notas do gerador guardados'];
  },
  async 'segundo gerador'() {                               // o mapa da IA fica à parte: o de sempre e os recordes dele não mudam, e a troca vai e volta sem refazer nada
    const demo = path.join(SONGS, 'songs'), p = await open('?auto'), row = p.locator('#arrumar'), notas = row.locator('.notas'), press = async name => (await fixer(p)).getByRole('button', { name, exact: true }).click();
    const told = async t => { try { await p.waitForFunction(x => document.querySelector('#arrumar .notas').textContent.includes(x), t, { timeout: 90000 }); } catch { throw new Error(`esperava "${t}": ${await row.innerText()}`); } };
    const kept = () => p.evaluate(async () => { const s = await import('/js/studio.js'), [song] = await s.list(), { chart } = await s.open(song.id); return { song, notes: chart.notes, chords: chart.chords }; });
    const best = () => p.evaluate(() => JSON.parse(localStorage.guitarrero).best), studio = async () => { await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await p.getByRole('button', { name: 'Minhas Músicas' }).click(); };
    await studio();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(demo, 'coco-do-lobisomem.mp3')) }]);
    await p.click('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 90000 });
    const old = await kept(), { id } = old.song;
    assert.deepStrictEqual([old.song.maker, !!old.song.twin], [undefined, false], 'música nova sai com o gerador de sempre');
    await p.evaluate(id => { const o = JSON.parse(localStorage.guitarrero); o.best = { [`${id}/2/4`]: { score: 5000, stars: 4, pct: 90 } }; localStorage.guitarrero = JSON.stringify(o); }, id);
    await p.reload(); await studio();
    const mark = JSON.stringify(await best());
    await press('Testar o mapa da IA: Coco'); await p.waitForSelector('.notas progress'); await press('Parar: Coco'); await told('Parado');
    assert.deepStrictEqual(await kept(), old, 'parar mudou alguma coisa');
    await press('Testar o mapa da IA: Coco'); await told('O mapa da IA está pronto');
    await shot(p, 'gerador-pronto');
    const now = await kept();
    assert.deepStrictEqual([now.song.maker, now.song.twin, now.song.rev > (old.song.rev ?? 0), now.chords], [2, true, true, old.chords]);
    assert.notDeepStrictEqual(now.notes, old.notes, 'os dois geradores deram o mesmo mapa');
    assert.strictEqual(JSON.stringify(await best()), mark, 'fazer o outro mapa mexeu nos recordes');
    await press('Usar o mapa de sempre: Coco'); await told('Você está com o mapa de sempre');
    const back = await kept();
    assert.deepStrictEqual([back.notes, back.song.rev ?? 0, back.song.maker], [old.notes, old.song.rev ?? 0, undefined], 'o de sempre não voltou como era');
    await p.reload(); await studio();
    await press('Usar o mapa da IA: Coco'); await told('Você está com o mapa da IA');
    assert.deepStrictEqual((await kept()).notes, now.notes, 'a troca refez o mapa');
    // A cópia de segurança leva os dois mapas
    await more(p); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#estudio-guardar')]), copy = path.join(OUT, 'copia-gerador.zip'); await d.saveAs(copy);
    const q = await open('?auto'); await q.getByRole('button', { name: 'Minhas Músicas' }).click();
    await q.setInputFiles('#estudio-copia', copy); await q.waitForSelector('#estudio-lista li');
    const there = await q.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), a = (await s.open(x.id)).chart.notes; await s.useTwin(x.id); return [a, (await s.open(x.id)).chart.notes]; });
    assert.deepStrictEqual(there, [now.notes, old.notes], 'a cópia perdeu um dos mapas');
    await press('Tocar Coco'); await p.waitForFunction(() => guitarrero.screen === 'jogo');
    assert.strictEqual(await p.evaluate(() => guitarrero.play.notes.length), now.song.notes[1], 'toca o mapa escolhido');
    return [p, `Difícil com ${old.song.notes[2]} notas no de sempre e ${now.song.notes[2]} no da IA; os dois guardados, também na cópia`];
  },
  async 'refazer as notas'() {                              // música guardada por uma versão antiga: refazer, voltar, e nada se perde se falhar no meio
    const demo = path.join(SONGS, 'songs'), p = await open('?auto', { kept: { ...SEEN, graficos: 2 } }), row = p.locator('#arrumar'), notas = row.locator('.notas');       // gráficos fixos: no Automático, uma troca de perfil regrava as opções por cima das que o teste põe
    const press = async name => (await fixer(p)).getByRole('button', { name, exact: true }).click();
    const ask = what => press(`${what}: Coco`);
    const told = async t => { try { await p.waitForFunction(x => document.querySelector('#arrumar .notas').textContent.includes(x), t, { timeout: 60000 }); } catch { throw new Error(`esperava "${t}": ${await notas.textContent()}`); } };
    const kept = () => p.evaluate(async () => {              // tudo o que está no navegador: ficha, notas e o som, byte a byte
      const s = await import('/js/studio.js'), [song] = await s.list(), f = await s.open(song.id), h = new Uint8Array(await crypto.subtle.digest('SHA-256', await f.audio.arrayBuffer()));
      return JSON.stringify({ song, chart: f.chart, prev: f.prev, audio: [...h] });
    });
    const best = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.guitarrero).best).filter(k => k.startsWith('meu-')));
    const studio = async () => { await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await p.getByRole('button', { name: 'Minhas Músicas' }).click(); };
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(demo, 'coco-do-lobisomem.mp3')) }]);
    await p.click('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    await fixer(p); assert(await notas.isHidden(), `música nova não oferece refazer: ${await p.textContent('#estudio')}`);
    const fresh = JSON.parse(await kept());
    assert.deepStrictEqual([fresh.song.gen, fresh.song.cifra, fresh.chart.cifra], [GEN, 1, 1]);
    // Do jeito que a versão 0.20 guardava: sem número, notas piores, os acordes do gerador antigo com um corrigido, e recordes
    await p.evaluate(async () => {
      const studio = await import('/js/studio.js'), id = (await studio.list())[0].id, { audio, chart } = await studio.open(id), { harmony, changes } = await import('/js/harmony.js');
      const full = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await audio.arrayBuffer()), ctx = new OfflineAudioContext(1, Math.ceil(full.duration * 22050), 22050), src = ctx.createBufferSource();
      src.buffer = full; src.connect(ctx.destination); src.start();
      window.oldChords = changes(harmony((await ctx.startRendering()).getChannelData(0), chart.beats.map(b => b - 2000)), chart.beats);
      const db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); });
      const t = db.transaction(['songs', 'files'], 'readwrite'), end = new Promise(r => { t.oncomplete = r; }), get = (s, k) => new Promise(r => { t.objectStore(s).get(k).onsuccess = e => r(e.target.result); });
      const [{ gen, rev, top, wasRev, back, hand, part, parts, cifra, lifts, kept, quiet, dull, ...song }, { lifts: _, split, ...f }] = await Promise.all([get('songs', id), get('files', id)]);
      f.chart.notes = f.chart.notes.map((d, i) => d.slice(0, 20 + i)); song.notes = [20, 21, 22, 23]; delete f.chart.cifra; f.chart.chords = window.oldChords; f.chart.chords[2][1] = 'Ebm';
      t.objectStore('songs').put(song); t.objectStore('files').put(f, id);
      await end;
      db.close();
      const o = JSON.parse(localStorage.guitarrero);
      o.best = { [`${id}/1/5/2`]: { score: 5000, stars: 4, pct: 90 }, [`${id}/1/5`]: { score: 900, stars: 3, pct: 80 }, 'xote-da-lua-cheia/1/5/2': { score: 1, stars: 1, pct: 1 } };
      localStorage.guitarrero = JSON.stringify(o);
    });
    await p.reload(); await studio();
    const old = await kept(), was = JSON.parse(old);
    assert(await best().then(b => b.length) === 2);
    await fixer(p); assert.match(await notas.textContent(), /notas melhores, acordes mais certos e o seu instrumento mais alto.*recordes não se apagam/);
    await shot(p, 'refazer-antiga');
    const save = async name => { await more(p); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#estudio-guardar')]), f = path.join(OUT, name); await d.saveAs(f); return f; };
    const oldCopy = await save('copia-antiga.zip');          // igual à que a 0.20 fazia: sem número e sem versão anterior
    // A conversão anda de verdade, mas a resposta só chega quando o teste deixa: o meio dela não depende da pressa da máquina
    const hold = () => p.evaluate(() => {
      window.late = [];
      const Real = window.RealWorker ??= Worker;
      window.Worker = class extends Real { set onmessage(f) { super.onmessage = e => { if (window.late && (e.data.chart || e.data.out?.charts)) window.late.push(() => f(e)); else f(e); }; } };
    });
    const release = () => p.evaluate(async () => { while (!window.late.length) await new Promise(r => { setTimeout(r, 20); }); const l = window.late; window.late = null; l.forEach(f => f()); });
    // Parar no meio, fechar a página no meio, e falta de espaço em cada gravação: tudo como estava
    await hold();
    await ask('Atualizar música');
    await p.waitForFunction(() => document.querySelector('.notas progress')?.value > 0.1);
    await shot(p, 'refazer-andando');
    assert(await p.locator('#estudio-escolher').isDisabled() && await row.locator('.editar').isDisabled(), 'uma conversão por vez');
    await press('Parar: Coco');
    await told('Parado');
    assert.strictEqual(await kept(), old, 'parar mudou alguma coisa');
    await hold();
    await ask('Atualizar música');
    await p.waitForFunction(() => document.querySelector('.notas progress')?.value > 0.1);
    await p.reload(); await studio();
    assert.strictEqual(await kept(), old, 'fechar no meio mudou alguma coisa');
    for (const how of ['files', 'songs', 'fim']) {
      await p.evaluate(how => {
        const put = window.realPut ??= IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...a) {
          if (this.name === how) throw new DOMException('cheio', 'QuotaExceededError');
          const r = put.apply(this, a);
          if (how === 'fim' && this.name === 'songs') r.addEventListener('success', () => this.transaction.abort());      // já tinha gravado as duas coisas quando o espaço acabou
          return r;
        };
      }, how);
      await ask('Atualizar música');
      await told('Não coube');
      await p.evaluate(() => { IDBObjectStore.prototype.put = window.realPut; });
      assert.strictEqual(await kept(), old, `falta de espaço (${how}) mudou alguma coisa`);
      assert.strictEqual((await best()).length, 2, 'recorde apagado sem trocar as notas');
    }
    // Com o nome mudado enquanto refaz, valem os dois
    await hold();
    await ask('Atualizar música');
    await p.waitForSelector('.notas progress');
    await p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(); await s.save({ ...x, artist: 'Zé' }); });
    await release();
    await told('Música atualizada');
    await shot(p, 'refazer-pronta');
    const got = JSON.parse(await kept()), mend = c => {      // os acordes são os de importar de novo, menos o que a pessoa tinha corrigido
      assert.deepStrictEqual([c.mended?.length, c.cifra], [1, 1], `um acorde corrigido, e são ${JSON.stringify(c.mended)}`);
      assert.deepStrictEqual(c.chords, fresh.chart.chords.map(([t, n]) => [t, t === c.mended[0] ? 'Ebm' : n]), 'acordes diferentes de importar de novo, ou o corrigido se perdeu');
      assert(Math.abs(c.mended[0] - was.chart.chords[2][0]) < 1500, `corrigido em ${was.chart.chords[2][0]}, foi parar em ${c.mended[0]}`);
    };
    mend(got.chart);
    assert.deepStrictEqual({ ...got.chart, chords: 0, mended: 0 }, { ...fresh.chart, chords: 0, mended: 0 }, 'refazer é diferente de importar de novo');
    assert.deepStrictEqual([got.song.gen, got.song.rev, got.song.back, got.song.notes, got.song.artist, got.audio], [GEN, 1, true, fresh.song.notes, 'Zé', fresh.audio]);
    assert.deepStrictEqual(got.prev.chart, was.chart);
    assert.strictEqual(await p.evaluate(() => Object.keys(JSON.parse(localStorage.guitarrero).best).length), 3, 'atualizar apagou recorde');
    assert.match(await notas.textContent(), /recordes de antes ficaram guardados/);
    assert.strictEqual(await notas.getByRole('button').count(), 1, 'depois de refeita, só dá para voltar');
    // A cópia leva a versão de antes; uma janela velha não desfaz a troca ao guardar o nome
    const copy = await save('copia-nova.zip');
    await p.evaluate(async x => { const s = await import('/js/studio.js'); await s.save({ ...x, title: 'Coco' }); }, was.song);
    assert.deepStrictEqual(JSON.parse(await kept()).song.rev, 1);
    // Voltar: como estava, byte a byte; voltar de novo traz as novas; corrigir um acorde vale para as duas
    await press('Voltar às notas de antes: Coco');
    await told('notas de antes voltaram');
    const back = JSON.parse(await kept());
    assert.strictEqual(JSON.stringify(back.chart), JSON.stringify(was.chart), 'voltar não restaurou');
    assert.deepStrictEqual([back.song.gen, back.song.rev, back.song.notes], [undefined, 0, [20, 21, 22, 23]], 'as de antes voltam com o número delas, e com ele os recordes');
    assert.strictEqual(JSON.stringify(back.prev.chart), JSON.stringify(got.chart));
    await p.evaluate(async id => { const s = await import('/js/studio.js'), c = (await s.open(id)).chart.chords; c[0][1] = 'Bb7'; await s.saveChords(id, c); }, was.song.id);
    await ask('Voltar às notas de antes');
    await told('notas de antes voltaram');
    const again = JSON.parse(await kept());
    assert.deepStrictEqual([again.chart.notes, again.chart.chords[0][1], again.song.rev], [got.chart.notes, 'Bb7', 1]);
    // Tocada com as notas novas; trocadas no meio, o recorde é do mapa tocado e "Tocar de novo" abre o que vale
    await press('Tocar Coco');
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    assert.strictEqual(await p.evaluate(() => guitarrero.play.notes.length), got.song.notes[1]);
    await p.keyboard.press('Escape');
    await ask('Voltar às notas de antes');
    await told('notas de antes voltaram');
    await p.click('#fechar-arrumar');
    await p.locator('[data-in=pausa] .recomecar').click();
    await p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.play.notes.length === 21);
    await p.keyboard.press('Escape'); await p.locator('[data-in=pausa] .sair').click();
    await leaveSongs(p); await studio();
    // As duas cópias abrem: a antiga oferece refazer, a nova sabe voltar. Uma com as notas estragadas devolve a música, sem notas
    const wipe = async () => { await erase(p); await p.waitForFunction(() => document.querySelector('#estudio').open && !document.querySelector('#estudio-lista li')); };
    const bring = async f => { await wipe(); await p.setInputFiles('#estudio-copia', f); await p.waitForFunction(() => /1 música voltou/.test(document.querySelector('#estudio-aviso').textContent)); return JSON.parse(await kept()); };
    let b = await bring(oldCopy);
    assert.deepStrictEqual([b.chart, b.prev, b.audio, b.song.back], [was.chart, undefined, was.audio, false]);
    await fixer(p); assert.match(await notas.textContent(), /Atualizar traz notas melhores/);
    // Só os acordes, com notas que a pessoa editou: pergunta, e ficando com as dela as notas, a ficha e os recordes ficam como estavam
    await p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), db = await new Promise(r => { const o = indexedDB.open('guitarrero-estudio'); o.onsuccess = () => r(o.result); }), t = db.transaction('songs', 'readwrite'); t.objectStore('songs').put({ ...x, hand: true }); await new Promise(r => { t.oncomplete = r; }); db.close(); });
    await p.reload(); await studio(); b = JSON.parse(await kept());
    const record = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.guitarrero).best).sort()), marks = await record();
    await press('Atualizar música: Coco'); assert.match(await notas.textContent(), /Você editou estas notas/); await shot(p, 'refazer-aviso');
    await press('Ficar com as minhas: Coco');
    await told('os recordes são os mesmos');
    await shot(p, 'acordes-prontos');
    const tuned = JSON.parse(await kept());
    assert(tuned.song.lifts.includes('guitarra') && tuned.song.kept, 'atualizar traz a faixa da guitarra'); for (const k of ['lifts', 'kept', 'quiet', 'dull']) delete tuned.song[k];
    mend(tuned.chart);
    assert.deepStrictEqual([tuned.chart.notes, { ...tuned.song, cifra: 0 }, tuned.prev, await record()], [was.chart.notes, { ...b.song, cifra: 0 }, undefined, marks], 'acertar os acordes mexeu em mais coisa');
    assert.match(await notas.textContent(), /Atualizar música/, 'as notas novas continuam à disposição');
    b = await bring(copy);
    assert.deepStrictEqual([b.chart, b.prev.chart, b.audio, b.song.gen, b.song.rev, b.song.back], [got.chart, was.chart, was.audio, GEN, 1, true]);
    // A cópia não leva a faixa separada: o botão a refaz, sem tocar em mais nada
    const plain = JSON.parse(await kept());
    await fixer(p); assert.match(await notas.textContent(), /Atualizar traz o seu instrumento mais alto/);
    await shot(p, 'mais-alto-pergunta');
    await press('Atualizar música: Coco'); await told('os recordes são os mesmos');
    const high = JSON.parse(await kept());
    assert(high.song.lifts.includes('guitarra')); for (const k of ['lifts', 'kept', 'quiet', 'dull']) delete high.song[k];
    assert.deepStrictEqual(high, plain, 'separar mexeu em mais coisa');
    assert.strictEqual(await notas.getByRole('button', { name: /Atualizar/ }).count(), 0);
    await ask('Voltar às notas de antes'); await told('notas de antes voltaram');
    assert.deepStrictEqual(JSON.parse(await kept()).chart, was.chart);
    const bad = path.join(OUT, 'copia-ruim.zip');
    fs.writeFileSync(bad, Buffer.from(await p.evaluate(async b64 => {
      const { zip, unzip } = await import('/js/disc.js'), z = await unzip(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))])), n = Object.keys(z);
      const out = new Uint8Array(await (await zip(n.map(k => ({ name: k, blob: /^meu-\w+\.json$/.test(k) ? new Blob(['{"v":1,"bea']) : z[k] })))).arrayBuffer());
      let s = ''; for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.subarray(i, i + 4096));
      return btoa(s);
    }, fs.readFileSync(oldCopy).toString('base64')), 'base64'));
    b = await bring(bad);
    assert.deepStrictEqual([b.song.notes, b.audio], [[0, 0, 0, 0], was.audio]);
    // Sem notas: aparece só no estúdio, fora da partida e do disco, e dá para criar
    const out = async () => { await more(p, '#abrir-disco'); const n = await p.locator('#disco-lista input').count(); await p.click('#fechar-disco'); return [n, await p.locator('#lista button:not(#convite)').count()]; };
    await fixer(p); assert.match(await row.textContent(), /sem notas/);
    assert(await row.getByRole('button', { name: 'Tocar Coco' }).isDisabled());
    assert.deepStrictEqual(await out(), [5, 5]);
    await press('Criar as notas: Coco'); await told('Notas prontas');
    b = JSON.parse(await kept());
    assert.deepStrictEqual([b.chart.notes, b.chart.chords, b.song.back], [fresh.chart.notes, fresh.chart.chords, false]);
    assert.deepStrictEqual(await out(), [6, 6]);
    // Em branco: batidas e acordes, sem notas; com as da pessoa, entra na partida, e refazer guarda as dela
    const blank = await p.evaluate(async ([id, n]) => {
      const s = await import('/js/studio.js'), E = await import('/js/edit.js'), f = await s.open(id), file = new File([f.audio], 'Rascunho.mp3'), x = await s.convert(file, { title: 'Rascunho', artist: '', tab: 'Só dela', order: 9 }, 2000, () => {}, true);
      const { harmony, changes } = await import('/js/harmony.js'), full = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await f.audio.arrayBuffer()), ctx = new OfflineAudioContext(1, Math.ceil(full.duration * 22050), 22050), src = ctx.createBufferSource();
      src.buffer = full; src.connect(ctx.destination); src.start();
      const pcm = (await ctx.startRendering()).getChannelData(0);
      const { chart } = await s.open(x.id), hers = E.close(E.put(E.open(chart), 3, 768, 5), chart), a = await s.saveNotes(x.id, hers), r = await s.update(x.id, 2000, () => {}, undefined, true), two = await s.open(x.id);
      await s.undo(x.id); await s.saveNotes(x.id, E.close(E.put(E.open(hers), 3, 1152, 1), hers));
      const last = await s.open(x.id);
      return { x, chart, own: changes(harmony(pcm, chart.beats.map(b => b - 2000)), chart.beats), a, r, same: JSON.stringify(two.prev.chart) === JSON.stringify(hers), hand: two.prev.hand, made: last.prev.gen === n && !last.prev.hand && last.prev.chart.notes[3].length > 50 && last.chart.notes[3].length };
    }, [was.song.id, GEN]);
    const both = Math.min(blank.chart.beats.length, fresh.chart.beats.length);        // quem não tem notas conta as batidas até o fim do som, e não até a última nota da guitarra
    assert(Math.abs(blank.chart.beats.length - fresh.chart.beats.length) <= 8);
    // Em branco não separa a banda, e as batidas vêm só da gravação inteira; as das notas seguem também a bateria separada (#171). São as mesmas, com alguns milésimos de diferença, e até 46 ms nas pontas, onde a música some
    // Os acordes são os do som inteiro, batida a batida, nas batidas dela
    const far = (x, y) => Math.max(...x.map((t, i) => Math.abs(t - y[i])));
    assert.deepStrictEqual([blank.x.notes, blank.chart.chords], [[0, 0, 0, 0], blank.own]);
    assert(far(blank.chart.beats.slice(0, both), fresh.chart.beats) < 60 && far(blank.chart.beats.slice(8, both - 24), fresh.chart.beats.slice(8)) < 12, `batidas longe: ${far(blank.chart.beats.slice(0, both), fresh.chart.beats)} e ${far(blank.chart.beats.slice(8, both - 24), fresh.chart.beats.slice(8))} ms`);
    assert.deepStrictEqual([blank.a.notes, blank.a.hand, blank.a.back, blank.r.back, blank.r.hand, blank.same, blank.hand, blank.made], [[0, 0, 0, 1], true, false, true, false, true, true, 2]);
    await p.reload(); await studio();
    assert.deepStrictEqual(await out(), [6, 7], 'só com o Expert, entra na partida e não no disco');
    await p.setViewportSize({ width: 640, height: 360 });
    await (await fixer(p, 'Rascunho')).getByRole('button', { name: 'Voltar às notas de antes: Rascunho' }).focus();
    await shot(p, 'atualizar-640');
    assert(await p.evaluate(() => { const d = document.querySelector('#arrumar'); return d.scrollWidth <= d.clientWidth; }), 'a janela passa da largura');
    return [p, 'igual a importar de novo; volta inteira; parar, fechar e faltar espaço não mudam nada; cópias antiga e nova abrem'];
  },
  async 'notas trocadas no meio da partida'() {             // o recorde é do mapa que foi tocado, e não do que entrou no lugar dele
    const p = await open(''), row = p.locator('#arrumar');
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }]);
    await p.click('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 60000 });
    const id = await p.evaluate(async () => { const s = await import('/js/studio.js'), [x] = await s.list(), { chart } = await s.open(x.id); await s.saveNotes(x.id, { ...chart, notes: chart.notes.map(d => d.slice(0, 30)) }); return x.id; });
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.getByRole('button', { name: 'Minhas Músicas' }).click();
    await fixer(p); await row.getByRole('button', { name: 'Tocar Coco' }).click();
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    await p.evaluate(() => { guitarrero.play.auto = true; });       // mãos de robô, com o recorde valendo
    await p.keyboard.press('Escape');
    await fixer(p); await row.getByRole('button', { name: 'Voltar às notas de antes: Coco' }).click();
    await p.waitForFunction(() => /antes voltaram/.test(document.querySelector('#arrumar .notas').textContent));
    await p.click('#fechar-arrumar'); await p.click('#voltar');
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 90000 });
    const { hits, score } = await stat(p), best = await p.evaluate(() => JSON.parse(localStorage.guitarrero).best);
    assert.strictEqual(hits, 30, 'a partida seguiu com outras notas');
    assert.deepStrictEqual(Object.keys(best), [`${id}~1/1/5/2`]);
    assert.strictEqual(best[`${id}~1/1/5/2`].score, score);
    await p.locator('[data-in=fim] .sair').click();
    assert.doesNotMatch(await p.textContent('#resumo'), /Recorde/, 'o recorde do mapa velho apareceu no novo');
    return [p, 'o recorde fica com o mapa tocado; o novo começa sem recorde'];
  },
  async rom() {                                             // central de download, com e sem a API do GitHub
    const api = '**/repos/L1NDS0N/guitarrero/releases/latest', url = 'https://github.com/L1NDS0N/guitarrero/releases/download/v9/';
    const p = await open('', { before: q => q.route(api, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { tag_name: 'v9.9.9', assets: [
      { name: 'guitarrero-v9-bin-cue.zip', size: 28e6, browser_download_url: `${url}a.zip` }, { name: 'guitarrero-v9.chd', size: 21e6, browser_download_url: `${url}a.chd` }, { name: 'guitarrero-v9.apk', size: 19e5, browser_download_url: `${url}a.apk` }, { name: 'SHA256SUMS.txt', size: 99, browser_download_url: `${url}s` }] } })) });
    await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho'); await p.click('#abrir-rom');
    await p.getByRole('link', { name: 'Baixar .chd' }).waitFor();
    assert.deepStrictEqual(await p.locator('#rom-lista a').evaluateAll(a => a.map(e => e.href)), [`${url}a.chd`, `${url}a.zip`, `${url}a.apk`]);
    await shot(p, 'rom');
    const q = await open('', { before: r => r.route(api, x => x.abort()) });
    await q.click('#itens .abrir-opcoes'); await subject(q, 'aparelho'); await q.click('#abrir-rom');
    await q.getByRole('link', { name: 'Abrir a página de downloads' }).waitFor();
    return [p, '.chd primeiro, .zip depois, e página do GitHub quando a API falha'];
  },
  async gestos() {                                          // sensor de mentira: inclinar ondula, sacudir quebra a garrafa; e o iPhone, que pede licença
    (await import('./tilt_test.mjs')).check();
    const hand = q => q.addInitScript(() => {               // o celular na mão: roll em graus, jolt em m/s²
      window.hand = { roll: 0, jolt: 0, on: true };
      let last = performance.now();                        // uma leitura a cada 16 ms, com a hora dela, como no aparelho: com a página engasgada elas chegam juntas, mas nenhuma se perde
      setInterval(() => {
        const now = performance.now();
        if (now - last > 1000) last = now - 16;
        while (last + 16 <= now) {
          last += 16;
          if (!hand.on) continue;
          const r = hand.roll * Math.PI / 180, x = -9.81 * Math.sin(r) + hand.jolt * Math.sin(last / 35), y = 9.81 * Math.cos(r) * 0.77, z = 9.81 * Math.cos(r) * 0.64, a = screen.orientation.angle;
          const [dx, dy] = a === 90 ? [y, -x] : a === 180 ? [-x, -y] : a === 270 ? [-y, x] : [x, y], e = new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: dx, y: dy, z }, interval: 16 });
          Object.defineProperty(e, 'timeStamp', { value: last }); dispatchEvent(e);
        }
      }, 16);
    }), phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
    const p = await open('?auto', { ...phone, before: hand }), full = () => p.evaluate(() => { const g = guitarrero.play; g.auto = false; g.spOn = false; g.rock = 1000; g.sp = 2048;      /* cheia: máquina lenta não acaba a partida antes da hora */ });
    const row = q => q.locator('#op-sacudir b');
    await p.click('#itens .abrir-opcoes'); await subject(p, 'controle'); assert.strictEqual(await row(p).textContent(), 'Normal');
    for (const [v, k] of [['Firme', 0], ['Média', 1], ['Solta', 2]]) { await p.click('#op-inclinar'); assert.deepStrictEqual([await p.textContent('#op-inclinar b'), await p.evaluate(() => JSON.parse(localStorage.guitarrero).lean)], [v, k]); }
    for (const v of ['Com força', 'Desligado', 'De leve', 'Normal']) { await p.click('#op-sacudir'); assert.strictEqual(await row(p).textContent(), v); }
    await shot(p, 'gestos-opcoes'); await p.click('#fechar-opcoes');
    await begin(p, 'Coco do Lobisomem', 'Médio', 5);
    await p.evaluate(() => { window.lean = setInterval(() => { const g = guitarrero.play; g.sp = Math.min(g.sp, 1000); hand.roll = g.hold.some(Boolean) ? 30 : 0; }, 16); });      // a cada nota longa, inclina de novo
    await p.waitForFunction(() => guitarrero.play.bend > 0.5, null, { polling: 30, timeout: 60000 }); await shot(p, 'gestos-ondula');
    // A garrafa numa partida nova: em máquina lenta a ondulação pode vir numa nota do fim, e a música acabava no meio do que falta
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await begin(p, 'Coco do Lobisomem', 'Médio', 5); await p.waitForFunction(() => guitarrero.play.now > 500);
    await full(); await p.waitForTimeout(600);
    assert.deepStrictEqual(await p.evaluate(() => [guitarrero.motion.by, guitarrero.play.spOn]), ['sacode', false]); await shot(p, 'gestos-sacode');
    await p.evaluate(() => { hand.roll = -20; }); await p.waitForTimeout(500); assert(!await p.evaluate(() => guitarrero.play.spOn), 'inclinar quebrou a garrafa');
    await p.evaluate(() => { hand.jolt = 20; }); await p.waitForFunction(() => guitarrero.play.spOn, null, { timeout: 3000 }); await p.evaluate(() => { hand.jolt = 0; });
    // Tocar na garrafa; e, sem sensor, o aviso pede o toque
    await full(); await p.evaluate(() => { hand.on = false; }); const box = await p.locator('#jogo').boundingBox(), k = Math.min(box.width / 640, box.height / 360);
    await p.touchscreen.tap(box.x + box.width - 80 * k, box.y + 110 * k); await p.waitForFunction(() => guitarrero.play.spOn, null, { timeout: 3000 });
    // Teclado: as setas ondulam, e o aviso é ESPAÇO
    const q = await open('?auto'); await begin(q, 'Coco do Lobisomem', 'Médio', 5);
    assert(await q.locator('#op-sacudir').evaluate(e => e.parentNode.hidden), 'computador não tem o que sacudir');
    await q.keyboard.down('ArrowLeft'); await q.waitForFunction(() => guitarrero.play.bend < -0.5, null, { polling: 30, timeout: 60000 }); await q.keyboard.up('ArrowLeft');
    await q.evaluate(() => { const g = guitarrero.play; g.auto = false; g.spOn = false; g.rock = 1000; g.sp = 2048;      /* cheia: máquina lenta não acaba a partida antes da hora */ }); await q.waitForTimeout(100); assert.strictEqual(await q.evaluate(() => guitarrero.motion.by), 'tecla'); await shot(q, 'gestos-teclado');
    // iPhone: nasce desligado; o toque em Opções pergunta; com não, segue desligado e diz o que fazer; com sim, a visita seguinte pede no primeiro toque
    const ask = yes => async x => { await hand(x); await x.addInitScript(yes => { window.asked = 0; window.GestureEvent ??= class {}; DeviceMotionEvent.requestPermission = async () => { asked++; return yes ? 'granted' : 'denied'; }; }, yes); };
    const no = await open('', { ...phone, before: ask(false) }); await no.click('#itens .abrir-opcoes'); await subject(no, 'controle'); assert.strictEqual(await row(no).textContent(), 'Desligado'); assert.strictEqual(await no.evaluate(() => asked), 0, 'perguntou sem ninguém pedir');
    await no.click('#op-sacudir'); await no.waitForFunction(() => /não deixou/.test(document.querySelector('#opcoes-texto').textContent)); assert.strictEqual(await row(no).textContent(), 'Desligado');
    const yes = await open('', { ...phone, before: ask(true) }); await yes.click('#itens .abrir-opcoes'); await subject(yes, 'controle'); await yes.click('#op-sacudir'); await yes.waitForFunction(() => document.querySelector('#op-sacudir b').textContent === 'Normal');
    await yes.reload(); await yes.waitForFunction(() => window.guitarrero?.screen === 'menu'); await yes.click('#abrir-musicas'); await yes.waitForFunction(() => asked === 1 && guitarrero.motion.tilt.sense === 2);
    p.errors.push(...q.errors, ...no.errors, ...yes.errors);
    return [p, 'inclinar e setas ondulam, sacudir e tocar quebram a garrafa, e o iPhone pergunta num toque'];
  },
  async encruzilhada() {                                    // o terceiro cenário (#31): da Feira para ele e dele para o quintal, cada um com a sua folha
    const p = await open('?nitido&auto', { viewport: { width: 800, height: 360 } }), says = () => p.locator('#op-cenario b').textContent();
    const came = n => p.waitForFunction(n => performance.getEntriesByType('resource').some(r => r.name.includes(n) && r.responseEnd), n);
    await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho');
    await p.click('#op-cenario'); await came('feira.webp'); await p.click('#op-cenario'); assert.strictEqual(await says(), 'Encruzilhada'); await came('encruzilhada.webp');
    await p.waitForTimeout(1500); await p.click('#fechar-opcoes'); await shot(p, 'encruzilhada-menu');
    await begin(p, 'Coco do Lobisomem', 'Médio', 4); await p.waitForFunction(() => guitarrero.play.now > 9000, null, { timeout: 60000 }); await shot(p, 'encruzilhada-partida');
    await p.waitForFunction(() => guitarrero.play.now > 22000, null, { timeout: 60000 }); await shot(p, 'encruzilhada-almas');
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); assert.strictEqual(await says(), 'Encruzilhada', 'a escolha não ficou');
    await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho'); await p.click('#op-cenario'); assert.strictEqual(await says(), 'Quintal');
    return [p, 'cada lugar com a sua folha, a escolha fica, e volta ao quintal'];
  },
  async feira() {                                           // o segundo cenário (#31): a folha dele só vem quando a pessoa escolhe, e a escolha fica
    const p = await open('?nitido&auto', { viewport: { width: 800, height: 360 } }), came = q => q.evaluate(() => performance.getEntriesByType('resource').filter(r => /feira\.webp/.test(r.name)).length), says = () => p.locator('#op-cenario b').textContent();
    assert.strictEqual(await came(p), 0, 'a folha da Feira veio sem ninguém pedir');
    await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho'); assert.strictEqual(await says(), 'Quintal');
    await p.click('#op-cenario'); assert.strictEqual(await says(), 'Feira'); await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => /feira\.webp/.test(r.name) && r.responseEnd)); await p.waitForTimeout(1500);
    assert.strictEqual(await p.locator('#abrir-quintal b').textContent(), 'Feira'); await shot(p, 'feira-opcoes'); await p.click('#fechar-opcoes'); await shot(p, 'feira-menu');
    await begin(p, 'Coco do Lobisomem', 'Médio', 4); await p.waitForFunction(() => guitarrero.play.now > 9000, null, { timeout: 60000 }); await shot(p, 'feira-partida');
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu'); await p.waitForTimeout(1000); assert.strictEqual(await came(p), 1, 'a escolha não ficou'); assert.strictEqual(await says(), 'Feira');
    // Sem placa de vídeo, a escolha nem aparece: quem pinta é a cena do console
    const q = await open(''); assert(await q.locator('#op-cenario').evaluate(e => e.parentNode.hidden)); p.errors.push(...q.errors);
    return [p, 'a folha só vem quando escolhida, a escolha fica, e sem placa de vídeo vale o quintal'];
  },
  async 'afinar a voz'() {                                  // a sala de mentira: o que o jogo toca volta pelo microfone 200 ms depois, com uma voz de 220 Hz por cima quando se pede
    const nums = (await import('./pitch_test.mjs')).check();
    const p = await open('', { before: q => q.addInitScript(echoed) });
    const text = id => p.textContent(`#afinar-${id}`), live = () => p.evaluate(() => live()), ms = () => p.evaluate(() => Object.values(JSON.parse(localStorage.guitarrero).sing ?? {})[0]);
    const gauge = async () => {                             // máquina ocupada engole estalos, e o jogo pede para tentar de novo: uma vez, como a pessoa faria
      const said = () => p.waitForFunction(() => /^(Medido|Não ouvi)/.exec(document.querySelector('#afinar-aviso').textContent)?.[1], null, { timeout: 30000 }).then(h => h.jsonValue());
      await p.click('#afinar-medir'); if (await said() === 'Não ouvi') { await p.click('#afinar-medir'); await p.waitForFunction(() => /^Medido/.test(document.querySelector('#afinar-aviso').textContent), null, { timeout: 30000 }); }
    };
    await p.click('#itens .abrir-opcoes'); await subject(p, 'salas'); await p.click('#abrir-afinar'); assert.strictEqual(await p.evaluate(() => asked), 0, 'abrir a tela não abre o microfone');
    await p.click('#afinar-ligar'); await p.waitForFunction(() => window.voice); await p.evaluate(() => { voice.gain.value = 0.3; });
    await p.waitForFunction(() => document.querySelector('#afinar-recado').textContent === 'Na nota!', null, { timeout: 8000 }); assert.strictEqual(await text('nota'), 'Lá');
    await p.click('#afinar-depois'); await p.waitForFunction(() => document.querySelector('#afinar-recado').textContent === 'Suba um pouco'); await p.waitForTimeout(1500); await shot(p, 'afinar');
    await p.evaluate(() => { voice.gain.value = 0; });
    await gauge();
    const one = await ms(); assert(one >= 200 && one < 330, `atraso medido: ${one}`); assert.strictEqual(await live(), 1, 'medir desligou o microfone'); await shot(p, 'afinar-medido');
    await p.click('#afinar-fechar'); assert.strictEqual(await live(), 0, 'sair não fechou o microfone');
    // Medir com o microfone desligado abre e fecha; sem ouvir, não muda
    await p.click('#abrir-afinar'); await gauge();            // fechar volta para Opções, no mesmo assunto
    assert.strictEqual(await live(), 0); assert(Math.abs(await ms() - one) < 25, `duas medidas: ${one} e ${await ms()}`);
    await p.click('#afinar-ligar'); await p.waitForFunction(() => live() === 1);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); assert.strictEqual(await live(), 0, 'em segundo plano');
    await p.click('#afinar-fechar'); await p.click('#fechar-opcoes');
    // Na partida, a tela não abre
    await begin(p, 'Coco do Lobisomem', 'Médio', 5); await p.click('#botao-pausa'); await p.click('[data-in=pausa] .abrir-opcoes'); await p.click('#assunto-salas'); await p.click('#abrir-afinar', { force: true }); assert(!await p.locator('#afinar').evaluate(e => e.open), 'o microfone é só fora da música');
    return [p, nums];
  },
  async 'cantar'() {                                        // a música da casa, com alguém cantando a melodia uma oitava abaixo, 200 ms atrasado; o microfone só fica aberto durante a música
    const nums = (await import('./sing_test.mjs')).check(), id = 'na-gruta-do-rei-da-montanha', phone = { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true };
    const p = await open('?site', { ...phone, kept: { ...SEEN, name: 'Zeca', sing: { '': 200 } }, before: async q => { await q.addInitScript(echoed); await q.addInitScript(() => { navigator.mediaDevices.enumerateDevices = async () => []; }); } });
    const live = () => p.evaluate(() => live()), both = async n => { for (const width of [640, 800]) { await p.setViewportSize({ width, height: 360 }); await p.waitForTimeout(200); await shot(p, `cantar-${n}-${width}`); } }, start = async () => { await p.tap('#com-voz'); await p.tap('#cantar-comecar'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); };
    // A pessoa: a melodia inteira marcada no relógio de áudio; wrong(i) diz quantos semitons ela erra
    const chant = miss => p.evaluate(async miss => {
      const snd = await import('/js/sound.js'), c = snd.context(), base = c.currentTime - snd.at(c.currentTime) / 1000 + 0.2;
      try { back.disconnect(); } catch { /* já estava */ }      // de fone: a música não volta
      voice.gain.cancelScheduledValues(0); tone.frequency.cancelScheduledValues(0); voice.gain.value = 0;
      guitarrero.chart.melody.forEach(([ms, sus, tall], i) => { const t = base + ms / 1000; if (t < c.currentTime + 0.05) return; tone.frequency.setValueAtTime(440 * 2 ** ((tall - 12 + (miss && i % 9 === 5 ? 4 : 0) - 69) / 12), t); voice.gain.setValueAtTime(0.3, t); voice.gain.setValueAtTime(0, t + sus / 1000 * 0.95); });
    }, miss);
    await step(p, 'instrumento'); await p.waitForSelector('#com-voz:visible'); await both('lista');
    await p.tap('#com-voz'); assert(/Bluetooth/.test(await p.textContent('#cantar')) && /200 ms/.test(await p.textContent('#cantar'))); assert.strictEqual(await p.evaluate(() => asked), 0, 'a ficha abriu o microfone');
    assert.deepStrictEqual(await tidy(p, '#cantar'), []); await both('ficha');
    // Medir leva à tela do atraso, e fechar volta à ficha
    await p.tap('#cantar-medir'); await p.waitForSelector('#afinar[open]'); await p.tap('#afinar-fechar'); await p.waitForSelector('#cantar[open]'); await p.tap('#cantar-fechar');
    await start(); assert.strictEqual(await live(), 1); await chant(true);
    await at(p, 9000); await both('partida');
    const mid = await p.evaluate(() => ({ hits: guitarrero.play.hits, misses: guitarrero.play.misses, lanes: guitarrero.play.lanes, lyric: guitarrero.lyric }));
    assert(mid.hits > 12 && mid.misses >= 1 && mid.misses < 9 && mid.lanes === 2 && mid.lyric, JSON.stringify(mid));
    // Pausa fecha o microfone; voltar abre outra vez, e a conta segue
    await p.tap('#botao-pausa'); assert.strictEqual(await live(), 0, 'a pausa não fechou o microfone'); assert.match(await p.textContent('#pausa-parte'), /cantando/);
    await p.tap('#voltar'); await p.waitForFunction(() => guitarrero.screen === 'jogo'); assert.strictEqual(await live(), 1); await chant(false);
    await at(p, 24000); assert(await p.evaluate(() => guitarrero.play.sp > 0 || guitarrero.play.spOn), 'a garrafa não encheu');
    await p.evaluate(() => { guitarrero.play.sp = Math.max(guitarrero.play.sp, 2100); }); await p.touchscreen.tap(720, 150); await p.waitForFunction(() => guitarrero.play.spOn); await both('fogo');
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 90000 }); assert.strictEqual(await live(), 0, 'o fim não fechou o microfone'); await p.waitForTimeout(900); await both('fim');
    const end = await p.evaluate(() => ({ hits: guitarrero.play.hits, all: guitarrero.play.notes.length, best: JSON.parse(localStorage.guitarrero).best }));
    assert(end.hits > end.all * 0.8, `${end.hits} de ${end.all}`); assert.deepStrictEqual(Object.keys(end.best), [`${id}/1/voz`], 'recorde à parte');
    assert.strictEqual(await p.textContent('#fim-ranking'), '', 'cantar foi para o ranking');
    // Sair no meio fecha; negado, diz o que fazer e volta para a lista
    await p.tap('#fim .sair'); await p.waitForFunction(() => guitarrero.screen === 'musicas'); assert(!await p.evaluate(() => guitarrero.singing));
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('não', 'NotAllowedError'); }; });
    await step(p, 'instrumento'); await p.tap('#com-voz'); assert.match(await p.textContent('#cantar'), /recorde cantando/); await p.tap('#cantar-comecar'); await p.waitForSelector('#carga-erro:visible'); assert.match(await p.textContent('#carga-erro'), /negado/); await both('negado');
    await p.tap('#cancelar'); await p.waitForFunction(() => guitarrero.screen === 'musicas');
    // Cantoria: com o microfone negado e a letra desligada, a letra e as faixas passam, sem placar nem recorde
    const kept = await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.guitarrero).best));
    await step(p, 'instrumento'); await p.tap('#com-voz'); await p.tap('#cantar-livre'); await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 }); await at(p, 9000); await both('livre');
    // A sílaba de agora em brasa (#10), e as já cantadas, douradas: ela anda para a direita dentro do verso
    const glow = () => p.evaluate(() => { const c = document.querySelector('#jogo'), y = Math.round(c.height * 0.46), w = c.width, d = c.getContext('2d').getImageData(0, y, w, Math.round(c.height * 0.09)).data, xs = []; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 122 && d[i + 2] === 26) xs.push(i / 4 % w); return { n: xs.length, x: xs.reduce((a, b) => a + b, 0) / xs.length / w, line: guitarrero.lyric }; });
    await at(p, 10300); const early = await glow(); await at(p, 12800); const late = await glow(); assert(early.n > 20 && late.n > 20 && early.line === late.line && late.x > early.x + 0.05, `sílaba acesa: ${JSON.stringify([early, late])}`);
    const free = await p.evaluate(() => [guitarrero.play.hits, guitarrero.play.misses, guitarrero.play.score, guitarrero.play.free]); assert.deepStrictEqual(free, [0, 0, 0, true]); assert.strictEqual(await live(), 0);
    await p.tap('#botao-pausa'); assert.match(await p.textContent('#pausa-parte'), /Cantoria/); await p.tap('#voltar');
    await p.waitForFunction(() => guitarrero.screen === 'fim', null, { timeout: 90000 }); await p.waitForTimeout(900); await both('livre-fim');
    assert.strictEqual(await p.textContent('#fim-titulo'), 'Fim da cantoria'); assert.strictEqual(await p.textContent('#fim-dados'), ''); assert(!await p.isVisible('#fim-recordes')); assert.strictEqual(await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.guitarrero).best)), kept, 'a Cantoria mexeu nos recordes');
    await p.tap('#fim .sair'); await p.waitForFunction(() => guitarrero.screen === 'musicas');
    // Tocar depois é tocar
    await p.tap('#tocar'); await p.waitForFunction(() => guitarrero.screen === 'jogo' && guitarrero.play.lanes === 5 && !guitarrero.singing); assert.strictEqual(await live(), 0);
    return [p, `${nums}; no navegador, ${end.hits} de ${end.all} sílabas`];
  },
  async 'editor: acordes, letra e batidas'() {              // tudo com o dedo a 640x360; o que se salva aparece na partida, sem zerar recorde, e a versão gerada volta
    const p = await open('?auto', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
    const hit = name => p.locator('#editor').getByRole('button', { name, exact: true }).tap(), box = name => p.locator('#editor-caixa').getByRole('button', { name }).tap(), says = () => p.textContent('#editor-diz');
    const kept = () => p.evaluate(async () => { const s = await import('/js/studio.js'), [song] = await s.list(), f = await s.open(song.id); return { song, chart: f.chart, prev: f.prev }; });
    const doc = () => p.evaluate(() => { const { doc, ms, item, mode } = guitarrero.editor.desk; return { chords: doc.chords, lyrics: doc.lyrics, beats: doc.beats, bars: doc.bars, ms, item, mode }; });
    const spot = (ms, by = 0) => p.evaluate(async ([ms, by]) => { const e = guitarrero.editor, { tickAt } = await import('/js/transcribe.js'), r = document.querySelector('#editor canvas').getBoundingClientRect(); return [r.left + e.x(tickAt(e.desk.doc.beats, ms)) + by, r.top + 60]; }, [ms, by]);
    const turn = async t => { await hit('Assunto: notas, acordes, letra ou batidas (A)'); await box(t); await p.waitForTimeout(60); }, close = () => p.waitForFunction(() => !document.querySelector('dialog[open]'));
    const fits = async what => assert.deepStrictEqual(await p.evaluate(() => [[...document.querySelectorAll('#editor .fila:not([hidden]) button')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 38 || r.width < 60 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent), document.querySelector('#editor').scrollHeight <= 360]), [[], true], `${what}: botão pequeno, cortado ou fora da tela`);
    await p.getByRole('button', { name: 'Minhas Músicas' }).tap();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }]);
    await p.tap('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 90000 });
    const first = await kept(), best = `${first.song.id}${first.song.rev ? `~${first.song.rev}` : ''}/1/4/2`;
    await p.evaluate(k => { const o = JSON.parse(localStorage.guitarrero); o.best = { ...o.best, [k]: { score: 5000, stars: 4, pct: 90 } }; localStorage.guitarrero = JSON.stringify(o); }, best);
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.getByRole('button', { name: 'Minhas Músicas' }).tap();
    await (await fixer(p)).getByRole('button', { name: 'Editar as notas de Coco' }).tap(); await p.waitForFunction(() => guitarrero.editor.desk);
    // Acordes: escolher pelo começo, trocar, arrastar, voltar atrás
    await turn('Acordes'); await fits('acordes'); await shot(p, 'editor-acordes-640');
    const one = (await doc()).chords[1];
    await p.evaluate(async ms => { const e = guitarrero.editor; e.at = (await import('/js/transcribe.js')).tickAt(e.desk.doc.beats, ms); }, one[0]);
    await p.waitForTimeout(60); await p.touchscreen.tap(...await spot(one[0], 5));
    assert.deepStrictEqual([(await doc()).ms, (await doc()).item], [one[0], 1]);
    await hit('Trocar o acorde escolhido (Enter)'); await p.waitForTimeout(60); await shot(p, 'editor-trocar-acorde-640');
    await p.selectOption('#editor-caixa select', 'C#dim'); await close();
    assert.deepStrictEqual((await doc()).chords[1], [one[0], 'C#dim']);
    await hit('O acorde entra depois (Shift e seta)');
    const moved = (await doc()).chords[1]; assert(moved[0] > one[0] && moved[1] === 'C#dim', String(moved));
    // Letra: colar e marcar três versos com a música tocando
    await turn('Letra'); await fits('letra');
    await hit('Trazer a letra: colar, abrir um arquivo, procurar na internet (L)'); await p.waitForTimeout(60); await shot(p, 'editor-letra-de-onde-640'); await box('Colar o texto');
    await p.fill('#editor-caixa textarea', 'Quem vem lá\n[Refrão]\nÉ o coco do lobisomem\nÊ lua cheia'); await box('Pronto');
    assert.match(await says(), /3 versos/);
    await hit('Marcar os versos com a música tocando (M)');
    for (let i = 0; i < 3; i++) { await p.waitForTimeout(700); if (i === 1) await shot(p, 'editor-marcando-640'); await p.touchscreen.tap(300, 170); }
    await p.waitForFunction(() => /marcada até o fim/.test(document.querySelector('#editor-diz').textContent));
    const sung = (await doc()).lyrics;
    assert.deepStrictEqual(sung.map(v => v[2]), ['Quem vem lá', 'É o coco do lobisomem', 'Ê lua cheia']);
    assert(sung.every((v, i) => !i || v[0] - sung[i - 1][0] > 500 && v[0] - sung[i - 1][0] < 2500), `na hora dos toques: ${sung.map(v => v[0])}`);
    await shot(p, 'editor-letra-640');
    // Procurar na internet: a lista, a escolhida tocando do primeiro verso, e Desfazer
    await p.route('https://lrclib.net/api/search**', r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [{ trackName: 'Coco', artistName: 'Zé', duration: 40, syncedLyrics: null, plainLyrics: 'Quem vem lá' }, { trackName: 'Coco', artistName: 'Zé', duration: 75, syncedLyrics: '[00:09.00]Quem vem lá na beira do rio\n[00:12.00]É o coco', plainLyrics: '' }] }));
    await p.evaluate(() => { guitarrero.editor.song.artist = 'Zé'; });
    await hit('Trazer a letra: colar, abrir um arquivo, procurar na internet (L)'); await box('Procurar na internet');
    await p.locator('#editor-caixa').getByRole('button', { name: 'Só o texto' }).waitFor(); await shot(p, 'editor-letras-achadas-640'); await box('Com os tempos');
    await p.waitForFunction(() => guitarrero.editor.now() > 10000);
    assert.deepStrictEqual((await doc()).lyrics.map(v => v[0]), [11000, 14000]); assert.match(await says(), /Está no lugar/);
    await hit('Desfazer (Ctrl+Z)'); assert.deepStrictEqual((await doc()).lyrics, sung);
    // Batidas: o compasso começa na seguinte
    await turn('Batidas'); await fits('batidas'); await shot(p, 'editor-batidas-640');
    await p.evaluate(() => { const e = guitarrero.editor; e.at = 0; [, , e.desk.ms] = e.desk.doc.beats; });
    await hit('O compasso começa na batida escolhida (Enter)');
    assert.deepStrictEqual((await doc()).bars.slice(0, 3), [0, 2, 6]);
    // Salvar não pergunta de recorde: as notas são as mesmas
    await hit('Salvar (Ctrl+S)'); await p.waitForFunction(() => /^Salvo/.test(document.querySelector('#editor-diz').textContent));
    const now = await kept();
    assert.deepStrictEqual([now.chart.lyrics, now.chart.chords.find(c => c[1] === 'C#dim'), now.chart.bars.slice(0, 3)], [sung, moved, [0, 2, 6]]);
    assert.deepStrictEqual([now.chart.notes, now.song.rev ?? 0, now.song.back, now.prev.chart], [first.chart.notes, first.song.rev ?? 0, true, first.chart], 'a versão gerada fica guardada');
    assert(await p.evaluate(k => k in JSON.parse(localStorage.guitarrero).best, best), 'o recorde continua');
    // Na partida, a letra e os acordes da pessoa
    await hit('Voltar às Minhas Músicas (Esc)'); await p.waitForFunction(() => guitarrero.screen === 'menu');
    await p.getByRole('button', { name: 'Tocar Coco' }).click();
    await p.waitForFunction(() => guitarrero.screen === 'jogo');
    assert.deepStrictEqual(await p.evaluate(() => [guitarrero.chart.lyrics.length, guitarrero.chart.chords.some(c => c[1] === 'C#dim')]), [3, true]);
    await p.waitForFunction(() => guitarrero.lyric === 'Quem vem lá', null, { timeout: 20000 });
    await shot(p, 'editor-letra-na-partida');
    const back = await p.evaluate(async id => { const s = await import('/js/studio.js'); await s.undo(id); return (await s.open(id)).chart; }, first.song.id);
    assert.deepStrictEqual(back, first.chart, 'voltar traz tudo como era');
    return [p, `${sung.length} versos marcados no toque, acorde trocado e movido, compasso acertado; recorde e versão gerada guardados`];
  },
  async 'editor: gravar tocando'() {                         // com o dedo a 640x360 e a 800x360, com o teclado e com o atraso do som; um Desfazer tira tudo
    const p = await open('?auto', { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
    const hit = name => p.locator('#editor').getByRole('button', { name, exact: true }).tap(), says = t => p.waitForFunction(t => document.querySelector('#editor-diz').textContent.startsWith(t), t);
    const look = () => p.evaluate(() => { const { desk, at, rec } = guitarrero.editor; return { on: rec.on, at, past: desk.past.length, dirty: desk.dirty, notes: desk.doc.notes[desk.d], shown: desk.shown.doc.notes[desk.d] }; });
    const pad = l => p.evaluate(l => { const r = document.querySelector('#editor .bater').getBoundingClientRect(); return [r.left + r.width * (l + 0.5) / 4, r.top + r.height / 2]; }, l);
    const heard = ms => p.waitForFunction(ms => guitarrero.editor.now() >= ms, ms, { polling: 5 }), beat = i => p.evaluate(i => guitarrero.editor.desk.doc.beats[i], i);
    await p.evaluate(() => { const o = JSON.parse(localStorage.guitarrero ?? '{}'); localStorage.guitarrero = JSON.stringify({ ...o, offset: 80, lanes: 4 }); });
    await p.reload(); await p.waitForFunction(() => window.guitarrero?.screen === 'menu');
    await p.getByRole('button', { name: 'Minhas Músicas' }).tap();
    await p.setInputFiles('#estudio-arquivos', [{ name: 'Coco.mp3', mimeType: 'audio/mpeg', buffer: fs.readFileSync(path.join(SONGS, 'songs/coco-do-lobisomem.mp3')) }]);
    await p.tap('#estudio-instrumentos [type=submit]');
    await p.waitForFunction(() => /1 música pronta/.test(document.querySelector('#estudio-aviso').textContent), null, { timeout: 90000 });
    await (await fixer(p)).getByRole('button', { name: 'Editar as notas de Coco' }).tap(); await p.waitForFunction(() => guitarrero.editor.desk);
    for (const width of [640, 800]) {
      await p.setViewportSize({ width, height: 360 });
      await p.evaluate(() => { const e = guitarrero.editor; e.pick(2); e.at = 8 * 192; });
      await p.waitForTimeout(100); await shot(p, `editor-gravar-botao-${width}`);
      const was = await look(), b = await Promise.all([8, 9, 10, 12, 13].map(beat));
      await hit('Gravar tocando (R)');
      assert((await look()).on, 'gravando');
      await p.waitForTimeout(250); await shot(p, `editor-gravar-contagem-${width}`);
      assert(await p.evaluate(w => { const r = document.querySelector('#editor .bater').getBoundingClientRect(), s = document.querySelector('#editor [data-ed=stop]').getBoundingClientRect(); return r.height >= 80 && r.bottom <= 360 && r.right <= w && s.height >= 38 && document.querySelectorAll('#editor .fila:not([hidden])').length === 1; }, width), 'os botões cabem na tela');
      const at = await Promise.all([0, 1, 2, 3].map(pad));
      await heard(b[0]); await p.touchscreen.tap(...at[0]);
      await heard(b[1]); await p.touchscreen.tap(...at[3]);
      await heard(b[2]); await p.mouse.move(...at[1]); await p.mouse.down(); await heard(b[3] - 60); await shot(p, `editor-gravar-segurando-${width}`); await p.mouse.up();
      await heard(b[4]); await p.keyboard.press('KeyJ');
      await hit('Parar de gravar (Espaço)');
      const now = await look(), fresh = now.notes.filter(n => n[0] >= 1500 && n[0] <= 13 * 192 + 20).map(n => [n[2], n[1] > 0]);
      assert.deepStrictEqual([now.on, now.at, now.past, fresh], [false, 8 * 192, was.past + 1, [[1, false], [16, false], [2, true], [4, false]]], JSON.stringify(now.notes.slice(0, 20)));
      assert(now.notes.every(n => n[0] < 1500 || n[0] > 13 * 192 + 20 || n[0] % 24 === 0), 'na grade');
      await p.locator('#editor-caixa').getByRole('button', { name: 'Somar às que já estavam' }).waitFor(); await shot(p, `editor-gravar-trocar-${width}`);
      await p.locator('#editor-caixa').getByRole('button', { name: 'Ficam só as que toquei' }).tap(); await says('Gravadas 4 notas');
      await shot(p, `editor-gravar-pronto-${width}`);
      await hit('Desfazer (Ctrl+Z)');
      assert.deepStrictEqual((await look()).notes, was.notes, 'um Desfazer tira tudo');
    }
    // Só pelo teclado, e nada tocado não muda nada
    await p.locator('#editor canvas').first().focus();
    await p.keyboard.press('r'); await p.waitForFunction(() => guitarrero.editor.rec.on); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await says('Nada foi gravado');
    assert.deepStrictEqual([(await look()).dirty, await p.evaluate(() => guitarrero.screen)], [false, 'editor']);
    return [p, 'com o dedo e o teclado, na grade, com o atraso descontado; trocar e desfazer num passo'];
  },
};

// O aplicativo roda na JVM, com a rede de verdade (Online.java)
const vault = async p => { await p.click('#itens .abrir-opcoes'); await subject(p, 'aparelho'); await p.click('#abrir-nuvem'); };
const told = (p, re) => p.waitForFunction(([s, f]) => new RegExp(s, f).test(document.querySelector('#nuvem-aviso').textContent), [re.source, re.flags], { timeout: 20000 });
const kept = p => p.evaluate(() => ({ opt: JSON.parse(localStorage.guitarrero), conta: JSON.parse(localStorage.guitarreroConta ?? 'null') }));
const reading = async p => { await p.waitForFunction(() => document.querySelector('#nuvem-valor').textContent.length === 9); return p.textContent('#nuvem-valor'); };
const quiet = p => p.waitForFunction(() => !JSON.parse(localStorage.guitarreroConta).dirty, null, { timeout: 25000 });
/** A página da voz do aplicativo, na origem e com os arquivos que o Android serve, falando com a sala em url. old: a da versão 0.20, em tests/antigo. */
async function talker(url, hello, lan = false, old = false, disk = {}) {
  const ctx = await browser.newContext(), p = await ctx.newPage(), said = [], heard = [], lost = [], ORIGIN = 'https://appassets.androidplatform.net';
  let quit = () => {};
  mine.getStore().push({ close: async () => { await quit(); await ctx.close(); } });       // primeiro a rede: recado atrasado não acha a página fechada
  p.on('console', m => m.type() === 'error' && lost.push(m.text())); p.on('pageerror', e => lost.push(e.message));
  await p.route('**/*', r => {
    const f = new URL(r.request().url()).pathname.slice(1);
    const own = /^voz\/arquivo\/(\w+)\/(\w+)$/.exec(f);
    if (own) { const b = disk[own[1]] ?? Buffer.alloc(0), i = own[2] === 'tudo' ? 0 : own[2] * 262144; return r.fulfill({ contentType: 'application/octet-stream', body: own[2] === 'tudo' ? b : b.subarray(i, i + 262144) }); }
    if (!/^voz\/[a-z]+\.(js|html)$/.test(f)) return r.fulfill({ status: 200, body: '' });
    r.fulfill({ contentType: f.endsWith('js') ? 'text/javascript' : 'text/html', body: fs.readFileSync(old ? path.join(__dirname, 'antigo', path.basename(f)) : /(rtc|filters|share)\.js$/.test(f) ? path.join(WEB, 'js', path.basename(f)) : path.join(ROOT, 'android', f)) });
  });
  const WebSocket = require(path.join(ROOT, 'server/node_modules/ws')), ws = new WebSocket(url), run = c => p.evaluate(c => { run(c); }, c);      // no lugar de Online.java
  await new Promise(ok => ws.once('open', ok));
  await p.exposeFunction('disse', s => { const m = JSON.parse(s); said.push(m); if (m.t === 'send') ws.send(JSON.stringify(m.m)); });
  const parts = {}, sum = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
  await p.exposeFunction('disco', (what, f, a, b) => ({
    size: () => disk[f]?.length ?? 0, write: () => { (parts[f] ??= [])[a] = Buffer.from(b, 'base64'); return true; },
    finish: () => { const all = Buffer.concat(parts[f]); if (sum(all) !== f.slice(1)) return false; disk[f] = all; return true; }, notes: () => { disk[f] = Buffer.from(a); return true; },
  })[what]());
  await p.addInitScript(() => { window.app = { say: s => window.disse(s) }; for (const k of ['size', 'write', 'finish', 'notes']) window.app[k] = (...a) => window.disco(k, ...a); });
  await p.goto(`${ORIGIN}/voz/voz.html`);
  const got = async (what, ok, from = 0) => { for (let i = 0; i < 400; i++) { const m = said.slice(from).find(ok); if (m) return m; await p.waitForTimeout(25); } throw new Error(`não veio ${what}: ${JSON.stringify(said.filter(m => m.t !== 'meter').slice(-8))}`); };
  assert((await got('pronto', m => m.t === 'pronto')).ok);
  const calls = [], take = d => {
    const m = JSON.parse(d); heard.push(m);
    if (m.t === 'ice' || m.t === 'rtc') calls.push(run({ k: 'signal', m: m.t === 'ice' && lan ? { ...m, lan } : m }));
    if (m.t === 'room') { const you = m.players.length > 1 ? m.you : null; calls.push(run(old ? { k: 'peer', you } : { k: 'peers', list: you === null ? [] : [{ you }] })); }
  };
  ws.on('message', take);
  quit = async () => { ws.off('message', take); ws.close(); await Promise.all(calls); };
  ws.send(JSON.stringify(hello));
  return { p, said, heard, lost, ws, run, got };
}
function java(...args) {
  const T = path.join(ROOT, 'build/android/teste'), jar = path.join(process.env.TOOLCHAINS || path.join(require('node:os').homedir(), 'toolchains'), 'json-20240303.jar');
  return require('node:child_process').spawn('java', ['-Djava.awt.headless=true', '-Dstdout.encoding=UTF-8', '-cp', `${T}:${jar}`, 'br.guitarrero.Check', args[0],
    path.join(ROOT, 'build/android/assets-teste'), path.join(ROOT, 'build/shots/android'), ...args.slice(1)]);
}
function app(code, how) {
  const j = java('sala', `http://127.0.0.1:${srv.port}`, code, how);
  let text = '';
  j.stdout.on('data', d => { text += d; }); j.stderr.on('data', d => { text += d; });
  return new Promise((ok, no) => j.on('close', c => c ? no(new Error(text)) : ok(JSON.parse(text.trim().split('\n').pop()))));
}
/** A câmera de mentira: duas mãos desenhadas (tests/maos/gestos.webp), que beliscam na hora certa. hand.want(agora) diz [linha, ms até encostar, ms até abrir] de cada lado.
 *  Uma linha por dedo, na ordem das cinco pistas: indicador, médio e anelar da esquerda (pistas 2, 1, 0), indicador e médio da direita (3, 4). */
const lens = p => p.addInitScript(([sheet, letters]) => {
  const img = new Image(), abc = new Image(), v = document.createElement('canvas'), x = v.getContext('2d'), ROW = [2, 1, 0, 3, 4], rest = [[0, 1e9, 1e9], [3, 1e9, 1e9]], tracks = [];
  img.src = sheet; abc.src = letters; v.width = 640; v.height = 480;
  const pinch = (at, till) => (at > 0 ? Math.max(0, 5 - Math.floor(at / 28)) : till > 0 ? 7 : Math.max(0, 5 - Math.floor(-till / 28)));       // fecha em 140 ms e abre em outros 140
  const paint = () => {
    const now = performance.now(), want = hand.want(now) ?? rest;
    x.setTransform(-1, 0, 0, 1, 640, 0);                    // a câmera de verdade não vem espelhada
    want.forEach(([row, at, till], side) => (row === 'letra' ? x.drawImage(abc, at * 200, side * 300, 200, 300, side * 320, 0, 320, 480) : x.drawImage(img, pinch(at, till) * 200, row * 300, 200, 300, side * 320, 0, 320, 480)));
    hand.shown++;
  };
  window.hand = {
    asked: 0, shown: 0, want: () => null, live: () => tracks.filter(t => t.readyState === 'live').length, drop: () => tracks.forEach(t => { t.stop(); t.onended?.(); }),
    hold(lane) { const row = ROW[lane]; hand.want = () => rest.map((r, side) => (lane < 3 ? 0 : 1) === side ? [row, 0, 1e9] : r); },
    letter(l) { hand.want = () => (l < 0 ? null : [rest[0], ['letra', l]]); },
    /** Faz cada letra um pouco antes da nota, como quem lê a esteira; com duas, uma em cada mão. */
    spell() {
      hand.want = () => {
        const g = guitarrero, t = g.now(), n = g.play?.notes.find(n => n.ms > t - 250 && n.ms < t + 350), on = n ? [0, 1, 2, 3, 4, 5].filter(l => n.mask >> l & 1) : [];
        return on.length ? [on.length > 1 ? ['letra', on[1]] : rest[0], ['letra', on[0]]] : null;
      };
    },
    /** Belisca junto do que a esteira pede, como quem toca sem errar. */
    play() {
      hand.want = now => {
        const g = guitarrero, t = g.now(), out = rest.map(r => r);
        for (const n of g.play?.notes ?? []) if (n.ms > t - 1500 && n.ms < t + 300) for (let l = 0; l < 5; l++) if (n.mask >> l & 1) {
          const side = l < 3 ? 0 : 1, at = n.ms - t, till = at + Math.max(90, n.sus - 60);
          if (till > -140 && (out[side][1] > 300 || Math.max(at, -till) < Math.max(out[side][1], -out[side][2]))) out[side] = [ROW[l], at, till];
        }
        return out;
      };
    },
    beat() { hand.want = now => { const b = guitarrero.maos.beats?.find(b => b > now - 240) ?? 1e12; return [[0, b - now, b - now + 90], rest[1]]; }; },
  };
  navigator.mediaDevices.getUserMedia = async c => {
    hand.asked++;
    if (hand.deny) throw new DOMException('não', 'NotAllowedError');
    if (!c.video || c.audio) throw new Error('só a câmera');
    await Promise.all([img.decode(), abc.decode()]);
    paint(); setInterval(paint, 33);
    const s = v.captureStream(30); tracks.push(...s.getTracks());
    return s;
  };
}, ['gestos', 'letras'].map(f => `data:image/webp;base64,${fs.readFileSync(path.join(ROOT, `tests/maos/${f}.webp`)).toString('base64')}`));
async function mixed(mode, how) {
  const a = await open('?auto');
  await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar');
  await a.waitForFunction(() => guitarrero.screen === 'sala');
  await a.selectOption('#sala-musica', { label: 'Coco do Lobisomem' });
  await a.locator('#sala-modo').getByRole('button', { name: mode }).click();
  await a.waitForFunction(m => document.querySelector('#sala-modo [aria-pressed=true]').textContent === m && document.querySelector('#sala-musica').value === 'coco-do-lobisomem', mode);
  const phone = app(await a.textContent('#sala-codigo'), how);
  await Promise.race([a.locator('#sala-gente .pronto').waitFor({ timeout: 20000 }), phone]);
  await a.click('#sala-pronto');
  await a.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
  return [a, phone];
}
const online = {
  async 'separador do aplicativo'() {                       // a página que o WebView abre, com os arquivos do APK e um WebEar.java de mentira; as redes, da web
    const ctx = await browser.newContext(), p = await ctx.newPage(), from = path.join(ROOT, 'build/android/assets/ouvido');
    mine.getStore()?.push(ctx);
    p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    const asked = [], half = new Map(); let kept = {}, cut, have = false;      // have: as redes já estão no aparelho
    await p.exposeBinding('keep', (_, i, b64) => { half.set(i, Buffer.from(b64, 'base64')); if (half.size === 2) cut?.(); });
    await p.exposeBinding('drop', () => half.clear());
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url()).pathname, sound = path.join(SONGS, 'songs/coco-do-lobisomem.mp3');
      asked.push(u);
      if (u.startsWith('/meio/')) return r.fulfill({ body: half.get(+u.slice(6)), contentType: 'application/octet-stream' });
      if (u.startsWith('/faixa/')) return r.fulfill({ body: Buffer.from(kept[u.slice(7)], 'base64'), contentType: 'application/octet-stream' });
      const f = u === '/som' ? sound : u === '/ouvido.html' ? path.join(from, 'ouvido.html') : /^\/js\/[a-z-]+\.js$/.test(u) ? path.join(from, u.slice(4)) : /^\/assets\/ouvido\/[a-z]+\.net$/.test(u) ? path.join(WEB, u) : /^\/assets\/ouvido\/(motor\.wasm|rapido\.wasm|redes\.json)$/.test(u) ? path.join(from, u.slice(15)) : null;
      return f ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] ?? 'application/octet-stream', headers: /\.net$/.test(u) ? { 'X-Guardado': have ? '1' : '0' } : {} }) : r.fulfill({ status: 404, body: '' });
    });
    const talk = (want, kept) => p.addInitScript(([want, kept, ready]) => {
      window.out = null; window.steps = []; window.asks = [];
      window.app = { swift: () => false, job: () => JSON.stringify({ want, lead: 2000, kept }), playing: () => false, took: s => { window.time = s; }, at: (v, t) => { steps.push([v, t]); return true; }, done: s => { out = JSON.parse(s); }, fail: c => { out = { code: c }; }, stem: (k, b64) => { (window.stems ??= {})[k] = b64; }, half: s => { asks.push(s); return ready; }, piece: (i, b64) => { keep(i, b64); }, whole: () => { drop(); } };
    }, [want, kept, half.size]);
    // O jogo fecha com dois trechos prontos e abre de novo: continua do terceiro (#172)
    await talk(['guitarra', 'bateria']);
    const closed = new Promise((ok, no) => { cut = ok; setTimeout(() => no(new Error(`nenhum trecho guardado: ${p.errors}`)), 60000).unref(); });
    await p.goto('https://appassets.androidplatform.net/ouvido.html');
    await closed; cut = null;
    assert((await p.evaluate(() => steps)).some(([, t]) => /^Baixando/.test(t)), 'da primeira vez, diz que baixa');
    await p.goto('about:blank'); have = true;
    const ready = half.size;
    assert(ready >= 2 && [...half.keys()].every((k, i) => k === i), `trechos: ${[...half.keys()]}`);
    asked.length = 0; await talk(['guitarra', 'bateria']);
    await p.goto('https://appassets.androidplatform.net/ouvido.html');
    await p.waitForFunction(() => window.out, null, { timeout: 90000 });
    const got = await p.evaluate(() => ({ out: out.charts ?? out, names: out.names, quiet: out.quiet, stems64: window.stems, steps, time: window.time, stems: Object.entries(window.stems ?? {}).map(([k, b]) => [k, atob(b).slice(0, 4), atob(b).length]) }));
    assert(got.stems.length === 3 && got.stems.every(([, m, n]) => m === 'OggS' && n > 1e5 && n < 5e5), `faixas: ${JSON.stringify(got.stems)}`);
    assert(!got.out.code, JSON.stringify(got.out));
    assert(!got.steps.some(([, t]) => /^Baixando/.test(t)), 'com as redes guardadas, não diz que baixa (#220)');
    assert(/^0:4\d de música em \d+ s \(abrir \d+, separar \d+, notas \d+\)$/.test(got.time), `tempo: ${got.time}`);
    assert(got.out.guitarra.notes[3].length > 100 && got.out.bateria.notes[3].length > 80 && Math.abs(got.out.guitarra.length_ms - 48000) < 2500, JSON.stringify([got.out.guitarra.length_ms, got.out.guitarra.notes[3].length]));
    assert(got.steps.length > 5 && got.steps.every(([v], i, a) => !i || v >= a[i - 1][0] - 1e-6) && got.steps.some(([, t]) => t), 'andamento');
    assert(asked.includes('/assets/ouvido/voz.net') && !asked.includes('/assets/ouvido/teclado.net'), 'só as redes que precisa');
    assert.deepStrictEqual([got.names, got.quiet], [['voz', 'bateria', 'baixo', 'guitarra'].filter(k => got.names.includes(k)).length === 4 && got.names, ['voz']]);
    assert(asked.filter(u => u.startsWith('/meio/')).length === ready && half.size === 0 && /^\d+\|false$/.test(await p.evaluate(() => asks[0])), `continuar do meio: ${ready}, ${half.size}, ${asked.filter(u => u.startsWith('/meio/'))}`);
    // Outra vez com as faixas guardadas: não baixa rede nem separa, e somar o baixo segue as batidas da guitarra
    kept = got.stems64; asked.length = 0;
    await talk(['baixo'], { names: got.names, quiet: got.quiet, held: got.out.guitarra.beats.map(b => b - 2000) });
    await p.goto('https://appassets.androidplatform.net/ouvido.html');
    await p.waitForFunction(() => window.out, null, { timeout: 90000 });
    const two = await p.evaluate(() => ({ out, stems: window.stems }));
    assert(!two.out.code && !two.stems && !two.out.names.length && two.out.charts.baixo.notes[3].length > 80, JSON.stringify([two.out.code, two.out.names, p.errors]));
    assert(asked.filter(u => u.startsWith('/faixa/')).length === 3 && !asked.some(u => /\.net$/.test(u)), `separou de novo: ${asked}`);
    assert.deepStrictEqual(two.out.charts.baixo.beats.slice(0, 60), got.out.guitarra.beats.slice(0, 60), 'as batidas são as mesmas');
    return [p, `guitarra ${got.out.guitarra.notes[3].length}, bateria ${got.out.bateria.notes[3].length}, ${got.time}, nada sai do aparelho; cortado com ${ready} trechos, continuou deles; com as faixas guardadas, baixo ${two.out.charts.baixo.notes[3].length} sem separar`];
  },
  async 'mão no aplicativo'() {                              // a página que o WebView abre, com os arquivos do APK e um WebHand.java de mentira
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } }), p = await ctx.newPage(), from = path.join(ROOT, 'build/android/assets/mao');
    mine.getStore()?.push(ctx);
    p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
    const asked = [];
    await ctx.route('**/*', r => {                          // os mesmos endereços que WebHand.java entrega
      const u = new URL(r.request().url()).pathname, name = u.slice(u.lastIndexOf('/') + 1);
      asked.push(u);
      const f = u === '/mao.html' || /^\/css\/[a-z]+\.css$/.test(u) || /^\/assets\/(papel|borda)\.webp$/.test(u) || /^\/js\/[a-z-]+\.js$/.test(u) || /^\/assets\/mao\/olho(-rapido)?\.wasm$/.test(u) ? path.join(from, name) : /^\/assets\/(moldura\.webp|(GermaniaOne|Sancreek)-Regular\.ttf)$/.test(u) ? path.join(from, '..', name) : /^\/assets\/mao\/(mao\.net|fina\.net|sinais\.webp)$/.test(u) ? path.join(WEB, u) : null;
      return f ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] ?? 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
    });
    await lens(p);
    await p.addInitScript(() => { window.told = []; window.app = { say: s => told.push(JSON.parse(s)) }; });
    await p.goto('https://appassets.androidplatform.net/mao.html');
    const heard = (k, t = 60000) => p.waitForFunction(k => told.find(m => m.k === k), k, { timeout: t }).then(h => h.jsonValue());
    await heard('pronto');
    await p.evaluate(() => run({ k: 'abrir', lanes: 5, fix: 0, offset: 0, on: false }));
    await p.click('text=Ligar a câmera');
    assert.strictEqual((await heard('salvar')).on, true);
    await p.evaluate(() => hand.hold(1));
    await p.locator('.mao-pinos span.aceso').waitFor({ timeout: 8000 }); await shot(p, 'mao-aplicativo');
    assert(await p.evaluate(() => { const b = document.querySelector('.papel'); return b.scrollHeight <= b.clientHeight + 1; }), 'a tela de ajuste rola num celular deitado');
    await p.click('text=Libras'); await p.evaluate(() => hand.letter(0));
    await p.waitForFunction(() => /Certo|Isso/.test(document.querySelector('.mao-recado').textContent), null, { timeout: 8000 }); await shot(p, 'mao-aplicativo-libras');
    assert(await p.evaluate(() => { const b = document.querySelector('.papel'); return b.scrollHeight <= b.clientHeight + 1; }), 'a escolinha rola num celular deitado');
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await shot(p, 'mao-aplicativo-libras-em-pe');
    assert(await p.evaluate(() => { const b = document.querySelector('.papel'), box = q => b.querySelector(q).getBoundingClientRect(); return b.scrollHeight <= b.clientHeight + 1 && box('canvas').bottom <= box('.ensino').top && box('.letras').width > 300; }), 'a escolinha não cabe em pé');
    const fits = async mode => {                             // inteira na tela, sem rolar e sem nada por cima de nada, do celular pequeno ao Moto G24
      for (const [w, h] of [[921, 411], [844, 390], [640, 360], [411, 921], [390, 844], [360, 640]]) {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200); await shot(p, `mao-aplicativo-${mode}-${w}`);
        const bad = await p.evaluate(() => { const b = document.querySelector('#mao'), seen = [...b.querySelectorAll('button, h2, canvas, .mao-pinos span, .ensino, .mao-recado, small')].filter(e => e.offsetParent); return [b.scrollHeight > b.clientHeight + 1 && 'rola', ...seen.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => `sobra em ${e.textContent}`), ...seen.filter(e => e.tagName === 'BUTTON' && e.getBoundingClientRect().height < 38).map(e => `baixo: ${e.textContent}`)].filter(Boolean); });
        assert(!bad.length, `${mode} em ${w}x${h}: ${bad.join(', ')}`);
      }
      await p.setViewportSize({ width: 844, height: 390 });
    };
    await fits('libras');
    await p.click('text=Braço'); await p.waitForFunction(() => !document.querySelector('.mao-recado').textContent.includes('Certo')); await fits('braco');
    await p.evaluate(() => run({ k: 'abrir', lanes: 5, fix: 0, offset: 0, on: true, mode: 'braco', base: 'versão 9.9.9, Teste Um, Android 14 (34), 8 núcleos\nleitor da partida: o nativo\núltima partida: braco, câmera a 30/s' }));      // os registros escondidos (#263)
    for (let i = 0; i < 4; i++) await p.click('#mao-titulo');
    assert(!await p.isVisible('.mao-laudo'), 'quatro toques não abrem'); await p.click('#mao-titulo');
    const log = await p.textContent('.mao-laudo pre');
    for (const x of ['versão 9.9.9', 'jeito braco, 4 cores', 'câmera 640x480', 'seguir', ' braço: nenhuma mão']) assert(log.includes(x), `faltou "${x}" nos registros: ${log}`);
    assert(log.length < 2500 && !/blob:|https?:/.test(log), 'curto o bastante para colar, e sem endereço');
    await p.click('.mao-laudo >> text=Copiar'); assert.strictEqual((await heard('copiar')).text, log); await shot(p, 'laudo');
    await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(150); await shot(p, 'laudo-em-pe');
    assert(await p.evaluate(() => { const r = document.querySelector('.mao-laudo .principal').getBoundingClientRect(); return r.bottom <= innerHeight && r.height >= 40; }), 'o botão de copiar cabe em pé'); await p.setViewportSize({ width: 844, height: 390 });
    await p.evaluate(() => run({ k: 'voltar' })); assert(!await p.isVisible('.mao-laudo') && !await p.evaluate(() => told.some(m => m.k === 'sair')), 'Voltar fecha só os registros');
    await p.click('text=Pinça'); await fits('pinca');
    assert(await p.evaluate(() => document.fonts.check('20px Sancreek') && document.fonts.check('20px "Germania One"')), 'a letra do jogo não chegou à página');
    await p.evaluate(() => run({ k: 'fechar' })); await p.evaluate(() => run({ k: 'abrir', lanes: 4, fix: 0, offset: 0, on: false })); await fits('desligada');
    await p.click('text=Ligar a câmera'); await p.waitForFunction(() => !document.querySelector('.botoes').hidden, null, { timeout: 60000 });
    await p.evaluate(() => { hand.want = () => null; run({ k: 'tocar', n: 1, lanes: 5, fix: 0 }); });
    const ready = await heard('aberta');
    assert(ready.ok && ready.lag >= 30 && ready.lag <= 260, JSON.stringify(ready));
    await p.setViewportSize({ width: 500, height: 280 });
    await p.evaluate(() => { told.length = 0; hand.hold(3); });
    assert.strictEqual((await heard('e', 8000)).held, 8);
    await shot(p, 'mao-quadrinho');
    await p.evaluate(() => run({ k: 'fechar' }));
    assert.strictEqual(await p.evaluate(() => hand.live()), 0, 'a câmera ficou ligada');
    assert(asked.every(u => /^\/(mao\.html$|css\/|js\/|assets\/(mao\/|papel|borda|moldura|GermaniaOne|Sancreek))/.test(u)), asked.join());
    return [p, `espera de ${ready.lag} ms, só arquivos do aplicativo`];
  },
  async 'mesma conta com o aplicativo'() {
    const a = await open('', { kept: { ...SEEN, name: 'Zeca', pic: 'saci', speed: 1, offset: 70, best: { 'coco-do-lobisomem/1/5/2': { score: 5000, stars: 5, pct: 97 } } } });
    await vault(a); await a.click('#nuvem-ligar'); await told(a, /Pronto/); await a.click('#nuvem-outro');
    const code = await reading(a), j = java('contaweb', `http://127.0.0.1:${srv.port}`, code);
    let text = '';
    j.stdout.on('data', d => { text += d; }); j.stderr.on('data', d => { text += d; });
    await new Promise((ok, no) => j.on('close', c => (c ? no(new Error(text)) : ok())));
    const got = JSON.parse(text.split('\n').find(l => l.startsWith('{')));
    assert.deepStrictEqual([got.name, got.pic, got.speed, got.offset, got['best2/coco-do-lobisomem/1/5'], got['best2/baiao-do-quintal/2/4']], ['Zeca', 'saci', '1', '40', '777777 5', '4321 2'], text);
    await a.reload(); await a.waitForFunction(() => window.guitarrero?.screen === 'menu' && JSON.parse(localStorage.guitarrero).speed === 2, null, { timeout: 20000 });
    const { opt } = await kept(a);
    assert.deepStrictEqual([opt.best['coco-do-lobisomem/1/5/2'].score, opt.best['coco-do-lobisomem/1/5/2'].stars, opt.best['baiao-do-quintal/2/4/2'].score, opt.offset, opt.name], [777777, 5, 4321, 70, 'Zeca']);
    return [a, 'recorde e ajuste vão e voltam, e o atraso do som fica em cada um'];
  },
  async 'voz na sala da Wi-Fi'() {                            // LanHost de verdade no lugar do servidor; ninguém procura endereço fora da rede
    const j = java('anfitriao'), port = await new Promise((ok, no) => { j.stdout.on('data', d => /porta (\d+)/.test(d) && ok(RegExp.$1)); j.on('close', c => no(new Error(`o anfitrião saiu: ${c}`))); });
    try {
      const url = `ws://127.0.0.1:${port}`, a = await talker(url, { t: 'create', name: 'Ana' }, true);
      let code;
      for (; !(code = a.heard.find(m => m.t === 'room')?.room); ) await a.p.waitForTimeout(25);
      const b = await talker(url, { t: 'join', name: 'Bia', room: code }, true);
      // Antes de alguém abrir o microfone, o navegador pode esconder o endereço da rede; o anfitrião o completa
      for (const x of [a, b]) { await x.got('direta', m => m.how === 'direta'); assert.strictEqual(x.said.filter(m => m.t === 'addr').pop()?.shown ?? false, false, 'na Wi-Fi não há o que avisar'); }
      await a.run({ k: 'set', o: { mode: 'ptt' } });
      await b.run({ k: 'set', o: { mode: 'auto', level: -60, filter: 7 } });
      assert.strictEqual((await a.got('filtro', m => m.t === 'other' && m.f)).f, 7);
      await a.got('fala', m => m.t === 'hear' && m.on);
      assert(!b.said.some(m => m.t === 'hear' && m.on));
      await a.run({ k: 'press', on: true }); await b.got('fala', m => m.t === 'hear' && m.on);
      await a.run({ k: 'state', s: '7,100,200,3,1,500' });
      assert.strictEqual((await b.got('placar', m => m.t === 'state')).s, '7,100,200,3,1,500');
      const c = [a, b].flatMap(x => x.heard.filter(m => m.k === 'ice').flatMap(m => m.c.map(c => c.candidate)));
      assert(c.length && c.every(x => / typ host/.test(x)), c.join('\n'));
      a.p.errors = [...a.lost, ...b.lost];
      return [a.p, `anfitrião do aplicativo: liga sem STUN, só com ${c.length} endereços da própria rede`];
    } finally { j.stdin.end(); }
  },
  async 'lista de salas com o aplicativo'() {               // o celular vê a sala da web, entra com as letras e, na pública, num toque; e cria uma
    const a = await open(''), all = await open('');
    await a.click('#abrir-dupla'); await a.fill('#apelido', 'Zeca'); await a.click('#criar'); await a.waitForFunction(() => guitarrero.screen === 'sala');
    const j = java('salas', `http://127.0.0.1:${srv.port}`, await a.textContent('#sala-codigo')), done = new Promise(ok => j.on('close', ok));
    let text = '', seen = 0; j.stdout.on('data', d => { text += d; }); j.stderr.on('data', d => { text += d; });
    const next = async re => { for (let i = 0; i < 300; i++) { const m = re.exec(text.slice(seen)); if (m) { seen += m.index + m[0].length; return m; } if (j.exitCode) break; await a.waitForTimeout(100); } throw new Error(text); }, on = () => j.stdin.write('x\n');
    const two = n => a.waitForFunction(k => guitarrero.room?.players.length === k || document.querySelectorAll('#sala-gente .rosto').length === k, n);
    await next(/entrou/); await two(2); assert.strictEqual(await a.isVisible('#sala-entrada'), false); on(); on(); await two(1);
    await a.click('#sala-entrada button:has-text("Qualquer")');
    await next(/entrou/); await two(2); assert.match(await a.textContent('#sala-voz'), /Toque em Voz para ligar/); on();
    await a.waitForFunction(() => /quer ligar a voz/.test(document.querySelector('#sala-voz').textContent)); on(); await two(1);
    const [, code] = await next(/criou ([A-Z]{4})/);
    await all.click('#abrir-dupla'); await all.fill('#apelido', 'Bia'); await all.click('#ver-salas'); await all.locator('#salas-lista button', { hasText: 'Chico' }).click(); await all.waitForFunction(() => guitarrero.screen === 'sala');
    assert.strictEqual(await all.textContent('#sala-codigo'), code); on(); assert.strictEqual(await done, 0, text);
    return [a, 'o celular entra pelas letras e pela lista, e a web entra na sala dele'];
  },
  async 'jogadores no aplicativo'() {                        // dois aplicativos no mesmo servidor, e a web os vê
    const a = await open('', { kept: { ...SEEN, name: 'Zeca', pic: 'saci' } }), j = java('jogadoresweb', `http://127.0.0.1:${srv.port}`);
    let text = ''; j.stdout.on('data', d => { text += d; }); j.stderr.on('data', d => { text += d; });
    assert.strictEqual(await new Promise(ok => j.on('close', ok)), 0, text);
    return [a, 'da conta ao desafio, com chat, revanche e bloqueio'];
  },
  async 'dupla com o aplicativo'() {
    const [a, phone] = await mixed('Dupla', 'toca');
    await at(a, 20000);
    await shot(a, 'dupla-com-android');
    const r = await phone;
    assert(!r.failed && r.team > 20000 && r.players.every(p => p.pct === 100), JSON.stringify(r));
    await a.waitForFunction(() => /arretada/.test(document.querySelector('#fim-titulo').textContent));
    return [a, `${r.team} pontos juntos, 100% dos dois lados`];
  },
  async 'ranking do baixo no aplicativo'() {                  // partida inteira no baixo, com o servidor de verdade
    const j = java('ranking', `ws://127.0.0.1:${srv.port}`);
    let text = '';
    j.stdout.on('data', d => { text += d; }); j.stderr.on('data', d => { text += d; });
    await new Promise((ok, no) => j.on('close', c => (c ? no(new Error(text)) : ok())));
    const a = await open('', { kept: { ...SEEN, diff: 1, lanes: 4, inst: { 'coco-do-lobisomem': 'baixo' } } });
    await song(a, 'Coco do Lobisomem'); await a.click('#abrir-recordes'); await a.click('#aba-global');
    await a.locator('#ranking-lista th', { hasText: 'Chico' }).waitFor({ timeout: 5000 });
    assert.strictEqual((await a.textContent('#ranking-lista td:last-child')).replace(/\D/g, ''), /ranking (\d+)/.exec(text)[1]);
    return [a, `${/ranking (\d+)/.exec(text)[1]} pontos no baixo, vistos também na web`];
  },
  async 'duelo com o aplicativo'() {
    const [a, phone] = await mixed('Duelo', 'olha');
    await at(a, 4500);
    for (const p of ['breu', 'corda', 'susto']) { await a.evaluate(k => guitarrero.net.send({ t: 'cast', power: k }), p); await a.waitForTimeout(500); }
    const r = await phone;
    assert(r.winner === 'Zeca' && r.won === false, JSON.stringify(r));
    await a.waitForFunction(() => /Você venceu/.test(document.querySelector('#fim-titulo').textContent));
    return [a, 'quem não toca no aplicativo perde para a web'];
  },
};

// PARTE=2/4 roda um quarto dos casos, para o CI dividi-los em máquinas (tests/web_partes.cjs). 'contas' são os roteiros sem navegador, logo abaixo
const SOLO = ['menu', 'perfis gráficos', 'filtros de voz', 'voz', 'mao'];      // desenha em alta sem placa de vídeo, e mede milissegundos: vão sozinhos
const all = ['contas', ...Object.keys(cases)], slice = process.env.PARTE && !ANDROID ? split(all, SOLO, process.env.PARTE) : null, spent = {};
const chosen = n => (slice ? slice.includes(n) : !process.env.CASO || n === process.env.CASO);

(async () => {
  let bad = 0;
  const began = Date.now(), sums = !process.env.CASO && !ANDROID && chosen('contas');
  try { console.log(`  ok   dados: ${data()}`); } catch (e) { bad++; console.log(`  FALHOU dados: ${e.message}`); }
  if (sums || process.env.CASO === 'mao') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'hands_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU leitura da mão: ${e.message}`); }
  if (sums || ['mao', 'libras'].includes(process.env.CASO)) try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'libras_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU sinais de Libras: ${e.message}`); }
  if (sums || process.env.CASO === 'guitarra no braço') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'arm_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU sinais de Libras: ${e.message}`); }
  if (sums || process.env.CASO === 'ouvido') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'ear_test.mjs')])); process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'cifra_test.mjs')])); process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'cura_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU ouvido: ${e.message}`); }      // só conta, sem navegador: antes de tudo, para não atrasar o relógio de ninguém
  if (sums || process.env.CASO === 'ouvido') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'mouth_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU boca de quem canta: ${e.message}`); }
  if (sums || process.env.CASO === 'pedaleira') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'pedal_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU pedaleira: ${e.message}`); }
  if (sums || process.env.CASO === 'som dos gestos') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'gesto_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU contas do som dos gestos: ${e.message}`); }
  if (sums || process.env.CASO === 'segunda voz') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'coro_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU contas da segunda voz: ${e.message}`); }
  if (sums || process.env.CASO === 'mais alto') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'lift_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU instrumento mais alto: ${e.message}`); }
  if (sums || process.env.CASO === 'ouvido') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'band_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU fila da separação: ${e.message}`); }
  if (sums || process.env.CASO === 'menu') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'home_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU início: ${e.message}`); }
  if (sums || process.env.CASO === 'dupla') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'duo_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU músicos da sala: ${e.message}`); }
  if (sums || process.env.CASO === 'quintal') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'folk_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU cena do quintal: ${e.message}`); }
  if (sums || process.env.CASO === 'conversa no quintal') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'roda_test.mjs')], { cwd: ROOT })); } catch (e) { console.log(`  FALHOU conversa: ${e.stderr ?? e}`); process.exitCode = 1; }
  if (sums || process.env.CASO === 'câmera do quintal') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'lens_test.mjs')], { cwd: ROOT })); } catch (e) { bad++; console.log(`  FALHOU câmera do quintal: ${e.message}`); }
  if (sums || process.env.CASO === 'espaço e limpeza') try { process.stdout.write(require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'clean_test.mjs')])); } catch (e) { bad++; console.log(`  FALHOU limpeza: ${e.message}`); }
  if (sums) spent.contas = (Date.now() - began) / 1000;
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  const { start } = await import('../server/index.js'), { openDb } = await import('../server/db.js');
  const { Finder } = await import('../server/memes.js'), { site } = await import('./memes_test.mjs'), fake = l => site(l.map(t => [`/media/sounds/${t.toLowerCase().replace(/ /g, '-')}.mp3`, t]));      // o MyInstants, imitado
  srv = await start({ port: 0, db: await openDb('file::memory:'), memes: new Finder({ get: async u => new Response(/name=/.test(u) ? fake(['Galo rouco', 'Galo doido na madrugada']) : fake(['Sanfona desafinada', 'Bode berrando', 'Porta rangendo no meio da noite escura do sertão', 'Trovão'])) }) });
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const list = Object.entries(ANDROID ? online : cases).filter(([n]) => chosen(n)), run = job => mine.run([], async ([name, f]) => {
    const from = Date.now();
    try {
      const [p, text] = await f();
      for (const c of mine.getStore()) for (const q of c.pages?.() ?? []) assert.deepStrictEqual([...q.mute ?? []], [], 'sons do menu');
      assert.deepStrictEqual(p.errors, [], `erros no console: ${p.errors.join(' | ').slice(0, 600)}`);
      console.log(`  ok   ${name}: ${text}`);
    } catch (e) {
      bad++; console.log(`  FALHOU ${name}, linha ${/web_e2e\.cjs:(\d+)/.exec(e.stack)?.[1]}: ${process.env.CASO ? e.stack : e.message}`);
      for (const c of mine.getStore()) for (const p of c.pages?.() ?? []) console.log('    parou em', await p.evaluate(() => `${window.guitarrero?.screen}: ${[...document.querySelectorAll('dialog[open]')].map(d => `#${d.id} ${d.innerText.replace(/\s+/g, ' ').slice(0, 300)}`).join(' | ')}`).catch(() => 'página fechada'), p.errors ?? '');
    }
    spent[name] = (Date.now() - from) / 1000;
    await Promise.all(mine.getStore().map(c => c.close()));   // página aberta segue desenhando 60 quadros por segundo e atrasa os outros casos
  }, job);
  // Tempo real de música: em paralelo, mas só o que cabe na máquina sem atrasar o relógio das partidas
  for (const solo of SOLO) {
    const i = list.findIndex(([n]) => n === solo);
    if (i >= 0) await run(list.splice(i, 1)[0]);
  }
  const lane = async () => { while (list.length) await run(list.shift()); };
  await Promise.all(Array.from({ length: process.env.CI ? 2 : 3 }, lane));      // a máquina do GitHub engasga com três
  if (process.env.CASO) console.log(`  sons conferidos em: ${[...rang].join(' ')}`);
  else if (!slice && !ANDROID && mute([...rang]).length) { bad++; console.log(`  FALHOU sons do menu, telas sem conferir: ${mute([...rang]).join(' ')}`); }
  await browser.close();
  server.close();
  await srv.close();
  if (slice) fs.writeFileSync(path.join(ROOT, 'build', `web-parte-${process.env.PARTE.replace('/', '-de-')}.json`), JSON.stringify({ all, spent, bad, rang: [...rang] }));
  console.log(bad ? `WEB: ${bad} falhas` : `WEB OK (fotos em ${path.relative(ROOT, OUT)})`);
  process.exit(bad ? 1 : 0);
})();
