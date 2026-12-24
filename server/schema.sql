-- Ranking: a melhor pontuação de cada apelido por música, dificuldade e trilhas.
-- O servidor aplica este arquivo ao ligar; rodar de novo não muda nada.
CREATE TABLE IF NOT EXISTS scores (
  song       TEXT    NOT NULL,
  diff       INTEGER NOT NULL CHECK (diff BETWEEN 0 AND 3),
  lanes      INTEGER NOT NULL CHECK (lanes IN (2, 4, 5, 6)),
  name_key   TEXT    NOT NULL,   -- apelido em minúsculas, sem acento: "Zé" e "ze" são a mesma pessoa
  name       TEXT    NOT NULL,
  score      INTEGER NOT NULL,
  hits       INTEGER NOT NULL,
  best       INTEGER NOT NULL,
  created_at INTEGER NOT NULL,   -- ms desde 1970
  PRIMARY KEY (song, diff, lanes, name_key)
);
CREATE INDEX IF NOT EXISTS scores_top ON scores (song, diff, lanes, score DESC, created_at);
