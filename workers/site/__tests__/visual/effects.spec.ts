import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { WAVE_INTERVAL_MS } from '#/utils/meteors.ts';

const WAVE_START = new Date(WAVE_INTERVAL_MS * 223_000_017);

async function listMeteors(page: Page): Promise<Array<string>> {
	const meteors = page.locator('[data-meteors] > span');
	await expect(meteors).not.toHaveCount(0);
	return meteors.evaluateAll((elements) =>
		elements.map((element) => String(element.getAttribute('style'))),
	);
}

test('meteors are the same in every browser, on every page', async ({
	browser,
	page,
}) => {
	const time = new Date(WAVE_START.getTime() + 2_500);
	const other = await browser.newPage({
		viewport: {
			height: 844,
			width: 390,
		},
	});
	await page.clock.setFixedTime(time);
	await other.clock.setFixedTime(time);
	await page.goto('/');
	await other.goto('/posts/');

	const meteors = await listMeteors(page);
	const otherMeteors = await listMeteors(other);
	expect(otherMeteors).toEqual(meteors);

	await other.locator('a[href="/"]').first().click();
	await expect(other.locator('#building')).toBeVisible();
	const nextPageMeteors = await listMeteors(other);
	expect(nextPageMeteors).toEqual(meteors);
	await other.close();
});

test('meteors come in waves', async ({ page }) => {
	await page.clock.install({
		time: WAVE_START,
	});
	await page.goto('/posts/');
	const first = await listMeteors(page);

	await page.clock.runFor(WAVE_INTERVAL_MS);
	const second = await listMeteors(page);
	expect(second).not.toEqual(first);
});

test('meteors join a wave partway', async ({ page }) => {
	await page.clock.setFixedTime(new Date(WAVE_START.getTime() + 2_500));
	await page.goto('/posts/');
	await listMeteors(page);
	// Playwright finishes running animations before a screenshot, which hides the meteors, and
	// Chrome on Linux draws paused ones a little differently each time.
	await page.evaluate(() => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			animation.currentTime = 0;
			animation.commitStyles();
			animation.cancel();
		}
	});

	await expect(page).toHaveScreenshot('meteors.png', {
		clip: {
			height: 256,
			width: 1_280,
			x: 0,
			y: 0,
		},
	});
});

test('confetti falls on the birthday, then goes away', async ({ page }) => {
	await page.clock.install({
		time: new Date('2027-08-09T12:00:00'),
	});
	await page.goto('/posts/');
	const confetti = page.locator('[data-confetti]');
	await expect(confetti.locator('span')).toHaveCount(250);

	await page.clock.runFor(6_500);
	await expect(confetti).toHaveCount(0);
});

test('confetti stays away on any other day', async ({ page }) => {
	await page.clock.install({
		time: new Date('2027-08-11T12:00:00'),
	});
	await page.goto('/posts/');
	await listMeteors(page);

	await expect(page.locator('[data-confetti]')).toHaveCount(0);
});

test('neither shows with reduced motion', async ({ page }) => {
	await page.emulateMedia({
		reducedMotion: 'reduce',
	});
	await page.clock.install({
		time: new Date('2027-08-09T12:00:00'),
	});
	await page.goto('/posts/');

	await expect(page.locator('[data-confetti]')).toBeAttached();
	await expect(page.locator('[data-confetti]')).toBeHidden();
	await expect(page.locator('[data-meteors]')).toBeHidden();
});
