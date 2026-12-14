import type { ESTree } from 'vite-plus/lint/plugins';

const RESULT_WRAPPERS = new Set(['try', 'tryPromise']);

/**
 * Tells whether a node is a call of `Result.try` or `Result.tryPromise`.
 */
function isResultWrapper(node: ESTree.Node | null | undefined): boolean {
	return (
		node?.type === 'CallExpression' &&
		node.callee.type === 'MemberExpression' &&
		node.callee.object.type === 'Identifier' &&
		node.callee.object.name === 'Result' &&
		node.callee.property.type === 'Identifier' &&
		RESULT_WRAPPERS.has(node.callee.property.name)
	);
}

/**
 * Tells whether a function is the callback of `Result.try` or `Result.tryPromise`, passed
 * directly or as the `try` property of its options.
 */
function isResultCallback(callback: ESTree.Node): boolean {
	const { parent } = callback;
	if (parent?.type !== 'Property') {
		return isResultWrapper(parent);
	}

	return (
		parent.key.type === 'Identifier' &&
		parent.key.name === 'try' &&
		isResultWrapper(parent.parent.parent)
	);
}

/**
 * Tells whether a throw at a node is caught by an enclosing `Result.try` or
 * `Result.tryPromise` callback.
 *
 * @param node Node that may throw or reject
 * @returns Whether a callback of `Result.try` or `Result.tryPromise` contains the node
 */
export function isInsideResultCallback(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		const isFunction =
			current.type === 'ArrowFunctionExpression' ||
			current.type === 'FunctionExpression';
		if (isFunction && isResultCallback(current)) {
			return true;
		}

		current = current.parent;
	}

	return false;
}
