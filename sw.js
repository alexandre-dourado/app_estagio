/**
 * sw.js — Service Worker
 * Estratégia: Cache-First para assets estáticos, Network-First para dados dinâmicos.
 * Garante funcionamento 100% offline após a primeira visita.
 */

const CACHE_NAME = 'diario-estagio-v1.2';

// Assets que serão cacheados na instalação (shell do app)
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css'
];

// ─── INSTALL ──────────────────────────────────────────────────────────────────
// Cacheia todos os assets estáticos na instalação
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Cacheando assets estáticos...');
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('[SW] Alguns assets não puderam ser cacheados (modo offline?)', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE ─────────────────────────────────────────────────────────────────
// Remove caches de versões antigas ao ativar novo SW
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME)
          .map(name => {
            console.log(`[SW] Removendo cache antigo: ${name}`);
            return caches.delete(name);
          })
      );
    }).then(() => self.clients.claim())
  );
});

// ─── FETCH ────────────────────────────────────────────────────────────────────
// Estratégia: Cache-First com fallback para rede
self.addEventListener('fetch', (event) => {
  // Ignora requisições não-GET e chrome-extension
  if (event.request.method !== 'GET') return;
  if (event.request.url.startsWith('chrome-extension')) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Serve do cache e atualiza em background
        fetch(event.request)
          .then(networkResponse => {
            if (networkResponse && networkResponse.ok) {
              caches.open(CACHE_NAME).then(cache => {
                cache.put(event.request, networkResponse.clone());
              });
            }
          })
          .catch(() => {}); // silencia erros de rede em background
        return cachedResponse;
      }

      // Não está no cache — busca na rede e armazena
      return fetch(event.request)
        .then(networkResponse => {
          if (!networkResponse || !networkResponse.ok) return networkResponse;
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
          return networkResponse;
        })
        .catch(() => {
          // Offline e não cacheado — retorna fallback para HTML
          if (event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('./index.html');
          }
        });
    })
  );
});
