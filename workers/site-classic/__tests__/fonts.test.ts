import { readFile } from 'node:fs/promises';

import { describe, it } from 'vite-plus/test';

describe('the fonts', () => {
	it('come from this repository, not from a font API', async ({ expect }) => {
		const config = await readFile(
			new URL('../astro.config.ts', import.meta.url),
			'utf8',
		);
		expect(config.match(/\bfontProviders\.\w+/gu)).toEqual(['fontProviders.local']);
	});
});
