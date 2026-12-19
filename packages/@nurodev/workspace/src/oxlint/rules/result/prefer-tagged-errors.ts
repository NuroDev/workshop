import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const BUILT_IN_ERRORS = new Set([
	'AggregateError',
	'Error',
	'EvalError',
	'RangeError',
	'ReferenceError',
	'SyntaxError',
	'TypeError',
	'URIError',
]);

function isBuiltInErrorType(node: ESTree.Node): boolean {
	return (
		node.type === 'TSTypeReference' &&
		node.typeName.type === 'Identifier' &&
		BUILT_IN_ERRORS.has(node.typeName.name)
	);
}

/**
 * Finds the built-in error types in the error type of `Result<T, E>`, including each
 * member of a union.
 */
function getBuiltInErrorTypes(node: ESTree.TSTypeReference): Array<ESTree.Node> {
	if (node.typeName.type !== 'Identifier' || node.typeName.name !== 'Result') return [];

	const error = node.typeArguments?.params[1];
	if (error === undefined) return [];

	const members = error.type === 'TSUnionType' ? error.types : [error];
	return members.filter(isBuiltInErrorType);
}

/**
 * Tells whether a `new` expression is the argument of `Result.err()`.
 */
function isResultErrArgument(node: ESTree.NewExpression): boolean {
	const { parent } = node;
	if (parent.type !== 'CallExpression' || parent.arguments[0] !== node) return false;

	const { callee } = parent;
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'Result' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'err'
	);
}

export const preferTaggedErrors = defineRule({
	create: (context) => ({
		NewExpression: (node): void => {
			const { callee } = node;
			if (callee.type !== 'Identifier' || !BUILT_IN_ERRORS.has(callee.name)) return;
			if (!isResultErrArgument(node)) return;

			context.report({
				data: { name: callee.name },
				messageId: 'preferTaggedErrors',
				node,
			});
		},
		TSTypeReference: (node): void => {
			for (const error of getBuiltInErrorTypes(node)) {
				context.report({
					data: { name: context.sourceCode.getText(error) },
					messageId: 'preferTaggedErrors',
					node: error,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the error of a \`Result\` to be a \`TaggedError\` class, not a built-in \`Error\`.`,
		},
		messages: {
			preferTaggedErrors: `Replace \`{{ name }}\` with a \`TaggedError\` class from \`better-result\`, such as \`class NotFoundError extends TaggedError('NotFoundError')<{ message: string }> {}\`, so a caller can tell failures apart by \`_tag\`.`,
		},
		type: 'suggestion',
	},
});
