import { it } from 'vite-plus/test';

import { requireCompatibilityDate } from '#/oxlint/rules/cloudflare/require-compatibility-date.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'dated/packages/queues/package.json': '{}',
	'dated/packages/queues/vite.config.ts':
		"cloudflareTest({ miniflare: { 'compatibilityDate': '2026-09-01' } });",
	'dated/pnpm-workspace.yaml': '',
	'dated/workers/pds/cloudflare.config.ts':
		"export default defineConfig({ worker: { compatibilityDate: '2026-10-01' } });",
	'dated/workers/pds/package.json': '{}',
	'undated/pnpm-workspace.yaml': '',
	'undated/workers/pds/package.json': '{}',
});
const testConfig = resolveFixture('dated/packages/queues/vite.config.ts');
const workerConfig = resolveFixture('dated/workers/pds/cloudflare.config.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-compatibility-date']).toBe('error');
});

ruleTester.run('cloudflare/require-compatibility-date', requireCompatibilityDate, {
	invalid: [
		{
			code: "cloudflareTest({ miniflare: { compatibilityDate: '2026-09-01' } });",
			errors: [
				{
					data: { date: '2026-10-01' },
					messageId: 'requireCompatibilityDate',
				},
			],
			filename: testConfig,
			name: 'a test config that is older than the Worker',
		},
		{
			code: "export default defineConfig({ worker: { 'compatibilityDate': '2026-09-01' } });",
			errors: 1,
			filename: workerConfig,
			name: 'a Worker that is older than another config',
		},
		{
			code: 'cloudflareTest({ miniflare: { compatibilityDate: getDate() } });',
			errors: 1,
			filename: testConfig,
			name: 'a date that the rule cannot read',
		},
	],
	valid: [
		{
			code: "cloudflareTest({ miniflare: { compatibilityDate: '2026-10-01' } });",
			filename: testConfig,
			name: 'the newest date',
		},
		{
			code: "export default defineConfig({ worker: { compatibilityDate: '2026-11-01' } });",
			filename: workerConfig,
			name: 'a newer date that is not saved yet',
		},
		{
			code: "export const options = { [compatibilityDate]: '2026-09-01', releaseDate: '2026-09-01' };",
			filename: testConfig,
			name: 'another property',
		},
		{
			code: "export const options = { compatibilityDate: '2026-09-01' };",
			filename: resolveFixture('dated/packages/queues/src/index.ts'),
			name: 'a file that is not a config file',
		},
		{
			code: "export default defineConfig({ worker: { compatibilityDate: '2026-09-01' } });",
			filename: resolveFixture('undated/workers/pds/cloudflare.config.ts'),
			name: 'a repository where no saved config sets a date',
		},
		{
			code: "export default defineConfig({ worker: { compatibilityDate: '2026-09-01' } });",
			filename: resolveFixture('cloudflare.config.ts'),
			name: 'a config outside a repository',
		},
	],
});
