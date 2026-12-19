import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findConfigObject, findProperty } from '#/oxlint/utils/vite-config.ts';

function isShared(node: ESTree.Node): boolean {
	return node.type === 'Identifier' && node.name === 'coverage';
}

/**
 * Tells whether a value is the shared `coverage` config, or an object that starts from it
 * with a spread.
 */
function usesSharedCoverage(value: ESTree.Node): boolean {
	if (value.type !== 'ObjectExpression') {
		return isShared(value);
	}

	return value.properties.some(
		(property) => property.type === 'SpreadElement' && isShared(property.argument),
	);
}

export const requireCoverage = defineRule({
	create: (context) => ({
		Program: (node): void => {
			const config = findConfigObject(node);
			if (config === null) return;

			const test = findProperty(config, 'test')?.value;
			const coverage =
				test?.type === 'ObjectExpression' ? findProperty(test, 'coverage') : null;
			if (coverage && usesSharedCoverage(coverage.value)) return;

			context.report({
				messageId: 'requireCoverage',
				node: coverage ?? test ?? config,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to measure test coverage with the shared \`coverage\` config, so every workspace is held to the same thresholds.`,
		},
		messages: {
			requireCoverage: `Set \`test.coverage\` to \`coverage\` from \`@nurodev/workspace/vite-plus\`, or to an object that spreads it.`,
		},
		type: 'problem',
	},
});
