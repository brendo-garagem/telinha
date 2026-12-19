"""Leitura dos canais aprovados com yt-dlp, sem conta Google e sem API."""
import logging
import re
import threading
import time
from urllib.parse import urlparse, parse_qs

import yt_dlp

from . import db

log = logging.getLogger('telinha.catalogo')
CORES = ['sol', 'rosa', 'coral', 'superficie-ceu', 'ceu']
LIMITE_PRIMEIRA = 200   # vídeos lidos quando o canal entra
LIMITE_ATUALIZACAO = 60  # vídeos lidos nas atualizações seguintes
INTERVALO = 6 * 3600
VIDEO_ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
_trava = threading.Lock()


class LinkInvalido(ValueError):
    pass


def normalizar(link):
    """Aceita só links de canal ou playlist do YouTube e devolve a URL a ler."""
    link = link.strip()
    if not re.match(r'^https?://', link):
        link = 'https://' + link
    u = urlparse(link)
    host = (u.hostname or '').lower()
    if host not in ('youtube.com', 'www.youtube.com', 'm.youtube.com'):
        raise LinkInvalido('Use um link do youtube.com, de um canal ou de uma playlist.')
    lista = parse_qs(u.query).get('list')
    if lista and re.match(r'^[A-Za-z0-9_-]{10,64}$', lista[0]):
        return f'https://www.youtube.com/playlist?list={lista[0]}'
    m = re.match(r'^/(@[^/]+|channel/UC[A-Za-z0-9_-]{22}|c/[^/]+|user/[^/]+)', u.path)
    if not m:
        raise LinkInvalido('Esse link não é de um canal. Abra o canal no YouTube e copie o endereço dele.')
    return f'https://www.youtube.com/{m.group(1)}/videos'


def _ler(url, limite):
    opcoes = {'extract_flat': 'in_playlist', 'playlistend': limite, 'quiet': True,
              'no_warnings': True, 'skip_download': True, 'socket_timeout': 20}
    with yt_dlp.YoutubeDL(opcoes) as y:
        return y.extract_info(url, download=False)


def _avatar(info):
    for t in info.get('thumbnails') or []:
        if t.get('id') == 'avatar_uncropped' and t.get('url'):
            return re.sub(r'=s0$', '=s240', t['url'])
    return None


def adicionar(link):
    """Lê o canal pela primeira vez e grava canal e vídeos. Devolve o id do canal."""
    url = normalizar(link)
    info = _ler(url, LIMITE_PRIMEIRA)
    canal_id = info.get('channel_id') or info.get('id')
    nome = info.get('channel') or info.get('uploader') or info.get('title') or 'Canal'
    with db.conectar() as con:
        existe = con.execute('SELECT 1 FROM canais WHERE id = ?', (canal_id,)).fetchone()
        if not existe:
            total = con.execute('SELECT COUNT(*) FROM canais').fetchone()[0]
            con.execute('INSERT INTO canais(id, nome, url, avatar, cor, adicionado_em) VALUES(?,?,?,?,?,?)',
                        (canal_id, nome, url, _avatar(info), CORES[total % len(CORES)], db.agora()))
    _gravar(canal_id, info)
    return canal_id


def _gravar(canal_id, info):
    agora = db.agora()
    with db.conectar() as con:
        for posicao, e in enumerate(info.get('entries') or []):
            vid = e.get('id') or ''
            if not VIDEO_ID.match(vid) or e.get('live_status') in ('is_live', 'is_upcoming'):
                continue
            con.execute(
                'INSERT INTO videos(id, canal_id, titulo, duracao, posicao, descoberto_em) VALUES(?,?,?,?,?,?) '
                'ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, duracao = excluded.duracao, '
                'posicao = excluded.posicao',
                (vid, canal_id, e.get('title') or 'Vídeo', e.get('duration'), posicao, agora))
        con.execute('UPDATE canais SET atualizado_em = ?, erro = NULL, avatar = COALESCE(?, avatar) WHERE id = ?',
                    (agora, _avatar(info), canal_id))


def atualizar(canal_id):
    with db.conectar() as con:
        canal = con.execute('SELECT url FROM canais WHERE id = ?', (canal_id,)).fetchone()
    if not canal:
        return
    try:
        _gravar(canal_id, _ler(canal['url'], LIMITE_ATUALIZACAO))
    except Exception as exc:  # yt-dlp lança vários tipos; o erro vai para a área dos pais
        log.warning('Falha ao atualizar %s: %s', canal_id, exc)
        with db.conectar() as con:
            con.execute('UPDATE canais SET erro = ? WHERE id = ?', (str(exc)[:300], canal_id))


def atualizar_todos(forcar=False):
    if not _trava.acquire(blocking=False):
        return False
    try:
        with db.conectar() as con:
            canais = con.execute('SELECT id, atualizado_em FROM canais').fetchall()
        for c in canais:
            if forcar or not c['atualizado_em'] or time.time() - c['atualizado_em'] > INTERVALO:
                atualizar(c['id'])
        return True
    finally:
        _trava.release()


def iniciar_rotina():
    def laco():
        while True:
            atualizar_todos()
            time.sleep(1800)
    threading.Thread(target=laco, name='atualiza-canais', daemon=True).start()
