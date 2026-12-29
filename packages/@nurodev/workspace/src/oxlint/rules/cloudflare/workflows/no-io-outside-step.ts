import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isIoCall } from '#/oxlint/utils/durable-object.ts';
import { findFunction } from '#/oxlint/utils/function.ts';
import { findWorkflowRun } from '#/oxlint/utils/workflow.ts';

function isInRunBody(node: ESTree.Node): boolean {
	const run = findWorkflowRun(node);
	return run !== null && findFunction(node) === run.value;
}

export const noIoOutsideStep = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			CallExpression: (node): void => {
				if (!isIoCall(node)) return;
				if (!isInRunBody(node)) return;

				context.report({
					data: {
						call: source.getText(node.callee),
					},
					messageId: 'noIoOutsideStep',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow I/O in \`run()\` of a Workflow outside a step, because a restart runs that code again.`,
		},
		messages: {
			noIoOutsideStep: `Move \`{{ call }}()\` into \`step.do()\` and use its result. A restart runs code outside a step again, so it repeats this call.`,
		},
		type: 'problem',
	},
});
