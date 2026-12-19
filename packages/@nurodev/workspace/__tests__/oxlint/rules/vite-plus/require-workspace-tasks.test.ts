import { requireWorkspaceTasks } from '#/oxlint/rules/vite-plus/require-workspace-tasks.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('vite-plus/require-workspace-tasks', requireWorkspaceTasks, {
	invalid: [
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { 'task:build': task.pack() } } });`,
			errors: [{ data: { task: 'task:typecheck' }, messageId: 'missingTask' }],
			filename: 'vite.config.ts',
			name: 'a workspace without `task:typecheck`',
		},
		{
			code: /* javascript */ `export default defineConfig({ plugins: [] });`,
			errors: [
				{ data: { task: 'task:build' }, messageId: 'missingTask' },
				{ data: { task: 'task:typecheck' }, messageId: 'missingTask' },
			],
			filename: 'vite.config.ts',
			name: 'a workspace without tasks',
		},
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: getTasks() } });`,
			errors: [
				{ data: { task: 'task:build' }, messageId: 'missingTask' },
				{ data: { task: 'task:typecheck' }, messageId: 'missingTask' },
			],
			filename: 'vite.config.ts',
			name: 'tasks that are not an object literal',
		},
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { 'task:build': { command: 'vp pack' }, 'task:typecheck': 'tsrs -b' } } });`,
			errors: [
				{ messageId: 'preferTaskHelper' },
				{ messageId: 'preferTaskHelper' },
			],
			filename: 'vite.config.ts',
			name: 'tasks written by hand',
		},
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { 'task:build': build(), 'task:typecheck': other.typecheck() } } });`,
			errors: [
				{ messageId: 'preferTaskHelper' },
				{ messageId: 'preferTaskHelper' },
			],
			filename: 'vite.config.ts',
			name: 'tasks built by another helper',
		},
		{
			code: /* javascript */ `export default defineConfig(() => { return {}; });`,
			errors: [{ messageId: 'unreadableConfig' }],
			filename: 'vite.config.ts',
			name: 'a config function with a block body',
		},
		{
			code: /* javascript */ `export default config;`,
			errors: [{ messageId: 'unreadableConfig' }],
			filename: 'vite.config.ts',
			name: 'a config that is not a call',
		},
		{
			code: /* javascript */ `export default defineConfig(config);`,
			errors: [{ messageId: 'unreadableConfig' }],
			filename: 'vite.config.ts',
			name: 'a config held in a variable',
		},
		{
			code: /* javascript */ `const config = defineConfig({});`,
			errors: [{ messageId: 'unreadableConfig' }],
			filename: 'vite.config.ts',
			name: 'a config file with no default export',
		},
	],
	valid: [
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { 'task:build': task.pack(), 'task:typecheck': task.typecheck() } } });`,
			filename: 'vite.config.ts',
			name: 'a workspace with the required tasks',
		},
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { 'task:build': task.build(), 'task:deploy': task.deploy({ preview: true }), 'task:typecheck': task.typecheck({ dependsOn: ['task:cf-typegen'] }) } } });`,
			filename: 'vite.config.ts',
			name: 'a workspace with more tasks than the required ones',
		},
		{
			code: /* javascript */ `export default defineConfig(({ mode }) => ({ run: { tasks: { 'task:build': task.pack(), 'task:typecheck': task.typecheck() } } }));`,
			filename: 'vite.config.ts',
			name: 'a config function that returns an object',
		},
		{
			code: /* javascript */ `export default defineConfig({ run: { tasks: { ...shared, 'task:build': task.pack(), 'task:typecheck': task.typecheck() } } });`,
			filename: 'vite.config.ts',
			name: 'tasks beside a spread',
		},
	],
});
