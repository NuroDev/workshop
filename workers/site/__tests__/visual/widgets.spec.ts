import type { Presence } from '@nurodev/durable-discord-presence/client';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { ACTIVE_PRESENCE } from '#/tests/fixtures/presence.fixture.ts';

const CHANGES_ATTRIBUTE = 'data-changes';

/**
 * Answers the page's live connection in place of the `discord-presence` Worker, with the
 * frames that `durability` sends: the current presence, then an update.
 */
async function servePresence(
	page: Page,
	{ current, update }: { current: Presence | null; update: Presence },
): Promise<void> {
	await page.routeWebSocket('**/presence/*', (socket) => {
		function send(frame: object): void {
			socket.send(
				JSON.stringify({
					...frame,
					v: 1,
				}),
			);
		}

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
			send({
				name: 'presence',
				payload: update,
				seq: 1,
				type: 'event',
			});
		});
	});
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
			new MutationObserver(() => {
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
