"""PIN da área dos pais: guardado com scrypt, sessão curta por cookie."""
import hashlib
import hmac
import secrets
import time

from . import db

DURACAO_SESSAO = 30 * 60
MAX_ERROS = 5
ESPERA = 60
_sessoes = {}
_erros = {'n': 0, 'ate': 0.0}


def _hash(pin, sal):
    return hashlib.scrypt(pin.encode(), salt=sal, n=2 ** 14, r=8, p=1).hex()


def pin_valido(pin):
    return isinstance(pin, str) and len(pin) == 4 and pin.isdigit()


def pin_definido():
    return db.config('pin') is not None


def definir_pin(pin):
    sal = secrets.token_bytes(16)
    db.definir('pin', sal.hex() + ':' + _hash(pin, sal))


def conferir(pin):
    """Devolve (ok, segundos_de_espera)."""
    agora = time.time()
    if agora < _erros['ate']:
        return False, int(_erros['ate'] - agora) + 1
    guardado = db.config('pin')
    if not guardado or not pin_valido(pin):
        return False, 0
    sal, esperado = guardado.split(':')
    if hmac.compare_digest(_hash(pin, bytes.fromhex(sal)), esperado):
        _erros['n'] = 0
        return True, 0
    _erros['n'] += 1
    if _erros['n'] >= MAX_ERROS:
        _erros['n'] = 0
        _erros['ate'] = agora + ESPERA
        return False, ESPERA
    return False, 0


def abrir_sessao():
    token = secrets.token_urlsafe(32)
    _sessoes[token] = time.time() + DURACAO_SESSAO
    return token


def sessao_ativa(token):
    validade = _sessoes.get(token or '')
    if not validade or validade < time.time():
        _sessoes.pop(token or '', None)
        return False
    _sessoes[token] = time.time() + DURACAO_SESSAO
    return True


def fechar_sessao(token):
    _sessoes.pop(token or '', None)
