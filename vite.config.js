import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const webRoot = resolve(process.cwd(), 'bloodchaos-ban/app/src/main/assets/www');
export default defineConfig({
  root: webRoot,
  publicDir: false,
  base: './',
  build: {
    target: 'es2020',
    outDir: resolve(process.cwd(), 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(webRoot, 'store.html')
    }
  }
});
