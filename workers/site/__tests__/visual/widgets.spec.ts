import type { Presence } from '@nurodev/durable-discord-presence/client';
import { expect, test } from '@playwright/test';
import type { Page, WebSocketRoute } from '@playwright/test';

import { ACTIVE_PRESENCE } from '#/tests/fixtures/presence.fixture.ts';

const CHANGES_ATTRIBUTE = 'data-changes';
const IDLE_PRESENCE = {
	...ACTIVE_PRESENCE,
	spotify: null,
	vscode: null,
} satisfies Presence;
const NEXT_PRESENCE = {
	...ACTIVE_PRESENCE,
	spotify: {
		...ACTIVE_PRESENCE.spotify,
		artwork: {
			...ACTIVE_PRESENCE.spotify.artwork,
			url: 'https://i.scdn.co/image/next-artwork',
		},
		song: 'Something About Us',
	},
	vscode: {
		...ACTIVE_PRESENCE.vscode,
		file: 'global.css',
		logo: {
			...ACTIVE_PRESENCE.vscode.logo,
			url: 'https://cdn.discordapp.com/app-assets/1/3.webp',
		},
	},
} satisfies Presence;

/**
 * Answers the page's live connection in place of the `discord-presence` Worker, with the
 * frames that `durability` sends: the current presence, then an update.
 */
async function servePresence(
	page: Page,
	{ current, update }: { current: Presence | null; update: Presence },
): Promise<{ sendUpdate: (payload: Presence) => void }> {
	let live: WebSocketRoute | undefined;
	let seq = 0;

	function send(frame: object): void {
		live?.send(
			JSON.stringify({
				...frame,
				v: 1,
			}),
		);
	}

	function sendUpdate(payload: Presence): void {
		seq += 1;
		send({
			name: 'presence',
			payload,
			seq,
			type: 'event',
		});
	}

	await page.routeWebSocket('**/presence/*', (socket) => {
		live = socket;
		socket.onMessage((message) => {
			const { id, type } = JSON.parse(String(message));
			if (type === 'subscribe') {
				send({
					id,
					replayed: false,
					seq: 0,
					type: 'subscribed',
				});
				return;
			}

			send({
				id,
				output: current,
				type: 'result',
			});
			sendUpdate(update);
		});
	});

	return {
		sendUpdate,
	};
}

async function recordTransitions(
	page: Page,
	type: 'transitionend' | 'transitionrun',
): Promise<() => Promise<Array<string>>> {
	const handle = await page.evaluateHandle((eventType) => {
		const transitions: Array<string> = [];
		document.addEventListener(eventType, ({ propertyName, target }) => {
			// Chrome reports one on a link that gains or loses its `href`, even when the color
			// stays the same.
			if (propertyName === 'color') return;

			const element = [...document.querySelectorAll('#building *, #music *')].find(
				(candidate) => candidate === target,
			);
			if (!element) return;

			const part = element.getAttribute('src') ?? 'icon';
			const state = getComputedStyle(element).opacity === '0' ? 'hidden' : 'shown';
			transitions.push(
				`${element.closest('section')?.id} ${part} ${state} by ${propertyName}`,
			);
		});
		return transitions;
	}, type);

	return async () => {
		const transitions = await handle.jsonValue();
		return transitions.toSorted();
	};
}

test.beforeEach(async ({ page }) => {
	await page.route(
		/^https:\/\/(?:cdn\.discordapp\.com|i\.scdn\.co)\//u,
		async (route) =>
			route.fulfill({
				body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#888"/></svg>',
				contentType: 'image/svg+xml',
			}),
	);
});

