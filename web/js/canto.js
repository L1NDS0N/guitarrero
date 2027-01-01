// Cantar (#76): a ficha antes da música, o microfone durante ela e as faixas na tela. Quem julga é sing.js. Nada é gravado nem enviado. Igual a SingScreen.java.
import { Sing, sheet, range, GUESS, LEAK, QUIET } from './sing.js';
import { second } from './coro.js';
import { exit, phones } from './tuner.js';
import { context, at, latency } from './sound.js';
import { side, glow, tall, W, H } from './art.js';

const AHEAD = 3600, PAST = 1300;        // ms à vista, antes e depois de agora
/** A moldura das faixas: alto, altura e folga dos lados. Deitado, entre a botija e a balança; em pé, embaixo da letra. */
const frame = free => (tall() ? [252, Math.min(280, H - 330), 14] : [216, 130, free ? 54 : 134]);
/** Quanto a letra desce, para ficar junto das faixas. */
export const LOW = 138;
const HOLD = 250;                       // ms: a segunda voz (coro.js) espera isto por outra leitura afinada
const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };

export class Canto {
  /** free: Cantoria, só letra e faixas, sem microfone, pontos nem recorde.
   *  home: { opt, store() guarda opt, tune() abre a tela do atraso, start(música) começa, best(música) o recorde cantando, find(música, andamento, sinal) escuta a voz, level() a dificuldade, lost(texto) o microfone parou }. */
  constructor(home) {
    this.home = home; this.box = document.querySelector('#cantar');
    this.free = false; this.got = null; this.turn = null; this.sing = null; this.out = '';
    const again = () => { if (this.back) { this.back = false; this.open(this.song); } };
    document.querySelector('#afinar').addEventListener('close', again);
    this.box.addEventListener('close', () => { this.stop?.abort(); this.stop = null; });
  }
  get live() { return !!this.turn; }
  /** O atraso da voz nesta saída, em ms: o medido ou, sem medir, o palpite. */
  get late() { return this.home.opt.sing?.[this.out] ?? Math.round(latency()) + GUESS + this.home.opt.offset; }

  /** A ficha: o que é, o fone, o atraso, e começar. Sem a melodia, oferece escutar a voz da gravação. */
  async open(song) {
    this.song = song;
    this.draw();
    if (!this.box.open) this.box.showModal();
    this.out = await exit();
    if (this.box.open && !this.stop) this.draw();
  }
  draw() {
    const { opt } = this.home, s = this.song, button = (text, id, go, main) => { const b = el('button', text, main ? 'principal' : ''); b.type = 'button'; b.id = `cantar-${id}`; b.onclick = go; return b; };
    const title = el('h2', `Cantar: ${s.title}`), row = el('div', '', 'botoes'), leave = button('', 'fechar', () => this.box.close());
    title.id = 'cantar-titulo'; leave.className = 'icone fechar'; leave.setAttribute('aria-label', 'Fechar'); leave.append(el('i'));
    if (!s.melody) {
      const bar = el('progress'), say = el('p'), go = button('Escutar a voz', 'escutar', async () => {
        const mine = this.stop = new AbortController();
        go.disabled = true; bar.hidden = false;
        let why = '';
        try { await this.home.find(s, (v, what) => { bar.value = v; say.textContent = what || 'Escutando a voz'; }, mine.signal); } catch (e) { why = e.message; }
        if (this.stop !== mine) return;
        this.stop = null;
        if (why) { bar.hidden = true; go.disabled = false; say.textContent = why; } else this.draw();
      }, true);
      bar.hidden = true; say.setAttribute('role', 'status'); say.id = 'cantar-aviso';
      row.append(go);
      this.box.replaceChildren(leave, title, el('p', 'Falta a melodia: o jogo escuta a gravação e marca a altura de cada sílaba. É um rascunho, e pode errar uma ou outra. Suas notas e recordes ficam como estão.'), bar, say, row);
      return go.focus();
    }
    const late = opt.sing?.[this.out], best = this.home.best(s), start = free => () => { this.free = free; this.box.close(); this.home.start(s); }, go = button('Começar a cantar', 'comecar', start(false), true);
    const more = button(`Segunda voz quando afinar: ${opt.coro ? 'ligada' : 'desligada'}`, 'coro', () => { opt.coro = !opt.coro; this.home.store(); this.draw(); this.box.querySelector('#cantar-coro').focus(); });
    more.setAttribute('role', 'switch'); more.setAttribute('aria-checked', !!opt.coro);
    const two = s.lifts?.includes('voz');
    row.append(button('Só karaokê', 'livre', start(true)), button(late === undefined ? 'Acertar o atraso' : 'Medir de novo', 'medir', () => { this.back = true; this.box.close(); this.home.tune(); }));
    if (two) row.append(more);
    row.append(go);                                      // nas janelas, o principal fica à direita
    this.box.replaceChildren(leave, title, el('p', 'Cada faixa é uma sílaba: mais alta, mais aguda. O risco é a sua voz, e a faixa acende quando você acerta. Qualquer oitava vale.'),
      el('p', 'Use fone com fio, se tiver: sem fone, a música entra no microfone, e o Bluetooth atrasa.', 'aviso'),
      el('p', `Atraso da voz: ${late === undefined ? 'falta medir, leva dez segundos' : `${late} ms, já descontado`}. Só karaokê: sem microfone nem pontos.`),
      el('small', `${best ? `No ${this.home.level()}, seu recorde cantando é ${best.score.toLocaleString('pt-BR')}. ` : ''}O microfone só ouve durante a música. Nada é gravado nem sai do aparelho.`), row);
    go.focus();
  }

