// Ranking, torneios e contas no Turso; sem TURSO_DATABASE_URL, num arquivo local (que o Render gratuito apaga a cada reinício).
import { createClient } from '@libsql/client';
import { readFile } from 'node:fs/promises';

export const nameKey = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export async function openDb(url = process.env.TURSO_DATABASE_URL || 'file:guitarrero.db', authToken = process.env.TURSO_AUTH_TOKEN) {
  const db = createClient({ url, authToken });
  await db.executeMultiple(await readFile(new URL('schema.sql', import.meta.url), 'utf8'));
  return {
    raw: db,                                             // contas: accounts.js
    async save({ song, diff, lanes, name, score, hits, best }) {
      await db.execute({
        sql: `INSERT INTO scores2 (song, diff, lanes, name_key, name, score, hits, best, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT DO UPDATE SET name = excluded.name, score = excluded.score, hits = excluded.hits, best = excluded.best, created_at = excluded.created_at
              WHERE excluded.score > scores2.score`,
        args: [song, diff, lanes, nameKey(name), name, score, hits, best, Date.now()],
      });
      const r = await db.execute({ sql: 'SELECT COUNT(*) AS n FROM scores2 WHERE song = ? AND diff = ? AND lanes = ? AND score > ?', args: [song, diff, lanes, score] });
      return Number(r.rows[0].n) + 1;
    },
    async top(song, diff, lanes) {
      const r = await db.execute({ sql: 'SELECT name, score, hits FROM scores2 WHERE song = ? AND diff = ? AND lanes = ? ORDER BY score DESC, created_at LIMIT 10', args: [song, diff, lanes] });
      return r.rows.map(x => ({ name: x.name, score: Number(x.score), hits: Number(x.hits) }));
    },
    /* Torneio da semana (week.js). A semana é a hora do seu placar final. */
    async weekGo(week, x) {
      await db.execute({ sql: 'INSERT INTO semana (id, week, stage, person, name, pic, start) VALUES (?, ?, ?, ?, ?, ?, ?)', args: [x.id, week, x.stage, x.person, x.name, x.pic, x.start] });
    },
    async weekEnd(id, x) { await db.execute({ sql: 'UPDATE semana SET score = ?, hits = ?, best = ?, at = ? WHERE id = ?', args: [x.score, x.hits, x.best, x.at, id] }); },
    async weekTries(week) {
      const num = v => (v === null ? null : Number(v)), r = await db.execute({ sql: 'SELECT id, stage, person, name, pic, start, score, hits, best, at FROM semana WHERE week = ? ORDER BY start', args: [week] });
      return r.rows.map(x => ({ id: x.id, stage: x.stage, person: x.person, name: x.name, pic: x.pic, start: Number(x.start), score: num(x.score), hits: num(x.hits), best: num(x.best), at: num(x.at) }));
    },
    /** Semanas com partida e ainda sem pontos no ranking. */
    async weekOpen() {
      const r = await db.execute('SELECT DISTINCT week FROM semana WHERE week NOT IN (SELECT torneio FROM torneio_pontos) ORDER BY week');
      return r.rows.map(x => Number(x.week));
    },
    /** O pódio da última semana que teve campeão, ou nulo. */
    async weekLast() {
      const r = await db.execute('SELECT torneio, name, pic, place FROM torneio_pontos WHERE place BETWEEN 1 AND 3 AND torneio = (SELECT MAX(torneio) FROM torneio_pontos WHERE place = 1) ORDER BY place, name');
      return r.rows.length ? { end: Number(r.rows[0].torneio), top: r.rows.map(x => ({ name: x.name, pic: x.pic, place: Number(x.place) })) } : null;
    },
    async weekStar(person) { return (await db.execute({ sql: 'SELECT 1 AS n FROM torneio_pontos WHERE person = ? AND title = 1 LIMIT 1', args: [person] })).rows.length > 0; },
    async cupPoints(id, list, people) {
      await db.batch(list.map(p => ({
        sql: 'INSERT INTO torneio_pontos (torneio, person, name, pic, place, people, points, title) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
        args: [id, p.person, p.name, p.pic, p.place, people, p.points, p.title],
      })), 'write');
    },
    /** Os dez primeiros nos torneios desde uma hora (0: sempre). Com MAX, o nome é o da última vez. */
    async cupTop(since) {
      const r = await db.execute({ sql: 'SELECT name, MAX(torneio) AS last, SUM(points) AS points, SUM(title) AS stars FROM torneio_pontos WHERE torneio >= ? GROUP BY person ORDER BY points DESC, stars DESC, last LIMIT 10', args: [since] });
      return r.rows.map(x => ({ name: x.name, points: Number(x.points), stars: Number(x.stars) }));
    },
    close: () => db.close(),
  };
}
