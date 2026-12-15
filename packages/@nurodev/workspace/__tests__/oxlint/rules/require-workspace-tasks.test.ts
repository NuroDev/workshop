import { it } from 'vite-plus/test';

import { requireWorkspaceTasks } from '#/oxlint/rules/require-workspace-tasks.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import {
	rootConfig,
	sourceFile,
	testedConfig,
	uncheckedConfig,
	untestedConfig,
} from '#/tests/oxlint/vite-config-fixture.ts';
import { oxlint } from '#/vite-plus/index.ts';

const TESTED_TASKS = `'task:build': task.pack(), 'task:test': task.test(), 'task:typecheck': task.typecheck({ projects: ['tsconfig.json', '__tests__/tsconfig.json'] })`;

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-workspace-tasks']).toBe('error');
});

ruleTester.run('require-workspace-tasks', requireWorkspaceTasks, {
	invalid: [
		{
			code: `export default defineConfig({ run: { tasks: { ${TESTED_TASKS} } } });`,
			errors: [{ messageId: 'missingTestTsconfig' }],
			filename: uncheckedConfig,
			name: 'a tested workspace without a `tsconfig.json` for its tests',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack() } } });",
			errors: [{ data: { task: 'task:typecheck' }, messageId: 'missingTask' }],
			filename: untestedConfig,
			name: 'a workspace without `task:typecheck`',
		},
		{
			code: 'export default defineConfig({ plugins: [] });',
			errors: [
				{ data: { task: 'task:build' }, messageId: 'missingTask' },
				{ data: { task: 'task:typecheck' }, messageId: 'missingTask' },
			],
			filename: untestedConfig,
			name: 'a workspace without tasks',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:typecheck': task.typecheck({ projects: ['tsconfig.json', '__tests__/tsconfig.json'] }) } } });",
			errors: [{ data: { task: 'task:test' }, messageId: 'missingTask' }],
			filename: testedConfig,
			name: 'a tested workspace without `task:test`',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:test': task.test(), 'task:typecheck': task.typecheck() } } });",
			errors: [{ messageId: 'missingTestProject' }],
			filename: testedConfig,
			name: 'a tested workspace that typechecks the default project only',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:test': task.test(), 'task:typecheck': task.typecheck({ projects: ['tsconfig.json'] }) } } });",
			errors: [{ messageId: 'missingTestProject' }],
			filename: testedConfig,
			name: 'a tested workspace that leaves its tests out of `projects`',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:test': task.test(), 'task:typecheck': task.typecheck({ dependsOn: [] }) } } });",
			errors: [{ messageId: 'missingTestProject' }],
			filename: testedConfig,
			name: 'a tested workspace that sets no `projects`',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:test': task.test(), 'task:typecheck': task.typecheck(options) } } });",
			errors: [{ messageId: 'missingTestProject' }],
			filename: testedConfig,
			name: 'a tested workspace whose typecheck options cannot be read',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': { command: 'vp pack' }, 'task:typecheck': 'tsrs -b' } } });",
			errors: [
				{ messageId: 'preferTaskHelper' },
				{ messageId: 'preferTaskHelper' },
			],
			filename: untestedConfig,
			name: 'tasks written by hand',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': build(), 'task:typecheck': other.typecheck() } } });",
			errors: [
				{ messageId: 'preferTaskHelper' },
				{ messageId: 'preferTaskHelper' },
			],
			filename: untestedConfig,
			name: 'tasks built by another helper',
		},
		{
			code: 'export default defineConfig(() => { return {}; });',
			errors: [{ messageId: 'unreadableConfig' }],
			filename: untestedConfig,
			name: 'a config function with a block body',
		},
		{
			code: 'export default config;',
			errors: [{ messageId: 'unreadableConfig' }],
			filename: untestedConfig,
			name: 'a config that is not a call',
		},
		{
			code: 'const config = defineConfig({});',
			errors: [{ messageId: 'unreadableConfig' }],
			filename: untestedConfig,
			name: 'a config file with no default export',
		},
		{
			code: 'export default defineConfig({ run: { tasks: getTasks() } });',
			errors: [
				{ data: { task: 'task:build' }, messageId: 'missingTask' },
				{ data: { task: 'task:typecheck' }, messageId: 'missingTask' },
			],
			filename: untestedConfig,
			name: 'tasks that are not an object literal',
		},
	],
	valid: [
		{
			code: "export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:typecheck': task.typecheck() } } });",
			filename: untestedConfig,
			name: 'an untested workspace with the required tasks',
		},
		{
			code: `export default defineConfig({ run: { tasks: { ${TESTED_TASKS} } } });`,
			filename: testedConfig,
			name: 'a tested workspace with the required tasks',
		},
		{
			code: `export default defineConfig(({ mode }) => ({ run: { tasks: { ${TESTED_TASKS} } } }));`,
			filename: testedConfig,
			name: 'a config function that returns an object',
		},
		{
			code: `export default defineConfig({ run: { tasks: { ...shared, ${TESTED_TASKS} } } });`,
			filename: testedConfig,
			name: 'tasks beside a spread',
		},
		{
			code: 'export default defineConfig({ run: { tasks: {} } });',
			filename: rootConfig,
			name: 'the root config',
		},
		{
			code: 'export default {};',
			filename: sourceFile,
			name: 'a file that is not a Vite+ config',
		},
	],
});
