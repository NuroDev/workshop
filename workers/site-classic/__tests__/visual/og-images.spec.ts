import { expect, test } from '@playwright/test';

const IMAGES = [
	{
		name: 'home',
		path: '/og.png',
	},
	{
		name: 'long-post',
		path: '/posts/cloudflare_is_almost_perfect/og.png',
	},
	{
		name: 'post',
		path: '/posts/markdown_style_guide/og.png',
	},
] as const satisfies Array<{
	name: string;
	path: string;
}>;

for (const { name, path } of IMAGES) {
	test(name, async ({ request }) => {
		const response = await request.get(path);
		const image = await response.body();
		expect(image).toMatchSnapshot(`${name}.png`);
	});
}
