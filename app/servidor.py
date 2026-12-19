"""Servidor da Telinha: API local e interface web.

A criança só lê o que foi aprovado para o perfil dela. Tudo que muda o catálogo passa pela área dos pais (PIN).
"""
import random
import threading
import time
from datetime import date
from pathlib import Path

from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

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


def _perfil(con, perfil_id):
    linha = con.execute('SELECT id, nome, cor FROM perfis WHERE id = ?', (perfil_id,)).fetchone()
    if not linha:
        raise HTTPException(404, 'Perfil não encontrado.')
    return dict(linha)


# ---------- leitura para a criança ----------

VISIVEL = '''v.bloqueado = 0 AND (
  EXISTS(SELECT 1 FROM aprovados_canal ac WHERE ac.perfil_id = :p AND ac.canal_id = v.canal_id)
  OR EXISTS(SELECT 1 FROM aprovados_video av WHERE av.perfil_id = :p AND av.video_id = v.id))'''
CAMPOS = '''v.id, v.titulo, v.duracao, v.canal_id, c.nome AS canal, c.cor AS canal_cor,
            EXISTS(SELECT 1 FROM favoritos f WHERE f.perfil_id = :p AND f.video_id = v.id) AS favorito,
            pr.posicao AS visto, pr.concluido'''
BASE = f'''SELECT {CAMPOS} FROM videos v JOIN canais c ON c.id = v.canal_id
           LEFT JOIN progresso pr ON pr.video_id = v.id AND pr.perfil_id = :p WHERE {VISIVEL}'''


def _cartao(linha):
    d = dict(linha)
    d['favorito'] = bool(d['favorito'])
    d['progresso'] = (d['visto'] / d['duracao']) if d.get('visto') and d.get('duracao') else 0
    d.pop('visto', None)
    return d


def _intercalar(grupos, limite):
    """Pega um de cada canal por vez, para nenhum canal dominar a fileira."""
    grupos = [list(g) for g in grupos]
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


@app.get('/api/perfis')
def perfis():
    with db.conectar() as con:
        return {'perfis': [dict(r) for r in con.execute('SELECT id, nome, cor FROM perfis ORDER BY id')]}


@app.get('/api/inicio')
def inicio(p: int = Query(...)):
    with db.conectar() as con:
        perfil = _perfil(con, p)
        a = {'p': p}
        canais = [dict(r) for r in con.execute(
            f'''SELECT c.id, c.nome, c.avatar, c.cor FROM canais c
                WHERE EXISTS(SELECT 1 FROM videos v WHERE v.canal_id = c.id AND {VISIVEL})
                ORDER BY c.adicionado_em''', a)]
        continuar = [_cartao(r) for r in con.execute(
            BASE + ' AND pr.concluido = 0 AND pr.posicao > 15 AND (v.duracao IS NULL OR pr.posicao < v.duracao - 20)'
                   ' ORDER BY pr.atualizado_em DESC LIMIT 12', a)]
        favoritos = [_cartao(r) for r in con.execute(
            f'''SELECT {CAMPOS} FROM favoritos fv JOIN videos v ON v.id = fv.video_id
                JOIN canais c ON c.id = v.canal_id
                LEFT JOIN progresso pr ON pr.video_id = v.id AND pr.perfil_id = :p
                WHERE fv.perfil_id = :p AND {VISIVEL} ORDER BY fv.criado_em DESC LIMIT 30''', a)]
        novos = [_cartao(r) for r in con.execute(BASE + ' AND v.posicao < 4 ORDER BY v.posicao', a)]
        nao_vistos = [_cartao(r) for r in con.execute(BASE + ' AND pr.video_id IS NULL', a)]
    # Ainda sem algoritmo: sorteio do dia entre vídeos não vistos, intercalando canais.
    sorteio = random.Random(date.today().toordinal() * 1000 + p)
    sorteio.shuffle(nao_vistos)
    ja = {v['id'] for v in continuar}
    para_voce = _intercalar(_por_canal([v for v in nao_vistos if v['id'] not in ja]), 20)
    novidades = _intercalar(_por_canal(novos), 16)
    return {'perfil': perfil, 'canais': canais, 'continuar': continuar, 'favoritos': favoritos,
            'para_voce': para_voce, 'novidades': novidades}


@app.get('/api/canal/{canal_id}')
def canal(canal_id: str, p: int = Query(...)):
    with db.conectar() as con:
        _perfil(con, p)
        c = con.execute('SELECT id, nome, avatar, cor FROM canais WHERE id = ?', (canal_id,)).fetchone()
        videos = [_cartao(r) for r in con.execute(BASE + ' AND v.canal_id = :c ORDER BY v.posicao',
                                                   {'p': p, 'c': canal_id})] if c else []
    if not c or not videos:
        raise HTTPException(404, 'Esse canal não está aqui.')
    return {'canal': dict(c), 'videos': videos}


