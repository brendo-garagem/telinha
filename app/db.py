"""Banco SQLite local da Telinha. Nada aqui sai da máquina."""
import os
import sqlite3
import time
from pathlib import Path

DADOS = Path(os.environ.get('TELINHA_DADOS', Path.home() / '.local/share/telinha'))
ARQUIVO = DADOS / 'telinha.db'

ESQUEMA = """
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
-- Favorito guarda o link e os dados do vídeo, e sobrevive se o canal sair do catálogo.
CREATE TABLE IF NOT EXISTS favoritos (
  video_id TEXT PRIMARY KEY,
  link TEXT NOT NULL,
  titulo TEXT NOT NULL,
  canal_id TEXT,
  canal_nome TEXT,
  duracao INTEGER,
  criado_em REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS progresso (
  video_id TEXT PRIMARY KEY,
  posicao REAL NOT NULL,
  duracao REAL,
  concluido INTEGER NOT NULL DEFAULT 0,
  vezes INTEGER NOT NULL DEFAULT 1,
  atualizado_em REAL NOT NULL
);
-- Sinais brutos para o algoritmo da fase 2.
CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY,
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


def conectar():
    DADOS.mkdir(parents=True, exist_ok=True, mode=0o700)
    con = sqlite3.connect(ARQUIVO, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys = ON')
    con.execute('PRAGMA journal_mode = WAL')
    return con


def preparar():
    with conectar() as con:
        con.executescript(ESQUEMA)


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
