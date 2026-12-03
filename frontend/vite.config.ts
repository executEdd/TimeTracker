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
    },
  },
  server: {
    // En desarrollo, /api va al backend de NestJS.
    proxy: {
      '/api': { target: 'http://localhost:3000', rewrite: (path) => path.replace(/^\/api/, '') },
    },
  },
});
