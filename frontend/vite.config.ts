import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Aura vive en la UI del agente; la web la usa desde ahí, sin copiarla.
    alias: {
      '@aura': fileURLToPath(new URL('../agent/crates/session/ui/src/aura', import.meta.url)),
      // Comandos del agente, para la ventana Dashboard (src/desktop/).
      '@agent': fileURLToPath(new URL('../agent/crates/session/ui/src', import.meta.url)),
    },
  },
  server: {
    // En desarrollo, /api va al backend de NestJS. API_URL lo cambia (en TT-SERVER, la copia de
    // desarrollo usa el 3001 porque producción ocupa el 3000).
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
