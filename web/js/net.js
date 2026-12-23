// Conexão com o servidor das salas e do ranking (protocolo em server/README.md).
export class Net {
  constructor(url, on) {
    this.url = url.replace(/^http/, 'ws');
    this.on = on;                 // on(tipo, mensagem); além das do servidor: 'open', 'lost' e 'back'
    this.offset = 0;              // relógio do servidor - Date.now()
    this.rtt = Infinity;
    this.room = null;             // {room, key} para voltar depois de uma queda
    this.name = '';
    this.queue = [];
  }

  get open() { return this.ws?.readyState === 1; }
  now() { return Date.now() + this.offset; }

  connect() {
    if (this.ws && this.ws.readyState < 2) return;
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => {
      if (this.room) this.send({ t: 'join', name: this.name, room: this.room.room, key: this.room.key });
      this.queue.splice(0).forEach(m => this.send(m));
      this.rtt = Infinity;
      for (let i = 0; i < 6; i++) setTimeout(() => ws === this.ws && this.send({ t: 'ping', c: Date.now() }), i * 150);
      this.on('open');
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'pong') {       // a resposta mais rápida é a que melhor acerta o relógio
        const rtt = Date.now() - m.c;
        if (rtt < this.rtt) { this.rtt = rtt; this.offset = m.s + rtt / 2 - Date.now(); }
        return;
      }
      if (m.t === 'room') { if (this.lostAt) { this.lostAt = 0; this.on('back'); } this.room = { room: m.room, key: m.key }; }
      if (m.t === 'err' && m.code === 'sala') this.room = null;
      this.on(m.t, m);
    };
    ws.onclose = e => {
      if (ws !== this.ws) return;
      this.ws = null;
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
