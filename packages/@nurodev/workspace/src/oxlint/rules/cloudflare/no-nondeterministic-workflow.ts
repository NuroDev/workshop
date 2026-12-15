import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import {
	findEnclosingStep,
	hasWorkflowStepType,
	isStepCall,
	listStepFunctions,
} from '#/oxlint/utils/workflow.ts';

const NONDETERMINISTIC_CALLS = new Set([
	'Date.now',
	'Math.random',
	'crypto.getRandomValues',
	'crypto.randomUUID',
	'performance.now',
]);

export const noNondeterministicWorkflow = defineRule({
	create: (context) => {
		const calls: Array<{ call: string; node: ESTree.Node }> = [];
		const workflows = new Set<ESTree.Node>();

		return {
			CallExpression: (node): void => {
				if (isStepCall(node)) {
					const [workflow] = listStepFunctions(node);
					if (workflow) workflows.add(workflow);
				}

				const { callee } = node;
				if (callee.type !== 'MemberExpression' || callee.computed) {
					return;
				}

				const name = `${getLastName(callee.object)}.${getLastName(callee)}`;
				if (!NONDETERMINISTIC_CALLS.has(name)) {
					return;
				}

				calls.push({ call: `${name}()`, node });
			},
			NewExpression: (node): void => {
				if (getLastName(node.callee) !== 'Date' || node.arguments.length > 0) {
					return;
				}

				calls.push({ call: 'new Date()', node });
			},
			'Program:exit': (): void => {
				for (const { call, node } of calls) {
					const isInWorkflow = listStepFunctions(node).some(
						(owner) => workflows.has(owner) || hasWorkflowStepType(owner),
					);
					if (!isInWorkflow || findEnclosingStep(node) !== undefined) {
						continue;
					}

					context.report({
						data: { call },
						messageId: 'noNondeterministicWorkflow',
						node,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a call that returns a new value each time, such as \`Date.now()\`, outside the steps of a Workflow.`,
		},
		messages: {
			noNondeterministicWorkflow: `A Workflow runs this code again each time it resumes, and \`{{call}}\` then returns another value. Call it inside a \`step.do()\` callback, and use the result of the step.`,
		},
		type: 'problem',
	},
});
