import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { requireBuildBeforeTest } from '#/oxlint/rules/vite-plus/require-build-before-test.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const MANIFESTS = {
	'built-worker': dedent /* json */ `
		{
			"devDependencies": {
				"@cloudflare/test-server": "catalog:cloudflare"
			}
		}
	`,
	source: dedent /* json */ `
		{
			"devDependencies": {
				"vite-plus": "catalog:tools"
			}
		}
	`,
};

// The manifests live outside the repository, where the repository tests would check them as real workspaces.
const WORKSPACES = pathToFileURL(`${mkdtempSync(`${tmpdir()}/build-before-test-`)}/`);
for (const [workspace, manifest] of Object.entries(MANIFESTS)) {
	mkdirSync(new URL(workspace, WORKSPACES));
	writeFileSync(new URL(`${workspace}/package.json`, WORKSPACES), manifest);
}

function getConfigPath(workspace: string): string {
	return fileURLToPath(new URL(`${workspace}/vite.config.ts`, WORKSPACES));
}

ruleTester.run('vite-plus/require-build-before-test', requireBuildBeforeTest, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.build(),
							'task:test': vp.task.test(),
							'task:test:coverage': vp.task.test({
								coverage: true,
								dependsOn: ['task:build'],
							}),
							'task:test:watch': vp.task.test({
								watch: true,
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						buildTask: 'task:build',
					},
					line: 5,
					messageId: 'missingBuild',
				},
				{
					data: {
						buildTask: 'task:build',
					},
					line: 10,
					messageId: 'missingBuild',
				},
			],
			filename: getConfigPath('built-worker'),
			name: 'test tasks without `dependsOn`, beside one that builds first',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig(({ mode }) => ({
					run: {
						tasks: {
							'task:test': vp.task.test({
								dependsOn: ['task:cf-typegen', '@workers/other#task:build'],
							}),
						},
					},
				}));
			`,
			errors: [
				{
					data: {
						buildTask: 'task:build',
					},
					messageId: 'missingBuild',
				},
			],
			filename: getConfigPath('built-worker'),
			name: 'a test task that builds only another Worker',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:test': vp.task.test({
								dependsOn: [, ...builds],
							}),
							'task:test:coverage': vp.task.test({
								dependsOn: builds,
							}),
							'task:test:watch': vp.task.test(options),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						buildTask: 'task:build',
					},
					messageId: 'missingBuild',
				},
				{
					data: {
						buildTask: 'task:build',
					},
					messageId: 'missingBuild',
				},
				{
					data: {
						buildTask: 'task:build',
					},
					messageId: 'missingBuild',
				},
			],
			filename: getConfigPath('built-worker'),
			name: 'dependencies that the config does not spell out',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:test': vp.task.test({
								dependsOn: ['task:build'],
							}),
						},
					},
				});
			`,
			errors: [
				{
					data: {
						buildTask: 'task:bundle',
					},
					messageId: 'missingBuild',
				},
			],
			filename: getConfigPath('built-worker'),
			name: 'a test task that depends on `task:build`, when the option names another build task',
			options: [
				{
					buildTask: 'task:bundle',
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
							'task:test': vp.task.test({
								dependsOn: ['task:bundle'],
							}),
						},
					},
				});
			`,
			filename: getConfigPath('built-worker'),
			name: 'a test task that depends on the build task that the option names',
			options: [
				{
					buildTask: 'task:bundle',
				},
			],
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:build': vp.task.build(),
							'task:test': vp.task.test({
								dependsOn: ['task:build', '@workers/other#task:build'],
							}),
							'task:test:coverage': vp.task.test({
								coverage: true,
								dependsOn: ['task:build'],
							}),
							'task:test:visual': vp.task.testVisual(),
							'task:typecheck': vp.task.typecheck(),
						},
					},
					test: vp.test(),
				});
			`,
			filename: getConfigPath('built-worker'),
			name: 'test tasks that build the Worker first',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					plugins: [react()],
					run: {
						tasks: {
							'task:test': other.task.test(),
						},
					},
				});
			`,
			filename: getConfigPath('built-worker'),
			name: 'calls outside the `vp.task` namespace',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:test': vp.task.test(),
						},
					},
				});
			`,
			filename: getConfigPath('source'),
			name: 'a workspace whose tests import its source',
		},
		{
			code: dedent /* javascript */ `
				export default defineConfig({
					run: {
						tasks: {
							'task:test': vp.task.test(),
						},
					},
				});
			`,
			filename: getConfigPath('missing'),
			name: 'a config with no `package.json` beside it',
		},
	],
});
