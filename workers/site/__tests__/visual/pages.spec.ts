import { expect, test } from '@playwright/test';

const PAGES = [
	{
		name: 'home',
		path: '/',
	},
	{
		name: 'not-found',
		path: '/missing',
	},
	{
		name: 'post',
		path: '/posts/markdown_style_guide/',
	},
] as const satisfies Array<{
	name: string;
	path: string;
}>;

for (const { name, path } of PAGES) {
	test(name, async ({ page }) => {
		await page.goto(path);
		await expect(page).toHaveScreenshot(`${name}.png`, {
			fullPage: true,
		});
	});
}
