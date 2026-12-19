# CartaoVideo

Cartão branco com a miniatura em 16:9, a duração, o coração de favorito, o título em até duas linhas e o canal.

- **O consumidor fornece:** a miniatura (`img` dentro de `tl-video__thumb`), o título, o nome do canal, a cor do canal (`tl-bolinha`), a duração e o estado de favorito em `aria-pressed`.
- **Continuar assistindo:** acrescente `tl-video__progresso` com a largura do quanto já foi visto, na cor `ceu`.
- **Favorito:** salva só o link do vídeo. O coração fica `coral` e preenchido quando ativo, com 44px de área de toque.
- O cartão inteiro é o alvo de toque para tocar o vídeo, e o coração é um alvo separado.
- **Não use** texto sobre a miniatura além da duração, nem badges de "novo" piscando.
