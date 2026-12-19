import { requireCoverage } from '#/oxlint/rules/test/require-coverage.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-coverage', requireCoverage, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: [],
				});
			`,
			errors: [
				{
					messageId: 'requireCoverage',
				},
			],
			filename: 'vite.config.ts',
			name: 'a workspace without a test config',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						name: 'example',
					},
				});
			`,
			errors: [
				{
					messageId: 'requireCoverage',
				},
			],
			filename: 'vite.config.ts',
			name: 'a test config without coverage',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						coverage: {
							provider: 'v8',
						},
					},
				});
			`,
			errors: [
				{
					messageId: 'requireCoverage',
				},
			],
			filename: 'vite.config.ts',
			name: 'coverage written by hand',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						coverage: other,
					},
				});
			`,
			errors: [
				{
					messageId: 'requireCoverage',
				},
			],
			filename: 'vite.config.ts',
			name: 'coverage from another config',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						coverage,
						name: 'example',
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'the shared coverage config',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						coverage: {
							...coverage,
							include: ['src/**'],
						},
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'an object that starts from the shared config',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(({ mode }) => ({
					test: {
						coverage,
					},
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
