import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { requireBindingTypes } from '#/oxlint/rules/test/require-binding-types.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

/**
 * Writes the files that a config refers to, and returns the path of the config.
 */
async function createConfig(files: Record<string, string>): Promise<string> {
	const root = pathToFileURL(`${await mkdtemp(`${tmpdir()}/require-binding-types-`)}/`);
	await Promise.all(
		Object.entries(files).map(async ([name, content]) => {
			const url = new URL(name, root);
			await mkdir(new URL('.', url), {
				recursive: true,
			});
			await writeFile(url, content);
		}),
	);

	return fileURLToPath(new URL('vite.config.ts', root));
}

const TYPED = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		import type { Counter } from './worker.ts';

		declare global {
			namespace Cloudflare {
				interface Env {
					API_TOKEN: string;
					COUNTER: DurableObjectNamespace<Counter>;
					'my-queue': Queue;
					OPTIONAL?: string;
				}
			}
		}
	`,
});

const UNTYPED = await createConfig({});

const INDEXED = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				[name: string]: string;
				API_TOKEN: string;
			}
		}
	`,
});

const EXTENDED = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env extends Shared {
				API_TOKEN: string;
			}
		}
	`,
});

const COMPUTED = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				[NAME]: string;
				1: string;
			}
		}
	`,
});

const OTHER_TYPES = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		interface Env {
			OTHER: string;
		}

		declare module 'cloudflare:workers' {
			interface Env {
				OTHER: string;
			}
		}

		declare namespace Other {
			interface Env {
				OTHER: string;
			}
		}

		declare namespace Cloudflare {
			interface GlobalProps {
				OTHER: string;
			}
		}
	`,
});

const WORKER = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				API_TOKEN: string;
				TEST_ONLY: Workflow;
			}
		}
	`,
	'cloudflare.config.ts': dedent /* typescript */ `
		export default defineConfig(() => ({
			worker: {
				env: {
					API_TOKEN: bindings.secret(),
					BOT_TOKEN: bindings.secret(),
				},
			},
		}));
	`,
});

const WORKER_WITHOUT_ENV = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				API_TOKEN: string;
				TEST_ONLY: Workflow;
			}
		}
	`,
	'cloudflare.config.ts': dedent /* typescript */ `
		export default defineConfig(() => ({
			worker: { name: 'api' },
		}));
	`,
});

const WORKER_WITH_SPREAD = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				API_TOKEN: string;
				TEST_ONLY: Workflow;
			}
		}
	`,
	'cloudflare.config.ts': dedent /* typescript */ `
		export default defineConfig(() => ({
			worker: {
				...shared,
				name: 'api',
			},
		}));
	`,
});

const WORKER_IN_VARIABLE = await createConfig({
	'__tests__/env.d.ts': dedent /* typescript */ `
		declare namespace Cloudflare {
			interface Env {
				API_TOKEN: string;
				TEST_ONLY: Workflow;
			}
		}
	`,
	'cloudflare.config.ts': dedent /* typescript */ `
		export default config;
	`,
});

