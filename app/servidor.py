"""Servidor da Telinha: API local e interface web."""
import random
import threading
import time
from datetime import date
from pathlib import Path

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import catalogo, db, seguranca

WEB = Path(__file__).resolve().parent.parent / 'web'
COOKIE = 'telinha_pais'

app = FastAPI(title='Telinha', docs_url=None, redoc_url=None, openapi_url=None)


@app.on_event('startup')
def iniciar():
    db.preparar()
    catalogo.iniciar_rotina()


def link(video_id):
    return f'https://www.youtube.com/watch?v={video_id}'


def _validar_id(video_id):
    if not catalogo.VIDEO_ID.match(video_id):
        raise HTTPException(404, 'Vídeo não encontrado.')


# ---------- leitura para a criança ----------

CAMPOS = '''v.id, v.titulo, v.duracao, v.canal_id, c.nome AS canal, c.cor AS canal_cor,
            EXISTS(SELECT 1 FROM favoritos f WHERE f.video_id = v.id) AS favorito,
            p.posicao AS visto, p.concluido'''
BASE = f'''SELECT {CAMPOS} FROM videos v JOIN canais c ON c.id = v.canal_id
           LEFT JOIN progresso p ON p.video_id = v.id WHERE v.bloqueado = 0'''


def _cartao(linha):
    d = dict(linha)
    d['favorito'] = bool(d['favorito'])
    d['progresso'] = (d['visto'] / d['duracao']) if d.get('visto') and d.get('duracao') else 0
    d.pop('visto', None)
    return d


def _intercalar(grupos, limite):
    """Pega um de cada canal por vez, para nenhum canal dominar a fileira."""
    saida = []
    while any(grupos) and len(saida) < limite:
        for g in grupos:
            if g and len(saida) < limite:
                saida.append(g.pop(0))
    return saida


def _por_canal(linhas):
    grupos = {}
    for l in linhas:
        grupos.setdefault(l['canal_id'], []).append(l)
    return list(grupos.values())


@app.get('/api/inicio')
def inicio():
    with db.conectar() as con:
        canais = [dict(r) for r in con.execute(
            '''SELECT c.id, c.nome, c.avatar, c.cor FROM canais c
               WHERE EXISTS(SELECT 1 FROM videos v WHERE v.canal_id = c.id AND v.bloqueado = 0)
               ORDER BY c.adicionado_em''')]
        continuar = [_cartao(r) for r in con.execute(
            BASE + ' AND p.concluido = 0 AND p.posicao > 15 AND (v.duracao IS NULL OR p.posicao < v.duracao - 20)'
                   ' ORDER BY p.atualizado_em DESC LIMIT 12')]
        favoritos = [_cartao(r) for r in con.execute(
            f'''SELECT {CAMPOS} FROM favoritos fv JOIN videos v ON v.id = fv.video_id
                JOIN canais c ON c.id = v.canal_id LEFT JOIN progresso p ON p.video_id = v.id
                WHERE v.bloqueado = 0 ORDER BY fv.criado_em DESC LIMIT 30''')]
        novos = [_cartao(r) for r in con.execute(BASE + ' AND v.posicao < 4 ORDER BY v.posicao')]
        nao_vistos = [_cartao(r) for r in con.execute(BASE + ' AND p.video_id IS NULL')]
    # Fase 1: sorteio do dia entre vídeos ainda não vistos, intercalando canais.
    sorteio = random.Random(date.today().toordinal())
    sorteio.shuffle(nao_vistos)
    ja = {v['id'] for v in continuar}
    para_voce = _intercalar(_por_canal([v for v in nao_vistos if v['id'] not in ja]), 20)
    novidades = _intercalar(_por_canal(novos), 16)
    return {'canais': canais, 'continuar': continuar, 'favoritos': favoritos,
            'para_voce': para_voce, 'novidades': novidades}


@app.get('/api/canal/{canal_id}')
def canal(canal_id: str):
    with db.conectar() as con:
        c = con.execute('SELECT id, nome, avatar, cor FROM canais WHERE id = ?', (canal_id,)).fetchone()
        if not c:
            raise HTTPException(404, 'Canal não encontrado.')
        videos = [_cartao(r) for r in con.execute(BASE + ' AND v.canal_id = ? ORDER BY v.posicao', (canal_id,))]
    return {'canal': dict(c), 'videos': videos}


def _sugestoes(con, video_id, canal_id, limite):
    mesmo = [_cartao(r) for r in con.execute(
        BASE + ' AND v.canal_id = ? AND v.id != ? AND (p.concluido IS NULL OR p.concluido = 0) ORDER BY RANDOM() LIMIT ?',
        (canal_id, video_id, limite))]
    outros = [_cartao(r) for r in con.execute(
        BASE + ' AND v.canal_id != ? AND (p.concluido IS NULL OR p.concluido = 0) ORDER BY RANDOM() LIMIT ?',
        (canal_id, limite))]
    return _intercalar([outros, mesmo], limite)


