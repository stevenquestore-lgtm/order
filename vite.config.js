import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const webRoot = resolve(process.cwd(), 'bloodchaos-ban/app/src/main/assets/www');
export default defineConfig({
  plugins: [{
    name: 'storefront-root-entry',
    generateBundle(_options, bundle) {
      const page = bundle['store.html'];
      if (page) { page.fileName = 'index.html'; bundle['index.html'] = page; delete bundle['store.html']; }
    }
  }],
  root: webRoot,
  publicDir: false,
  base: './',
  build: {
    target: 'es2020',
    outDir: resolve(process.cwd(), 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: { index: resolve(webRoot, 'store.html') },
      // HIKARI's VRM loader resolves these through the existing import map and
      // bundled vendor files. Keep the specifiers intact in the browser build.
      external: ['@pixiv/three-vrm', 'three', /^three\//]
    }
  }
});
