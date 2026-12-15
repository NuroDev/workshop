import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getLastName } from '#/oxlint/utils/chain.ts';
import { isReplayed } from '#/oxlint/utils/workflow.ts';

const NONDETERMINISTIC_CALLS = new Set([
	'Date.now',
	'Math.random',
	'crypto.getRandomValues',
	'crypto.randomUUID',
	'performance.now',
]);

export const noNondeterministicWorkflow = defineRule({
	create: (context) => {
		function check(node: ESTree.Node, call: string): void {
			if (!isReplayed(node)) {
				return;
			}

			context.report({
				data: { call },
				messageId: 'noNondeterministicWorkflow',
				node,
			});
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (callee.type !== 'MemberExpression' || callee.computed) {
					return;
				}

				const name = `${getLastName(callee.object)}.${getLastName(callee)}`;
				if (!NONDETERMINISTIC_CALLS.has(name)) {
					return;
				}

				check(node, `${name}()`);
			},
			NewExpression: (node): void => {
				if (getLastName(node.callee) !== 'Date' || node.arguments.length > 0) {
					return;
				}

				check(node, 'new Date()');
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
