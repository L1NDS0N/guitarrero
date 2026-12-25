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
  }

  get open() { return this.ws?.readyState === 1; }
  /** Hora do servidor; hold: durante a partida, corrigida aos poucos. */
  now(hold) { return this.clock.now(performance.now(), hold); }
  ping() { this.send({ t: 'ping', c: performance.now() }); }

  connect() {
    if (this.ws && this.ws.readyState < 2) return;
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => {
      if (this.room) this.send({ t: 'join', name: this.name, room: this.room.room, key: this.room.key });
      this.queue.splice(0).forEach(m => this.send(m));
      if (!this.room) this.clock.clear();
      for (let i = 0; i < 6; i++) setTimeout(() => ws === this.ws && this.ping(), i * 150);
      clearInterval(this.beat);
      this.beat = setInterval(() => this.room && this.ping(), 2000);     // na sala, o relógio segue sendo conferido
      this.on('open');
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'pong') return this.clock.add(m.c, m.s, performance.now());
      if (m.t === 'room') { if (this.lostAt) { this.lostAt = 0; this.on('back'); } this.room = { room: m.room, key: m.key }; }
      if (m.t === 'err' && m.code === 'sala') this.room = null;
      this.on(m.t, m);
    };
    ws.onclose = e => {
      if (ws !== this.ws) return;
      this.ws = null;
      clearInterval(this.beat);
      const failed = !this.room || e.code >= 4000;
      if (failed) { this.room = null; this.lostAt = 0; this.queue = []; return this.on('lost'); }
      this.lostAt ||= Date.now();
      if (Date.now() - this.lostAt > 20000) { this.room = null; this.lostAt = 0; return this.on('lost'); }
      setTimeout(() => this.room && this.connect(), 1200);
    };
  }

  send(m) { if (this.open) this.ws.send(JSON.stringify(m)); }
  ask(m) { if (this.open) this.send(m); else { this.queue.push(m); this.connect(); } }   // espera o servidor acordar
  enter(m) { this.leave(); this.name = m.name; this.ask(m); }
  leave() { if (this.room) this.send({ t: 'leave' }); this.room = null; }
}
