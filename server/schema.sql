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

-- Torneio da semana (#109): uma linha por tentativa. Dela saem os placares do dia, as vagas e a chave de domingo (week.js).
CREATE TABLE IF NOT EXISTS semana (
  id     TEXT    PRIMARY KEY,    -- sorteado na largada
  week   INTEGER NOT NULL,       -- hora do placar final daquela semana, em ms desde 1970
  stage  TEXT    NOT NULL,       -- "d0.1": segunda-feira, o segundo torneio; "f0": primeira fase da final
  person TEXT    NOT NULL,       -- resumo da chave que o aparelho sorteou
  name   TEXT    NOT NULL,
  pic    TEXT,
  start  INTEGER NOT NULL,
  score  INTEGER, hits INTEGER, best INTEGER,        -- vazios: não terminou, ou o fogo apagou
  at     INTEGER                 -- quando o fim chegou
);
CREATE INDEX IF NOT EXISTS semana_week ON semana (week, start);
-- Uma linha por pessoa em cada semana, gravada no fim: o ranking do mês e o de sempre são somas daqui.
CREATE TABLE IF NOT EXISTS torneio_pontos (
  torneio INTEGER NOT NULL,      -- a semana
  person  TEXT    NOT NULL,
  name    TEXT    NOT NULL,
  pic     TEXT,
  place   INTEGER NOT NULL,      -- 1 campeão, 2 finalista, 3 semifinal, 5 quartas...; 0: não se classificou
  people  INTEGER NOT NULL,      -- quantas pessoas se classificaram
  points  INTEGER NOT NULL,
  title   INTEGER NOT NULL,      -- 1: campeão, com gente bastante para valer estrela
  PRIMARY KEY (torneio, person)
);
CREATE INDEX IF NOT EXISTS torneio_pontos_pessoa ON torneio_pontos (person);

-- Quem joga pela internet (#111, people.js). Só quem tem conta, e só depois de ver no jogo que aparece na lista.
CREATE TABLE IF NOT EXISTS gente (
  conta TEXT    PRIMARY KEY,
  id    TEXT    NOT NULL UNIQUE, -- o número público, sorteado: o da conta nunca sai do servidor
  name  TEXT    NOT NULL,
  pic   TEXT,
  show  INTEGER NOT NULL DEFAULT 1,      -- 0: escondida da lista
  chat  INTEGER NOT NULL DEFAULT 1,      -- 0: não recebe conversa
  wins  INTEGER NOT NULL DEFAULT 0,      -- desafios que o servidor viu
  games INTEGER NOT NULL DEFAULT 0
);
-- Um par por linha, com a < b
CREATE TABLE IF NOT EXISTS amigos (
  a      TEXT    NOT NULL,
  b      TEXT    NOT NULL,
  who    TEXT    NOT NULL,       -- quem pediu
  ok     INTEGER NOT NULL,       -- 1: a outra pessoa aceitou
  at     INTEGER NOT NULL,
  read_a INTEGER NOT NULL DEFAULT 0,     -- última mensagem que cada um leu
  read_b INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS amigos_b ON amigos (b);
CREATE TABLE IF NOT EXISTS bloqueios (
  conta TEXT    NOT NULL,        -- quem bloqueou
  other TEXT    NOT NULL,
  at    INTEGER NOT NULL,
  PRIMARY KEY (conta, other)
);
CREATE INDEX IF NOT EXISTS bloqueios_other ON bloqueios (other);
-- Conversa entre amigos: cada mensagem some 7 dias depois de enviada
CREATE TABLE IF NOT EXISTS mensagens (
  n    INTEGER PRIMARY KEY AUTOINCREMENT,
  a    TEXT    NOT NULL,         -- o par, com a < b
  b    TEXT    NOT NULL,
  who  TEXT    NOT NULL,
  text TEXT    NOT NULL,
  at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mensagens_par ON mensagens (a, b, n);
CREATE INDEX IF NOT EXISTS mensagens_b ON mensagens (b);
CREATE INDEX IF NOT EXISTS mensagens_at ON mensagens (at);
-- Cópia do que foi denunciado, para o dono ler: some em 30 dias, a única exceção aos 7
CREATE TABLE IF NOT EXISTS denuncias (
  n      INTEGER PRIMARY KEY AUTOINCREMENT,
  at     INTEGER NOT NULL,
  sender TEXT,                   -- números públicos; vazio: sem conta
  about  TEXT,
  name   TEXT    NOT NULL,
  place  TEXT    NOT NULL,       -- conversa ou sala
  text   TEXT    NOT NULL
);