@app.get('/api/video/{video_id}')
def video(video_id: str):
    _validar_id(video_id)
    with db.conectar() as con:
        v = con.execute(BASE + ' AND v.id = ?', (video_id,)).fetchone()
        if not v:
            raise HTTPException(404, 'Esse vídeo não está mais disponível.')
        v = _cartao(v)
        p = con.execute('SELECT posicao, concluido FROM progresso WHERE video_id = ?', (video_id,)).fetchone()
        v['inicio'] = int(p['posicao']) if p and not p['concluido'] and p['posicao'] > 15 else 0
        return {'video': v, 'mais': _sugestoes(con, video_id, v['canal_id'], 12),
                'fim': _sugestoes(con, video_id, v['canal_id'], 2)}


class Progresso(BaseModel):
    posicao: float
    duracao: float | None = None
    evento: str = 'progresso'   # inicio | progresso | pausa | fim | saida


@app.post('/api/progresso/{video_id}', status_code=204)
def progresso(video_id: str, dados: Progresso):
    _validar_id(video_id)
    if dados.evento not in ('inicio', 'progresso', 'pausa', 'fim', 'saida'):
        raise HTTPException(422, 'Evento desconhecido.')
    agora = db.agora()
    fim = dados.evento == 'fim' or (dados.duracao and dados.posicao >= dados.duracao - 5)
    with db.conectar() as con:
        if not con.execute('SELECT 1 FROM videos WHERE id = ?', (video_id,)).fetchone():
            raise HTTPException(404, 'Vídeo não encontrado.')
        con.execute('INSERT INTO eventos(video_id, tipo, posicao, duracao, em) VALUES(?,?,?,?,?)',
                    (video_id, dados.evento, dados.posicao, dados.duracao, agora))
        con.execute(
            '''INSERT INTO progresso(video_id, posicao, duracao, concluido, atualizado_em) VALUES(?,?,?,?,?)
               ON CONFLICT(video_id) DO UPDATE SET posicao = excluded.posicao,
                 duracao = COALESCE(excluded.duracao, duracao),
                 concluido = MAX(concluido, excluded.concluido),
                 vezes = vezes + (CASE WHEN ? = 'inicio' THEN 1 ELSE 0 END),
                 atualizado_em = excluded.atualizado_em''',
            (video_id, dados.posicao, dados.duracao, 1 if fim else 0, agora, dados.evento))
        if dados.evento == 'inicio':
            # Começar de novo um vídeo já concluído zera o "concluído" para valer como releitura.
            con.execute('UPDATE progresso SET concluido = 0 WHERE video_id = ? AND posicao < 5', (video_id,))
    return Response(status_code=204)


@app.put('/api/favoritos/{video_id}', status_code=204)
def favoritar(video_id: str):
    _validar_id(video_id)
    with db.conectar() as con:
        v = con.execute('SELECT v.titulo, v.duracao, v.canal_id, c.nome FROM videos v JOIN canais c ON c.id = v.canal_id '
                        'WHERE v.id = ?', (video_id,)).fetchone()
        if not v:
            raise HTTPException(404, 'Vídeo não encontrado.')
        con.execute('INSERT OR IGNORE INTO favoritos(video_id, link, titulo, canal_id, canal_nome, duracao, criado_em) '
                    'VALUES(?,?,?,?,?,?,?)', (video_id, link(video_id), v['titulo'], v['canal_id'], v['nome'],
                                              v['duracao'], db.agora()))
    return Response(status_code=204)


@app.delete('/api/favoritos/{video_id}', status_code=204)
def desfavoritar(video_id: str):
    _validar_id(video_id)
    with db.conectar() as con:
        con.execute('DELETE FROM favoritos WHERE video_id = ?', (video_id,))
    return Response(status_code=204)


# ---------- área dos pais ----------

def pais(telinha_pais: str | None = Cookie(default=None)):
    if not seguranca.sessao_ativa(telinha_pais):
        raise HTTPException(401, 'Digite o PIN para entrar.')


class Pin(BaseModel):
    pin: str


class TrocaPin(BaseModel):
    atual: str
    novo: str


class NovoCanal(BaseModel):
    link: str


class Bloqueio(BaseModel):
    bloqueado: bool


@app.get('/api/pais/estado')
def estado(telinha_pais: str | None = Cookie(default=None)):
    return {'pin_definido': seguranca.pin_definido(), 'autenticado': seguranca.sessao_ativa(telinha_pais)}


