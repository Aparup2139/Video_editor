import { defineConfig } from 'vite';
import { musicApi } from './music-api.js';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // so that the site also works from a subfolder
  plugins: [react(), {
    name: 'yaadreel-music',
    configureServer(server) { server.middlewares.use(musicApi); },
    configurePreviewServer(server) { server.middlewares.use(musicApi); },
  }],
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 }, // three.js is large, and loads after the page
});
