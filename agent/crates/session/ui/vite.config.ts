import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Tauri espera el servidor de desarrollo en el puerto 1420 (ver tauri.conf.json).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // La ventana Dashboard es el frontend, que en desarrollo corre aparte (dev:desktop).
    proxy: { '/dashboard': 'http://localhost:5174' },
  },
});
