import { fileURLToPath } from 'node:url';

import { requireEnvExample } from '#/oxlint/rules/cloudflare/require-env-example.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

function getConfigPath(folder: string): string {
	const url = new URL(
		`../../../fixtures/env-example/${folder}/cloudflare.config.ts`,
		import.meta.url,
	);
	return fileURLToPath(url);
}

ruleTester.run('cloudflare/require-env-example', requireEnvExample, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							API_KEY: bindings.secret(),
							BOT_TOKEN: bindings.secret(),
							PUBLIC_KEY: bindings.text('key'),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						line: 'PUBLIC_KEY="000"',
					},
					messageId: 'unknownLine',
				},
				{
					data: {
						line: 'API_KEY="000"',
					},
					messageId: 'missingLine',
				},
			],
			filename: getConfigPath('secrets'),
			name: 'a secret that is not listed, and a line that is not a secret',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { name: 'api' },
				});
			`,
			errors: [
				{
					messageId: 'missingFile',
				},
			],
			filename: getConfigPath('missing'),
			name: 'no `.env.example`',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						env: {
							...shared,
							BOT_TOKEN: bindings.secret(),
							PUBLIC_KEY: bindings.secret(),
							REGION: bindings.text('eu'),
						},
					},
				}));
			`,
			filename: getConfigPath('secrets'),
			name: 'every secret listed',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { name: 'api' },
				});
			`,
			filename: getConfigPath('none'),
			name: 'no secrets',
		},
		{
			code: dedent /* javascript */ `
				const binding = bindings.worker({ worker: 'other' });
			`,
			filename: getConfigPath('missing'),
			name: 'a binding to another Worker',
		},
	],
});
