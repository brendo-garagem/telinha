"""Gera web/tokens.css e web/componentes.css a partir do design system em identidade/sistema/project."""
import json
import shutil
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DS = RAIZ / 'identidade/sistema/project'
T = json.loads((DS / 'tokens.json').read_text())


def bloco(seletor, linhas):
    return seletor + ' {\n' + ''.join(f'  {l};\n' for l in linhas) + '}\n'


claro, escuro, fixos = [], [], []
for t in T['color']['tokens']:
    claro.append(f"--{t['name']}: {t['value']['light']}")
    escuro.append(f"--{t['name']}: {t['value'].get('dark', t['value']['light'])}")
for t in T.get('shadow', {}).get('tokens', []):
    v = t['value']
    claro.append(f"--{t['name']}: {v['light'] if isinstance(v, dict) else v}")
    escuro.append(f"--{t['name']}: {v['dark'] if isinstance(v, dict) else v}")
for familia in ('spacing', 'radius', 'tamanho'):
    for t in T.get(familia, {}).get('tokens', []):
        fixos.append(f"--{t['name']}: {t['value']}")
for chave, pilha in T['type']['families'].items():
    fixos.append(f'--font-{chave}: {pilha}')

css = '/* Telinha — gerado de identidade/sistema/project/tokens.json por tools/gerar_tokens.py. Não editar. */\n'
css += bloco(':root', claro + fixos + ['color-scheme: light'])
css += '@media (prefers-color-scheme: dark) {\n' + bloco(':root:not([data-theme="light"])', escuro + ['color-scheme: dark']) + '}\n'
css += bloco(':root[data-theme="dark"]', escuro + ['color-scheme: dark'])
(RAIZ / 'web/tokens.css').write_text(css)
shutil.copy(DS / 'components/bundle.css', RAIZ / 'web/componentes.css')
shutil.copy(DS / 'assets/Logos/telinha-icone.svg', RAIZ / 'web/icone.svg')
print('tokens.css, componentes.css e icone.svg atualizados')
