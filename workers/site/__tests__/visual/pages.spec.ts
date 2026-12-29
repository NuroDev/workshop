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
		// The footer shows the year of the build, which would change every screenshot of it in January.
		await page.getByText(/^© \d{4} Ben$/u).evaluateAll((elements) => {
			for (const element of elements) element.textContent = '© 2026 Ben';
		});
		await expect(page).toHaveScreenshot(`${name}.png`, {
			fullPage: true,
		});
	});
}
