import { it } from 'vite-plus/test';

import { requireCloudflareConfig } from '#/oxlint/rules/cloudflare/require-cloudflare-config.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import {
	configuredWorkerConfig,
	rootConfig,
	sourceFile,
	unconfiguredWorkerConfig,
	untestedConfig,
	wrangledWorkerConfig,
} from '#/tests/oxlint/vite-config-fixture.ts';
import { oxlint } from '#/vite-plus/index.ts';

const CONFIG = 'export default defineConfig({ plugins: [] });';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/require-cloudflare-config']).toBe('error');
});

ruleTester.run('cloudflare/require-cloudflare-config', requireCloudflareConfig, {
	invalid: [
		{
			code: CONFIG,
			errors: [{ messageId: 'missingConfig' }],
			filename: unconfiguredWorkerConfig,
			name: 'a Worker without a `cloudflare.config.ts`',
		},
		{
			code: CONFIG,
			errors: [{ data: { file: 'wrangler.jsonc' }, messageId: 'wranglerConfig' }],
			filename: wrangledWorkerConfig,
			name: 'a Worker with a Wrangler config',
		},
	],
	valid: [
		{
			code: CONFIG,
			filename: configuredWorkerConfig,
			name: 'a Worker with a `cloudflare.config.ts`',
		},
		{
			code: CONFIG,
			filename: untestedConfig,
			name: 'a workspace that is not a Worker',
		},
		{
			code: CONFIG,
			filename: rootConfig,
			name: 'the root config',
		},
		{
			code: CONFIG,
			filename: sourceFile,
			name: 'a file that is not a config',
		},
	],
});
