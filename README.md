<!--
Codex Project Document
Created by: Codex
Maintenance: Codex may update this document when authorized by the user.
Scope: Permission applies only to this file.
Human changes: Preserve unless explicitly instructed otherwise.
-->

# Telinha

App de vídeos da família (antes chamado "YouTube Kids", renomeado em 2026-12-19). A criança vê só vídeos dos canais que os pais aprovaram, numa interface própria; o histórico e as recomendações ficam só neste PC.

## Como funciona (fase 1, 2026-12-19)

- `telinha` sobe o servidor local (`app/servidor.py`, FastAPI em `127.0.0.1:8787`) se ele não estiver no ar e abre `http://127.0.0.1:8787/` na janela de app do Chromium, com o áudio no RAD.
- Perfis: cada criança tem um perfil (nome e cor) com os próprios canais, vídeos avulsos, favoritos e histórico. Com mais de um perfil, a Telinha pergunta "Quem vai assistir?" (a escolha fica salva no aparelho; "Trocar" no topo volta à pergunta).
- Área dos pais: cadeado no canto da tela inicial. Na primeira vez pede para criar um PIN de 4 números e o primeiro perfil. Só o adulto pesquisa e aprova: pesquisa canais ou vídeos no YouTube (Modo Restrito, sem conta e sem chave de API) e aprova o canal inteiro ou um vídeo avulso para o perfil escolhido; também aceita colar link de canal, playlist ou vídeo. Bloquear um vídeo tira ele de todos os perfis. Cinco erros seguidos de PIN travam por 60 s.
- A criança não pesquisa nada.
- Leitura de vídeo avulso: o YouTube pede verificação de robô ao abrir a página de um vídeo, então o servidor usa os dados que a pesquisa já trouxe ou o oEmbed público. Listas de canais e pesquisas continuam pelo yt-dlp.
- Banco na versão 2 (`PRAGMA user_version`): a migração da fase 1 põe o que existia num perfil "Criança".
- Catálogo (`app/catalogo.py`): o yt-dlp lê até 200 vídeos de cada canal ao aprovar e os 60 mais recentes a cada 6 h, só dos canais aprovados inteiros por algum perfil. Sem conta Google e sem API.
- Tela inicial: Canais, Continuar assistindo, Favoritos, Para você (sorteio diário entre não vistos, intercalando canais) e Novidades. O algoritmo de verdade é a fase 2; os sinais (início, progresso, pausa, fim, saída) já são gravados em `eventos`.
- Player: o player incorporado do YouTube (youtube-nocookie). No fim do vídeo aparece a tela "Acabou! Quer ver outro?" em vez de tocar outro sozinho.
- Favorito guarda o link e os dados do vídeo.
- Dados: `~/.local/share/telinha/telinha.db` (SQLite).
- Interface: `web/` sem framework. Cores e componentes vêm do design system: depois de mudar `identidade/sistema/project/`, rode `.venv/bin/python tools/gerar_tokens.py`.
- Ambiente: `uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt` (o Ubuntu daqui não tem `python3-venv`).
- Modo antigo: `telinha --classico` abre o youtubekids.com como antes.
- Por enquanto só neste PC (o servidor escuta em 127.0.0.1). Celular, tablet e TV são a fase 3. Instalado para brendo em 2026-09-25. Abra **Telinha** no menu de aplicativos ou no dock. A saída é fixa no RAD-12416; conecte-o antes de abrir. Entre com sua conta Google e instale o bloqueador de anúncios pela Chrome Web Store dentro dessa janela.

Áudio fixo: **Telinha → RAD-12416**; **Chrome normal → H2002 + Spedioo**. O atalho **Telinha — Áudio RAD** informa essa configuração. O menu de contexto do atalho principal oferece acesso à loja de extensões.

O aplicativo usa Chromium instalado pelo Snap oficial da Canonical, com executável e perfil separados do Google Chrome. Abre o site em janela de aplicativo (classe `Telinha`). Faça o login Google dentro do Chromium. Para instalar o adblock, use a ação **Instalar extensões / Adblock** do atalho ou execute `telinha --extensions`. A loja abre no mesmo perfil Chromium.

- Código: `~/Documentos/telinha/telinha.py`
- Comando: `~/.local/bin/telinha` (`youtube-kids` continua como link para ele)
- Perfil e login: `~/snap/chromium/common/youtube-kids-profile/`
- Saída escolhida: `~/.config/youtube-kids/audio.json`
- Log: `~/.config/youtube-kids/launcher.log`
- Diagnóstico: `telinha --check`

Nomes internos mantidos de propósito: `local.youtube-kids` (application.id da regra de áudio), `~/.config/youtube-kids/` e `~/snap/chromium/common/youtube-kids-profile/` (login Google e adblock). Renomear exige mudar o `.lua` e reiniciar o WirePlumber, ou mover o perfil com o Chromium fechado.

A política WirePlumber reserva o RAD ao aplicativo `local.youtube-kids`. O Chrome normal e os demais aplicativos seguem a saída combinada existente. Sem RAD disponível, não há fallback para outra saída na Telinha. O monitor reencontra o RAD pelo endereço Bluetooth, mesmo que o nome da saída mude na reconexão. Não alteramos a saída padrão global.

Dependências do host: Chromium Snap, Python 3, Zenity, PipeWire/PulseAudio e libpulse. `vendor/pulseaudio/` contém ferramentas extraídas do pacote oficial Ubuntu `pulseaudio-utils` 1:17.0+dfsg1-2ubuntu4, baixado com APT; usa as bibliotecas do sistema. Chromium é instalado separadamente pelo Snap e recebe atualizações automáticas; revalidar o utilitário de áudio após atualização de versão do Ubuntu.

Para remover, exclua os dois atalhos `telinha*.desktop` de `~/.local/share/applications/`, os ícones `telinha*` em `~/.local/share/icons/hicolor/`, `~/.local/bin/telinha`, o link `~/.local/bin/youtube-kids` e a pasta deste projeto. Excluir `~/.config/youtube-kids` remove as preferências do seletor; excluir `~/snap/chromium/common/youtube-kids-profile` também apaga login e extensões. O diretório antigo `~/.config/youtube-kids/chrome-profile`, se existir, foi preservado, mas não é usado.

Identidade visual: [ícone e paleta](identidade/README.md) e o design system publicado em https://claude.ai/artifact/QSpGkyJx9w6EW6KwyScfYB (fonte local em `identidade/sistema/project/`). Os atalhos usam os ícones `telinha` e `telinha-audio` instalados em `~/.local/share/icons/hicolor/`.

Fundamentação: [perfil separado e áudio](knowledge/perfil-audio/research.md).

Integração: `~/.local/share/wireplumber/scripts/60-desktop-audio-routing.lua` implementa o destino exclusivo por application.id. A política anterior a esta mudança está em `vendor/60-desktop-audio-routing.before-rad-only.lua`; o backup inicial também foi preservado. Não restaurar backups cegamente se houver alterações posteriores. A seleção livre foi substituída pela saída fixa a pedido do usuário.
