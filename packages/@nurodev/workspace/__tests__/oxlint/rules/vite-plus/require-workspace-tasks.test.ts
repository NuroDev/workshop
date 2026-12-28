import { requireWorkspaceTasks } from '#/oxlint/rules/vite-plus/require-workspace-tasks.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('vite-plus/require-workspace-tasks', requireWorkspaceTasks, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.pack(),
							'task:dev': vp.task.dev(),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						task: 'task:typecheck',
					},
					messageId: 'missingTask',
				},
			],
			filename: 'vite.config.ts',
			name: 'a workspace without `task:typecheck`',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: [],
				});
			`,
			errors: [
				{
					data: {
						task: 'task:build',
					},
					messageId: 'missingTask',
				},
				{
					data: {
						task: 'task:dev',
					},
					messageId: 'missingTask',
				},
				{
					data: {
						task: 'task:typecheck',
					},
					messageId: 'missingTask',
				},
			],
			filename: 'vite.config.ts',
			name: 'a workspace without tasks',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: getTasks(),
					},
				});
			`,
			errors: [
				{
					data: {
						task: 'task:build',
					},
					messageId: 'missingTask',
				},
				{
					data: {
						task: 'task:dev',
					},
					messageId: 'missingTask',
				},
				{
					data: {
						task: 'task:typecheck',
					},
					messageId: 'missingTask',
				},
			],
			filename: 'vite.config.ts',
			name: 'tasks that are not an object literal',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': {
								command: 'vp pack',
							},
							'task:dev': vp.task.dev(),
							'task:typecheck': 'tsrs -b',
						},
					},
				});
			`,
			errors: [
				{
					messageId: 'preferTaskHelper',
				},
				{
					messageId: 'preferTaskHelper',
				},
			],
			filename: 'vite.config.ts',
			name: 'tasks written by hand',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': build(),
							'task:dev': vp.task.dev(),
							'task:typecheck': other.typecheck(),
						},
					},
				});
			`,
			errors: [
				{
					messageId: 'preferTaskHelper',
				},
				{
					messageId: 'preferTaskHelper',
				},
			],
			filename: 'vite.config.ts',
			name: 'tasks built by another helper',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': task.pack(),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.typecheck(),
						},
					},
				});
			`,
			errors: [
				{
					messageId: 'preferTaskHelper',
				},
				{
					messageId: 'preferTaskHelper',
				},
			],
			filename: 'vite.config.ts',
			name: 'tasks built outside the `vp.task` namespace',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(() => {
					return {};
				});
			`,
			errors: [
				{
					messageId: 'unreadableConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a config function with a block body',
		},
		{
			code: dedent /* javascript */ `
				export default config;
			`,
			errors: [
				{
					messageId: 'unreadableConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a config that is not a call',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(config);
			`,
			errors: [
				{
					messageId: 'unreadableConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a config held in a variable',
		},
		{
			code: dedent /* javascript */ `
				const config = defineConfig({});
			`,
			errors: [
				{
					messageId: 'unreadableConfig',
				},
			],
			filename: 'vite.config.ts',
			name: 'a config file with no default export',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.build(),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.task.typecheck(),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						task: 'task:cf-typegen',
					},
					messageId: 'missingTask',
				},
			],
			filename: 'vite.config.ts',
			name: 'a workspace without a task that `tasks` names',
			options: [
				{
					tasks: ['task:build', 'task:cf-typegen'],
				},
			],
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.pack(),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.task.typecheck(),
						},
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'a workspace with the required tasks',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.build(),
							'task:deploy': vp.task.deploy({
								preview: true,
							}),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.task.typecheck({
								dependsOn: ['task:cf-typegen'],
							}),
						},
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'a workspace with more tasks than the required ones',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(({ mode }) => ({
					run: {
						tasks: {
							'task:build': vp.task.pack(),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.task.typecheck(),
						},
					},
				}));
			`,
			filename: 'vite.config.ts',
			name: 'a config function that returns an object',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							...shared,
							'task:build': vp.task.pack(),
							'task:dev': vp.task.dev(),
							'task:typecheck': vp.task.typecheck(),
						},
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'tasks beside a spread',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:cf-typegen': vp.task.typegen(),
						},
					},
				});
			`,
			filename: 'vite.config.ts',
			name: 'only the tasks that `tasks` names, without the default ones',
			options: [
				{
					tasks: ['task:cf-typegen'],
				},
			],
		},
	],
});
