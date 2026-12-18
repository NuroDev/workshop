import { noWorkspaceToolConfig } from '#/oxlint/rules/vite-plus/no-workspace-tool-config.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('vite-plus/no-workspace-tool-config', noWorkspaceToolConfig, {
	invalid: [
		{
			code: /* javascript */ `export default defineConfig({ lint: { rules: { 'eslint/no-console': 'off' } } });`,
			errors: [{ data: { key: 'lint' }, messageId: 'noWorkspaceToolConfig' }],
			filename: 'vite.config.ts',
			name: 'a config that sets up the linter',
		},
		{
			code: /* javascript */ `export default defineConfig({ fmt: { useTabs: false } });`,
			errors: [{ data: { key: 'fmt' }, messageId: 'noWorkspaceToolConfig' }],
			filename: 'vite.config.ts',
			name: 'a config that sets up the formatter',
		},
		{
			code: /* javascript */ `export default defineConfig(() => ({ 'fmt': oxfmt, lint: oxlint }));`,
			errors: 2,
			filename: 'vite.config.ts',
			name: 'a config function that sets both, one under a string key',
		},
	],
	valid: [
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: {} }, test: { lint: true } });`,
			filename: 'vite.config.ts',
			name: 'a config that sets neither, with a nested key of the same name',
		},
		{
			code: /* javascript */ `export default defineConfig({ [lint]: {}, fmt() {} });`,
			filename: 'vite.config.ts',
			name: 'a computed key and a method',
		},
		{
			code: /* javascript */ `export default config;`,
			filename: 'vite.config.ts',
			name: 'a config that cannot be read',
		},
		{
			code: /* javascript */ `const options = { fmt: {}, lint: {} };\nexport default defineConfig({ run: options });`,
			filename: 'vite.config.ts',
			name: 'the same keys on an object that is not the config',
		},
	],
});
