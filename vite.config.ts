import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// base は相対パス。GitHub Pages などサブディレクトリ配信でもそのまま動く。
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  define: {
    // デバッグUIは開発時とE2E用ビルドだけ。本番ビルドでは false になり、コードごと除去される。
    __DEBUG_TOOLS__: JSON.stringify(mode !== 'production'),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules')) return /three|fiber|drei/.test(id) ? 'three' : 'vendor';
        },
      },
    },
  },
  test: { include: ['src/tests/**/*.test.ts'], environment: 'node', testTimeout: 60_000 },
}));
