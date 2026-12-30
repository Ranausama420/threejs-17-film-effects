// index.html = the castle, compare.html = before/after page for one step (/compare.html?step=3)
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
export default defineConfig({
  build: { rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), compare: resolve(import.meta.dirname, 'compare.html') } } },
});
