import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  esbuild: { jsx: 'automatic' },
  build: {
    outDir: 'public/build',
    manifest: true,
    rollupOptions: { input: 'src/main.jsx' },
  },
});