def _sugestoes(con, p, video_id, canal_id, limite):
    a = {'p': p, 'v': video_id, 'c': canal_id, 'n': limite}
    filtro = ' AND v.id != :v AND (pr.concluido IS NULL OR pr.concluido = 0)'
    mesmo = [_cartao(r) for r in con.execute(BASE + filtro + ' AND v.canal_id = :c ORDER BY RANDOM() LIMIT :n', a)]
    outros = [_cartao(r) for r in con.execute(BASE + filtro + ' AND v.canal_id != :c ORDER BY RANDOM() LIMIT :n', a)]
    return _intercalar([outros, mesmo], limite)


@app.get('/api/video/{video_id}')
def video(video_id: str, p: int = Query(...)):
    _validar_id(video_id)
    with db.conectar() as con:
        _perfil(con, p)
        v = con.execute(BASE + ' AND v.id = :v', {'p': p, 'v': video_id}).fetchone()
        if not v:
            raise HTTPException(404, 'Esse vídeo não está aqui.')
        v = _cartao(v)
        pr = con.execute('SELECT posicao, concluido FROM progresso WHERE perfil_id = ? AND video_id = ?',
                         (p, video_id)).fetchone()
        v['inicio'] = int(pr['posicao']) if pr and not pr['concluido'] and pr['posicao'] > 15 else 0
        return {'video': v, 'mais': _sugestoes(con, p, video_id, v['canal_id'], 12),
                'fim': _sugestoes(con, p, video_id, v['canal_id'], 2)}


class Progresso(BaseModel):
    posicao: float
    duracao: float | None = None
    evento: str = 'progresso'   # inicio | progresso | pausa | fim | saida


def _visivel(con, p, video_id):
    if not con.execute(f'SELECT 1 FROM videos v WHERE v.id = :v AND {VISIVEL}', {'p': p, 'v': video_id}).fetchone():
        raise HTTPException(404, 'Esse vídeo não está aqui.')


@app.post('/api/progresso/{video_id}', status_code=204)
def progresso(video_id: str, dados: Progresso, p: int = Query(...)):
    _validar_id(video_id)
    if dados.evento not in ('inicio', 'progresso', 'pausa', 'fim', 'saida'):
        raise HTTPException(422, 'Evento desconhecido.')
    agora = db.agora()
    fim = dados.evento == 'fim' or bool(dados.duracao and dados.posicao >= dados.duracao - 5)
    with db.conectar() as con:
        _perfil(con, p)
        _visivel(con, p, video_id)
        con.execute('INSERT INTO eventos(perfil_id, video_id, tipo, posicao, duracao, em) VALUES(?,?,?,?,?,?)',
                    (p, video_id, dados.evento, dados.posicao, dados.duracao, agora))
        con.execute(
            '''INSERT INTO progresso(perfil_id, video_id, posicao, duracao, concluido, atualizado_em) VALUES(?,?,?,?,?,?)
               ON CONFLICT(perfil_id, video_id) DO UPDATE SET posicao = excluded.posicao,
                 duracao = COALESCE(excluded.duracao, duracao),
                 concluido = MAX(concluido, excluded.concluido),
                 vezes = vezes + (CASE WHEN ? = 'inicio' THEN 1 ELSE 0 END),
                 atualizado_em = excluded.atualizado_em''',
            (p, video_id, dados.posicao, dados.duracao, 1 if fim else 0, agora, dados.evento))
        if dados.evento == 'inicio':
            # Começar de novo um vídeo já concluído conta como rever.
            con.execute('UPDATE progresso SET concluido = 0 WHERE perfil_id = ? AND video_id = ? AND posicao < 5',
                        (p, video_id))
    return Response(status_code=204)


@app.put('/api/favoritos/{video_id}', status_code=204)
def favoritar(video_id: str, p: int = Query(...)):
    _validar_id(video_id)
    with db.conectar() as con:
        _perfil(con, p)
        _visivel(con, p, video_id)
        v = con.execute('SELECT v.titulo, v.duracao, v.canal_id, c.nome FROM videos v JOIN canais c ON c.id = v.canal_id '
                        'WHERE v.id = ?', (video_id,)).fetchone()
        con.execute('INSERT OR IGNORE INTO favoritos(perfil_id, video_id, link, titulo, canal_id, canal_nome, duracao, '
                    'criado_em) VALUES(?,?,?,?,?,?,?,?)', (p, video_id, link(video_id), v['titulo'], v['canal_id'],
                                                           v['nome'], v['duracao'], db.agora()))
    return Response(status_code=204)


@app.delete('/api/favoritos/{video_id}', status_code=204)
def desfavoritar(video_id: str, p: int = Query(...)):
    _validar_id(video_id)
    with db.conectar() as con:
        con.execute('DELETE FROM favoritos WHERE perfil_id = ? AND video_id = ?', (p, video_id))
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


