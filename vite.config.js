import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// The browser distribution is the same HTML/CSS/JS application used by Android WebView.
// Keeping the source directory as Vite root preserves all relative media, music and module paths.
const webRoot = resolve(process.cwd(), 'bloodchaos-ban/app/src/main/assets/www');
export default defineConfig({
  root: webRoot,
  publicDir: false,
  base: './',
  build: {
    target: 'es2020',
    outDir: resolve(process.cwd(), 'dist'),
    emptyOutDir: true
  }
});
