"""Leitura dos canais aprovados com yt-dlp, sem conta Google e sem API."""
import json
import logging
import re
import threading
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlparse, parse_qs
from urllib.request import Request, urlopen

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


def _cookie_restrito():
    """Cookie do Modo Restrito do YouTube, para a pesquisa dos pais vir filtrada."""
    arquivo = db.DADOS / 'modo-restrito.txt'
    if not arquivo.exists():
        db.DADOS.mkdir(parents=True, exist_ok=True, mode=0o700)
        arquivo.write_text('# Netscape HTTP Cookie File\n'
                           '.youtube.com\tTRUE\t/\tTRUE\t2147483647\tPREF\tf2=8000000\n')
    return str(arquivo)


def _ler(url, limite, plano=True):
    opcoes = {'quiet': True, 'no_warnings': True, 'skip_download': True, 'socket_timeout': 20,
              'cookiefile': _cookie_restrito()}
    if plano:
        opcoes.update(extract_flat='in_playlist', playlistend=limite)
    with yt_dlp.YoutubeDL(opcoes) as y:
        return y.extract_info(url, download=False)


def _url_https(u):
    return ('https:' + u) if u and u.startswith('//') else u


def pesquisar_videos(termo, limite=24):
    info = _ler(f'ytsearch{limite}:{termo}', limite)
    saida = []
    for e in info.get('entries') or []:
        if not VIDEO_ID.match(e.get('id') or '') or e.get('live_status') in ('is_live', 'is_upcoming'):
            continue
        item = {'id': e['id'], 'titulo': e.get('title') or 'Vídeo', 'duracao': e.get('duration'),
                'canal': e.get('channel') or e.get('uploader'), 'canal_id': e.get('channel_id')}
        saida.append(item)
        _vistos[item['id']] = item
    if len(_vistos) > 2000:
        _vistos.clear()
    return saida


def pesquisar_canais(termo, limite=12):
    url = 'https://www.youtube.com/results?' + urlencode({'search_query': termo, 'sp': 'EgIQAg=='})
    info = _ler(url, limite)
    saida = []
    for e in info.get('entries') or []:
        cid = e.get('channel_id') or e.get('id') or ''
        if not re.match(r'^UC[A-Za-z0-9_-]{22}$', cid):
            continue
        fotos = [t.get('url') for t in e.get('thumbnails') or [] if t.get('url')]
        saida.append({'id': cid, 'nome': e.get('channel') or e.get('title') or 'Canal',
                      'avatar': _url_https(fotos[-1]) if fotos else None,
                      'inscritos': e.get('channel_follower_count'),
                      'descricao': (e.get('description') or '')[:160]})
    return saida


_vistos = {}  # resultados recentes da pesquisa dos pais: id -> dados do vídeo


def video_do_link(link):
    """Devolve o id se o link for de um vídeo (watch, youtu.be, shorts), senão None."""
    link = link.strip()
    if not re.match(r'^https?://', link):
        link = 'https://' + link
    u = urlparse(link)
    host = (u.hostname or '').lower()
    candidato = None
    if host == 'youtu.be':
        candidato = u.path.strip('/').split('/')[0]
    elif host in ('youtube.com', 'www.youtube.com', 'm.youtube.com'):
        if u.path == '/watch':
            candidato = (parse_qs(u.query).get('v') or [''])[0]
        else:
            m = re.match(r'^/(?:shorts|live|embed)/([^/?]+)', u.path)
            candidato = m.group(1) if m else None
    return candidato if candidato and VIDEO_ID.match(candidato) else None


def _oembed(video_id):
    """Título e canal pelo oEmbed público do YouTube, que não pede verificação de robô."""
    url = 'https://www.youtube.com/oembed?' + urlencode({'url': f'https://www.youtube.com/watch?v={video_id}',
                                                         'format': 'json'})
    with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=15) as r:
        dados = json.load(r)
    canal = _ler(dados['author_url'].rstrip('/') + '/videos', 1)
    return {'titulo': dados.get('title'), 'duracao': None,
            'canal': canal.get('channel') or dados.get('author_name'), 'canal_id': canal.get('channel_id')}


def adicionar_video(video_id):
    """Grava um vídeo avulso e o canal dele no catálogo."""
    if not VIDEO_ID.match(video_id):
        raise LinkInvalido('Vídeo inválido.')
    try:
        info = _vistos.get(video_id) or _oembed(video_id)
    except HTTPError as exc:
        raise LinkInvalido('Esse vídeo não existe ou não pode ser incorporado.') from exc
    canal_id = info.get('canal_id')
    if not canal_id:
        raise LinkInvalido('Não consegui descobrir o canal desse vídeo.')
    agora = db.agora()
    with db.conectar() as con:
        if not con.execute('SELECT 1 FROM canais WHERE id = ?', (canal_id,)).fetchone():
            total = con.execute('SELECT COUNT(*) FROM canais').fetchone()[0]
            con.execute('INSERT INTO canais(id, nome, url, cor, adicionado_em) VALUES(?,?,?,?,?)',
                        (canal_id, info.get('canal') or 'Canal',
                         f'https://www.youtube.com/channel/{canal_id}/videos', CORES[total % len(CORES)], agora))
        con.execute('INSERT INTO videos(id, canal_id, titulo, duracao, posicao, descoberto_em) VALUES(?,?,?,?,?,?) '
                    'ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, '
                    'duracao = COALESCE(excluded.duracao, duracao)',
                    (video_id, canal_id, info.get('titulo') or 'Vídeo', info.get('duracao'), 9999, agora))
    return canal_id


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
        else:
            con.execute('UPDATE canais SET url = ?, nome = ? WHERE id = ?', (url, nome, canal_id))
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
            # Só canais aprovados inteiros; canal que só tem vídeo avulso não é relido.
            canais = con.execute('SELECT id, atualizado_em FROM canais c '
                                 'WHERE EXISTS(SELECT 1 FROM aprovados_canal a WHERE a.canal_id = c.id)').fetchall()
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
