#!/usr/bin/env node
// Versão web no Chromium: node tests/web_e2e.cjs [pasta das fotos]
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), WEB = path.join(ROOT, 'web'), OUT = process.argv[2] || path.join(ROOT, 'build/shots/web');
fs.mkdirSync(OUT, { recursive: true });

// Servidor estático com os mesmos cabeçalhos do vercel.json, para a política de segurança ser testada
const conf = JSON.parse(fs.readFileSync(path.join(WEB, 'vercel.json')));
const headers = Object.fromEntries(conf.headers[0].headers.map(h => [h.key, h.value]));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf' };
const server = http.createServer((q, r) => {
  let f = path.normalize(path.join(WEB, decodeURIComponent(q.url.split('?')[0])));
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const b = fs.readFileSync(f);
  r.writeHead(200, { ...headers, 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream', 'Content-Length': b.length });
  r.end(b);
});

function data() {                                           // notas válidas e cópia igual à fonte
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/catalog.json')));
  for (const f of ['catalog.json', ...cat.songs.map(s => s.chart)])
    assert.deepStrictEqual(fs.readFileSync(path.join(ROOT, 'shared', f)), fs.readFileSync(path.join(WEB, 'data', f)), `${f}: web/data diferente de shared`);
  for (const s of cat.songs) {
    const ch = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared', s.chart)));
    ch.notes.forEach((d, i) => {
      assert.strictEqual(d.length, s.notes[i]);
      for (const n of d) cat.lanes.forEach((w, k) => assert(n[3 + k] > 0 && n[3 + k] < 1 << w, `${s.id}: nota fora das ${w} pistas`));
    });
    cat.lanes.forEach((w, k) => { for (let l = 0; l < w; l++) assert(ch.notes[3].some(n => n[3 + k] >> l & 1), `${s.id}: pista ${l + 1} de ${w} nunca usada`); });
  }
  return `${cat.songs.length} músicas com notas válidas em 2, 4, 5 e 6 trilhas`;
}

let browser, base;
async function open(query = '', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts }), p = await ctx.newPage();
  p.errors = []; p.urls = [];
  p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('request', r => p.urls.push(new URL(r.url()).pathname));
  if (opts.before) await opts.before(p);
  await p.goto(base + query);
  await p.waitForFunction(() => window.guitarrero?.screen === 'menu', null, { timeout: 20000 });
  return p;
}
const pick = (p, group, label) => p.locator(`#menu ${group}`).getByRole('button', { name: label, exact: true }).click();
async function begin(p, title, diff, lanes, speed = '1.0x') {
  await p.locator('#lista').getByRole('button', { name: title }).click();
  await pick(p, '.op-diff', diff); await pick(p, '.op-lanes', String(lanes)); await pick(p, '.op-speed', speed);
  await p.click('#tocar');
  await p.waitForFunction(() => guitarrero.screen === 'jogo', null, { timeout: 20000 });
}
const at = (p, ms) => p.waitForFunction(t => guitarrero.now() > t, ms, { timeout: 70000 });
const shot = (p, n) => p.screenshot({ path: path.join(OUT, `${n}.png`) });
const stat = p => p.evaluate(() => { const g = guitarrero.play; return { hits: g.hits, misses: g.misses, total: g.notes.length, score: g.score, rock: g.rock, combo: g.combo }; });

