import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getStepMethod } from '#/oxlint/utils/workflow.ts';

const COMBINATORS = new Set(['all', 'allSettled']);

/**
 * Tells whether an array is the argument of `Promise.all()` or `Promise.allSettled()`.
 */
function isCombinedArray(node: ESTree.ArrayExpression): boolean {
	const { parent } = node;
	if (parent.type !== 'CallExpression' || parent.arguments[0] !== node) return false;

	const { callee } = parent;
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'Promise' &&
		callee.property.type === 'Identifier' &&
		COMBINATORS.has(callee.property.name)
	);
}

/**
 * Tells whether the promise of a step call is awaited, returned, or combined with others.
 */
function isHandled(call: ESTree.CallExpression): boolean {
	const { parent } = call;
	if (parent.type === 'ArrayExpression') return isCombinedArray(parent);
	if (parent.type === 'ArrowFunctionExpression') return parent.body === call;

	return parent.type === 'AwaitExpression' || parent.type === 'ReturnStatement';
}

export const requireAwaitStep = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const method = getStepMethod(node);
			if (method === null || isHandled(node)) return;

			context.report({
				data: { method },
				messageId: 'requireAwaitStep',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a step call to be awaited, returned, or passed to \`Promise.all()\`, because a dangling step loses its errors and its state.`,
		},
		messages: {
			requireAwaitStep: `Await \`step.{{ method }}()\`, return it, or pass it to \`Promise.all()\`. A dangling step swallows its errors, and the Workflow can finish before it does.`,
		},
		type: 'problem',
	},
});
