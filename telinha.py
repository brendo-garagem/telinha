#!/usr/bin/python3
"""Telinha: app de vídeos da família em Chromium, com saída de áudio própria."""
import fcntl
import json
import os
import re
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time

# O terminal do VS Code Snap pode herdar locales incompatíveis com o host.
os.environ.pop('LOCPATH', None)

ROOT = Path(__file__).resolve().parent
STATE = Path.home() / '.config/youtube-kids'
PROFILE = Path.home() / 'snap/chromium/common/youtube-kids-profile'
BROWSER = '/snap/bin/chromium'
CONFIG = STATE / 'audio.json'
# Identificador interno usado pela regra WirePlumber que reserva o RAD; não renomear sem mudar o .lua.
APP_ID = 'local.youtube-kids'
ICON = str(ROOT / 'identidade/png/telinha-128.png')
ICON_AUDIO = str(ROOT / 'identidade/png/telinha-audio-128.png')
PORTA = int(os.environ.get('TELINHA_PORTA', '8787'))
ENDERECO = f'http://127.0.0.1:{PORTA}/'
VENV_PY = ROOT / '.venv/bin/python'
PACTL = shutil.which('pactl') or str(ROOT / 'vendor/pulseaudio/usr/bin/pactl')


def pulse(*args):
    return subprocess.check_output([PACTL, *map(str, args)], text=True, timeout=8,
                                   env=dict(os.environ, LC_ALL='C.UTF-8'))


def items(kind):
    if kind == 'sinks':
        # pactl 17 possui falhas na serialização JSON de descrições UTF-8.
        sinks = json.loads(pulse('-f', 'json', 'list', 'short', 'sinks'))
        descriptions = {}
        name = None
        for line in pulse('list', 'sinks').splitlines():
            line = line.strip()
            if line.startswith('Name: '):
                name = line[6:]
            elif line.startswith('Description: ') and name:
                descriptions[name] = line[13:]
        for sink in sinks:
            sink['description'] = descriptions.get(sink['name'], sink['name'])
        return sinks
    return json.loads(pulse('-f', 'json', 'list', kind))


def settings():
    try:
        return json.loads(CONFIG.read_text())
    except (FileNotFoundError, ValueError):
        return {}


def rad_sink(sinks):
    for sink in sinks:
        name = sink['name']
        if name.startswith(('bluez_output.', 'bluez_output_')) and not name.startswith('bluez_output_internal'):
            if 'CAB49650578D' in re.sub(r'[^a-zA-Z0-9]', '', name).upper():
                return name
    return None


def belongs_to_profile(pid):
    """Identifica somente esta instância, inclusive seu subprocesso de áudio."""
    visited = set()
    while pid and pid not in visited:
        visited.add(pid)
        try:
            proc = Path('/proc') / str(pid)
            argv = (proc / 'cmdline').read_bytes().split(b'\0')
            if os.fsencode('--user-data-dir=' + str(PROFILE)) in argv:
                return True
            # Chrome pode reescrever argv como uma única string (setproctitle).
            command = b' '.join(argv).decode(errors='replace')
            if re.search(r'(?:^|\s)--user-data-dir=' + re.escape(str(PROFILE)) + r'(?=\s|$)', command):
                return True
            # O nome entre parênteses pode conter espaços.
            stat = (proc / 'stat').read_text().rsplit(')', 1)[1].split()
            pid = int(stat[1])
        except (OSError, ValueError, IndexError):
            return False
    return False


def profile_running():
    try:
        pid = int(os.readlink(PROFILE / 'SingletonLock').rsplit('-', 1)[1])
        return belongs_to_profile(pid)
    except (OSError, ValueError):
        return False


def route(sink):
    sinks = {s['name']: s['index'] for s in items('sinks')}
    if sink not in sinks:
        return False
    for stream in items('sink-inputs'):
        props = stream.get('properties', {})
        owned = props.get('application.id') == APP_ID
        if not owned:
            try:
                owned = belongs_to_profile(int(props.get('application.process.id', 0)))
            except ValueError:
                owned = False
        if owned and stream['sink'] != sinks[sink]:
            pulse('move-sink-input', stream['index'], sink)
    return True


