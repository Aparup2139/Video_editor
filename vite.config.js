import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // so that the site also works from a subfolder
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 }, // three.js is large, and loads after the page
});
