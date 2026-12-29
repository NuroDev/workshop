import { describe, it } from 'vite-plus/test';

import { compatibilityDate } from '#/cloudflare.ts';

describe('compatibilityDate', () => {
	it('is a date that is not in the future', ({ expect }) => {
		expect(compatibilityDate).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
		expect(Date.parse(compatibilityDate)).toBeLessThanOrEqual(Date.now());
	});
});
