// Conexão com o servidor das salas e do ranking (protocolo em server/README.md).
import { SyncClock } from './sync.js';
export class Net {
  constructor(url, on) {
    this.url = url.replace(/^http/, 'ws');
    this.on = on;                 // on(tipo, mensagem); além das do servidor: 'open', 'lost' e 'back'
    this.clock = new SyncClock();
    this.room = null;             // {room, key} para voltar depois de uma queda
    this.name = '';
    this.queue = [];
    this.hello = () => null;      // quem é a pessoa na lista de quem joga pela internet (gente.js): vai antes de tudo, a cada conexão
    this.watch = null;            // o pedido que acompanha o torneio da semana, com a tela dele aberta ou uma tentativa em andamento
    this.cup = null;              // {name, pic, code, key}: o lugar no torneio entre amigos, para voltar depois de uma queda
  }

  get open() { return this.ws?.readyState === 1; }
  /** Hora do servidor; hold: durante a partida, corrigida aos poucos. */
  now(hold) { return this.clock.now(performance.now(), hold); }
  ping() { this.send({ t: 'ping', c: performance.now() }); }

  connect() {
    if (this.ws && this.ws.readyState < 2) return;
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => {
      const me = this.hello();
      if (me) this.send(me);
      if (this.room) this.send({ t: 'join', name: this.name, room: this.room.room, key: this.room.key });
      if (this.cup) this.send({ t: 'cup-enter', ...this.cup });
      if (this.watch) this.send(this.watch);
      this.queue.splice(0).forEach(m => this.send(m));
      if (!this.room) this.clock.clear();
      for (let i = 0; i < 6; i++) setTimeout(() => ws === this.ws && this.ping(), i * 150);
      clearInterval(this.beat);
      this.beat = setInterval(() => (this.room || this.cup) && this.ping(), 2000);     // na sala, o relógio segue sendo conferido
      this.on('open');
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'pong') return this.clock.add(m.c, m.s, performance.now());
      if (m.t === 'room') { if (this.lostAt) { this.lostAt = 0; this.on('back'); } this.room = { room: m.room, key: m.key }; }
      if (m.t === 'cup' || m.t === 'week') this.lostAt = 0;
      if (m.t === 'err' && m.code === 'sala') this.room = null;
      this.on(m.t, m);
    };
    ws.onclose = e => {
      if (ws !== this.ws) return;
      this.ws = null;
      clearInterval(this.beat);
      const cup = this.cup || this.watch, failed = !this.room && !cup || e.code >= 4000, patience = cup ? 120000 : 20000;      // no torneio, dá tempo de o servidor reiniciar
      if (failed) { this.room = this.cup = null; this.watch = null; this.lostAt = 0; this.queue = []; return this.on('lost'); }
      this.lostAt ||= Date.now();
      if (Date.now() - this.lostAt > patience) { this.room = this.cup = null; this.watch = null; this.lostAt = 0; return this.on('lost'); }
      setTimeout(() => (this.room || this.cup || this.watch) && this.connect(), 1200);
    };
  }

  send(m) { if (this.open) this.ws.send(JSON.stringify(m)); }
  ask(m) { if (this.open) this.send(m); else { this.queue.push(m); this.connect(); } }   // espera o servidor acordar
  enter(m) { this.leave(); this.name = m.name; this.ask(m); }
  leave() { if (this.room) this.send({ t: 'leave' }); this.room = null; }
}
