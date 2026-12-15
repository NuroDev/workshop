import { defineRule } from 'vite-plus/lint/plugins';

import { findEnclosingStep, getStepMethod, isStepCall } from '#/oxlint/utils/workflow.ts';

export const noNestedStep = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isStepCall(node) || findEnclosingStep(node) === undefined) {
				return;
			}

			context.report({
				data: { method: getStepMethod(node) },
				messageId: 'noNestedStep',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow a Workflow step inside the callback of another step, because a retry of the outer step covers both.`,
		},
		messages: {
			noNestedStep: `This \`step.{{method}}()\` runs inside another step, so the timeout and the retries of the outer step also cover it. Move it out of the callback, and pass values between the steps through their results.`,
		},
		type: 'problem',
	},
});
