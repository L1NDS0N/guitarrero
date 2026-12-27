// Memes do MyInstants, do jeito do exorcist beam: o site não tem API, então a página de busca é lida, e dela saem só o título e o nome do arquivo.
// O som nunca passa por aqui: cada aparelho toca direto do site. Mesmas contas em web/js/memes.js e Memes.java, conferidas por tests/memes_test.mjs.
import { Quota, address, allowed } from './accounts.js';

export const SITE = 'https://www.myinstants.com', EVERY = 5000;
const FOR = 6e5, KEPT = 64, HITS = 30, BODY = 1 << 20, MIN = 6e4, VISITS = 10;       // cache de 10 min; resultados; bytes da página; idas ao site por minuto
const FILE = /^[\p{L}\p{N}\p{M} _().,+&!@=~-]{1,116}\.mp3$/u;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const char = n => (n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '');
const plain = s => s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));/g, (_, d, h, n) => (n ? NAMED[n] : char(d ? +d : parseInt(h, 16))));

/** Uma linha, sem sinal invisível, de até 60 letras. */
const tidy = s => [...s.replace(/[\p{Cf}\p{Cs}]/gu, '').replace(/[\p{Z}\p{Cc}]+/gu, ' ').trim()].slice(0, 60).join('').trim();
/** Só o nome de um arquivo da pasta de sons do site; endereço, de lá ou de outro lugar, não passa. */
export function clean(m) {
  if (!m || typeof m.f !== 'string' || typeof m.title !== 'string' || !FILE.test(m.f) || m.f.includes('..')) return null;
  const title = tidy(m.title);
  return title ? { f: m.f, title } : null;
}

/** Os sons de uma página do site. */
export function parse(page) {
  const out = [];
  for (const part of page.split('class="instant"').slice(1)) {
    const f = /play\('\/media\/sounds\/([^']+\.mp3)'/.exec(part)?.[1], title = /class="instant-link[^"]*"[^>]*>([^<]+)</.exec(part)?.[1];
    if (!f || !title) continue;
    let name;
    try { name = decodeURIComponent(plain(f)); } catch { continue; }
    const m = clean({ f: name, title: plain(title) });
    if (m && !out.some(o => o.f === m.f)) out.push(m);
    if (out.length === HITS) break;
  }
  return out;
}

export const norm = q => tidy(q).toLowerCase();

/** Busca com cache, e no máximo VISITS idas ao site por minuto, de todo mundo junto. Site fora do ar: vale o que ainda estiver guardado. */
export class Finder {
  constructor({ base = SITE, get = fetch, now = Date.now, calls = 30 } = {}) { Object.assign(this, { base, get, now, box: new Map(), visits: [], going: new Map(), quota: new Quota(calls, MIN) }); }

  async search(text) {
    const q = norm(text), t = this.now(), old = this.box.get(q);
    if (old && t - old.at < FOR) return old.list;
    if (this.going.has(q)) return this.going.get(q);
    this.visits = this.visits.filter(v => t - v < MIN);
    if (this.visits.length >= VISITS) { if (old) return old.list; throw new Error('calma'); }
    this.visits.push(t);
    const go = this.#visit(q).catch(e => { if (old) return old.list; throw e; }).finally(() => this.going.delete(q));
    this.going.set(q, go);
    return go;
  }
  async #visit(q) {
    const r = await this.get(this.base + (q ? `/pt/search/?name=${encodeURIComponent(q)}` : '/pt/index/br/'), { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; rhythm-game)' } });
    if (r.status !== 200) { r.body?.cancel().catch(() => {}); throw new Error('fora'); }
    const bits = [];
    let n = 0;
    for await (const b of r.body) { n += b.length; bits.push(b); if (n >= BODY) break; }
    const page = Buffer.concat(bits).toString('utf8'), list = parse(page);
    if (!list.length && !/myinstants/i.test(page)) throw new Error('mudou');      // página de outra coisa: não guarda como busca vazia
    this.box.delete(q);
    this.box.set(q, { at: this.now(), list });
    if (this.box.size > KEPT) this.box.delete(this.box.keys().next().value);
    return list;
  }

  /** GET /memes?q=: só título e nome do arquivo, e só para o jogo. */
  handle(req, res) {
    const origin = req.headers.origin, ok = allowed(req), head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...ok && origin && { 'Access-Control-Allow-Origin': origin } };
    const say = (status, body) => { res.writeHead(status, head); res.end(JSON.stringify(body)); };
    if (!ok || req.method !== 'GET') return say(403, { err: 'origem' });
    if (!this.quota.take(address(req))) return say(429, { err: 'calma' });
    this.search(new URL(req.url, 'http://x').searchParams.get('q')?.slice(0, 200) ?? '').then(list => say(200, { list }), e => say(e.message === 'calma' ? 429 : 502, { err: e.message === 'calma' ? 'calma' : 'fora' }));
  }
}
