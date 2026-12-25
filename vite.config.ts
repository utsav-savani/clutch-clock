import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        board: resolve(import.meta.dirname, 'board.html'),
        card: resolve(import.meta.dirname, 'card.html'),
      },
    },
  },
  test: {
    globals: true,
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: { include: ['src/domain/**', 'src/app/**', 'src/infra/**'], reporter: ['text', 'html'] },
  },
});
