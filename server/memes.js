// Memes de áudio do MyInstants: por aqui passam só o nome do arquivo e o título, nunca o som. A busca lê as páginas do site
// (a API dele pede credencial) e só conhece dois endereços. file, title e clean são iguais em web/js/memes.js e Memes.java.
export const GAP = 5000, ITEMS = 40;                  // um meme por pessoa a cada 5 s; títulos por busca
const SITE = 'https://www.myinstants.com', HOT = `${SITE}/pt/index/br/`, FIND = `${SITE}/en/search/?name=`;
const NAME = 120, TITLE = 60, QUERY = 40;

/** Nome de arquivo do site: sem barra, sem .., só .mp3. */
export const file = s => typeof s === 'string' && s.length <= NAME && /^[A-Za-z0-9_-][A-Za-z0-9._-]*\.mp3$/.test(s) && !s.includes('..');

const within = (c, l) => l.some(([a, b]) => c >= a && c <= b);
const SPACE = [[9, 13], [32, 32], [0xa0, 0xa0], [0x1680, 0x1680], [0x2000, 0x200a], [0x2028, 0x2029], [0x202f, 0x202f], [0x205f, 0x205f], [0x3000, 0x3000]];
const HIDDEN = [[0, 31], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x180e, 0x180e], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0xd800, 0xdfff], [0xfeff, 0xfeff], [0xfff9, 0xfffb], [0xe0000, 0xe0fff]];
const MARK = [[0x300, 0x36f], [0x483, 0x489], [0x1ab0, 0x1aff], [0x1dc0, 0x1dff], [0x20d0, 0x20ff], [0xfe20, 0xfe2f]];
/** Título escrito por qualquer um: uma linha, sem controles nem inversão de texto, sem pilha de acentos, até max letras. */
export function title(s, max = TITLE) {
  let o = '', n = 0, marks = 0, gap = 0;
  for (const ch of String(s).slice(0, 400).normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (within(c, SPACE)) { gap = n ? 1 : 0; continue; }
    if (within(c, HIDDEN)) continue;
    marks = within(c, MARK) ? marks + 1 : 0;
    if (marks > 2) continue;
    if (n + gap >= max) break;
    o += (gap ? ' ' : '') + ch; n += 1 + gap; gap = 0;
  }
  return o;
}
/** Cópia limpa da mensagem, ou null. */
export const clean = m => m && file(m.f) && typeof m.n === 'string' ? { t: 'meme', f: m.f, n: title(m.n) || title(m.f.slice(0, -4)) } : null;
export const query = s => typeof s === 'string' ? title(s, QUERY) : '';

const WORD = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = s => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (all, hex, dec, word) => {
  if (word) return WORD[word.toLowerCase()];
  const c = hex ? parseInt(hex, 16) : +dec;
  return c > 0x10ffff ? '' : String.fromCodePoint(c);
});
/** [[arquivo, título], ...] da página do site; null: a página não é a que se espera. */
export function parse(html) {
  if (!html.includes('id="instants_container"')) return null;
  const l = [], seen = new Set();
  for (const part of html.split('<div class="instant">').slice(1)) {
    const s = part.slice(0, 3000), f = /onclick="play\('\/media\/sounds\/([^'"]{1,200})'/.exec(s)?.[1], n = /class="instant-link[^">]{0,100}"[^>]{0,200}>([^<]{0,400})</.exec(s)?.[1];
    const m = f && n !== undefined && !seen.has(f) && clean({ f, n: plain(n) });
    if (m) { seen.add(f); l.push([m.f, m.n]); }
    if (l.length === ITEMS) break;
  }
  return l;
}

/** Busca com memória curta e teto de pedidos: por pessoa (o endereço dela) e para o site, somando todo mundo. */
export class Memes {
  constructor({ get = fetch, each = 20, all = 40, per = 60000, wait = 8000, keep = 600000, sorry = 30000, size = 200, bytes = 600000 } = {}) {
    Object.assign(this, { get, each, all, per, wait, keep, sorry, size, bytes, pages: new Map(), who: new Map(), since: 0, asked: 0 });
  }
  #turn(ip, now) {
    const w = this.who.get(ip);
    if (w && now - w.since < this.per) return ++w.count <= this.each;
    if (this.who.size > 5000) for (const [k, v] of this.who) if (now - v.since >= this.per) this.who.delete(k);
    this.who.set(ip, { since: now, count: 1 });
    return true;
  }
  /** Resposta para quem pediu: {t, q, list} ou {t, q, err}. q vazio: os que estão em alta. */
  async find(ip, q, now = Date.now()) {
    const said = { t: 'memes', q: query(q) }, k = said.q.toLowerCase();
    if (!this.#turn(ip, now)) return { ...said, err: 'muitas' };
    let p = this.pages.get(k);
    if (!p || now >= p.until) {
      if (now - this.since >= this.per) { this.since = now; this.asked = 0; }
      if (this.asked >= this.all) return { ...said, err: 'muitas' };
      this.asked++;
      p = { until: now + this.keep };
      p.list = this.#page(k ? FIND + encodeURIComponent(k) : HOT).catch(e => { console.error('memes:', e.message); p.until = now + this.sorry; return null; });
      this.pages.delete(k);
      this.pages.set(k, p);
      if (this.pages.size > this.size) this.pages.delete(this.pages.keys().next().value);
    }
    const list = await p.list;
    return list ? { ...said, list } : { ...said, err: 'fora' };
  }
  async #page(url) {
    const r = await this.get(url, { redirect: 'error', signal: AbortSignal.timeout(this.wait), headers: { 'User-Agent': 'rhythm-game/1.0', Accept: 'text/html' } });
    if (r.status !== 200 && r.status !== 404) { await r.body?.cancel(); throw new Error(`HTTP ${r.status}`); }         // sem resultado, o site responde 404 com a página normal
    const parts = [];
    let size = 0;
    for await (const b of r.body) { if ((size += b.length) > this.bytes) throw new Error('página grande demais'); parts.push(b); }
    const l = parse(Buffer.concat(parts).toString('utf8'));
    if (!l) throw new Error('a página mudou');
    return l;
  }
}