  /** Abre o microfone. Devolve por que não deu, ou ''. robot: canta sozinho, sem microfone. */
  async ready(robot) {
    this.shut();
    const me = this.turn = {}, c = context();
    this.robot = robot;
    if (robot || this.free) return '';
    try {
      this.out = await exit();
      // Sem fone, o navegador tira do microfone o que ele mesmo toca. O resto da limpeza entorta a nota
      const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: !phones(this.out), noiseSuppression: false, autoGainControl: false } });
      if (me !== this.turn) { s.getTracks().forEach(t => t.stop()); return 'Parado.'; }
      this.got = s;
      s.getAudioTracks()[0].onended = () => { if (this.got === s) { this.shut(); this.home.lost('O microfone parou.'); } };
      await c.audioWorklet.addModule(new URL('tap-worklet.js', import.meta.url));
      this.out = await exit();                              // agora, com o sim, o navegador diz o nome
      if (me !== this.turn) return 'Parado.';
      this.from = c.createMediaStreamSource(s); this.node = new AudioWorkletNode(c, 'escuta', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
      this.node.port.onmessage = ({ data: { end, pcm } }) => { if (me === this.turn && this.on) this.sing.listen(pcm, pcm.length, c.sampleRate, at(end)); };
      this.from.connect(this.node).connect(c.destination);  // ligado à saída, mudo, só para o navegador não o deixar parado
      return '';
    } catch (e) {
      if (me !== this.turn) return 'Parado.';
      console.warn(`microfone: ${e.message}`);
      this.shut();
      return e.name === 'NotAllowedError' ? 'O microfone foi negado. Libere nas permissões e tente de novo.' : 'Não achei um microfone livre neste aparelho.';
    }
  }
  /** Fecha o microfone já. */
  shut() {
    this.turn = null; this.on = false; this.home.hush();
    this.got?.getTracks().forEach(t => t.stop()); this.got = null;
    this.from?.disconnect(); this.node?.disconnect(); this.from = this.node = null;
    this.sing?.rest();
  }

  /** As notas da música para game.js. */
  notes(chart) { return { ...chart, notes: chart.notes.map(() => sheet(chart.melody, chart.beats, chart.bars)) }; }
  play(chart, diff) {
    this.sing = new Sing(chart.melody, diff, this.late, phones(this.out) ? QUIET : LEAK);
    this.range = range(chart.melody); this.by = second(chart.melody, chart.chords ?? []);
  }
  /** all: acabou a música. */
  step(now, play, all) { if (this.free) return this.sing.guide(now, play); this.on = !all; if (this.robot && this.turn) this.sing.robot(now); this.sing.step(now, play, all); }

  /** De quantos semitons é a segunda voz agora: só com a pessoa afinada; 0 é nenhuma. */
  other(now) {
    const { sing } = this, last = sing.trail[sing.trail.length - 1];
    if (this.free || !this.on || !last?.[2] || now - sing.heard > sing.lag + HOLD) return 0;
    let i = -1; while (i + 1 < sing.notes.length && sing.notes[i + 1].ms <= now + 30) i++;
    return i < 0 || now > sing.notes[i].end + HOLD ? 0 : this.by[i];
  }

  /** As faixas, no lugar da esteira: o tempo corre para a esquerda, e o risco da voz acaba perto da linha de agora. */
  paint(c, play, now, speed) {
    const { sing } = this, [top, high, edge] = frame(this.free), x0 = edge - side(), x1 = W + side() - edge, [lo, hi] = this.range, one = (high - 12) / (hi - lo), ahead = AHEAD / speed, k = (x1 - x0) / (ahead + PAST), here = x0 + PAST * k;
    const X = ms => here + (ms - now) * k, shake = play.susto ? Math.sin(now / 45) * 5 : 0, Y = n => shake + top + high - 6 - (Math.max(lo, Math.min(hi, n)) - lo) * one, thick = Math.max(6, Math.min(11, one * 1.6));
    const bar = (a, b, y, h, color) => { const l = Math.max(x0, X(a)), r = Math.min(x1, X(b)); if (r > l) { c.fillStyle = color; c.beginPath(); c.roundRect(l, y - h / 2, r - l, h, Math.min(h / 2, (r - l) / 2)); c.fill(); } };
    c.fillStyle = '#1a100e'; c.fillRect(x0 - 3, top - 3, x1 - x0 + 6, high + 6);
    c.fillStyle = '#ba8648'; c.fillRect(x0 - 2, top - 2, x1 - x0 + 4, high + 4);
    c.fillStyle = play.spOn ? '#132440' : '#241828'; c.fillRect(x0, top, x1 - x0, high);
    c.fillStyle = 'rgba(243,222,171,.09)'; for (let t = Math.ceil(lo / 2) * 2; t < hi; t += 2) c.fillRect(x0, Y(t), x1 - x0, 1);
    c.fillStyle = 'rgba(255,233,192,.10)'; c.fillRect(x0, top, here - x0, high);
    c.fillStyle = 'rgba(255,233,192,.75)'; c.fillRect(here - 1, top, 2, high);
    sing.notes.forEach((n, i) => {
      if (n.end < now - PAST || n.ms > now + ahead) return;
      const star = !this.free && play.notes[i].flags & 2, y = n.tall ? Y(n.tall) : top + high / 2, h = n.tall ? thick : 40;       // falado: uma faixa larga, sem altura
      bar(n.ms + 6, n.end - 6, y, h + 3, 'rgba(12,6,8,.8)');
      bar(n.ms + 8, n.end - 8, y, h, n.st === 2 ? '#6a5a5c' : n.tall ? star ? '#5f9fd8' : '#c98a3a' : 'rgba(201,138,58,.45)');
      for (const [a, b] of n.lit) bar(Math.max(a, n.ms + 8), Math.min(b, n.end - 8), y, h, play.spOn || star ? '#bfe9ff' : '#ffe27a');
      if (!n.tall && (n.end - n.ms) * k > 40 && X(n.ms) > x0) { c.font = '13px "Germania One"'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffecc4'; c.fillText('fale', X(n.ms) + 10, y); }
    });
    if (play.breu) { c.fillStyle = `rgba(6,4,14,${0.96 * Math.min(1, play.breu / 500)})`; c.fillRect(here + 26, top, x1 - here - 26, high); }      // feitiço do duelo: só se vê a sílaba de agora
    let was;
    c.lineCap = 'round';
    for (const [width, color, want] of [[5.4, '#140806'], [2.8, '#ff8a5a', false], [2.8, '#fffbe8', true]]) {      // o contorno escuro primeiro, inteiro; depois a linha, fora e dentro da nota
      was = null; c.lineWidth = width; c.strokeStyle = color; c.beginPath();
      for (const [ms, tall, good] of sing.trail) {
        const x = X(ms), y = Y(tall);
        if (Number.isNaN(tall) || x < x0) { was = null; continue; }
        if (was && x - was[0] < 2) continue;                // uma leitura por ponto da tela basta
        if (was && Math.abs(y - was[1]) < 6 * one && (want === undefined || want === good)) { c.moveTo(...was); c.lineTo(x, y); }
        was = [x, y];
      }
      c.stroke();
    }
    c.lineCap = 'butt';
    if (was && sing.heard - sing.trail.at(-1)[0] < 60) { const good = sing.trail.at(-1)[2]; c.globalCompositeOperation = 'lighter'; glow(c, ...was, good ? 20 : 12, good ? '255,200,90' : '255,120,80', 0.8); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff'; c.beginPath(); c.arc(...was, 3.4, 0, 7); c.fill(); }
  }
}
