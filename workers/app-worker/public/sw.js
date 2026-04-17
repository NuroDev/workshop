// @ts-check

/// <reference lib="es2022" />
/// <reference lib="webworker" />
/// <reference no-default-lib="true" />

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const CACHE = 'app-worker-offline-v2';
const OFFLINE_URL = '/offline';

/** @type {Set<RequestDestination>} */
const ASSET_DESTINATIONS = new Set(['style', 'script', 'font', 'image']);

/**
 * Fetch the offline fallback page and store it in the cache so it can be
 * served when the network is unreachable.
 *
 * @returns {Promise<void>}
 */
async function precacheOfflinePage() {
	const cache = await caches.open(CACHE);
	await cache.add(new Request(OFFLINE_URL, { cache: 'reload' }));
}

/**
 * Remove any caches from previous service-worker versions and take control of
 * existing clients so the updated worker serves their requests immediately.
 *
 * @returns {Promise<void>}
 */
async function clearStaleCaches() {
	const keys = await caches.keys();
	await Promise.all(
		keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)),
	);
	await sw.clients.claim();
}

/**
 * Network-first handler for navigation requests. When the network fails, the
 * offline page itself is served from cache and every other path is redirected
 * to `/offline` so the client router lands on the dedicated offline route.
 *
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function handleNavigation(request) {
	const url = new URL(request.url);

	try {
		return await fetch(request);
	} catch {
		if (url.pathname === OFFLINE_URL) {
			const cached = await caches.match(OFFLINE_URL);
			return cached ?? Response.error();
		}
		return Response.redirect(OFFLINE_URL, 302);
	}
}

/**
 * Cache-first handler for same-origin static assets. Successful network
 * responses are written back to the cache so subsequent offline loads can be
 * served without hitting the network.
 *
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function handleAsset(request) {
	const cached = await caches.match(request);
	if (cached) return cached;

	try {
		const response = await fetch(request);
		if (response.ok) {
			const cache = await caches.open(CACHE);
			cache.put(request, response.clone());
		}
		return response;
	} catch {
		return Response.error();
	}
}

sw.addEventListener('install', (event) => {
	event.waitUntil(precacheOfflinePage());
	sw.skipWaiting();
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(clearStaleCaches());
});

sw.addEventListener('fetch', (event) => {
	const request = event.request;

	if (request.method !== 'GET') return;

	if (request.mode === 'navigate') {
		event.respondWith(handleNavigation(request));
		return;
	}

	const url = new URL(request.url);
	if (
		url.origin === sw.location.origin &&
		ASSET_DESTINATIONS.has(request.destination)
	) {
		event.respondWith(handleAsset(request));
	}
});
