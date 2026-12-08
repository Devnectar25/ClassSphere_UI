/*
 * ClassSphere offline support (service worker).
 * - App files (/_next/static, images, fonts): served from the device once downloaded (they never change).
 * - Pages: fetched fresh when online; the last copy is used offline; never-opened pages show /offline.html.
 * - API data is NOT stored here: the app keeps it per signed-in user and clears it on sign-out.
 */
const VERSION = 'cs-v1';
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', event => {
    event.waitUntil(caches.open(PAGE_CACHE).then(c => c.addAll([OFFLINE_URL])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

const isStatic = url => url.pathname.startsWith('/_next/static/')
    || /\.(?:png|jpe?g|svg|webp|gif|ico|woff2?|ttf|css)$/i.test(url.pathname);

async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(STATIC_CACHE).then(c => c.put(request, copy));
    }
    return response;
}

async function pageNetworkFirst(request) {
    const url = new URL(request.url);
    const key = url.origin + url.pathname; // one copy per page, whatever the query string
    try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic' && !response.redirected) {
            const copy = response.clone();
            caches.open(PAGE_CACHE).then(c => c.put(key, copy));
        }
        return response;
    } catch {
        return (await caches.match(key)) || (await caches.match(OFFLINE_URL));
    }
}

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
        event.respondWith(pageNetworkFirst(request));
    } else if (isStatic(url)) {
        event.respondWith(cacheFirst(request));
    }
    // Everything else (route data for in-app navigation) goes to the network as usual; when it fails,
    // the app falls back to a full page load, which the page cache above answers.
});

// After sign-in the app sends its menu pages so they open offline even before they are visited.
self.addEventListener('message', event => {
    if (event.data?.type !== 'warm' || !Array.isArray(event.data.paths)) return;
    event.waitUntil((async () => {
        const pages = await caches.open(PAGE_CACHE);
        const files = await caches.open(STATIC_CACHE);
        for (const path of event.data.paths.slice(0, 40)) {
            try {
                const url = new URL(path, self.location.origin);
                if (url.origin !== self.location.origin) continue;
                const res = await fetch(url, { credentials: 'same-origin' });
                if (!res.ok || res.redirected) continue;
                const html = await res.clone().text();
                await pages.put(url.origin + url.pathname, res);
                const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
                for (const asset of assets) {
                    if (!(await files.match(asset))) {
                        const a = await fetch(asset).catch(() => null);
                        if (a && a.ok) await files.put(asset, a);
                    }
                }
            } catch {
                // offline or page unavailable: try again next time
            }
        }
    })());
});
