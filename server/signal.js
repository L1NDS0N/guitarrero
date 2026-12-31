// Sinalização da ligação direta: só estes campos passam, só para uma pessoa da mesma sala, com teto de tamanho e de taxa.
import { int } from './songs.js';

export const MAX_SIGNAL = 16384;
const SDP = 12000, CANDIDATES = 24, PER = 10000, COUNT = 60, BYTES = 98304;
const text = (s, max) => typeof s === 'string' && s.length <= max;

/** Cópia limpa da mensagem, ou null. */
export function clean(m) {
  if (!text(m.id, 16)) return null;
  const o = { t: 'rtc', k: m.k, id: m.id };
  switch (m.k) {
    case 'oi': return { ...o, on: m.on === true, ...(int(m.f, 0, 31) && { f: m.f }) };        // disponível para ligar; on: ouve; f: filtro de voz, se houver
    case 'offer': case 'answer': return text(m.sdp, SDP) && m.sdp.startsWith('v=0') ? { ...o, sdp: m.sdp } : null;
    case 'ice': {
      if (!Array.isArray(m.c) || m.c.length > CANDIDATES) return null;
      const c = m.c.filter(x => x && text(x.candidate, 512) && (x.sdpMid === null || text(x.sdpMid, 16)) && (x.sdpMLineIndex === null || int(x.sdpMLineIndex, 0, 7)));
      return { ...o, c: c.map(({ candidate, sdpMid, sdpMLineIndex }) => ({ candidate, sdpMid, sdpMLineIndex })) };
    }
    case 'again': case 'bye': return o;
    default: return null;
  }
}

/** Cabe na cota desta conexão, que cresce com as pessoas a quem ela se liga (mates)? O que passa é descartado, sem derrubar a partida. */
export function fits(conn, size, now, mates = 1) {
  const q = conn.signal ??= { since: now, count: 0, bytes: 0 };
  if (now - q.since > PER) Object.assign(q, { since: now, count: 0, bytes: 0 });
  return ++q.count <= COUNT * mates && (q.bytes += size) <= BYTES * mates;
}