test('change only when the live presence differs from the page', async ({ page }) => {
	await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	// Counts from when the HTML is parsed, which is before the page's module scripts run.
	await page.addInitScript((attribute) => {
		document.addEventListener('readystatechange', () => {
			if (document.readyState !== 'interactive') return;

			const island = document.querySelector('astro-island:has(#building)');
			if (!island) return;

			let changes = 0;
			new MutationObserver((records) => {
				// Astro removes this comment before the island hydrates, which on a slow machine
				// is after this starts to count.
				const isMarkerRemoval =
					records.length === 1 &&
					records[0]?.removedNodes[0]?.nodeValue === 'astro:end';
				if (isMarkerRemoval) return;

				changes += 1;
				document.documentElement.setAttribute(attribute, String(changes));
			}).observe(island, {
				// Leaves out the `ssr` attribute, which Astro removes as the island hydrates.
				attributeFilter: ['class', 'href', 'src', 'title'],
				characterData: true,
				childList: true,
				subtree: true,
			});
		});
	}, CHANGES_ATTRIBUTE);
	await page.goto('/');

	await expect(page.locator('#building')).toContainText('Editing index.astro');
	await expect(page.locator('html')).toHaveAttribute(CHANGES_ATTRIBUTE, '1');
	await expect(page.locator('#building')).toHaveScreenshot('widget-building.png');
	await expect(page.locator('#music')).toHaveScreenshot('widget-music.png');
});

test('come alive after a move from a static page', async ({ page }) => {
	const errors: Array<string> = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	await page.goto('/posts/');
	await page.evaluate(() => {
		document.documentElement.dataset.moved = 'false';
		document.addEventListener('astro:after-swap', () => {
			document.documentElement.dataset.moved = 'true';
		});
	});
	await page.locator('a[href="/"]').first().click();

	await expect(page.locator('#building')).toContainText('Editing index.astro');
	await expect(page.locator('html')).toHaveAttribute('data-moved', 'true');
	expect(errors).toEqual([]);
});

test('fade between the icon and the image', async ({ page }) => {
	await page.emulateMedia({
		reducedMotion: 'no-preference',
	});
	const { sendUpdate } = await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	await page.goto('/');
	const artwork = page.locator('#music img');
	await expect(artwork).toHaveAttribute('src', ACTIVE_PRESENCE.spotify.artwork.url);
	await expect(artwork).toHaveCSS('opacity', '1');
	await expect(page.locator('#building img')).toHaveCSS('opacity', '1');
	await expect(page.locator('#music').getByRole('link')).toHaveCount(1);

	const listToIdle = await recordTransitions(page, 'transitionend');
	sendUpdate(IDLE_PRESENCE);
	await expect
		.poll(listToIdle)
		.toEqual([
			`building ${ACTIVE_PRESENCE.vscode.logo.url} hidden by opacity`,
			`building ${ACTIVE_PRESENCE.vscode.logo.url} hidden by scale`,
			'building icon shown by opacity',
			'building icon shown by scale',
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} hidden by opacity`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} hidden by scale`,
			'music icon shown by opacity',
			'music icon shown by scale',
		]);
	await expect(page.locator('#music').getByRole('link')).toHaveCount(0);

	const listToActive = await recordTransitions(page, 'transitionend');
	sendUpdate(ACTIVE_PRESENCE);
	await expect
		.poll(listToActive)
		.toEqual([
			`building ${ACTIVE_PRESENCE.vscode.logo.url} shown by opacity`,
			`building ${ACTIVE_PRESENCE.vscode.logo.url} shown by scale`,
			'building icon hidden by opacity',
			'building icon hidden by scale',
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by opacity`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by scale`,
			'music icon hidden by opacity',
			'music icon hidden by scale',
		]);
});

