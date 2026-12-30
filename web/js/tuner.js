// Tela "Afinar a voz", um teste do canto (#76): a nota da voz ao vivo, um alvo e o atraso do microfone. Nada é gravado nem enviado. Igual a TunerScreen.java.
// O atraso guardado é o caminho inteiro, do relógio de áudio à volta pelo microfone: quem for julgar o canto conta com ctx.currentTime, sem descontar latency() de sound.js.
import { Pitch, Trail, advice, name, off, tone } from './pitch.js';
import { Lag, clicks, END, LEAST, MOST } from './lag.js';

const LOW = 60;                                             // o alvo soa entre o dó 4 e o si 4
const BLUE = /blue|airpods|buds|hands-?free|sem fio|wireless/i;
/** Por onde o som sai: é por saída que o atraso fica guardado. Só alguns navegadores dizem, e só depois do sim ao microfone. */
export async function exit() {
  const all = await navigator.mediaDevices.enumerateDevices().catch(() => []), l = all.filter(d => d.kind === 'audiooutput'), d = l.find(d => d.deviceId === 'default') ?? l[0];
  return (d?.label ?? '').replace(/^(Default|Padrão) - /, '').slice(0, 80);
}
export const phones = out => BLUE.test(out) || /head|fone|ear/i.test(out);
export const able = () => !!(globalThis.isSecureContext && globalThis.AudioWorkletNode && navigator.mediaDevices?.getUserMedia);