const cases = {
  async inteira() {                                         // carregamento sob demanda e música até o fim
    const p = await open('?auto');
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
    assert.strictEqual(s.hits, s.total); assert.strictEqual(s.misses, 0);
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
    assert.match(await p.textContent('#fim-titulo'), /dentro de casa/);
    await p.getByRole('button', { name: 'Escolher outra' }).click();
    assert.strictEqual(await p.evaluate(() => guitarrero.screen), 'menu');
    return [p, 'sem tocar, fim de jogo e volta ao menu'];
  },
  async controle() {                                        // Gamepad API: menu e partida
    const p = await open('', { before: q => q.addInitScript(() => {
      const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      window.pad = b;
      navigator.getGamepads = () => [{ buttons: b, axes: [0, 0] }];
    }) });
    await pick(p, '.op-lanes', '2');
    await p.focus('#tocar');
    await p.evaluate(() => { pad[0].pressed = true; setTimeout(() => { pad[0].pressed = false; }, 90); });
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
  async celular() {                                         // toque na esteira, tela de celular deitada e em pé
    const p = await open('', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await shot(p, 'celular-menu');
    await begin(p, 'Baião do Quintal', 'Fácil', 4);
    await p.waitForFunction(() => guitarrero.play.notes[0].ms <= guitarrero.now() + 10, null, { polling: 5 });
    const x = await p.evaluate(() => { const l = Math.log2(guitarrero.play.notes[0].mask & -guitarrero.play.notes[0].mask) | 0, k = Math.min(innerWidth / 640, innerHeight / 360); return innerWidth / 2 + (l - 1.5) * 66 * k; });
    await p.touchscreen.tap(x, 325);
    await p.waitForTimeout(150);
    const s = await stat(p);
    await shot(p, 'celular');
    assert.strictEqual(s.hits, 1, JSON.stringify(s));
    const q = await open('', { viewport: { width: 390, height: 844 } });
    await shot(q, 'celular-em-pe');
    assert(await q.evaluate(() => document.querySelector('#menu').scrollWidth <= innerWidth), 'menu passa da largura');
    assert(await q.evaluate(() => { const e = document.querySelector('.musicas'); return document.querySelector('#lista').getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom; }), 'lista passa do quadro');
    assert.deepStrictEqual(q.errors, []);
    return [p, 'toque acerta a nota; menu cabe deitado e em pé'];
  },
  async rom() {                                             // central de download, com e sem a API do GitHub
    const api = '**/repos/L1NDS0N/guitarrero/releases/latest', url = 'https://github.com/L1NDS0N/guitarrero/releases/download/v9/';
    const p = await open('', { before: q => q.route(api, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { tag_name: 'v9.9.9', assets: [
      { name: 'guitarrero-v9-bin-cue.zip', size: 28e6, browser_download_url: `${url}a.zip` }, { name: 'guitarrero-v9.chd', size: 21e6, browser_download_url: `${url}a.chd` }, { name: 'guitarrero-v9.apk', size: 19e5, browser_download_url: `${url}a.apk` }, { name: 'SHA256SUMS.txt', size: 99, browser_download_url: `${url}s` }] } })) });
    await p.click('#abrir-rom');
    await p.getByRole('link', { name: 'Baixar .chd' }).waitFor();
    assert.deepStrictEqual(await p.locator('#rom-lista a').evaluateAll(a => a.map(e => e.href)), [`${url}a.chd`, `${url}a.zip`, `${url}a.apk`]);
    await shot(p, 'rom');
    const q = await open('', { before: r => r.route(api, x => x.abort()) });
    await q.click('#abrir-rom');
    await q.getByRole('link', { name: 'Abrir a página de downloads' }).waitFor();
    return [p, '.chd primeiro, .zip depois, e página do GitHub quando a API falha'];
  },
};

(async () => {
  let bad = 0;
  try { console.log(`  ok   dados: ${data()}`); } catch (e) { bad++; console.log(`  FALHOU dados: ${e.message}`); }
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const list = Object.entries(cases), run = async ([name, f]) => {
    try {
      const [p, text] = await f();
      assert.deepStrictEqual(p.errors, [], 'erros no console');
      console.log(`  ok   ${name}: ${text}`);
    } catch (e) { bad++; console.log(`  FALHOU ${name}: ${e.message}`); }
  };
  // Tempo real de música: em paralelo, mas só o que cabe na máquina sem atrasar o relógio das partidas
  const lane = async () => { while (list.length) await run(list.shift()); };
  await Promise.all([lane(), lane()]);
  await browser.close();
  server.close();
  console.log(bad ? `WEB: ${bad} falhas` : `WEB OK (fotos em ${path.relative(ROOT, OUT)})`);
  process.exit(bad ? 1 : 0);
})();
