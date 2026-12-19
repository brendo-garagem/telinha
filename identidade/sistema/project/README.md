Telinha é o app de vídeos da família: a criança só vê vídeos de canais que os pais aprovaram, e quem escolhe o que aparece primeiro é um algoritmo que roda só em casa. A interface é **limpa e infantil**: muito respiro, quase nenhuma palavra, formas redondas e cores fortes em pequenas doses sobre um fundo claro. O público é de 3 a 8 anos, e a criança pode ainda não ler.

## Princípios

- **Imagem antes de palavra.** Cada tela se entende só pelas miniaturas, avatares, cores e ícones. Botão nunca é só texto: sempre ícone mais uma ou duas palavras.
- **Uma ação por tela.** Nas telas da criança, a única cor de ação é `sol`, em no máximo um `tl-btn--sol` visível. O resto fica em `tl-btn--contorno`.
- **Dedos pequenos, alvos grandes.** Nada que a criança toque tem menos de `alvo-minimo` (64px). As ações principais e as teclas usam `alvo-grande` (88px). Entre dois alvos, pelo menos `espaco-3`.
- **Raso e previsível.** No máximo dois níveis: início e vídeo. A tela de fim de vídeo já traz sugestões, para ela não precisar voltar. Início e voltar ficam sempre no mesmo lugar, no topo.
- **Nada de botão colado na borda de baixo**, onde a mão apoia e toca sem querer.
- **Calmo, sem pressão.** Nada pisca nem toca sozinho. Sem reprodução automática, contagem regressiva, selos, sequência de dias ou rolagem infinita.
- **Dois mundos, uma marca.** A tela da criança é colorida. A área dos pais usa `fundo-pais`, só `tinta`, `tinta-suave` e `ceu`, mais texto e alvos de 44px. É reconhecível como "não é minha" para a criança.

## Voz e texto

- **Com a criança:** frases de até cinco palavras, no "você" e no presente, e quem fala é o mascote. Exemplos: "Oi! O que vamos ver?", "Assistir", "Acabou! Quer ver outro?", "Chame um adulto para entrar aqui."
- **Com os pais:** frases diretas e informativas. Exemplos: "Cole o link de um canal do YouTube.", "3 canais aprovados · 214 vídeos", "PIN incorreto. Tente de novo."
- **Caixa:** frase normal, com só a primeira letra maiúscula. Caixa alta só no `rotulo` da área dos pais.
- **Sem emoji** na interface. A alegria vem da cor, da forma e do mascote.
- **Narração (opcional):** os pais podem ligar a leitura em voz alta dos rótulos. A interface nunca depende de som, porque o app pode estar no mudo.

## Cor

- **Telas e superfícies:** as telas usam `fundo`, e cartões e painéis usam `superficie`. Texto sempre em `tinta`, e o secundário em `tinta-suave`.
- **`sol` é a ação da criança:** Assistir, OK e Ver de novo, sempre com `on-sol`. Nunca é texto sobre fundo claro.
- **`ceu` é a marca:** seleção, o anel do canal escolhido, progresso e links. Na área dos pais, também botão principal (`tl-btn--ceu`).
- **`coral` é play e favorito:** só como ícone ou preenchimento.
- **`rosa`:** ilustração e avatares, nunca em controles.
- **Proporção:** de 70 a 80% de qualquer tela é `fundo` e `superficie`, porque as miniaturas já trazem muita cor. Não junte cor forte e animação no mesmo elemento.
- **Erro:** o sistema não tem vermelho de erro. Avisos usam `tinta` sobre `superficie-ceu`, com uma frase clara.
- **Temas:** o claro é o padrão. O escuro é para a noite e a TV, com fundo azul-noite, e mantém `sol` e `coral`.

## Tipografia

- **Fredoka** (`--font-display`): títulos e botões, em `titulo-xl`, `titulo` e `botao`. São títulos curtos de peso 600.
- **Nunito** (`--font-texto`): título do vídeo (`cartao`, 20px), canal e duração (`legenda`, 16px), texto dos pais (`corpo`) e `rotulo`.
- **Tamanho mínimo:** nas telas da criança, nada abaixo de 16px. Na TV, multiplique a escala por 1,5.
- **Título do vídeo:** sempre `cartao`, cortado em duas linhas.
- **Saudação:** `titulo-xl` uma vez por tela.