def _cookie(resp, token):
    resp.set_cookie(COOKIE, token, httponly=True, samesite='strict', max_age=seguranca.DURACAO_SESSAO)


@app.post('/api/pais/pin', status_code=204)
def criar_pin(dados: Pin, resp: Response):
    if seguranca.pin_definido():
        raise HTTPException(409, 'O PIN já foi criado.')
    if not seguranca.pin_valido(dados.pin):
        raise HTTPException(422, 'O PIN precisa ter 4 números.')
    seguranca.definir_pin(dados.pin)
    _cookie(resp, seguranca.abrir_sessao())
    resp.status_code = 204
    return resp


@app.post('/api/pais/entrar', status_code=204)
def entrar(dados: Pin, resp: Response):
    ok, espera = seguranca.conferir(dados.pin)
    if not ok:
        if espera:
            raise HTTPException(429, f'Muitas tentativas. Espere {espera} segundos.')
        raise HTTPException(403, 'PIN incorreto. Tente de novo.')
    _cookie(resp, seguranca.abrir_sessao())
    resp.status_code = 204
    return resp


@app.post('/api/pais/sair', status_code=204)
def sair(resp: Response, telinha_pais: str | None = Cookie(default=None)):
    seguranca.fechar_sessao(telinha_pais)
    resp.delete_cookie(COOKIE)
    resp.status_code = 204
    return resp


@app.post('/api/pais/pin/trocar', status_code=204, dependencies=[Depends(pais)])
def trocar_pin(dados: TrocaPin):
    ok, espera = seguranca.conferir(dados.atual)
    if not ok:
        raise HTTPException(429 if espera else 403,
                            f'Muitas tentativas. Espere {espera} segundos.' if espera else 'O PIN atual está errado.')
    if not seguranca.pin_valido(dados.novo):
        raise HTTPException(422, 'O PIN novo precisa ter 4 números.')
    seguranca.definir_pin(dados.novo)
    return Response(status_code=204)


@app.get('/api/pais/canais', dependencies=[Depends(pais)])
def listar_canais():
    with db.conectar() as con:
        linhas = con.execute(
            '''SELECT c.*, COUNT(v.id) AS videos, SUM(v.bloqueado) AS bloqueados
               FROM canais c LEFT JOIN videos v ON v.canal_id = c.id
               GROUP BY c.id ORDER BY c.adicionado_em''').fetchall()
    return {'canais': [dict(l) for l in linhas], 'atualizando': catalogo._trava.locked()}


@app.post('/api/pais/canais', dependencies=[Depends(pais)])
def adicionar_canal(dados: NovoCanal):
    try:
        canal_id = catalogo.adicionar(dados.link)
    except catalogo.LinkInvalido as exc:
        raise HTTPException(422, str(exc))
    except Exception:
        raise HTTPException(502, 'Não consegui ler esse canal. Confira o link e a internet e tente de novo.')
    with db.conectar() as con:
        c = con.execute('SELECT c.nome, COUNT(v.id) AS videos FROM canais c LEFT JOIN videos v ON v.canal_id = c.id '
                        'WHERE c.id = ? GROUP BY c.id', (canal_id,)).fetchone()
    return {'id': canal_id, 'nome': c['nome'], 'videos': c['videos']}


@app.delete('/api/pais/canais/{canal_id}', status_code=204, dependencies=[Depends(pais)])
def remover_canal(canal_id: str):
    with db.conectar() as con:
        con.execute('DELETE FROM canais WHERE id = ?', (canal_id,))
    return Response(status_code=204)


@app.post('/api/pais/atualizar', status_code=202, dependencies=[Depends(pais)])
def atualizar_agora():
    threading.Thread(target=catalogo.atualizar_todos, kwargs={'forcar': True}, daemon=True).start()
    return {'ok': True}


@app.get('/api/pais/canais/{canal_id}/videos', dependencies=[Depends(pais)])
def videos_do_canal(canal_id: str):
    with db.conectar() as con:
        linhas = con.execute('SELECT id, titulo, duracao, bloqueado FROM videos WHERE canal_id = ? ORDER BY posicao',
                             (canal_id,)).fetchall()
    return {'videos': [dict(l) for l in linhas]}


@app.put('/api/pais/videos/{video_id}', status_code=204, dependencies=[Depends(pais)])
def bloquear(video_id: str, dados: Bloqueio):
    _validar_id(video_id)
    with db.conectar() as con:
        con.execute('UPDATE videos SET bloqueado = ? WHERE id = ?', (1 if dados.bloqueado else 0, video_id))
    return Response(status_code=204)


@app.get('/api/saude')
def saude():
    return {'ok': True, 'em': time.time()}


app.mount('/', StaticFiles(directory=WEB, html=True), name='web')
