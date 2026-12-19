import { defineConfig } from 'vite';

// Os estilos e o ícone vêm de ../web e ../identidade, compartilhados com a versão do PC.
// --mode teste: emuladores do Firebase + YouTube de mentira (também no APK de teste).
export default defineConfig(({ command, mode }) => ({
  publicDir: command === 'serve' || mode === 'teste' ? 'dev-public' : false,
  server: { host: '127.0.0.1', port: 5173, fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
}));
