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
    /** Torneio em andamento; pack nulo: acabou. */
    async saveCup(id, pack) {
      await db.execute({ sql: 'INSERT INTO torneios (id, done, pack) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET done = excluded.done, pack = excluded.pack', args: [id, pack ? 0 : 1, pack ? JSON.stringify(pack) : ''] });
    },
    async openCup() {
      const { rows: [r] } = await db.execute('SELECT pack FROM torneios WHERE done = 0 ORDER BY id DESC LIMIT 1');
      return r ? JSON.parse(r.pack) : null;
    },
    async cupPoints(id, list) {
      await db.batch(list.map(p => ({
        sql: 'INSERT INTO torneio_pontos (torneio, name_key, name, place, people, points, title) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
        args: [id, nameKey(p.name), p.name, p.place, list.length, p.points, p.title ? 1 : 0],
      })), 'write');
    },
    /** Os dez primeiros nos torneios desde uma hora (0: sempre). Com MAX, o nome é o da última vez. */
    async cupTop(since) {
      const r = await db.execute({ sql: 'SELECT name, MAX(torneio) AS last, SUM(points) AS points, SUM(title) AS stars FROM torneio_pontos WHERE torneio >= ? GROUP BY name_key ORDER BY points DESC, stars DESC, last LIMIT 10', args: [since] });
      return r.rows.map(x => ({ name: x.name, points: Number(x.points), stars: Number(x.stars) }));
    },
    async cupStars(name) {
      const r = await db.execute({ sql: 'SELECT SUM(title) AS n FROM torneio_pontos WHERE name_key = ?', args: [nameKey(name)] });
      return Number(r.rows[0].n ?? 0);
    },
    close: () => db.close(),
  };
}
