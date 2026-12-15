import { it } from 'vite-plus/test';

import { requireTestProjects } from '#/oxlint/rules/require-test-projects.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { rootConfig, testedConfig } from '#/tests/oxlint/vite-config-fixture.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-test-projects']).toBe('error');
});

ruleTester.run('require-test-projects', requireTestProjects, {
	invalid: [
		{
			code: "export default defineConfig({ test: { projects: ['workspaces/unchecked'] } });",
			errors: [
				{ data: { workspace: 'workspaces/tested' }, messageId: 'missingProject' },
			],
			filename: rootConfig,
			name: 'a tested workspace that is not a project',
		},
		{
			code: 'export default defineConfig({ plugins: [] });',
			errors: [{ messageId: 'missingProject' }, { messageId: 'missingProject' }],
			filename: rootConfig,
			name: 'a root config without `test.projects`',
		},
		{
			code: "export default defineConfig({ test: { projects: ['workspaces/tested', 'workspaces/unchecked', 'workspaces/untested'] } });",
			errors: [
				{ data: { workspace: 'workspaces/untested' }, messageId: 'staleProject' },
			],
			filename: rootConfig,
			name: 'a project that has no `__tests__` folder',
		},
		{
			code: "export default defineConfig({ test: { projects: ['workspaces/tested', 'workspaces/unchecked', 'workspaces/removed'] } });",
			errors: [
				{ data: { workspace: 'workspaces/removed' }, messageId: 'staleProject' },
			],
			filename: rootConfig,
			name: 'a project that no longer exists',
		},
	],
	valid: [
		{
			code: "export default defineConfig({ test: { projects: ['workspaces/tested', 'workspaces/unchecked'] } });",
			filename: rootConfig,
			name: 'a root config that lists each tested workspace',
		},
		{
			code: "export default defineConfig({ test: { projects: ['workspaces/tested', 'workspaces/unchecked', ...extraProjects] } });",
			filename: rootConfig,
			name: 'a project that is not a string',
		},
		{
			code: 'export default defineConfig({ test: { projects: [] } });',
			filename: testedConfig,
			name: 'the config of a workspace',
		},
	],
});
