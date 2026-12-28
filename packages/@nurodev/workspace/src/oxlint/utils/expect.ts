import type { ESTree } from 'vite-plus/lint/plugins';

const ASSERTION_METHODS = new Set(['element', 'poll', 'soft']);

/**
 * Tells whether a node is a call that starts an assertion: `expect()`, `expect.soft()`,
 * `expect.poll()`, or `expect.element()`. It matches `expect` by name, because a test
 * takes it from the test context instead of an import.
 *
 * @param node Node to check
 * @returns Whether the call starts an assertion, which a helper such as `expect.any()`
 *   does not
 */
export function isExpectCall(node: ESTree.Node): node is ESTree.CallExpression {
	if (node.type !== 'CallExpression') return false;

	const { callee } = node;
	if (callee.type !== 'MemberExpression') {
		return callee.type === 'Identifier' && callee.name === 'expect';
	}

	return (
		callee.object.type === 'Identifier' &&
		callee.object.name === 'expect' &&
		callee.property.type === 'Identifier' &&
		ASSERTION_METHODS.has(callee.property.name)
	);
}
