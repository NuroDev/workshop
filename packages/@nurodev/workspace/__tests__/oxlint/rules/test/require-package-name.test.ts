import { requirePackageName } from '#/oxlint/rules/test/require-package-name.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-package-name', requirePackageName, {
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
					messageId: 'requirePackageName',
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
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a test config without a name',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					test: {
						name: '@workers/example',
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a name written by hand',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: pkg.version,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'another field of the package',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: pkg[name],
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a computed field of the package',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: other.name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'the name of another object',
		},
		{
			code: dedent /* javascript */ `
				const pkg = { name: 'example' };

				export default defineConfig({
					test: {
						name: pkg.name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a `pkg` that is not imported',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '@nurodev/workspace/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: pkg.name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'the package of another workspace',
		},
		{
			code: dedent /* javascript */ `
				import manifest from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: manifest.name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a package imported under another name',
		},
		{
			code: dedent /* javascript */ `
				import { name } from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: name,
					},
				});
			`,
			errors: [
				{
					messageId: 'requirePackageName',
				},
			],
			filename: 'vite.config.ts',
			name: 'a named import of the name',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig({
					test: {
						name: pkg.name,
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'the name from the package',
		},
		{
			code: dedent /* javascript */ `
				import pkg from '#/package.json' with { type: 'json' };

				export default defineConfig(({ mode }) => ({
					test: {
						name: pkg.name,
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
