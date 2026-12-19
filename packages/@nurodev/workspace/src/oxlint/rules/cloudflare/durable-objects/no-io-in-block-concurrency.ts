import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isBlockConcurrencyWhile } from '#/oxlint/utils/durable-object.ts';

/**
 * Tells whether a call is the global `fetch()`, or `safeFetch()` from
 * `@nurodev/workers-utils/fetch`.
 */
function isFetch({ callee }: ESTree.CallExpression): boolean {
	if (callee.type === 'Identifier') {
		return callee.name === 'fetch' || callee.name === 'safeFetch';
	}

	return (
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'globalThis' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'fetch'
	);
}

/**
 * Tells whether an expression is the bindings of a Worker, as `env` or `this.env`.
 */
function isEnv(node: ESTree.Node): boolean {
	if (node.type === 'Identifier') {
		return node.name === 'env';
	}

	return (
		node.type === 'MemberExpression' &&
		node.object.type === 'ThisExpression' &&
		node.property.type === 'Identifier' &&
		node.property.name === 'env'
	);
}

/**
 * Tells whether a call invokes a method of a binding, such as `this.env.BUCKET.get()`.
 */
function isBindingCall({ callee }: ESTree.CallExpression): boolean {
	return (
		callee.type === 'MemberExpression' &&
		callee.object.type === 'MemberExpression' &&
		isEnv(callee.object.object)
	);
}

/**
 * Tells whether a node runs inside the callback that `blockConcurrencyWhile()` receives.
 */
function isInsideBlockConcurrency(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		const parent: ESTree.Node | null = current.parent;
		if (
			parent?.type === 'CallExpression' &&
			parent.arguments[0] === current &&
			isBlockConcurrencyWhile(parent)
		) {
			return true;
		}

		current = parent;
	}

	return false;
}

export const noIoInBlockConcurrency = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isFetch(node) && !isBindingCall(node)) return;
			if (!isInsideBlockConcurrency(node)) return;

			context.report({
				messageId: 'noIoInBlockConcurrency',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`fetch()\`, \`safeFetch()\` or a call on a binding inside a \`blockConcurrencyWhile()\` callback, because it holds every request back while the I/O runs.`,
		},
		messages: {
			noIoInBlockConcurrency: `\`blockConcurrencyWhile()\` holds back every other request to this Durable Object until its callback finishes, so this I/O holds the lock for as long as it takes. Keep the callback to storage, and do the I/O after it.`,
		},
		type: 'problem',
	},
});
