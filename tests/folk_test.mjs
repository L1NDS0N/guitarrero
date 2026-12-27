// Quem joga pela internet: o que o jogo guarda de cada mensagem e as falas da tela. O roteiro é o que Folk.java repete.
//   node tests/folk_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Papo, QUICK } from '../web/js/papo.js';
import { Folk, friendButton, line, pal, people, record, secs, status } from '../web/js/folk.js';

const STATES = ['no', 'asked', 'asks', 'yes'], WHY = ['recusou', 'demora', 'saiu', 'tocando', 'desistiu', 'aceito', 'nova'];
/** O estado em texto, na mesma ordem dos dois lados. */
export const dump = f => [f.id, f.show, f.chat, f.total, f.news,
  (f.list ?? ['-']).map(p => p.id ? [p.id, line(p)] : p),
  f.friends.map(p => [p.id, p.state, p.online, p.busy, p.news, pal(p)]), f.blocked.map(p => p.name),
  f.who && [f.who.id, f.who.friend, friendButton(f.who.friend), record(f.who), status(f.who)],
  f.talk && [f.talk.id, f.talk.off, f.talk.list.map(m => [m.n, m.me, m.text]), f.talk.wait.map(w => [w.text, w.c])],
  f.dare && [f.dare.id, f.dare.name, f.dare.diff, f.dare.until], f.mine && [f.mine.id, f.mine.name, f.mine.until], people(f.total, f.show)];
