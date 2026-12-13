import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths work both on GitHub Pages (/order/) and inside Android WebView.
  base: './',
  build: { target: 'es2020' }
});
