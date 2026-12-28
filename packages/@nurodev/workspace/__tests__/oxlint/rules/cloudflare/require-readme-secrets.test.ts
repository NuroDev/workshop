import { fileURLToPath } from 'node:url';

import { requireReadmeSecrets } from '#/oxlint/rules/cloudflare/require-readme-secrets.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

function getConfigPath(folder: string): string {
	const url = new URL(
		`../../../fixtures/require-readme-secrets/${folder}/cloudflare.config.ts`,
		import.meta.url,
	);
	return fileURLToPath(url);
}

ruleTester.run('cloudflare/require-readme-secrets', requireReadmeSecrets, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BOT_TOKEN: bindings.secret(),
							WEBHOOK_URL: bindings.secret(),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'BOT_TOKEN',
					},
					line: 4,
					messageId: 'undocumentedSecret',
				},
			],
			filename: getConfigPath('partial'),
			name: 'a secret that only a command names',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						env: {
							API_KEY: bindings.secret(),
							WEBHOOK: bindings.secret(),
						},
					},
				}));
			`,
			errors: [
				{
					data: {
						name: 'API_KEY',
					},
					line: 4,
					messageId: 'undocumentedSecret',
				},
				{
					data: {
						name: 'WEBHOOK',
					},
					line: 5,
					messageId: 'undocumentedSecret',
				},
			],
			filename: getConfigPath('partial'),
			name: 'a secret that is absent, and one that is only part of another name',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig((ctx) => ({
					worker: {
						env: {
							API_KEY: bindings.secret(),
							BOT_TOKEN: bindings.secret(),
							REGION: bindings.text('eu'),
						},
					},
				}));
			`,
			filename: getConfigPath('documented'),
			name: 'a secret in a list, one in a table, and a public variable',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: {
						env: {
							BOT_TOKEN: bindings.secret(),
						},
					},
				});
			`,
			filename: getConfigPath('missing'),
			name: 'no `README.md`, which a repository test reports',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					worker: { name: 'api' },
				});
			`,
			filename: getConfigPath('partial'),
			name: 'a Worker with no secrets',
		},
	],
});
