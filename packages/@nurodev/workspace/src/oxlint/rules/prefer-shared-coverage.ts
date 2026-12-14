import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import {
	findConfigObject,
	findObject,
	findProperty,
	isWorkspaceViteConfig,
} from '#/oxlint/utils/vite-config.ts';

const COVERAGE_TASK = 'task:test:coverage';
const PRESET_EXPORT = 'coverage';

/**
 * Tells whether a file imports the `coverage` preset under its own name.
 */
function hasCoveragePresetImport(program: ESTree.Program): boolean {
	return program.body.some(
		(statement) =>
			statement.type === 'ImportDeclaration' &&
			statement.specifiers.some(
				(specifier) =>
					specifier.type === 'ImportSpecifier' &&
					specifier.imported.type === 'Identifier' &&
					specifier.imported.name === PRESET_EXPORT &&
					specifier.local.name === PRESET_EXPORT,
			),
	);
}

export const preferSharedCoverage = defineRule({
	create: (context) => {
		if (!isWorkspaceViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const config = findConfigObject(node);
				if (config === undefined) {
					return;
				}

				const test = findObject(config, ['test']);
				const coverage = test && findProperty(test, 'coverage');
				if (coverage === undefined) {
					const tasks = findObject(config, ['run', 'tasks']);
					const task = tasks && findProperty(tasks, COVERAGE_TASK);
					if (task !== undefined) {
						context.report({ messageId: 'missingCoverage', node: task.key });
					}

					return;
				}

				const { value } = coverage;
				const isPreset =
					value.type === 'Identifier' &&
					value.name === PRESET_EXPORT &&
					hasCoveragePresetImport(node);
				if (isPreset) {
					return;
				}

				context.report({ messageId: 'preferSharedCoverage', node: value });
			},
		};
	},
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to take \`test.coverage\` from the shared \`coverage\` preset, so every workspace is held to the same thresholds.`,
		},
		messages: {
			missingCoverage: `Set \`test.coverage\` to the \`coverage\` preset from \`@nurodev/workspace/vite-plus\`. A coverage task without it enforces no thresholds.`,
			preferSharedCoverage: `Set \`test.coverage\` to the \`coverage\` preset from \`@nurodev/workspace/vite-plus\`. Change the thresholds in the preset, not in a workspace.`,
		},
		type: 'problem',
	},
});
