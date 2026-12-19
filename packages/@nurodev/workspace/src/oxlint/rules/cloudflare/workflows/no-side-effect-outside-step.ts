import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isIoCall } from '#/oxlint/utils/durable-object.ts';
import { findFunction } from '#/oxlint/utils/function.ts';
import { findWorkflowRun } from '#/oxlint/utils/workflow.ts';

// Calls that return a different value on each run, keyed by object, then method.
const NONDETERMINISTIC_CALLS = new Map([
	['Date', new Set(['now'])],
	['Math', new Set(['random'])],
	['crypto', new Set(['getRandomValues', 'randomUUID'])],
]);

/**
 * Tells whether a call returns a different value on each run, or prints a log.
 */
function isNondeterministic({ callee }: ESTree.CallExpression): boolean {
	if (
		callee.type !== 'MemberExpression' ||
		callee.computed ||
		callee.object.type !== 'Identifier' ||
		callee.property.type !== 'Identifier'
	) {
		return false;
	}

	if (callee.object.name === 'console') return true;

	return (
		NONDETERMINISTIC_CALLS.get(callee.object.name)?.has(callee.property.name) ?? false
	);
}

/**
 * Tells whether a node runs directly in `run()` of a Workflow, outside any step callback
 * or other nested function.
 */
function isInRunBody(node: ESTree.Node): boolean {
	const run = findWorkflowRun(node);
	return run !== null && findFunction(node) === run.value;
}

export const noSideEffectOutsideStep = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			CallExpression: (node): void => {
				if (!isNondeterministic(node) && !isIoCall(node)) return;
				if (!isInRunBody(node)) return;

				context.report({
					data: { call: source.getText(node.callee) },
					messageId: 'noSideEffectOutsideStep',
					node,
				});
			},
			NewExpression: (node): void => {
				if (
					node.callee.type !== 'Identifier' ||
					node.callee.name !== 'Date' ||
					node.arguments.length > 0 ||
					!isInRunBody(node)
				) {
					return;
				}

				context.report({
					data: { call: 'new Date' },
					messageId: 'noSideEffectOutsideStep',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow I/O, logs, randomness and the clock in \`run()\` of a Workflow outside a step, because a restart runs that code again.`,
		},
		messages: {
			noSideEffectOutsideStep: `Move \`{{ call }}()\` into \`step.do()\` and use its result. A restart runs code outside a step again, so it can repeat a side effect, take another branch, or change a step name.`,
		},
		type: 'problem',
	},
});
