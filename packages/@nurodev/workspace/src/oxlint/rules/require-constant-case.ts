import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const CONSTANT_CASE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;
const PRIMITIVE_TYPES = new Set(['bigint', 'number', 'string']);

/**
 * Tells whether an initializer is a string, a number, a bigint or a regular expression,
 * written as a literal.
 */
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

/**
 * Tells whether a declaration sits at the top level of a module, exported or not.
 */
function isModuleLevel(declaration: ESTree.Node): boolean {
	const { parent } = declaration;
	return (
		parent?.type === 'Program' ||
		(parent?.type === 'ExportNamedDeclaration' && parent.parent.type === 'Program')
	);
}

export const requireConstantCase = defineRule({
	create: (context) => ({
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
			if (!node.init || !isPrimitiveLiteral(node.init)) {
				return;
			}

			context.report({
				data: { name: node.id.name },
				messageId: 'requireConstantCase',
				node: node.id,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a module-level constant that holds a primitive literal to be named in UPPER_SNAKE_CASE.`,
		},
		messages: {
			requireConstantCase: `Name the constant \`{{name}}\` in UPPER_SNAKE_CASE, as in \`MAX_RETRIES\`.`,
		},
		type: 'suggestion',
	},
});
