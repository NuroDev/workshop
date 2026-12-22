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

function isPackageName(value: ESTree.Node): boolean {
	return (
		value.type === 'MemberExpression' &&
		!value.computed &&
		value.object.type === 'Identifier' &&
		value.object.name === 'pkg' &&
		value.property.type === 'Identifier' &&
		value.property.name === 'name'
	);
}

export const requirePackageName = defineRule({
	create: (context) => ({
		Program: (node): void => {
			const config = findConfigObject(node);
			if (config === null) return;

			const test = findProperty(config, 'test')?.value;
			const name =
				test?.type === 'ObjectExpression' ? findProperty(test, 'name') : null;
			if (name && isPackageName(name.value) && importsPackage(node)) return;

			context.report({
				messageId: 'requirePackageName',
				node: name ?? test ?? config,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a workspace \`vite.config.ts\` to name its test project after its \`package.json\`, so the two names cannot drift apart.`,
		},
		messages: {
			requirePackageName: `Set \`test.name\` to \`pkg.name\`, with \`import pkg from '#/package.json' with { type: 'json' }\`.`,
		},
		type: 'problem',
	},
});
