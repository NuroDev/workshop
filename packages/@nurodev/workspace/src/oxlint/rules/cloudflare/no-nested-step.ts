import { defineRule } from 'vite-plus/lint/plugins';

import { findEnclosingStep, getStepMethod } from '#/oxlint/utils/workflow.ts';

const STEP_METHODS = new Set(['do', 'sleep', 'sleepUntil', 'waitForEvent']);

export const noNestedStep = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const method = getStepMethod(node) ?? '';
			if (!STEP_METHODS.has(method) || findEnclosingStep(node) === undefined) {
				return;
			}

			context.report({ data: { method }, messageId: 'noNestedStep', node });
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
