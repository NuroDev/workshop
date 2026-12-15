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

/**
 * Converts a camelCase or PascalCase name to UPPER_SNAKE_CASE.
 */
function toConstantCase(name: string): string {
	return name
		.replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, '$<lower>_$<upper>')
		.replaceAll(/(?<upper>[A-Z])(?<word>[A-Z][a-z])/gu, '$<upper>_$<word>')
		.toUpperCase();
}

export const requireConstantCase = defineRule({
	create: (context) => ({
		VariableDeclarator: (node): void => {
			const { sourceCode } = context;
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

			const { name } = node.id;
			const constantName = toConstantCase(name);
			const identifiers = sourceCode
				.getDeclaredVariables(node)
				.flatMap((variable) => variable.references)
				.map((reference) => reference.identifier);
			// A rename would change what the module exports, or collide with a name in use.
			const isRenamable =
				CONSTANT_CASE.test(constantName) &&
				!sourceCode.text.includes(constantName) &&
				declaration.parent.type !== 'ExportNamedDeclaration' &&
				identifiers.every(
					(identifier) => identifier.parent.type !== 'ExportSpecifier',
				);

			context.report({
				data: { name },
				fix: (fixer) => {
					if (!isRenamable) {
						return null;
					}

					const starts = new Set<number>();
					return [node.id, ...identifiers].flatMap((identifier) => {
						const [start] = identifier.range;
						if (starts.has(start)) {
							return [];
						}

						starts.add(start);
						const { parent } = identifier;
						const isShorthand =
							parent.type === 'Property' && parent.shorthand;

						// The range of a declared name also covers its type annotation.
						return [
							fixer.replaceTextRange(
								[start, start + name.length],
								isShorthand ? `${name}: ${constantName}` : constantName,
							),
						];
					});
				},
				messageId: 'requireConstantCase',
				node: node.id,
			});
		},
	}),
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
