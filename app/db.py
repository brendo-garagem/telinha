"""Banco SQLite local da Telinha. Nada aqui sai da máquina."""
import os
import sqlite3
import time
from pathlib import Path

DADOS = Path(os.environ.get('TELINHA_DADOS', Path.home() / '.local/share/telinha'))
ARQUIVO = DADOS / 'telinha.db'

ESQUEMA = """
CREATE TABLE IF NOT EXISTS perfis (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  cor TEXT NOT NULL,
  criado_em REAL NOT NULL
);
-- Catálogo de canais conhecidos. Um canal pode estar aqui só porque um vídeo avulso dele foi aprovado.
CREATE TABLE IF NOT EXISTS canais (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  url TEXT NOT NULL,
  avatar TEXT,
  cor TEXT NOT NULL,
  adicionado_em REAL NOT NULL,
  atualizado_em REAL,
  erro TEXT
);
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  canal_id TEXT NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  duracao INTEGER,
  posicao INTEGER NOT NULL,
  descoberto_em REAL NOT NULL,
  bloqueado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS videos_canal ON videos(canal_id, posicao);
-- O que cada perfil pode ver: canais inteiros e vídeos avulsos.
CREATE TABLE IF NOT EXISTS aprovados_canal (
  perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  canal_id TEXT NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  aprovado_em REAL NOT NULL,
  PRIMARY KEY (perfil_id, canal_id)
);
CREATE TABLE IF NOT EXISTS aprovados_video (
  perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  aprovado_em REAL NOT NULL,
  PRIMARY KEY (perfil_id, video_id)
);
-- Favorito guarda o link e os dados do vídeo, por perfil.
CREATE TABLE IF NOT EXISTS favoritos (
  perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  link TEXT NOT NULL,
  titulo TEXT NOT NULL,
  canal_id TEXT,
  canal_nome TEXT,
  duracao INTEGER,
  criado_em REAL NOT NULL,
  PRIMARY KEY (perfil_id, video_id)
);
CREATE TABLE IF NOT EXISTS progresso (
  perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  posicao REAL NOT NULL,
  duracao REAL,
  concluido INTEGER NOT NULL DEFAULT 0,
  vezes INTEGER NOT NULL DEFAULT 1,
  atualizado_em REAL NOT NULL,
  PRIMARY KEY (perfil_id, video_id)
);
-- Sinais brutos para o algoritmo local.
CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY,
  perfil_id INTEGER NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  posicao REAL,
  duracao REAL,
  em REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
"""
VERSAO = 2
CORES_PERFIL = ['sol', 'rosa', 'coral', 'ceu', 'superficie-ceu']


def _migrar_v1(con):
    """Fase 1 não tinha perfis: tudo vai para um perfil inicial, que os pais podem renomear."""
    tem_dados = con.execute("SELECT COUNT(*) FROM canais").fetchone()[0]
    con.execute('ALTER TABLE favoritos RENAME TO favoritos_v1')
    con.execute('ALTER TABLE progresso RENAME TO progresso_v1')
    con.execute('ALTER TABLE eventos RENAME TO eventos_v1')
    con.executescript(ESQUEMA)
    if tem_dados:
        con.execute("INSERT INTO perfis(id, nome, cor, criado_em) VALUES(1, 'Criança', 'sol', ?)", (agora(),))
        con.execute('INSERT INTO aprovados_canal(perfil_id, canal_id, aprovado_em) SELECT 1, id, adicionado_em FROM canais')
        con.execute('INSERT INTO favoritos SELECT 1, * FROM favoritos_v1')
        con.execute('INSERT INTO progresso SELECT 1, * FROM progresso_v1')
        con.execute('INSERT INTO eventos(perfil_id, video_id, tipo, posicao, duracao, em) '
                    'SELECT 1, video_id, tipo, posicao, duracao, em FROM eventos_v1')
    con.execute('DROP TABLE favoritos_v1')
    con.execute('DROP TABLE progresso_v1')
    con.execute('DROP TABLE eventos_v1')


def conectar():
    DADOS.mkdir(parents=True, exist_ok=True, mode=0o700)
    con = sqlite3.connect(ARQUIVO, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys = ON')
    con.execute('PRAGMA journal_mode = WAL')
    return con


def preparar():
    with conectar() as con:
        versao = con.execute('PRAGMA user_version').fetchone()[0]
        antigo = con.execute("SELECT 1 FROM sqlite_master WHERE name = 'favoritos'").fetchone()
        if versao < 2 and antigo and not con.execute(
                "SELECT 1 FROM pragma_table_info('favoritos') WHERE name = 'perfil_id'").fetchone():
            _migrar_v1(con)
        con.executescript(ESQUEMA)
        con.execute(f'PRAGMA user_version = {VERSAO}')


def config(chave, padrao=None):
    with conectar() as con:
        linha = con.execute('SELECT valor FROM config WHERE chave = ?', (chave,)).fetchone()
    return linha['valor'] if linha else padrao


def definir(chave, valor):
    with conectar() as con:
        con.execute('INSERT INTO config(chave, valor) VALUES(?, ?) '
                    'ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', (chave, str(valor)))


def agora():
    return time.time()