/** home: opt e store das opções, held() por que não dá para abrir o microfone agora ou '', quiet(sim) cala a fogueira do menu, que entraria no microfone. */
export function tunerScreen({ opt, store, held, quiet }) {
  const $ = s => document.querySelector(s), box = $('#afinar'), trail = new Trail();
  const el = (tag, text = '', id = '') => { const e = document.createElement(tag); e.textContent = text; if (id) e.id = `afinar-${id}`; return e; };
  const button = (text, id, go, main) => { const b = el('button', text, id); b.type = 'button'; b.className = main ? 'principal' : ''; b.onclick = go; return b; };
  const canvas = el('canvas', '', 'risco'), note = el('strong', '', 'nota'), cents = el('small', '', 'quanto'), tip = el('p', '', 'recado'), aim = el('output', '', 'alvo'), late = el('output', '', 'ms'), range = el('input', '', 'atraso'), where = el('p', '', 'saida'), say = el('p', '', 'aviso');
  let target = 9, out = '', turn = null, ctx = null, got = null, pitch = null, lag = null, from = 0, heard = 0, deaf = 0, before = false, blue = false;
  let measuring = false;
  opt.sing ??= {};                                          // { saída: ms }

  canvas.setAttribute('aria-hidden', 'true'); say.setAttribute('role', 'status');
  Object.assign(range, { type: 'range', min: LEAST, max: MOST, step: 5 });
  const mic = button('', 'ligar', () => { if (turn) shut(); else listen(); }, true), test = button('', 'medir', () => { if (measuring) shut(); else measure(); }), sample = button('Ouvir o alvo', 'ouvir', () => listenTo(tone, LOW + target));
  const row = el('div'), voice = el('div', '', 'voz'), label = el('label', 'Atraso da voz '), title = el('h2', 'Afinar a voz (teste)', 'titulo'), less = button('<', 'antes', () => { target = (target + 11) % 12; draw(); }), more = button('>', 'depois', () => { target = (target + 1) % 12; draw(); });
  less.setAttribute('aria-label', 'Alvo mais grave'); more.setAttribute('aria-label', 'Alvo mais agudo');
  row.className = 'botoes'; label.htmlFor = range.id; label.append(late);
  row.append(less, aim, more, sample); voice.append(note, cents, tip);
  const end = button('', 'fechar', () => { shut(); box.close(); }); end.className = 'icone fechar'; end.setAttribute('aria-label', 'Fechar'); end.append(el('i')); title.tabIndex = -1; title.autofocus = true;
  box.append(end, title, mic, el('small', 'Só ouve enquanto está ligado. Nada é gravado nem sai do aparelho.'), canvas, voice, row, label, range, test, where, say);
  range.oninput = () => keep(+range.value);

  /** Fecha o microfone já. */
  function shut(why = '') {
    turn = null; measuring = false; lag = pitch = null;
    got?.getTracks().forEach(t => t.stop()); got = null;
    ctx?.close(); ctx = null;
    trail.dots = []; say.textContent = why;
    draw();
  }
  async function listen() {
    const why = held();
    if (why) return shut(why);
    say.textContent = ''; heard = deaf = 0; pitch = null;
    const me = turn = {}, c = ctx = new AudioContext({ latencyHint: 'interactive' });      // no toque: depois da pergunta, o iPhone já não deixa
    draw();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });      // o som como ele é: a limpeza apaga os estalos e entorta a nota
      if (me !== turn) return s.getTracks().forEach(t => t.stop());        // desistiu enquanto o navegador perguntava
      got = s;
      s.getAudioTracks()[0].onended = () => { if (got === s) shut('O microfone parou.'); };
      await c.resume();
      await c.audioWorklet.addModule(new URL('tap-worklet.js', import.meta.url));
      await look();
      if (me !== turn) return;
      const node = new AudioWorkletNode(c, 'escuta', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
      node.port.onmessage = e => { if (me === turn) hear(e.data); };
      c.createMediaStreamSource(s).connect(node).connect(c.destination);   // ligado à saída, mudo, só para o navegador não o deixar parado
      requestAnimationFrame(tick);
    } catch (e) {
      if (me !== turn) return;
      console.warn(`microfone: ${e.message}`);
      shut(e.name === 'NotAllowedError' ? 'O microfone foi negado. Libere nas permissões e toque de novo.' : 'Não achei um microfone livre neste aparelho.');
    }
  }
  function hear({ end, pcm }) {
    if (!measuring) { pitch ??= new Pitch(ctx.sampleRate); pitch.feed(pcm, pcm.length, (ms, n) => { heard = ms; trail.push(ms, ms < deaf ? NaN : n); }); return; }
    if (!lag) { lag = new Lag(ctx.sampleRate); from = play(clicks(ctx.sampleRate)); }       // só agora: a pergunta do microfone pode ter demorado
    const at = (end - from) * 1000;
    lag.add(pcm, pcm.length, at);
    if (at < END) return;
    const ms = lag.result(), was = out, how = blue || phones(out);
    measuring = false; lag = pitch = null;
    look().then(() => {
      const text = was !== out ? 'A saída de som mudou no meio. Meça de novo.' : ms === null ? `Não ouvi os estalos. Aumente o volume, faça silêncio e tente de novo.${how ? ' De fone, encoste um lado dele no microfone.' : ''}` : `Medido: ${ms} ms.`;
      if (was === out && ms !== null) keep(ms);
      if (!before) shut(text); else { say.textContent = text; draw(); }
    });
  }
  function measure() { before = !!turn; measuring = true; lag = null; heard = deaf = 0; trail.dots = []; say.textContent = ''; if (turn) draw(); else listen(); }
  function play(pcm) {
    const b = ctx.createBuffer(1, pcm.length, ctx.sampleRate), s = ctx.createBufferSource(), at = ctx.currentTime + 0.1;
    b.copyToChannel(pcm, 0); s.buffer = b; s.connect(ctx.destination); s.start(at);
    return at;
  }
  function listenTo(make, n) {
    if (ctx) { deaf = heard + 1500; play(make(ctx.sampleRate, n)); return; }
    const c = new AudioContext(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), s = c.createBufferSource();      // sem microfone aberto: toca e fecha
    b.copyToChannel(make(c.sampleRate, n), 0); s.buffer = b; s.connect(c.destination); s.onended = () => c.close(); s.start();
  }

  /** Sem saber por onde o som sai, há um atraso só. */
  async function look() {
    out = await exit();
    blue = BLUE.test(`${out} ${got?.getAudioTracks()[0]?.label ?? ''}`);
    draw();
  }
  function keep(ms) { opt.sing[out] = Math.max(LEAST, Math.min(MOST, ms)); store(); draw(); }

  function draw() {
    const known = opt.sing[out], now = trail.now(), d = off(now, target), c = Math.round((now - Math.floor(now + 0.5)) * 100);
    mic.textContent = turn ? 'Desligar o microfone' : 'Ligar o microfone'; mic.className = turn ? '' : 'principal';
    test.textContent = measuring ? 'Parar' : 'Medir com estalos';
    sample.disabled = range.disabled = measuring;
    aim.textContent = `Alvo: ${name(target)}`;
    late.textContent = known === undefined ? 'sem medida' : `${known} ms`; range.value = known ?? 0; range.setAttribute('aria-valuetext', late.textContent);
    where.textContent = `${out ? `Saída: ${out}. ` : ''}${blue ? 'Fone Bluetooth atrasa mais, e o atraso varia. Com fio é melhor.' : out ? '' : 'Se usar fone, prefira um com fio: o Bluetooth atrasa mais, e o atraso varia.'}`;
    const none = Number.isNaN(now);
    note.textContent = none ? '' : name(now);
    cents.textContent = none ? '' : c ? `${Math.abs(c)} centésimos ${c > 0 ? 'acima' : 'abaixo'}` : 'em cheio';
    tip.textContent = none ? (!turn ? 'Ligue o microfone e cante.' : measuring ? 'Ouvindo os estalos...' : 'Cante uma nota. Qualquer oitava vale.') : advice(d);
    paint();
  }
  /** O risco do que se cantou: o alvo no meio, seis semitons para cada lado, em qualquer oitava. */
  function paint() {
    const k = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k), g = canvas.getContext('2d'), one = h / 12;
    if (!w) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.fillStyle = '#2a1c30'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(243, 222, 171, .13)'; for (let i = 1; i < 12; i++) g.fillRect(0, i * one, w, k);
    g.fillStyle = 'rgba(240, 176, 48, .4)'; g.fillRect(0, h / 2 - one / 2, w, one);
    const end = trail.dots.at(-1)?.[0];
    let px = 0, py = 0, was = false;
    g.lineWidth = 3 * k; g.lineCap = 'round';
    for (const [ms, n] of trail.dots) {
      if (Number.isNaN(n)) { was = false; continue; }
      const d = off(n, target), x = w - (end - ms) / Trail.SPAN * w, y = h / 2 - d * one;
      if (was && Math.abs(y - py) < h / 2) { g.strokeStyle = Math.abs(d) <= 0.5 ? '#ffd060' : '#ff8a5a'; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); }
      px = x; py = y; was = true;
    }
  }
  let ticking = false;
  function tick() {
    if (ticking) return;
    ticking = true;
    const go = () => { if (!turn) { ticking = false; return; } if (held()) return box.close(); draw(); requestAnimationFrame(go); };
    go();
  }

  const open = () => { quiet(true); say.textContent = ''; box.showModal(); look(); };
  $('#abrir-afinar').onclick = () => { $('#opcoes').close(); open(); };
  box.addEventListener('close', () => { shut(); quiet(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && turn) shut('O microfone foi desligado quando você saiu daqui.'); });
  navigator.mediaDevices.addEventListener?.('devicechange', () => { if (box.open && !measuring) look(); });
  return open;
}