def monitor():
    with (STATE / 'monitor.lock').open('w') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        idle = 0
        while idle < 15:
            idle = 0 if profile_running() else idle + 1
            try:
                sink = rad_sink(items('sinks'))
                if sink:
                    route(sink)
            except (OSError, subprocess.SubprocessError, ValueError) as exc:
                print(f'Áudio: {exc}', file=sys.stderr, flush=True)
            time.sleep(1)


def servidor_no_ar():
    try:
        with socket.create_connection(('127.0.0.1', PORTA), timeout=0.5):
            return True
    except OSError:
        return False


def subir_servidor(log):
    """Sobe o servidor da Telinha em segundo plano, se ainda não estiver rodando."""
    if servidor_no_ar():
        return
    if not VENV_PY.exists():
        raise RuntimeError('Ambiente da Telinha não instalado. Rode: uv venv .venv && uv pip install -r requirements.txt')
    subprocess.Popen([str(VENV_PY), '-m', 'uvicorn', 'app.servidor:app', '--host', '127.0.0.1', '--port', str(PORTA)],
                     cwd=ROOT, stdout=log, stderr=log, start_new_session=True)
    for _ in range(60):
        if servidor_no_ar():
            return
        time.sleep(0.25)
    raise RuntimeError('O servidor da Telinha não respondeu. Veja ~/.config/youtube-kids/launcher.log.')


def main():
    STATE.mkdir(parents=True, exist_ok=True, mode=0o700)
    if '--monitor' in sys.argv:
        monitor()
        return
    sinks = items('sinks')
    if '--check' in sys.argv:
        print(json.dumps({'chromium': BROWSER if Path(BROWSER).exists() else None, 'profile': str(PROFILE),
                          'outputs': [s['description'] for s in sinks],
                          'selection': settings()}, ensure_ascii=False, indent=2))
        return
    sink = rad_sink(sinks)
    choosing = '--choose-audio' in sys.argv
    if not sink:
        raise RuntimeError('A Telinha usa somente o RAD-12416. Conecte o RAD antes de abrir.')
    CONFIG.write_text(json.dumps({'sink': sink, 'mode': 'rad-only'}, indent=2) + '\n')
    if choosing:
        subprocess.run(['zenity', '--info', '--title=Telinha — Áudio RAD', '--window-icon=' + ICON_AUDIO,
                        '--text=Telinha: somente RAD-12416.\nChrome normal: H2002 + Spedioo.'])
    route(sink)
    with (STATE / 'launcher.log').open('a') as log:
        subprocess.Popen([sys.executable, str(Path(__file__).resolve()), '--monitor'],
                         stdout=log, stderr=log, start_new_session=True)
        if choosing:
            return
        if not Path(BROWSER).exists():
            raise RuntimeError('Chromium não instalado. Instale o pacote Chromium pela loja do Ubuntu.')
        env = dict(os.environ, PULSE_SINK=sink,
                   PULSE_PROP=f'application.id={APP_ID} application.name="Telinha"',
                   CHROME_DESKTOP='telinha.desktop')
        if '--extensions' in sys.argv:
            window = ['--new-window', 'https://chromewebstore.google.com/']
        elif '--classico' in sys.argv:
            window = ['--app=https://www.youtubekids.com/']
        else:
            subir_servidor(log)
            window = ['--app=' + ENDERECO]
        subprocess.Popen([BROWSER, '--user-data-dir=' + str(PROFILE),
                          '--class=Telinha', '--no-first-run', '--no-default-browser-check',
                          '--disable-background-mode', *window],
                         env=env, stdout=log, stderr=log, start_new_session=True)


if __name__ == '__main__':
    try:
        main()
    except (OSError, subprocess.SubprocessError, ValueError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        subprocess.run(['zenity', '--error', '--title=Telinha', '--window-icon=' + ICON, '--text=' + str(exc)])
        sys.exit(1)
