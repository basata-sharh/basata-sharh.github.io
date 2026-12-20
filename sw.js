/* ببساطة شرح المنهج — service worker */
const CACHE = 'basata-v8';
const SHELL = [
    '/',
    '/index.html',
    '/offline.html',
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => undefined))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

/** A dead connection should fall back to the saved page quickly, not hang. */
function networkFirst(request, timeoutMs) {
    return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve(null);
        }, timeoutMs);
        fetch(request, { cache: 'no-store' }).then((response) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(response);
        }).catch(() => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(null);
        });
    });
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    // Videos stream when online; they are never cached.
    if (url.pathname.startsWith('/videos/')) return;
    // The app package changes only on a release, so it always comes from the network.
    if (url.pathname.startsWith('/app/')) return;
    // Digital Asset Links is read by Android to verify the app, so it must always be
    // answered by the network: never served from, or written to, the cache.
    if (url.pathname.startsWith('/.well-known/')) return;

    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            const fresh = await networkFirst(request, 10000);
            if (fresh && fresh.ok) {
                const cache = await caches.open(CACHE);
                cache.put(request, fresh.clone()).catch(() => undefined);
                return fresh;
            }
            const cached = await caches.match(request);
            if (cached) return cached;
            const offline = await caches.match('/offline.html');
            return offline || new Response('', { status: 503, statusText: 'offline' });
        })());
        return;
    }

    event.respondWith((async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
            const response = await fetch(request);
            if (response.ok && response.type === 'basic') {
                const cache = await caches.open(CACHE);
                cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
        } catch (error) {
            const offline = await caches.match('/offline.html');
            if (offline && request.destination === 'document') return offline;
            throw error;
        }
    })());
});
