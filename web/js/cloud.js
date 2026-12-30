// Guardar o progresso na conta sem senha: chave deste aparelho, envio agrupado e junção (pack.js). Igual a Cloud.java; o servidor está em server/accounts.js.
// A chave mora em localStorage.guitarreroConta, vai só no cabeçalho Authorization e nunca entra em endereço, registro ou aviso.
import { clean, empty, merge, text } from './pack.js';

export const SETTINGS = 'name pic vfx diff lanes speed vvol bar lyrics chords tint strings silent buzz hum cry wide split slide tie moon arrow pulls vroom vduck'.split(' ');     // os que valem em qualquer aparelho; conferido com server/pack.js
const PLACE = 'guitarreroConta', WAIT = 75000, SOON = 20000, LONGEST = 15 * 60000;       // o servidor gratuito leva até um minuto para acordar
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', random = n => crypto.getRandomValues(new Uint8Array(n));
const newKey = () => btoa(String.fromCharCode(...random(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const newDevice = () => Array.from(random(6), (x, i) => 'abcdefghijklmnopqrstuvwxyz234567'[i ? x & 31 : x % 26]).join('');
export const newRescue = () => Array.from(random(28), x => ALPHABET[x & 31]).join('').replace(/.{4}(?=.)/g, '$&-');
const WHY = {
  rede: 'Sem conexão com o servidor. Tente de novo daqui a pouco.', calma: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.', codigo: 'Este código não vale. Peça outro no outro aparelho: ele dura 5 minutos e serve uma vez.',
  aparelhos: 'Esta conta já tem 8 aparelhos. Desligue um deles.', cheio: 'O servidor está cheio agora. Tente mais tarde.', chave: 'Este aparelho foi desligado da conta. Seu progresso continua aqui.', versao: 'Atualize o jogo para continuar guardando.',
};
export const why = e => WHY[e?.code] ?? 'Não deu para guardar agora. Seu progresso continua neste aparelho.';
const fail = code => Object.assign(new Error(code), { code });

export class Cloud {
  /** read() e write(pacote) ligam aos dados do jogo; busy(): partida em andamento, não mexer em nada; change(): a tela mudou. */
  constructor({ url, read, write, busy, change }) {
    Object.assign(this, { url: url.replace(/\/$/, ''), read, write, busy, change });
    this.said = ''; this.info = {}; this.fails = 0; this.late = true;                      // late: o que veio de fora ainda não foi posto no jogo
    this.s = this.#load();
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(); });
    if (this.s) this.#plan(1500);
  }
  get on() { return !!this.s; }
  /** A chave deste aparelho, para se apresentar a quem joga pela internet (gente.js); nunca vai para a tela nem para um endereço. */
  get key() { return this.s?.key ?? null; }
  /** Os recordes foram apagados com a conta desligada: o pedido que ficou sem resposta não os leva quando for refeito. */
  forget() { if (this.next) delete this.next.pack.best; }

  #load() { try { const s = JSON.parse(localStorage[PLACE]); return s?.key && s.pack ? { ...s, pack: clean(s.pack), last: s.last ?? {} } : null; } catch { return null; } }
  #save() { try { localStorage[PLACE] = JSON.stringify(this.s); } catch { /* sem espaço: fica na memória até fechar */ } }
  #off(said) { this.s = null; this.said = said; clearTimeout(this.timer); this.timer = 0; try { delete localStorage[PLACE]; } catch { /* navegação privada */ } this.change(); }
  #draft() { return this.s ?? (this.next ??= { key: newKey(), dev: newDevice(), rev: 0, pack: empty(), last: {}, dirty: false, skew: 0, at: 0 }); }

  /* ------------------------------------------------ o que mudou aqui */

  /** Compara os ajustes com os da última vez: o que mudou leva a hora de agora. Recorde e dica já vista só somam. */
  #collect(s = this.s) {
    const got = this.read(), before = text(s.pack), now = Date.now() + s.skew, set = s.pack.set ??= {};
    // Sem lembrança do ajuste mas com ele na conta (jogo recém-atualizado): vale o da conta
    for (const k of SETTINGS) if (got.set[k] !== undefined && got.set[k] !== s.last[k] && (k in s.last || !set[k])) { s.last[k] = got.set[k]; set[k] = [got.set[k], Math.max(now, (set[k]?.[1] ?? 0) + 1)]; }
    s.pack = merge(s.pack, { v: 1, best: got.best, seen: got.seen, got: got.got, car: got.car });
    if (text(s.pack) !== before) { s.dirty = true; return true; }
    return false;
  }
  #put() {
    this.#collect();                                       // o que mudou aqui e ainda não foi visto, antes de escrever por cima
    this.late = false; this.putting = true;
    try { this.write(this.s.pack); } finally { this.putting = false; }
    Object.assign(this.s.last, this.read().set);
    this.#save();
  }
  /** Algo pode ter mudado. now: fim de partida, manda já; senão espera um pouco e junta tudo num envio só. */
  touch(now = false) {
    if (!this.s || this.putting || this.busy()) return;
    if (this.late) this.#put();
    if (this.#collect()) this.#save();
    if (this.s.dirty) this.#plan(now ? 0 : SOON);
  }
  #plan(ms) {
    const at = Date.now() + ms;
    if (this.timer && this.due <= at) return;
    clearTimeout(this.timer);
    this.due = at;
    this.timer = setTimeout(() => { this.timer = 0; if (this.busy()) return this.#plan(30000); this.touch(); this.sync(); }, ms);
  }
  /** A página está saindo: vai o que falta, sem esperar. */
  flush() { if (!this.s) return; if (this.#collect()) this.#save(); if (this.s.dirty) this.sync(true); }

  /* ------------------------------------------------ rede */

  async #call(what, body, key, leaving = false) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT);
    let r, m;
    try {
      r = await fetch(`${this.url}/conta/${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body),
        credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', keepalive: leaving, signal: stop.signal });
      m = await r.json();
    } catch { throw fail('rede'); } finally { clearTimeout(t); }
    if (m.pack && m.pack.v !== 1) throw fail('versao');
    if (!r.ok && !(r.status === 409 && m.pack)) throw fail(m.err);
    if (m.devices) this.info = { devices: m.devices, rescue: m.rescue };
    return { ...m, ok: r.ok };
  }
  #take(s, r) {
    this.#collect(s);
    s.rev = r.rev; s.skew = r.now - Date.now();
    s.pack = merge(s.pack, r.pack);
    s.dirty = text(s.pack) !== text(r.pack);
    this.late = true;
  }
  /** Lê uma vez por visita e grava se há o que gravar. Se outro aparelho gravou antes, junta e tenta de novo. */
  async sync(leaving = false) {
    const s = this.s;
    if (!s || this.running) return;
    this.running = true; this.said = 'Guardando...'; this.change();
    try {
      for (let i = 0; i < 6 && this.s === s; i++) {
        if (!this.met) {
          const r = await this.#call('ler', { rev: s.rev }, s.key, leaving);
          if (this.s !== s) return;
          this.met = true;
          if (r.pack) this.#take(s, r); else s.skew = r.now - Date.now();
          this.touch();
        }
        if (!s.dirty) break;
        const sent = text(s.pack), r = await this.#call('gravar', { rev: s.rev, pack: JSON.parse(sent) }, s.key, leaving);
        if (this.s !== s) return;
        if (r.ok) { s.rev = r.rev; s.dirty = text(s.pack) !== sent; } else { this.#take(s, r); this.touch(); }
      }
      s.at = Date.now(); this.fails = 0; this.said = '';
      this.#save();
    } catch (e) {
      if (this.s !== s) return;
      if (e.code === 'chave') this.#off(why(e));
      else { this.said = e.code === 'rede' ? 'Sem conexão agora. Guardo assim que der.' : why(e); this.#save(); if (e.code !== 'versao') this.#plan(Math.min(LONGEST, 60000 * 2 ** this.fails++)); }
    } finally { this.running = false; this.change(); }
    if (this.s?.dirty && !this.timer && !this.fails) this.#plan(SOON);
  }

  /* ------------------------------------------------ o que a pessoa pede; o erro sai com code, para why() */

  async #enter(what, body, yields) {
    const s = this.#draft();
    this.said = '';
    this.#collect(s);
    if (yields) for (const x of Object.values(s.pack.set)) x[1] = 0;                        // aparelho que chega: valem os ajustes da conta
    let r;
    this.entering = true;                                  // um pedido de conta no ar: os recordes já foram nele
    try { r = await this.#call(what, body(s), s.key); } catch (e) { if (e.code !== 'rede') this.next = null; throw e; } finally { this.entering = false; }      // sem resposta: a mesma chave tenta de novo, e não nasce outra conta
    this.next = null; this.s = s; this.met = true; this.fails = 0; this.said = '';
    s.at = Date.now();
    this.late = false;
    if (r.pack) this.#take(s, r); else { s.rev = r.rev; s.skew = r.now - Date.now(); s.dirty = false; }
    this.#save();
    this.touch(true);
    this.change();
  }
  create() { return this.#enter('nova', s => ({ pack: s.pack }), false); }
  join(code) { return this.#enter('ligar', () => ({ code }), true); }
  async #ask(what, body = {}) {
    const s = this.s;
    try { return await this.#call(what, body, s.key); } catch (e) { if (e.code === 'chave' && this.s === s) this.#off(why(e)); throw e; }
  }
  code() { return this.#ask('codigo'); }
  async rescue() { const key = newRescue(); await this.#ask('recuperacao', { key }); this.info.rescue = true; return key; }
  async alone() { await this.#ask('outros'); this.info = { devices: 1, rescue: false }; }
  async leave() { await this.#ask('desligar'); this.#off('Este aparelho foi desligado da conta. Seu progresso continua aqui.'); }
  async erase() { await this.#ask('apagar'); this.#off('Conta apagada. Seu progresso continua neste aparelho.'); }
}
