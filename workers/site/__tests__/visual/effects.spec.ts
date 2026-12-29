import { expect, test } from '@playwright/test';

test('confetti falls on the birthday, then goes away', async ({ page }) => {
	await page.clock.install({
		time: new Date('2027-08-09T12:00:00'),
	});
	await page.goto('/posts/hello_world/');
	const confetti = page.locator('[data-confetti]');
	await expect(confetti.locator('span')).toHaveCount(250);

	await page.clock.runFor(6_500);
	await expect(confetti).toHaveCount(0);
});

test('confetti stays away on any other day', async ({ page }) => {
	await page.clock.install({
		time: new Date('2027-08-11T12:00:00'),
	});
	await page.goto('/posts/hello_world/');
	// Astro removes `ssr` from an island once its component has rendered in the browser.
	await expect(page.locator('astro-island:not([ssr])')).toBeAttached();

	await expect(page.locator('[data-confetti]')).toHaveCount(0);
});

test('confetti stays hidden with reduced motion', async ({ page }) => {
	await page.emulateMedia({
		reducedMotion: 'reduce',
	});
	await page.clock.install({
		time: new Date('2027-08-09T12:00:00'),
	});
	await page.goto('/posts/hello_world/');

	await expect(page.locator('[data-confetti]')).toBeAttached();
	await expect(page.locator('[data-confetti]')).toBeHidden();
});
