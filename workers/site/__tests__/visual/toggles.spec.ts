import { expect, test } from '@playwright/test';

test.use({
	colorScheme: 'dark',
});

test('the theme toggle sets a theme that outlasts a move and a reload', async ({
	page,
}) => {
	const html = page.locator('html');
	const toggle = page.getByRole('button', {
		name: 'Toggle dark mode',
	});

	await page.goto('/posts/hello_world/');
	await expect(html).toContainClass('dark');

	await toggle.click();
	await expect(html).not.toContainClass('dark');

	await page.locator('a[href="/"]').first().click();
	await expect(page.locator('#music')).toBeVisible();
	await expect(html).not.toContainClass('dark');

	await page.reload();
	await expect(html).not.toContainClass('dark');

	await toggle.click();
	await expect(html).toContainClass('dark');
});

test('the sound toggle turns the sounds on, and that outlasts a move and a reload', async ({
	page,
}) => {
	const errors: Array<string> = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	const toggle = page.getByRole('button', {
		name: 'Sound effects',
	});
	// Nothing serves the live presence here, and a failed connection would log an error.
	await page.routeWebSocket('**/presence/*', () => {});

	await page.goto('/posts/hello_world/');
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');

	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');

	await page.locator('a[href="/"]').first().click();
	await expect(page.locator('#music')).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');

	await page.reload();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');

	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	expect(errors).toEqual([]);
});

test('the posts open to show the older ones', async ({ page }) => {
	await page.goto('/');
	const oldest = page.getByRole('link', {
		name: 'Hello World',
	});
	await expect(oldest).toBeHidden();

	await page.getByText('View more').click();
	await expect(oldest).toBeVisible();
});
