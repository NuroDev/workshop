import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vite-plus/test';

import { getContentIconName, ICON_PATHS } from '#components/Icon';

describe('Nucleo icons', () => {
	it('has an SVG file for every supported icon', async () => {
		for (const path of Object.values(ICON_PATHS)) {
			const icon = await readFile(
				new URL(`../../public${path}`, import.meta.url),
				'utf8',
			);
			expect(icon).toContain('<svg');
		}
	});

	it('resolves configured content icons and rejects unknown names', () => {
		expect(getContentIconName('Blocks')).toBe('shapes');
		expect(() => getContentIconName('Unknown')).toThrow(
			'Unknown content icon: Unknown',
		);
	});
});