class NovoPerfil(BaseModel):
    nome: str = Field(min_length=1, max_length=30)
    cor: str | None = None


class NovoCanal(BaseModel):
    link: str | None = None
    canal_id: str | None = None


class NovoVideo(BaseModel):
    video_id: str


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


# Perfis

@app.get('/api/pais/perfis', dependencies=[Depends(pais)])
def listar_perfis():
    with db.conectar() as con:
        linhas = con.execute(
            '''SELECT p.id, p.nome, p.cor,
                 (SELECT COUNT(*) FROM aprovados_canal a WHERE a.perfil_id = p.id) AS canais,
                 (SELECT COUNT(*) FROM aprovados_video a WHERE a.perfil_id = p.id) AS videos
               FROM perfis p ORDER BY p.id''').fetchall()
    return {'perfis': [dict(l) for l in linhas], 'cores': db.CORES_PERFIL}


@app.post('/api/pais/perfis', dependencies=[Depends(pais)])
def criar_perfil(dados: NovoPerfil):
    nome = dados.nome.strip()
    if not nome:
        raise HTTPException(422, 'Escreva um nome.')
    with db.conectar() as con:
        total = con.execute('SELECT COUNT(*) FROM perfis').fetchone()[0]
        if total >= 8:
            raise HTTPException(422, 'A Telinha aceita até 8 perfis.')
        cor = dados.cor if dados.cor in db.CORES_PERFIL else db.CORES_PERFIL[total % len(db.CORES_PERFIL)]
        cur = con.execute('INSERT INTO perfis(nome, cor, criado_em) VALUES(?,?,?)', (nome, cor, db.agora()))
        return {'id': cur.lastrowid, 'nome': nome, 'cor': cor}


@app.patch('/api/pais/perfis/{perfil_id}', status_code=204, dependencies=[Depends(pais)])
def editar_perfil(perfil_id: int, dados: NovoPerfil):
    nome = dados.nome.strip()
    if not nome:
        raise HTTPException(422, 'Escreva um nome.')
    with db.conectar() as con:
        _perfil(con, perfil_id)
        cor = dados.cor if dados.cor in db.CORES_PERFIL else None
        con.execute('UPDATE perfis SET nome = ?, cor = COALESCE(?, cor) WHERE id = ?', (nome, cor, perfil_id))
    return Response(status_code=204)


@app.delete('/api/pais/perfis/{perfil_id}', status_code=204, dependencies=[Depends(pais)])
def apagar_perfil(perfil_id: int):
    with db.conectar() as con:
        _perfil(con, perfil_id)
        con.execute('DELETE FROM perfis WHERE id = ?', (perfil_id,))
        _limpar_catalogo(con)
    return Response(status_code=204)


def _limpar_catalogo(con):
    """Tira do catálogo o que nenhum perfil aprova mais."""
    con.execute('''DELETE FROM canais WHERE
                     NOT EXISTS(SELECT 1 FROM aprovados_canal a WHERE a.canal_id = canais.id)
                     AND NOT EXISTS(SELECT 1 FROM aprovados_video a JOIN videos v ON v.id = a.video_id
                                    WHERE v.canal_id = canais.id)''')
    con.execute('''DELETE FROM videos WHERE posicao = 9999
                     AND NOT EXISTS(SELECT 1 FROM aprovados_video a WHERE a.video_id = videos.id)
                     AND NOT EXISTS(SELECT 1 FROM aprovados_canal a WHERE a.canal_id = videos.canal_id)''')


# Aprovações de um perfil

@app.get('/api/pais/perfis/{perfil_id}/aprovados', dependencies=[Depends(pais)])
def aprovados(perfil_id: int):
    with db.conectar() as con:
        perfil = _perfil(con, perfil_id)
        canais = con.execute(
            '''SELECT c.*, COUNT(v.id) AS videos, SUM(v.bloqueado) AS bloqueados
               FROM aprovados_canal a JOIN canais c ON c.id = a.canal_id LEFT JOIN videos v ON v.canal_id = c.id
               WHERE a.perfil_id = ? GROUP BY c.id ORDER BY a.aprovado_em''', (perfil_id,)).fetchall()
        avulsos = con.execute(
            '''SELECT v.id, v.titulo, v.duracao, v.bloqueado, c.nome AS canal FROM aprovados_video a
               JOIN videos v ON v.id = a.video_id JOIN canais c ON c.id = v.canal_id
               WHERE a.perfil_id = ? ORDER BY a.aprovado_em DESC''', (perfil_id,)).fetchall()
    return {'perfil': perfil, 'canais': [dict(l) for l in canais], 'videos': [dict(l) for l in avulsos],
            'atualizando': catalogo._trava.locked()}


