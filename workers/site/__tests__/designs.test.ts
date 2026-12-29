import { describe, it } from 'vite-plus/test';

import { getAssetsPath } from '#/designs.ts';
import worker from '#/index.ts';

describe('the classic design', () => {
	it.for([
		{
			content: 'a page',
			path: '/',
		},
		{
			content: 'an asset that it built',
			path: `/${getAssetsPath('classic')}/app.js`,
		},
	])(
		'serves $content to a visitor who picked no design',
		async ({ path }, { expect }) => {
			const response = await worker.fetch(
				new Request(new URL(path, 'https://example.com')),
				{
					DESIGN_CLASSIC: {
						fetch: async () => new Response('classic'),
					},
				},
			);

			const body = await response.text();
			expect(body).toBe('classic');
		},
	);
});
