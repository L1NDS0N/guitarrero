-- Ranking: a melhor pontuação de cada apelido por música, dificuldade e trilhas.
-- scores2: multiplicador sem teto. A tabela "scores", da regra que parava em 4x, fica guardada no banco, sem uso:
-- os números das duas regras não se comparam.
-- O servidor aplica este arquivo ao ligar; rodar de novo não muda nada.
CREATE TABLE IF NOT EXISTS scores2 (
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
CREATE INDEX IF NOT EXISTS scores2_top ON scores2 (song, diff, lanes, score DESC, created_at);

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

-- Torneios (#109). torneios: o que está em andamento, para seguir se o servidor reiniciar; no fim, "pack" fica vazio.
CREATE TABLE IF NOT EXISTS torneios (
  id    INTEGER PRIMARY KEY,     -- hora marcada, em ms desde 1970
  done  INTEGER NOT NULL,
  pack  TEXT    NOT NULL         -- JSON com pessoas e chaves (cup.js)
);
-- Uma linha por pessoa em cada torneio: o ranking do mês e o de sempre são somas daqui.
CREATE TABLE IF NOT EXISTS torneio_pontos (
  torneio  INTEGER NOT NULL,
  name_key TEXT    NOT NULL,
  name     TEXT    NOT NULL,
  place    INTEGER NOT NULL,     -- 1 campeão, 2 finalista, 3 semifinal, 5 quartas...
  people   INTEGER NOT NULL,     -- quantas pessoas entraram na chave
  points   INTEGER NOT NULL,
  title    INTEGER NOT NULL,     -- 1: campeão de um torneio com gente bastante para valer estrela
  PRIMARY KEY (torneio, name_key)
);
CREATE INDEX IF NOT EXISTS torneio_pontos_nome ON torneio_pontos (name_key);
