<!--
Claude Project Document
Created by: Claude Code
Maintenance: Claude may update this document when authorized by the user.
Human changes: Preserve unless explicitly instructed otherwise.
-->

# Identidade visual — Telinha

Mascote: uma TV simpática com antenas, pés e um botão de play na tela. O desenho é original e não usa o logotipo nem as cores da marca YouTube.

| Papel | Cor |
|---|---|
| Fundo (degradê céu) | `#6FD6FF` → `#3A7BFF` |
| Contorno / texto | `#1D2B53` (azul-marinho) |
| Corpo da TV | `#FFF6E5` (creme) |
| Tela / antena 1 | `#FFD166` (amarelo) |
| Play | `#FF5A5F` (coral) |
| Antena 2 | `#FF7AA8` (rosa) |

Arquivos:
- `icone.svg`: ícone principal, fonte editável.
- `icone-audio.svg`: variante com selo de som, usada no atalho "Áudio RAD".
- `png/`: exportações de 16 a 512 px (Inkscape), `telinha-<tamanho>.png` e `telinha-audio-<tamanho>.png`.
- `sistema/project/`: o design system completo (tokens, README da marca, componentes, referências), publicado em https://claude.ai/artifact/QSpGkyJx9w6EW6KwyScfYB.
- `previa.png`: os tamanhos lado a lado.
- `backup-atalhos/`: atalhos `.desktop` e `youtube_kids.py` antes desta mudança.

Instalação: cópias em `~/.local/share/icons/hicolor/{16..512}x*/apps/` e `scalable/apps/` com os nomes `telinha` e `telinha-audio`. Os atalhos usam `Icon=telinha` e `Icon=telinha-audio`. Para reexportar depois de editar o SVG, use caminhos absolutos no Inkscape (Snap):
`inkscape "$PWD/icone.svg" -w 256 -h 256 -o "$PWD/png/telinha-256.png"`, copie os arquivos para o tema e rode `gtk-update-icon-cache -f -t ~/.local/share/icons/hicolor`.
