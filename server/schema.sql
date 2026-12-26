-- Ranking: a melhor pontuação de cada apelido por música, dificuldade e trilhas.
-- scores3: multiplicador sem teto, de 2 a 6 trilhas. É a scores2 com o modo de 3 (#106), que a conferência de lá recusava: a regra é
-- a mesma, então os placares passam para cá. A scores2 fica no banco, sem uso, e também a "scores", da regra que parava em 4x.
-- O servidor aplica este arquivo ao ligar; rodar de novo não muda nada.
CREATE TABLE IF NOT EXISTS scores3 (
  song       TEXT    NOT NULL,   -- a música, com a guitarra; outro instrumento é "musica/baixo"
  diff       INTEGER NOT NULL CHECK (diff BETWEEN 0 AND 3),
  lanes      INTEGER NOT NULL CHECK (lanes BETWEEN 2 AND 6),
  name_key   TEXT    NOT NULL,   -- apelido em minúsculas, sem acento: "Zé" e "ze" são a mesma pessoa
  name       TEXT    NOT NULL,
  score      INTEGER NOT NULL,
  hits       INTEGER NOT NULL,
  best       INTEGER NOT NULL,
  created_at INTEGER NOT NULL,   -- ms desde 1970
  PRIMARY KEY (song, diff, lanes, name_key)
);
CREATE INDEX IF NOT EXISTS scores3_top ON scores3 (song, diff, lanes, score DESC, created_at);
-- Só existe em banco que já tinha placar; criada vazia nos outros, para a cópia abaixo valer sempre
CREATE TABLE IF NOT EXISTS scores2 (
  song TEXT NOT NULL, diff INTEGER NOT NULL, lanes INTEGER NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL,
  score INTEGER NOT NULL, hits INTEGER NOT NULL, best INTEGER NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (song, diff, lanes, name_key)
);
INSERT INTO scores3 SELECT song, diff, lanes, name_key, name, score, hits, best, created_at FROM scores2 WHERE true
  ON CONFLICT DO UPDATE SET name = excluded.name, score = excluded.score, hits = excluded.hits, best = excluded.best, created_at = excluded.created_at
  WHERE excluded.score > scores3.score;

-- Conta sem senha (#97): uma linha por pessoa, sempre regravada no lugar. Nada de e-mail, telefone, endereço ou aparelho.
CREATE TABLE IF NOT EXISTS contas (
  id    TEXT    PRIMARY KEY,     -- sorteado; não sai do servidor
  rev   INTEGER NOT NULL,        -- sobe a cada gravação: quem grava diz a que leu
  pack  TEXT    NOT NULL,        -- JSON de até 32 KB, conferido campo a campo em pack.js
  born  INTEGER NOT NULL,        -- dia em que nasceu, desde 1970
  seen  INTEGER NOT NULL         -- último dia de uso: parada demais, é apagada
);
CREATE INDEX IF NOT EXISTS contas_born ON contas (born);
CREATE INDEX IF NOT EXISTS contas_seen ON contas (seen);
-- As chaves de cada conta: uma por aparelho (kind 0) e, se a pessoa pediu, a de recuperação (kind 1). Só o resumo SHA-256.
CREATE TABLE IF NOT EXISTS chaves (
  tag   TEXT    PRIMARY KEY,     -- começo do resumo, para achar a linha; quem decide é a comparação do resumo inteiro
  hash  TEXT    NOT NULL,
  conta TEXT    NOT NULL,
  kind  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chaves_conta ON chaves (conta);