/** Chat da sala: o mesmo, com um roteiro próprio. */
export const room = (p, now) => [p.on, p.others, p.news, p.list.map(m => [m.n, m.me, m.name, m.text]), p.bubble(now)?.text ?? null, p.label(), p.hint(1), p.hint(2), p.hint(3)];
export function chat() {
  let seed = 9;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; }, p = new Papo(), steps = [];
  for (let k = 0, now = 0; k < 600; k++, now += rnd(4000)) {
    const open = !rnd(4), m = [{ t: 'papo-on', on: !!rnd(5), others: rnd(3) }, { t: 'papo', err: 'calma', text: 'Muitas.' }, { t: 'papo-reported', n: 1, name: `P${rnd(3)}`, kept: !rnd(2) }, { t: 'other' }][rnd(24)] ?? { t: 'papo', n: k, me: !rnd(3), name: `P${rnd(3)}`, pic: 'saci', text: QUICK[rnd(6)] }, act = rnd(200) ? rnd(12) ? 'got' : 'read' : 'clear';
    const text = act === 'got' ? p.got(m, now, open) : (p[act](), '');
    steps.push({ act, m, now, open, text, want: structuredClone(room(p, now)) });
  }
  assert(steps.some(s => s.want[3].length === 50) && steps.some(s => s.want[4]) && steps.some(s => s.text));
  return steps;
}
export function check() {
  let seed = 5;
  const rnd = n => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; }, f = new Folk(), steps = [], said = new Set();
  const step = (m, now) => { const copy = structuredClone(m), text = f.got(m, now); if (text) said.add(text.replace(/P\d/g, 'P')); steps.push({ m: copy, now, text, want: structuredClone(dump(f)) }); return text; };
  const who = i => ({ id: `p${i}`, name: `P${(i * 7) % 10}`, pic: 'saci' }), any = () => who(rnd(8));
  for (let k = 0, now = 1000, n = 1; k < 1500; k++, now += rnd(9000)) {
    const p = any();
    f.tick(now); steps.push({ tick: now, want: structuredClone(dump(f)) });
    switch (rnd(12)) {
      case 0: step(rnd(9) ? { t: 'me', id: 'eu', show: !!rnd(3), chat: !!rnd(3) } : { t: 'me', id: null }, now); break;
      case 1: { const at = rnd(3) ? 0 : f.list?.length ?? 0; step({ t: 'people', at, total: rnd(9), list: Array.from({ length: rnd(4) }, () => ({ ...any(), busy: !rnd(3), friend: STATES[rnd(4)] })) }, now); break; }
      case 2: case 3: step({ t: 'friends', list: Array.from({ length: 6 }, (_, i) => who(i)).filter(() => rnd(3)).map(q => { const state = STATES[1 + rnd(3)], online = state === 'yes' && !rnd(2); return { ...q, state, online, busy: online && !rnd(2), news: state === 'yes' ? rnd(3) : 0 }; }), blocked: rnd(3) ? [] : [any()] }, now); break;
      case 4: step({ t: 'friend', id: p.id, online: !!rnd(2) }, now); break;
      case 5: step(rnd(5) ? { t: 'who', ...p, busy: !rnd(3), online: !!rnd(2), friend: STATES[rnd(4)], blocked: false, wins: rnd(3), games: rnd(2) * (2 + rnd(3)), got: [], best: [] } : { t: 'who', id: p.id, gone: true }, now); break;
      case 6: step({ t: 'chat', ...p, off: !rnd(4), list: Array.from({ length: rnd(3) }, () => ({ n: n++, me: !rnd(2), text: `m${n}`, at: now })) }, now); break;
      case 7: if (f.talk) { f.write(`w${k}`, k); steps.push({ write: [`w${k}`, k], want: structuredClone(dump(f)) }); } break;
      case 8: { const w = f.talk?.wait[0], id = f.talk && rnd(2) ? f.talk.id : p.id; step(w && rnd(2) ? rnd(3) ? { t: 'said', id: f.talk.id, n: n++, me: true, text: w.text, at: now, c: w.c } : { t: 'said', id: f.talk.id, c: w.c, err: 'chat', text: 'Não foi.' } : { t: 'said', id, name: p.name, pic: 'saci', n: n++, me: !rnd(4), text: `oi${n}`, at: now }, now); break; }
      case 9: step({ t: 'daring', id: p.id, name: p.name, ms: 60000 }, now); break;
      case 10: step({ t: 'dared', ...p, friend: !rnd(2), song: 'x', diff: rnd(4), lanes: 4, ms: 60000 }, now); break;
      default: { const id = [f.mine?.id, f.dare?.id, p.id][rnd(3)] ?? p.id; step({ t: 'dare-end', id, ...rnd(4) && { name: p.name }, why: WHY[rnd(WHY.length)] }, now); }
    }
  }
  for (const s of said) assert(!/undefined|null|NaN/.test(s), s);
  assert(said.size > 12, `poucas falas: ${[...said].join(' | ')}`);
  assert.deepStrictEqual([0, 1, 59001, 60000, -5].map(secs), ['0 s', '1 s', '60 s', '60 s', '0 s']);
  // O que mais importa, sem sorteio
  const g = new Folk();
  g.got({ t: 'me', id: 'eu', show: true, chat: true }, 0);
  g.got({ t: 'friends', list: [{ id: 'b', name: 'Bia', state: 'yes', online: false, busy: false, news: 1 }, { id: 'a', name: 'Ana', state: 'asks', online: false, busy: false, news: 0 }], blocked: [] }, 0);
  assert.deepStrictEqual([g.friends[0].id, g.news], ['a', 2]);
  assert.strictEqual(g.got({ t: 'said', id: 'b', name: 'Bia', n: 5, me: false, text: 'oi', at: 1 }, 0), 'Bia: oi'); assert.strictEqual(g.news, 3);
  g.got({ t: 'chat', id: 'b', name: 'Bia', off: false, list: [] }, 0); assert.strictEqual(g.news, 1);
  g.got({ t: 'me', id: null }, 0); assert.deepStrictEqual([g.id, g.friends.length, g.talk], [null, 0, null]);
  return steps;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = check(), c = chat();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ folk: s, papo: c }));
  console.log(`  ok   jogadores: ${s.length} passos, e ${c.length} do chat da sala, com o mesmo estado e as mesmas falas`);
}
