import { it } from 'vite-plus/test';

import { preferSharedCoverage } from '#/oxlint/rules/prefer-shared-coverage.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import {
	rootConfig,
	sourceFile,
	untestedConfig,
} from '#/tests/oxlint/vite-config-fixture.ts';
import { oxlint } from '#/vite-plus/index.ts';

const PRESET_IMPORT = "import { coverage, task } from '@nurodev/workspace/vite-plus';";

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-shared-coverage']).toBe('error');
});

ruleTester.run('prefer-shared-coverage', preferSharedCoverage, {
	invalid: [
		{
			code: `${PRESET_IMPORT} export default defineConfig({ test: { coverage: { thresholds: { lines: 10 } } } });`,
			errors: [{ messageId: 'preferSharedCoverage' }],
			filename: untestedConfig,
			name: 'coverage written by hand',
		},
		{
			code: 'const coverage = {}; export default defineConfig({ test: { coverage } });',
			errors: [{ messageId: 'preferSharedCoverage' }],
			filename: untestedConfig,
			name: 'a local object named after the preset',
		},
		{
			code: "import { coverage as shared } from '@nurodev/workspace/vite-plus'; const coverage = relax(shared); export default defineConfig({ test: { coverage } });",
			errors: [{ messageId: 'preferSharedCoverage' }],
			filename: untestedConfig,
			name: 'a local object derived from the renamed preset',
		},
		{
			code: "import coverage from './coverage.ts'; export default defineConfig({ test: { coverage } });",
			errors: [{ messageId: 'preferSharedCoverage' }],
			filename: untestedConfig,
			name: 'a default import named after the preset',
		},
		{
			code: `${PRESET_IMPORT} export default defineConfig({ test: { coverage: relax(coverage) } });`,
			errors: [{ messageId: 'preferSharedCoverage' }],
			filename: untestedConfig,
			name: 'the preset passed through a function',
		},
		{
			code: `${PRESET_IMPORT} export default defineConfig({ run: { tasks: { 'task:test:coverage': task.test({ coverage: true }) } }, test: { name: 'workspace' } });`,
			errors: [{ messageId: 'missingCoverage' }],
			filename: untestedConfig,
			name: 'a coverage task with no coverage config',
		},
		{
			code: `${PRESET_IMPORT} export default defineConfig({ run: { tasks: { 'task:test:coverage': task.test({ coverage: true }) } } });`,
			errors: [{ messageId: 'missingCoverage' }],
			filename: untestedConfig,
			name: 'a coverage task with no test config',
		},
	],
	valid: [
		{
			code: `${PRESET_IMPORT} export default defineConfig({ run: { tasks: { 'task:test:coverage': task.test({ coverage: true }) } }, test: { coverage } });`,
			filename: untestedConfig,
			name: 'the shared preset',
		},
		{
			code: `${PRESET_IMPORT} export default defineConfig(() => ({ test: { coverage: coverage } }));`,
			filename: untestedConfig,
			name: 'the shared preset, written out in a config function',
		},
		{
			code: "export default defineConfig({ run: { tasks: { 'task:test': task.test() } }, test: { name: 'workspace' } });",
			filename: untestedConfig,
			name: 'a workspace that does not measure coverage',
		},
		{
			code: 'export default defineConfig({});',
			filename: untestedConfig,
			name: 'a workspace with no tasks and no tests',
		},
		{
			code: 'export default config;',
			filename: untestedConfig,
			name: 'a config that cannot be read',
		},
		{
			code: 'export default defineConfig({ test: { coverage: { provider: coverage.provider } } });',
			filename: rootConfig,
			name: 'the root config',
		},
		{
			code: 'export default defineConfig({ test: { coverage: {} } });',
			filename: sourceFile,
			name: 'a file that is not a Vite+ config',
		},
	],
});
