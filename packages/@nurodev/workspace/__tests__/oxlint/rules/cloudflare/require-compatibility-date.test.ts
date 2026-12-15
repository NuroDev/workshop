import { it } from 'vite-plus/test';

import { requireCompatibilityDate } from '#/oxlint/rules/cloudflare/require-compatibility-date.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const OPTIONS = [{ date: '2026-10-01' }];

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-compatibility-date']).toBe('error');
});

ruleTester.run('cloudflare/require-compatibility-date', requireCompatibilityDate, {
	invalid: [
		{
			code: "export default defineConfig({ worker: { compatibilityDate: '2026-09-01' } });",
			errors: [
				{
					data: { date: '2026-10-01' },
					messageId: 'requireCompatibilityDate',
				},
			],
			name: 'another date',
			options: OPTIONS,
		},
		{
			code: "cloudflareTest({ miniflare: { 'compatibilityDate': getDate() } });",
			errors: 1,
			name: 'a date that the rule cannot read',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: "cloudflareTest({ miniflare: { compatibilityDate: '2026-10-01' } });",
			name: 'the date of the lint config',
			options: OPTIONS,
		},
		{
			code: "export const options = { [compatibilityDate]: '2026-09-01', releaseDate: '2026-09-01' };",
			name: 'another property',
			options: OPTIONS,
		},
		{
			code: "export default defineConfig({ worker: { compatibilityDate: '2026-09-01' } });",
			name: 'a file that the lint config sets no date for',
		},
	],
});
