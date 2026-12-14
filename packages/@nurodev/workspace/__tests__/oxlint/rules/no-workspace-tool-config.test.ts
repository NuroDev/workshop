import { it } from 'vite-plus/test';

import { noWorkspaceToolConfig } from '#/oxlint/rules/no-workspace-tool-config.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import {
	rootConfig,
	sourceFile,
	untestedConfig,
} from '#/tests/oxlint/vite-config-fixture.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-workspace-tool-config']).toBe('error');
});

ruleTester.run('no-workspace-tool-config', noWorkspaceToolConfig, {
	invalid: [
		{
			code: "export default defineConfig({ lint: { rules: { 'no-console': 'off' } } });",
			errors: [{ data: { key: 'lint' }, messageId: 'noWorkspaceToolConfig' }],
			filename: untestedConfig,
			name: 'a workspace that configures the linter',
		},
		{
			code: 'export default defineConfig({ fmt: { useTabs: false } });',
			errors: [{ data: { key: 'fmt' }, messageId: 'noWorkspaceToolConfig' }],
			filename: untestedConfig,
			name: 'a workspace that configures the formatter',
		},
		{
			code: "export default defineConfig(() => ({ 'fmt': oxfmt, lint: oxlint }));",
			errors: 2,
			filename: untestedConfig,
			name: 'a config function that sets both, one under a string key',
		},
	],
	valid: [
		{
			code: 'export default defineConfig({ run: { tasks: {} }, test: { lint: true } });',
			filename: untestedConfig,
			name: 'a workspace that sets neither, with a nested key of the same name',
		},
		{
			code: 'export default defineConfig({ [lint]: {}, fmt() {} });',
			filename: untestedConfig,
			name: 'a computed key and a method',
		},
		{
			code: 'export default config;',
			filename: untestedConfig,
			name: 'a config that cannot be read',
		},
		{
			code: 'export default defineConfig({ fmt: oxfmt, lint: oxlint });',
			filename: rootConfig,
			name: 'the root config',
		},
		{
			code: 'export default defineConfig({ lint: {} });',
			filename: sourceFile,
			name: 'a file that is not a Vite+ config',
		},
	],
});
