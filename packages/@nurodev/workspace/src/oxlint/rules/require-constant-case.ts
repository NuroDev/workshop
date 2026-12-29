import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { renameDeclaration } from '#/oxlint/utils/rename.ts';

const CONSTANT_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;
const PRIMITIVE_TYPES = new Set(['bigint', 'number', 'string']);
const WORD_BOUNDARY = /(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/gu;

function isPrimitiveLiteral(init: ESTree.Expression): boolean {
	if (init.type === 'TSAsExpression' || init.type === 'TSSatisfiesExpression') {
		return isPrimitiveLiteral(init.expression);
	}
	if (init.type === 'TemplateLiteral') {
		return init.expressions.length === 0;
	}

	return (
		init.type === 'Literal' &&
		('regex' in init || PRIMITIVE_TYPES.has(typeof init.value))
	);
}

function isModuleLevel(declaration: ESTree.Node): boolean {
	const { parent } = declaration;
	return (
		parent?.type === 'Program' ||
		(parent?.type === 'ExportNamedDeclaration' && parent.parent.type === 'Program')
	);
}

function toConstantCase(name: string): string {
	return name
		.replaceAll(WORD_BOUNDARY, '_')
		.replaceAll(/_+/gu, '_')
		.replace(/_$/u, '')
		.toUpperCase();
}

export const requireConstantCase = defineRule({
	create: (context) => {
		const claimedNames = new Set<string>();

		return {
			VariableDeclarator: (node): void => {
				const declaration = node.parent;
				if (
					declaration.type !== 'VariableDeclaration' ||
					declaration.kind !== 'const' ||
					!isModuleLevel(declaration)
				) {
					return;
				}

				if (node.id.type !== 'Identifier' || CONSTANT_CASE.test(node.id.name)) {
					return;
				}

				if (!node.init || !isPrimitiveLiteral(node.init)) return;

				const newName = toConstantCase(node.id.name);
				const canRename =
					CONSTANT_CASE.test(newName) && !claimedNames.has(newName);
				claimedNames.add(newName);

				context.report({
					data: {
						name: node.id.name,
					},
					fix: renameDeclaration(context, node.id, canRename ? newName : null),
					messageId: 'requireConstantCase',
					node: node.id,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a module-level constant that holds a primitive literal to be named in UPPER_SNAKE_CASE.`,
		},
		fixable: 'code',
		messages: {
			requireConstantCase: `Name the constant \`{{name}}\` in UPPER_SNAKE_CASE, as in \`MAX_RETRIES\`.`,
		},
		type: 'suggestion',
	},
});
