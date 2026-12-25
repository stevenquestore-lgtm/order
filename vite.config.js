import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const webRoot = resolve(process.cwd(), 'bloodchaos-ban/app/src/main/assets/www');
export default defineConfig({\n  plugins: [{\n    name: 'storefront-root-entry',\n    generateBundle(_options, bundle) {\n      const page = bundle['store.html'];\n      if (page) { page.fileName = 'index.html'; bundle['index.html'] = page; delete bundle['store.html']; }\n    }\n  }],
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
