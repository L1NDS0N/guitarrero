// Endereços de STUN e TURN para a ligação direta entre os dois aparelhos (voz e placar).
// As credenciais do TURN são temporárias, feitas aqui; a chave fica só nas variáveis de ambiente.
const TTL = 6 * 3600, KEEP = 3600e3;

export class Ice {
  constructor({ env = process.env, get = fetch } = {}) {
    this.get = get;
    this.id = env.CLOUDFLARE_TURN_KEY_ID ?? '';
    this.token = env.CLOUDFLARE_TURN_API_TOKEN ?? '';
    this.base = env.TURN_API ?? 'https://rtc.live.cloudflare.com/v1/turn/keys';
    this.stun = [{ urls: (env.STUN_URLS || 'stun:stun.cloudflare.com:3478').split(',').map(s => s.trim()) }];
  }

  /** Uma credencial por sala, reaproveitada por uma hora. Sem TURN, ou com ele fora do ar, só STUN. */
  async for(room) {
    if (!this.id || !this.token) return { turn: false, servers: this.stun };
    if (!room.ice || Date.now() - room.ice.at > KEEP) room.ice = { at: Date.now(), wait: this.#ask() };
    try { return { turn: true, servers: await room.ice.wait }; }
    catch (e) {
      console.error('turn:', e.message);
      room.ice = null;
      return { turn: false, servers: this.stun };
    }
  }

  async #ask() {
    const r = await this.get(`${this.base}/${this.id}/credentials/generate-ice-servers`, {
      method: 'POST', signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    // A porta 53 é barrada pelos navegadores e só atrasa a ligação
    const l = (await r.json()).iceServers.map(s => ({ ...s, urls: [s.urls].flat().filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
    if (!l.some(s => s.credential)) throw new Error('resposta sem credencial');
    return l;
  }
}
