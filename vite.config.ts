import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { resolve, join } from 'node:path';
import { writeFileSync } from 'node:fs';

/**
 * Emits sw.js with a precache list of every built file, so after one load the
 * booth runs with the network unplugged (game, leaderboard window and card page).
 */
function offlineServiceWorker(): Plugin {
  const extra = ['index.html', 'board.html', 'card.html', 'icon.svg', 'manifest.webmanifest', 'monetize.json'];
  return {
    name: 'clutch-offline-sw',
    apply: 'build',
    // writeBundle (not generateBundle) so the HTML pages are already in the bundle list.
    writeBundle(opts, bundle) {
      const files = [...new Set([...Object.keys(bundle), ...extra])].filter((f) => !f.endsWith('.map') && f !== 'sw.js').sort();
      const version = Date.now().toString(36);
      const source = `// Generated at build time. Cache-first, versioned precache.
const CACHE = 'clutch-clock-${version}';
const FILES = ${JSON.stringify(['./', ...files.map((f) => `./${f}`)])};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match('./index.html', { ignoreVary: true })))
  );
});
`;
      writeFileSync(join(opts.dir ?? 'dist', 'sw.js'), source);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offlineServiceWorker()],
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
    coverage: { include: ['src/domain/**', 'src/app/**'], reporter: ['text', 'html'] },
  },
});
