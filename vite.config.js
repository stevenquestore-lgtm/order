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
      input: { app: resolve(webRoot, 'index.html'), store: resolve(webRoot, 'store.html') },
      // HIKARI's VRM loader resolves these through the existing import map and
      // bundled vendor files. Keep the specifiers intact in the browser build.
      external: ['@pixiv/three-vrm', 'three', /^three\//]
    }
  }
});