## Forma, espaço e profundidade

- **Cantos:** tudo é redondo, nada tem canto vivo. Botões e avatares usam `raio-pilula`, miniaturas e cartões usam `raio-md`, e painéis usam `raio-lg`.
- **Profundidade:** a única sombra é `sombra-adesivo`, sólida e sem desfoque. Botões usam a sombra da própria cor (`ceu-sombra`, `sol-sombra`) e afundam 4px ao apertar. Nada de sombra borrada nem vidro fosco, que somem na TV.
- **Gradiente:** só no ícone do app.
- **Densidade:** no celular, de 3 a 4 cartões visíveis por fileira, com a pontinha do próximo. No PC, `cartao-largura`. Na TV, de 5 a 6.
- **Margens laterais:** `espaco-4` no celular, `espaco-6` no PC e `margem-tv` (5%) na TV.
- **Espaçamento:** `espaco-8` entre fileiras e `espaco-4` entre cartões.

## Tela inicial

As fileiras seguem esta ordem:
1. **Canais:** avatares `tl-canal`, a navegação principal.
2. **Continuar assistindo** (`ceu`).
3. **Favoritos** (`coral`).
4. **Para você** (`sol`).
5. **Novidades dos canais** (`rosa`).

Uma fileira sem vídeos não aparece. O cadeado da área dos pais fica no canto de cima, discreto, em `tl-btn--contorno tl-btn--icone`.

## Movimento

- **Curto e físico:** de 120 a 200ms com `ease`. Botões afundam ao apertar e cartões sobem 3px no hover.
- **Mascote:** pode dar um pulinho ao abrir a tela de fim de vídeo. Nada se mexe em loop.
- **Reduzir movimento:** com `prefers-reduced-motion`, tudo para no estado final, inclusive a ampliação do foco.

## Foco, TV e controle remoto

- **Foco forte:** todo alvo focável recebe o anel `foco` (4px sólido, afastado 4px) e cresce para `foco-escala` (1,06). Cartões também ganham uma sombra maior. É marinho no tema claro e amarelo no escuro.
- **Setas:** a ordem segue a leitura, fileira por fileira e da esquerda para a direita. Tudo é alcançável pelas setas, sem nenhum gesto.
- **Margem segura:** `margem-tv` em volta da tela.

## Área dos pais

- **Entrada:** pelo `PortaoPais`, com PIN de 4 dígitos, teclas de `alvo-grande` e o mascote avisando "Chame um adulto para entrar aqui."
- **Dentro:** o fundo é `fundo-pais`. Links ficam sobre `superficie`, porque `ceu` sobre `fundo-pais` dá só 4,15:1. A densidade é de adulto (`corpo`, alvos de 44px), com as mesmas formas da marca.

## Ícones

Use os SVGs de `assets/Icones/`: play, coração, casa, cadeado, voltar e estrela. Eles têm traço de 2,5px, pontas redondas, grade de 24px e são mostrados a 28px nos botões. Um ícone que falte deve seguir o mesmo desenho, como o "ver de novo" do `FimDoVideo`. Botão só com ícone usa `tl-btn--icone` com `aria-label`.

## Logo e mascote

- **Símbolo:** a TV mascote em `assets/Logos/telinha-icone.svg`. O nome Telinha é escrito em Fredoka 600 na cor `tinta`.
- **Papel do mascote:** guia e narrador. Aparece no portão dos pais, no fim do vídeo e nos estados vazios.
- **Não faça:** não redesenhe a TV, não troque as cores do ícone, não ponha o símbolo sobre fotos e não use vermelho com play branco, que lembra outra marca.

## Componentes

Os estilos estão em `components/bundle.css`, com classes `tl-` e sem JavaScript: `tl-btn`, `tl-video` com `tl-fav`, `tl-fileira`, `tl-canal`, `tl-portao` com `tl-tecla`, e `tl-fim`. O CSS carrega Fredoka e Nunito do Google Fonts.
