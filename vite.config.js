import { defineConfig } from 'vite';

// base: './' keeps every asset relative, so the same dist works at
// https://<user>.github.io/<repo>/ as well as any other sub-path host.
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    // Lower the syntax a little for older in-car Chromium builds.
    target: ['es2018', 'chrome70', 'safari13'],
    cssTarget: ['chrome70', 'safari13'],
    sourcemap: false,
  },
});