@app.post('/api/pais/perfis/{perfil_id}/canais', dependencies=[Depends(pais)])
def aprovar_canal(perfil_id: int, dados: NovoCanal):
    with db.conectar() as con:
        _perfil(con, perfil_id)
    origem = dados.link or (f'https://www.youtube.com/channel/{dados.canal_id}' if dados.canal_id else '')
    if not origem:
        raise HTTPException(422, 'Escolha um canal ou cole um link.')
    if dados.link and (vid := catalogo.video_do_link(dados.link)):
        r = aprovar_video(perfil_id, NovoVideo(video_id=vid))
        return {**r, 'tipo': 'video'}
    try:
        canal_id = catalogo.adicionar(origem)
    except catalogo.LinkInvalido as exc:
        raise HTTPException(422, str(exc))
    except Exception:
        raise HTTPException(502, 'Não consegui ler esse canal. Confira o link e a internet e tente de novo.')
    with db.conectar() as con:
        con.execute('INSERT OR IGNORE INTO aprovados_canal(perfil_id, canal_id, aprovado_em) VALUES(?,?,?)',
                    (perfil_id, canal_id, db.agora()))
        c = con.execute('SELECT c.nome, COUNT(v.id) AS videos FROM canais c LEFT JOIN videos v ON v.canal_id = c.id '
                        'WHERE c.id = ? GROUP BY c.id', (canal_id,)).fetchone()
    return {'id': canal_id, 'nome': c['nome'], 'videos': c['videos'], 'tipo': 'canal'}


@app.delete('/api/pais/perfis/{perfil_id}/canais/{canal_id}', status_code=204, dependencies=[Depends(pais)])
def desaprovar_canal(perfil_id: int, canal_id: str):
    with db.conectar() as con:
        con.execute('DELETE FROM aprovados_canal WHERE perfil_id = ? AND canal_id = ?', (perfil_id, canal_id))
        _limpar_catalogo(con)
    return Response(status_code=204)


@app.post('/api/pais/perfis/{perfil_id}/videos', dependencies=[Depends(pais)])
def aprovar_video(perfil_id: int, dados: NovoVideo):
    _validar_id(dados.video_id)
    with db.conectar() as con:
        _perfil(con, perfil_id)
        ja = con.execute('SELECT 1 FROM videos WHERE id = ?', (dados.video_id,)).fetchone()
    if not ja:
        try:
            catalogo.adicionar_video(dados.video_id)
        except catalogo.LinkInvalido as exc:
            raise HTTPException(422, str(exc))
        except Exception:
            raise HTTPException(502, 'Não consegui ler esse vídeo. Tente de novo.')
    with db.conectar() as con:
        con.execute('INSERT OR IGNORE INTO aprovados_video(perfil_id, video_id, aprovado_em) VALUES(?,?,?)',
                    (perfil_id, dados.video_id, db.agora()))
        v = con.execute('SELECT titulo FROM videos WHERE id = ?', (dados.video_id,)).fetchone()
    return {'id': dados.video_id, 'titulo': v['titulo']}


@app.delete('/api/pais/perfis/{perfil_id}/videos/{video_id}', status_code=204, dependencies=[Depends(pais)])
def desaprovar_video(perfil_id: int, video_id: str):
    _validar_id(video_id)
    with db.conectar() as con:
        con.execute('DELETE FROM aprovados_video WHERE perfil_id = ? AND video_id = ?', (perfil_id, video_id))
        _limpar_catalogo(con)
    return Response(status_code=204)


# Pesquisa no YouTube (só adultos)

@app.get('/api/pais/pesquisa', dependencies=[Depends(pais)])
def pesquisa(q: str = Query(min_length=2, max_length=80), tipo: str = 'canais', perfil: int | None = None):
    if tipo not in ('canais', 'videos'):
        raise HTTPException(422, 'Tipo de pesquisa desconhecido.')
    try:
        itens = catalogo.pesquisar_canais(q) if tipo == 'canais' else catalogo.pesquisar_videos(q)
    except Exception:
        raise HTTPException(502, 'A pesquisa no YouTube falhou. Confira a internet e tente de novo.')
    if perfil:
        with db.conectar() as con:
            if tipo == 'canais':
                ok = {r[0] for r in con.execute('SELECT canal_id FROM aprovados_canal WHERE perfil_id = ?', (perfil,))}
                for i in itens:
                    i['aprovado'] = i['id'] in ok
            else:
                ok = {r[0] for r in con.execute('SELECT video_id FROM aprovados_video WHERE perfil_id = ?', (perfil,))}
                canais = {r[0] for r in con.execute('SELECT canal_id FROM aprovados_canal WHERE perfil_id = ?', (perfil,))}
                for i in itens:
                    i['aprovado'] = i['id'] in ok or i.get('canal_id') in canais
    return {'itens': itens}


# Catálogo geral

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
