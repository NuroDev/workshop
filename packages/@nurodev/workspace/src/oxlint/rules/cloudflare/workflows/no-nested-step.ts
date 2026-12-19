import { defineRule } from 'vite-plus/lint/plugins';

import { findStepCallback, getStepMethod } from '#/oxlint/utils/workflow.ts';

export const noNestedStep = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const method = getStepMethod(node);
			if (method === null || findStepCallback(node) === null) return;

			context.report({
				data: { method },
				messageId: 'noNestedStep',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow a step call inside the callback of \`step.do()\`, so each step stays one unit that retries on its own.`,
		},
		messages: {
			noNestedStep: `Do not call \`step.{{ method }}()\` inside \`step.do()\`. Move it to the top level of \`run()\`, as its own step.`,
		},
		type: 'problem',
	},
});
