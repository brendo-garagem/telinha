# Botão

Pílula de toque grande com sombra sólida embaixo, que "afunda" 4px quando apertada.

- **`tl-btn--sol`**: a ação principal da criança, como Assistir. Só nas telas da criança, no máximo um por tela, com `alvo-grande` (88px).
- **`tl-btn--ceu`**: ação principal da área dos pais. Nas telas da criança, use só para seleção.
- **`tl-btn--contorno`**: navegação e ações neutras.
- **`tl-btn--icone`**: botão redondo de `alvo-minimo` (64px) só com ícone. Sempre com `aria-label`.

O consumidor fornece um ícone SVG antes do texto, que é obrigatório nas telas da criança, e uma ou duas palavras. Não use dois botões `sol` lado a lado nem texto longo dentro do botão.
