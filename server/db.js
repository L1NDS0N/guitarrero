// Ranking e contas no Turso; sem TURSO_DATABASE_URL, num arquivo local (que o Render gratuito apaga a cada reinício).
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
    close: () => db.close(),
  };
}
