import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { requireExportedTestClass } from '#/oxlint/rules/test/require-exported-test-class.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

/**
 * Writes the files that a config refers to, and returns the path of the config.
 */
async function createConfig(files: Record<string, string>): Promise<string> {
	const root = pathToFileURL(
		`${await mkdtemp(`${tmpdir()}/require-exported-test-class-`)}/`,
	);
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

const EXPORTS = await createConfig({
	'worker.ts': dedent /* typescript */ `
		import { Imported } from './imported.ts';

		class Internal {}
		class Listed {}

		export class Counter {}
		export { Imported, Listed };
		export { Original as Renamed } from './original.ts';
		export type { TypeOnly } from './types.ts';
	`,
});

const WILDCARD = await createConfig({
	'worker.ts': dedent /* typescript */ `
		export * from './objects.ts';
	`,
});

ruleTester.run('test/require-exported-test-class', requireExportedTestClass, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									COUNTER: { className: 'Counter' },
									INTERNAL: { className: 'Internal' },
								},
							},
						}),
					]),
				});
			`,
			errors: [
				{
					data: {
						main: './worker.ts',
						name: 'Internal',
					},
					messageId: 'requireExportedTestClass',
				},
			],
			filename: EXPORTS,
			name: 'a Durable Object class that `main` does not export',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								workflows: {
									TRACKER: { className: 'Tracker', name: 'tracker' },
								},
							},
						}),
					]),
				});
			`,
			errors: [
				{
					data: {
						main: './worker.ts',
						name: 'Tracker',
					},
					messageId: 'requireExportedTestClass',
				},
			],
			filename: EXPORTS,
			name: 'a Workflow class that `main` does not export',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: { MISSING: 'Missing' },
							},
						}),
					]),
				});
			`,
			errors: [
				{
					data: {
						main: './worker.ts',
						name: 'Missing',
					},
					messageId: 'requireExportedTestClass',
				},
			],
			filename: EXPORTS,
			name: 'a class name written without an object',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									ORIGINAL: { className: 'Original' },
									TYPE_ONLY: { className: 'TypeOnly' },
								},
							},
						}),
					]),
				});
			`,
			errors: [
				{
					data: {
						main: './worker.ts',
						name: 'Original',
					},
					messageId: 'requireExportedTestClass',
				},
				{
					data: {
						main: './worker.ts',
						name: 'TypeOnly',
					},
					messageId: 'requireExportedTestClass',
				},
			],
			filename: EXPORTS,
			name: 'the name that a class has before `main` renames it, and a type',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './missing.ts',
							miniflare: {
								durableObjects: {
									COUNTER: { className: 'Counter' },
								},
							},
						}),
					]),
				});
			`,
			errors: [
				{
					data: {
						main: './missing.ts',
						name: 'Counter',
					},
					messageId: 'requireExportedTestClass',
				},
			],
			filename: EXPORTS,
			name: 'a `main` file that does not exist',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									COUNTER: { className: 'Counter' },
									IMPORTED: { className: 'Imported' },
									LISTED: 'Listed',
								},
								workflows: {
									RENAMED: { className: 'Renamed', name: 'renamed' },
								},
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'each way to export a class',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									OTHER: { className: 'Other', scriptName: 'other' },
								},
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'a class of another Worker',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									...shared,
									COMPUTED: { className: CLASS_NAME },
									NAMELESS: { useSQLite: true },
								},
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'class names that the config does not spell out',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								durableObjects: {
									COUNTER: { className: 'Counter' },
								},
							},
						}),
					]),
				});
			`,
			filename: WILDCARD,
			name: 'a `main` file that exports everything from another file',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							miniflare: {
								durableObjects: {
									MISSING: { className: 'Missing' },
								},
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'no `main`, which the config of the Worker may set',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: MAIN,
							miniflare: {
								durableObjects: {
									MISSING: { className: 'Missing' },
								},
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'a `main` that the config does not spell out',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: lazyPlugins(async () => [
						cloudflareTest({
							main: './worker.ts',
							miniflare: {
								compatibilityDate,
							},
						}),
					]),
				});
			`,
			filename: EXPORTS,
			name: 'no Durable Objects or Workflows',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest({ config: true, main: './worker.ts' });
			`,
			filename: EXPORTS,
			name: 'options without `miniflare`',
		},
		{
			code: dedent /* javascript */ `
				cloudflareTest(options);
				cloudflareTest();
			`,
			filename: EXPORTS,
			name: 'options that are not an object literal',
		},
		{
			code: dedent /* javascript */ `
				other({
					main: './worker.ts',
					miniflare: { durableObjects: { MISSING: 'Missing' } },
				});
				vp.cloudflareTest({
					main: './worker.ts',
					miniflare: { durableObjects: { MISSING: 'Missing' } },
				});
			`,
			filename: EXPORTS,
			name: 'a call to another function',
		},
	],
});
