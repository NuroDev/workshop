import { it } from 'vite-plus/test';

import { requireWorkerWiring } from '#/oxlint/rules/cloudflare/require-worker-wiring.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'bare/package.json': '{}',
	'bare/pnpm-workspace.yaml': '',
	'wired/.github/workflows/ci.yml':
		'jobs:\n    deploy:\n        strategy:\n            matrix:\n                worker: [api, pds]\n',
	'wired/package.json': JSON.stringify({
		scripts: {
			'build:api': '',
			'build:pds': '',
			'deploy:pds': '',
			'deploy:site': '',
			'preview:api': '',
			'preview:pds': '',
		},
	}),
	'wired/pnpm-workspace.yaml': '',
});
const CODE = 'export default defineConfig({});';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-worker-wiring']).toBe('error');
});

ruleTester.run('cloudflare/require-worker-wiring', requireWorkerWiring, {
	invalid: [
		{
			code: CODE,
			errors: [{ data: { script: 'deploy:api' }, messageId: 'missingScript' }],
			filename: resolveFixture('wired/workers/api/cloudflare.config.ts'),
			name: 'a Worker that lacks one script',
		},
		{
			code: CODE,
			errors: [
				{ data: { script: 'build:site' }, messageId: 'missingScript' },
				{ data: { script: 'preview:site' }, messageId: 'missingScript' },
				{ data: { worker: 'site' }, messageId: 'missingDryRun' },
			],
			filename: resolveFixture('wired/workers/site/cloudflare.config.ts'),
			name: 'a Worker that CI does not know',
		},
		{
			code: CODE,
			errors: 4,
			filename: resolveFixture('bare/workers/pds/cloudflare.config.ts'),
			name: 'a repository with no scripts and no CI workflow',
		},
	],
	valid: [
		{
			code: CODE,
			filename: resolveFixture('wired/workers/pds/cloudflare.config.ts'),
			name: 'a Worker with every script and a dry run',
		},
		{
			code: CODE,
			filename: resolveFixture('wired/workers/site/vite.config.ts'),
			name: 'another config file',
		},
		{
			code: CODE,
			filename: resolveFixture('cloudflare.config.ts'),
			name: 'a config outside a repository',
		},
	],
});