test('fade between two images once the next one loads', async ({ page }) => {
	await page.emulateMedia({
		reducedMotion: 'no-preference',
	});
	const nextArtwork = Promise.withResolvers<null>();
	await page.route(NEXT_PRESENCE.spotify.artwork.url, async (route) => {
		await nextArtwork.promise;
		await route.fallback();
	});
	const { sendUpdate } = await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	await page.goto('/');
	const artwork = page.locator(
		`#music img[src="${ACTIVE_PRESENCE.spotify.artwork.url}"]`,
	);
	await expect(artwork).toHaveCSS('opacity', '1');
	await expect(page.locator('#building img')).toHaveCSS('opacity', '1');

	const listToNext = await recordTransitions(page, 'transitionend');
	const buildingTransitions = [
		`building ${ACTIVE_PRESENCE.vscode.logo.url} hidden by opacity`,
		`building ${ACTIVE_PRESENCE.vscode.logo.url} hidden by scale`,
		`building ${NEXT_PRESENCE.vscode.logo.url} shown by opacity`,
		`building ${NEXT_PRESENCE.vscode.logo.url} shown by scale`,
	];
	sendUpdate(NEXT_PRESENCE);
	await expect(page.locator('#music')).toContainText(NEXT_PRESENCE.spotify.song);
	await expect.poll(listToNext).toEqual(buildingTransitions);
	await expect(artwork).toHaveCSS('opacity', '1');

	nextArtwork.resolve(null);
	await expect
		.poll(listToNext)
		.toEqual([
			...buildingTransitions,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} hidden by opacity`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} hidden by scale`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} shown by opacity`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} shown by scale`,
		]);

	const listToPrevious = await recordTransitions(page, 'transitionend');
	sendUpdate(ACTIVE_PRESENCE);
	await expect
		.poll(listToPrevious)
		.toEqual([
			`building ${ACTIVE_PRESENCE.vscode.logo.url} shown by opacity`,
			`building ${ACTIVE_PRESENCE.vscode.logo.url} shown by scale`,
			`building ${NEXT_PRESENCE.vscode.logo.url} hidden by opacity`,
			`building ${NEXT_PRESENCE.vscode.logo.url} hidden by scale`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by opacity`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by scale`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} hidden by opacity`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} hidden by scale`,
		]);
});

test('fade back to the last image in a browser without `moveBefore`', async ({
	page,
}) => {
	await page.emulateMedia({
		reducedMotion: 'no-preference',
	});
	await page.addInitScript(() => {
		Reflect.deleteProperty(Element.prototype, 'moveBefore');
	});
	const { sendUpdate } = await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	await page.goto('/');
	const artwork = page.locator(
		`#music img[src="${ACTIVE_PRESENCE.spotify.artwork.url}"]`,
	);
	await expect(artwork).toHaveCSS('opacity', '1');
	await expect(page.locator('#building img')).toHaveCSS('opacity', '1');
	sendUpdate({
		...ACTIVE_PRESENCE,
		spotify: NEXT_PRESENCE.spotify,
	});
	await expect(artwork).toHaveCSS('opacity', '0');
	await expect(
		page.locator(`#music img[src="${NEXT_PRESENCE.spotify.artwork.url}"]`),
	).toHaveCSS('opacity', '1');

	const listToPrevious = await recordTransitions(page, 'transitionend');
	sendUpdate(ACTIVE_PRESENCE);
	await expect
		.poll(listToPrevious)
		.toEqual([
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by opacity`,
			`music ${ACTIVE_PRESENCE.spotify.artwork.url} shown by scale`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} hidden by opacity`,
			`music ${NEXT_PRESENCE.spotify.artwork.url} hidden by scale`,
		]);
});

test('swap the icon and the image at once with reduced motion', async ({ page }) => {
	const { sendUpdate } = await servePresence(page, {
		current: null,
		update: ACTIVE_PRESENCE,
	});
	await page.goto('/');
	await expect(page.locator('#music')).toContainText(ACTIVE_PRESENCE.spotify.song);
	const listToIdle = await recordTransitions(page, 'transitionrun');

	sendUpdate(IDLE_PRESENCE);
	await expect(page.locator('#music')).toContainText('Nothing right now');
	// The browser reports a new transition in the frame after the one that starts it.
	await page.evaluate(
		async () =>
			new Promise((resolve) => {
				requestAnimationFrame(() => {
					requestAnimationFrame(resolve);
				});
			}),
	);

	await expect(page.locator('#music img')).toHaveCSS('opacity', '0');
	const transitions = await listToIdle();
	expect(transitions).toEqual([]);
});
