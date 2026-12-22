import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findConfigObject, findProperty } from '#/oxlint/utils/vite-config.ts';

function importsPackage(program: ESTree.Program): boolean {
	return program.body.some(
		(statement) =>
			statement.type === 'ImportDeclaration' &&
			statement.source.value === '#/package.json' &&
			statement.specifiers.some(
				(specifier) =>
					specifier.type === 'ImportDefaultSpecifier' &&
					specifier.local.name === 'pkg',
			),
	);
}

function isSharedConfig(value: ESTree.Node): boolean {
	if (
		value.type !== 'CallExpression' ||
		value.callee.type !== 'Identifier' ||
		value.callee.name !== 'test'
	) {
		return false;
	}

	const [pkg] = value.arguments;
	return pkg?.type === 'Identifier' && pkg.name === 'pkg';
}

export const requireSharedConfig = defineRule({
	create: (context) => ({
		Program: (node): void => {
			const config = findConfigObject(node);
			if (config === null) return;

			const test = findProperty(config, 'test')?.value;
			if (test && isSharedConfig(test) && importsPackage(node)) return;

			context.report({
				messageId: 'requireSharedConfig',
				node: test ?? config,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to build its test config with the shared \`test\` helper, so every workspace is held to the same coverage thresholds and is named after its \`package.json\`.`,
		},
		messages: {
			requireSharedConfig: `Set \`test\` to \`test(pkg)\`, with \`test\` from \`@nurodev/workspace/vite-plus\` and \`import pkg from '#/package.json' with { type: 'json' }\`.`,
		},
		type: 'problem',
	},
});
