import { requireSharedConfig } from '#/oxlint/rules/test/require-shared-config.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-shared-config', requireSharedConfig, {
	invalid: [
		{
			code: dedent /* javascript */ `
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
				export default defineConfig({
					test: {
						coverage,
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
			name: 'a test config written by hand',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						...vp.test(),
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
				export default defineConfig({
					test: vp.other(),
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
				export default defineConfig({
					test: other.test(),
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
				export default defineConfig({
					test: test(),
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
				export default defineConfig({
					test: vp[test](),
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
				export default defineConfig({
					test: vp.test(),
				});
			`,
			filename: 'vite.config.ts',
			name: 'the shared config',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: vp.test({
						isolate: false,
					}),
				});
			`,
			filename: 'vite.config.ts',
			name: 'the shared config with options',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(({ mode }) => ({
					test: vp.test(),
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
