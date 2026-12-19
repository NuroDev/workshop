import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getStepMethod } from '#/oxlint/utils/workflow.ts';

const MAX_TIMEOUT_MS = 30 * 60 * 1_000;
const DURATION = /^(\d+(?:\.\d+)?) (second|minute|hour|day|week|month|year)s?$/u;
const UNIT_MS = new Map([
	['day', 24 * 60 * 60 * 1_000],
	['hour', 60 * 60 * 1_000],
	['minute', 60 * 1_000],
	['month', 30 * 24 * 60 * 60 * 1_000],
	['second', 1_000],
	['week', 7 * 24 * 60 * 60 * 1_000],
	['year', 365 * 24 * 60 * 60 * 1_000],
]);

/**
 * Reads a literal duration in milliseconds, from a number or a string in the form
 * `"<amount> <unit>"`.
 */
function getDurationMs(node: ESTree.Node): number | null {
	if (node.type !== 'Literal') return null;
	if (typeof node.value === 'number') return node.value;
	if (typeof node.value !== 'string') return null;

	const [, amount, unit] = DURATION.exec(node.value) ?? [];
	const unitMs = unit === undefined ? undefined : UNIT_MS.get(unit);
	return amount === undefined || unitMs === undefined ? null : Number(amount) * unitMs;
}

/**
 * Finds the `timeout` in the config object that a `step.do()` call takes as its second
 * argument.
 */
function getTimeout(call: ESTree.CallExpression): ESTree.Node | null {
	const [, config] = call.arguments;
	if (config?.type !== 'ObjectExpression') return null;

	for (const property of config.properties) {
		if (
			property.type === 'Property' &&
			!property.computed &&
			property.key.type === 'Identifier' &&
			property.key.name === 'timeout'
		) {
			return property.value;
		}
	}

	return null;
}

export const noLongStepTimeout = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (getStepMethod(node) !== 'do') return;

			const timeout = getTimeout(node);
			if (timeout === null) return;

			const durationMs = getDurationMs(timeout);
			if (durationMs === null || durationMs <= MAX_TIMEOUT_MS) return;

			context.report({
				messageId: 'noLongStepTimeout',
				node: timeout,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow a literal \`timeout\` over 30 minutes in the config of \`step.do()\`, because a step cannot run longer.`,
		},
		messages: {
			noLongStepTimeout: `A step times out after 30 minutes at most. To wait longer, end the step and wait with \`step.waitForEvent()\` or \`step.sleep()\`.`,
		},
		type: 'problem',
	},
});
