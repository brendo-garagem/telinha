# Telinha (app independente)

O mesmo app roda no navegador (Firebase Hosting) e no Android (APK com Capacitor). Não depende do PC.

- **Dados:** Firestore, um documento `familias/{uid}` por conta Google do adulto (`src/api.js` descreve a estrutura). As regras (`firestore.rules`) só deixam o dono ler e escrever.
- **YouTube:** YouTube Data API v3 com a chave do projeto (`src/youtube.js`). Pesquisa custa 100 unidades da cota diária gratuita de 10.000 (≈ 100 pesquisas/dia); ler canais custa quase nada.
- **Telas:** `src/main.js`, as mesmas da versão do PC. Estilos e ícone vêm de `../web`.
- **API interna:** `src/api.js` tem as mesmas rotas do antigo servidor Python, agora rodando no aparelho.
- **PIN:** PBKDF2 (210 mil iterações) guardado na conta; sessão de 30 min por aparelho; 5 erros travam 60 s.

## Rodar em teste (sem chaves)

Emuladores do Firebase + YouTube de mentira (dados gravados em `dev-public/dev/youtube-falso.json`, fora do Git):

```bash
export JAVA_HOME=$HOME/.local/opt/jdk21 PATH=$HOME/.local/opt/jdk21/bin:$PATH
npm run emuladores          # numa aba
npx vite --mode teste       # noutra; abre em http://127.0.0.1:5173
```

O botão "Entrar com Google" entra com uma conta de teste.

## Configurar de verdade

1. Copie `.env.exemplo` para `.env.local` e cole o `firebaseConfig` e a chave da API do YouTube.
2. No Firebase, registre o app Android `app.telinha` com o SHA-1 da chave que assina o APK e salve o `google-services.json` em `android/app/` (fora do Git).

## Gerar o APK

```bash
export JAVA_HOME=$HOME/.local/opt/jdk21 ANDROID_HOME=$HOME/Android/Sdk PATH=$HOME/.local/opt/jdk21/bin:$PATH
npm run apk                 # → android/app/build/outputs/apk/debug/app-debug.apk
```

APK de teste ligado aos emuladores: `npx vite build --mode teste`, e no `capacitor.config.json` só durante o `cap sync` use `allowMixedContent: true` e `server.cleartext: true` (os emuladores falam HTTP). Nunca publique um APK assim.
