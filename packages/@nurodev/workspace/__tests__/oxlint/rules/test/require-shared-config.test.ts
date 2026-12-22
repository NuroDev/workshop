import { requireSharedConfig } from '#/oxlint/rules/test/require-shared-config.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-shared-config', requireSharedConfig, {
	invalid: [
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					plugins: [],
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a workspace without a test config',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						coverage,
						name: pkg.name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a test config written by hand',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						...vp.test(pkg),
						name: 'example',
					},
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'an object that spreads the shared config',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.other(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a call to another function',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: other.test(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a call to the `test` of another object',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a call without a package',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: vp.test({ name: 'example' }),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a package written by hand',
		},
		{
			code: dedent /* javascript */ `
				const pkg = { name: 'example' };

				export default defineConfig({
					test: vp.test(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a `pkg` that is not imported',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '@nurodev/workspace/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'the package of another workspace',
		},
		{
			code: dedent /* javascript */ `
				import manifest from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(manifest),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a package imported under another name',
		},
		{
			code: dedent /* javascript */ `
				import { pkg } from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a named import of the package',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: test(pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a call without the `vp` namespace',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp[test](pkg),
				});
			`,
			errors: [
				{
					messageId: 'requireSharedConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a computed member of `vp`',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(pkg),
				});
			`,
			filename: 'vite.config.ts',
			name: 'the shared config',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: vp.test(pkg, {
						isolate: false,
					}),
				});
			`,
			filename: 'vite.config.ts',
			name: 'the shared config with options',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig(({ mode }) => ({
					test: vp.test(pkg),
				}));
			`,
			filename: 'vite.config.ts',
			name: 'a config function that returns an object',
		},
		{
			code: dedent /* javascript */ `
				export default config;
			`,
			filename: 'vite.config.ts',
			name: 'a config that another rule reports as unreadable',
		},
	],
});