ruleTester.run('test/require-binding-types', requireBindingTypes, {
	invalid: [
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token' },
						durableObjects: {
							COUNTER: { className: 'Counter' },
						},
						queueProducers: { 'my-queue': 'queue' },
						workflows: {
							TRACKER: { className: 'Tracker', name: 'tracker' },
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'TRACKER',
					},
					messageId: 'missingType',
				},
			],
			filename: TYPED,
			name: 'a binding without a type',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token' },
						compatibilityDate,
						queueProducers: { 'my-queue': 'queue' },
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'COUNTER',
					},
					messageId: 'missingBinding',
				},
			],
			filename: TYPED,
			name: 'a type without a binding',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { TOKEN: 'token' },
						durableObjects: {
							COUNTER: { className: 'Counter' },
						},
						queueProducers: { 'my-queue': 'queue' },
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'API_TOKEN',
					},
					messageId: 'missingBinding',
				},
				{
					data: {
						name: 'TOKEN',
					},
					messageId: 'missingType',
				},
			],
			filename: TYPED,
			name: 'a binding under another name than its type',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({ main: './worker.ts' });
			`,
			errors: [
				{
					data: {
						name: 'API_TOKEN',
					},
					messageId: 'missingBinding',
				},
				{
					data: {
						name: 'COUNTER',
					},
					messageId: 'missingBinding',
				},
				{
					data: {
						name: 'my-queue',
					},
					messageId: 'missingBinding',
				},
			],
			filename: TYPED,
			name: 'types without `miniflare`',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'API_TOKEN',
					},
					messageId: 'missingBinding',
				},
			],
			filename: INDEXED,
			name: 'a type without a binding, on an interface that may declare more names',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'API_TOKEN',
					},
					messageId: 'missingBinding',
				},
			],
			filename: EXTENDED,
			name: 'a type without a binding, on an interface that extends another',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						ai: { binding: 'AI' },
						bindings: { ...shared, OTHER: 'value' },
						kvNamespaces: ['API_TOKEN'],
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'OTHER',
					},
					messageId: 'missingType',
				},
			],
			filename: TYPED,
			name: 'a binding without a type, beside options that may bind more names',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: { API_TOKEN: 'token', OTHER: 'value' },
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'TEST_ONLY',
					},
					messageId: 'missingBinding',
				},
				{
					data: {
						name: 'OTHER',
					},
					messageId: 'missingType',
				},
			],
			filename: WORKER,
			name: 'names that neither the config of the Worker nor the other file has',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						workflows: {
							TEST_ONLY: { className: 'Tracker', name: 'tracker' },
						},
					},
				});
			`,
			errors: [
				{
					data: {
						name: 'API_TOKEN',
					},
					messageId: 'missingBinding',
				},
			],
			filename: WORKER_WITHOUT_ENV,
			name: 'a Worker without bindings of its own',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token' },
						durableObjects: {
							COUNTER: { className: 'Counter' },
						},
						queueProducers: { 'my-queue': 'queue' },
					},
				});
			`,
			filename: TYPED,
			name: 'the same names in both files',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token', OPTIONAL: 'value' },
						durableObjects: {
							COUNTER: { className: 'Counter' },
						},
						queueProducers: { 'my-queue': 'queue' },
					},
				});
			`,
			filename: TYPED,
			name: 'an optional type with a binding',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: UNTYPED,
			name: 'no `env.d.ts`',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token' },
					},
				});
			`,
			filename: OTHER_TYPES,
			name: 'an `env.d.ts` that does not declare `Cloudflare.Env`',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { API_TOKEN: 'token' },
					},
				});
			`,
			filename: COMPUTED,
			name: 'types whose names the file does not spell out',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						bindings: { [NAME]: 'value' },
						durableObjects,
					},
				});
			`,
			filename: TYPED,
			name: 'bindings whose names the config does not spell out',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					miniflare: {
						1: { OTHER: 'value' },
					},
				});
			`,
			filename: TYPED,
			name: 'a numeric option',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: { BOT_TOKEN: 'token' },
						workflows: {
							TEST_ONLY: { className: 'Tracker', name: 'tracker' },
						},
					},
				});
			`,
			filename: WORKER,
			name: 'bindings and types that the config of the Worker covers',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: WORKER_WITH_SPREAD,
			name: 'a Worker whose config may bind more names',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: WORKER_IN_VARIABLE,
			name: 'a Worker whose config is not an object literal',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: true,
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: TYPED,
			name: 'a Worker without a `cloudflare.config.ts`',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					config: './other.config.ts',
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: WORKER,
			name: 'bindings from a config at another path',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					wrangler: { configPath: './wrangler.jsonc' },
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: TYPED,
			name: 'bindings from a Wrangler config',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({
					...shared,
					miniflare: {
						bindings: { OTHER: 'value' },
					},
				});
			`,
			filename: TYPED,
			name: 'options that a spread may add to',
		},
		{
			code: dedent /* javascript */ `
				other({ miniflare: { bindings: { OTHER: 'value' } } });
			`,
			filename: TYPED,
			name: 'a call to another function',
		},
	],
});
