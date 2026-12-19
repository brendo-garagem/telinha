<!--
Codex Project Document
Created by: Codex
Maintenance: Codex may update this document when authorized by the user.
Scope: Permission applies only to this file.
Human changes: Preserve unless explicitly instructed otherwise.
-->

# Perfil separado e áudio

Criado e verificado em 2026-09-25. Objetivo: executar YouTube Kids com login/extensões próprios e saída de áudio escolhida. Escopo: Ubuntu local, Chrome já instalado e PipeWire com compatibilidade PulseAudio.

A [documentação oficial do Chromium](https://www.chromium.org/developers/creating-and-using-profiles/) descreve `--user-data-dir` para instâncias com diretórios de dados separados. O [manual do pactl, de autoria dos desenvolvedores PulseAudio](https://man.archlinux.org/man/pactl.1.en) documenta listagem JSON e `move-sink-input` para mover streams individuais. Foram consultadas essas páginas e as saídas locais de `wpctl`, `pactl` e `google-chrome --version`.

Decisão: reutilizar Chrome com perfil dedicado, seletor Zenity e monitor Python que identifica streams por application.id ou ancestralidade do processo. PULSE_SINK orienta a abertura; o monitor reforça a seleção e permite alterações durante a reprodução. Não modificar a saída padrão global.

Confiança alta na separação documentada; roteamento depende da compatibilidade PulseAudio local e deve ser validado com stream real. O utilitário pactl 17 local apresentou falha JSON em descrições acentuadas; listar nomes/índices por JSON curto e descrições pelo formato textual evitou o problema. Login Google, fluxo do YouTube Kids e comportamento de bloqueadores dependem do usuário e dos serviços, não foram automatizados. Reavaliar após mudanças no backend de áudio do Chrome ou atualização principal do Ubuntu.

Validação local concluída: Chrome headless com perfil temporário gerou um stream silencioso real. A identificação por application.id e ancestralidade foi confirmada, assim como a troca entre H2002 + Spedioo, Speedio e H2002YG. Os destinos dos streams preexistentes e a saída padrão permaneceram iguais durante o teste. Foi necessária exceção na política Lua preexistente que reservava RAD para todo Chrome; backup preservado no projeto. Atalhos validados por desktop-file-validate e script por py_compile. Login e extensão ficam a cargo do usuário.

Revisão do requisito em 2026-09-25: usuário rejeitou reutilizar Chrome e aceitou fazer login diretamente no Chromium. Decisão anterior de reutilizar o executável Chrome superada. Usar Chromium Snap estável, publicado pela Canonical, com perfil próprio e janela de aplicativo. `snap info chromium` informa versão estável 153.0.8010.47, revisão 3537. Fonte: https://snapcraft.io/chromium. O seletor e a exceção de áudio permanecem exclusivos do aplicativo.

Validação da substituição: instalado Chromium Snap 153.0.8010.47 (3537). Teste com stream real silencioso confirmou executável `/snap/chromium/3537/usr/lib/chromium-browser/chrome`, perfil separado e alternância entre H2002 + Spedioo, Speedio e H2002YG. O nome interno do binário Chromium é `chrome`, mas o pacote é Chromium, independente de `/opt/google/chrome/chrome`. Os streams existentes e a saída padrão permaneceram inalterados durante a alternância.

Requisito final de áudio: YouTube Kids exclusivamente no RAD-12416; Chrome normal na saída combinada H2002 + Spedioo. Substituídos seletor livre e exceção de política por regra explícita de destino. Quando RAD não estiver disponível, a política interrompe a seleção sem fallback. Monitor identifica RAD pelo endereço Bluetooth, tolerando nomes que mudam na reconexão.
