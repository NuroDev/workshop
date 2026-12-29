import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { requireTestSecrets } from '#/oxlint/rules/cloudflare/require-test-secrets.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const CONFIGS = {
	api: dedent /* javascript */ `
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
	site: dedent /* javascript */ `
		export default defineConfig({
			worker: {
				env: {
					API: bindings.worker({ worker: 'api' }),
				},
			},
		});
	`,
};

// The configs live outside the repository, where the lint rules would check them as real Workers.
const WORKERS = pathToFileURL(`${mkdtempSync(`${tmpdir()}/test-secrets-`)}/`);
for (const [worker, config] of Object.entries(CONFIGS)) {
	mkdirSync(new URL(worker, WORKERS));
	writeFileSync(new URL(`${worker}/cloudflare.config.ts`, WORKERS), config);
}

function getPath(file: string): string {
	return fileURLToPath(new URL(file, WORKERS));
}

ruleTester.run('cloudflare/require-test-secrets', requireTestSecrets, {
	invalid: [
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: {
							BOT_TOKEN: 'test-token',
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'API_KEY',
						option: 'miniflare.bindings',
					},
					line: 4,
					messageId: 'missingSecret',
				},
			],
			filename: getPath('api/vite.config.ts'),
			name: '`cloudflareTest` with a value for only one of two secrets',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
				});
			`,
			errors: [
				{
					data: {
						name: 'API_KEY',
						option: 'miniflare.bindings',
					},
					line: 1,
					messageId: 'missingSecret',
				},
				{
					data: {
						name: 'BOT_TOKEN',
						option: 'miniflare.bindings',
					},
					line: 1,
					messageId: 'missingSecret',
				},
			],
			filename: getPath('api/vite.config.ts'),
			name: '`cloudflareTest` with no values',
		},
		{
			code: dedent /* javascript */ `
				import { createTestServer } from '@cloudflare/test-server';
				const server = createTestServer({
					workers: [
						{ projectDir: new URL('../', import.meta.url) },
						{
							envOverrides: {
								API_KEY: bindings.text('test-key'),
							},
							projectDir: new URL('../../api', import.meta.url),
						},
					],
				});
			`,
			errors: [
				{
					data: {
						name: 'BOT_TOKEN',
						option: 'envOverrides',
					},
					line: 6,
					messageId: 'missingSecret',
				},
			],
			filename: getPath('site/__tests__/site.test.ts'),
			name: 'a test server that runs another Worker without one of its secrets',
		},
		{
			code: dedent /* javascript */ `
				import type { TestServerOptions } from '@cloudflare/test-server';
				export function mockWorkers(): TestServerOptions['workers'] {
					return [
						{
							envOverrides: { ...SHARED, API_KEY: bindings.text('test-key') },
							projectDir: new URL('../../', import.meta.url),
						},
					];
				}
			`,
			errors: [
				{
					data: {
						name: 'BOT_TOKEN',
						option: 'envOverrides',
					},
					line: 5,
					messageId: 'missingSecret',
				},
			],
			filename: getPath('api/__tests__/mocks/workers.mock.ts'),
			name: 'a helper that builds the Workers of a test server, and spreads values that the rule cannot see',
		},
		...[
			`'./'`,
			'PROJECT',
			`getProject('../', import.meta.url)`,
			`new Folder('../', import.meta.url)`,
			`new URL(PROJECT, import.meta.url)`,
			`new URL('../', ROOT)`,
			`new URL('file:///workers/api/')`,
		].map((projectDir) => ({
			code: dedent /* javascript */ `
				import { createTestServer } from '@cloudflare/test-server';
				const server = createTestServer({
					workers: [{ projectDir: ${projectDir} }],
				});
			`,
			errors: [
				{
					messageId: 'unreadableProject',
				},
			],
			filename: getPath('api/__tests__/api.test.ts'),
			name: `a test server whose \`projectDir\` is \`${projectDir}\``,
		})),
	],
	valid: [
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: {
							API_KEY: 'test-key',
							BOT_TOKEN,
						},
					},
				});
			`,
			filename: getPath('api/vite.config.ts'),
			name: '`cloudflareTest` with a value for every secret',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					main: './__tests__/worker.ts',
				});
			`,
			filename: getPath('api/vite.config.ts'),
			name: '`cloudflareTest` that does not load the config of the Worker',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest(options);
			`,
			filename: getPath('api/vite.config.ts'),
			name: '`cloudflareTest` with options from elsewhere',
		},
		{
			code: dedent /* javascript */ `
				import { createTestServer } from '@cloudflare/test-server';
				const server = createTestServer({
					workers: [
						{
							envOverrides: {
								API_KEY: createSecret(),
								BOT_TOKEN: createSecret(),
							},
							projectDir: new URL('../', import.meta.url),
						},
						{ projectDir: new URL('../../site/', import.meta.url) },
						{ projectDir: new URL('../../absent/', import.meta.url) },
						{ miniflareConfig: { name: 'mock' } },
					],
				});
			`,
			filename: getPath('api/__tests__/api.test.ts'),
			name: 'a test server with every secret, a Worker with none, and a folder with no config',
		},
		{
			code: dedent /* javascript */ `
				import { build } from 'builder';
				build({ projectDir: '../' });
			`,
			filename: getPath('api/scripts/build.ts'),
			name: 'a `projectDir` in a file that does not use the test server',
		},
	],
});
