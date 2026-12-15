import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getStorageMethod } from '#/oxlint/utils/durable-object.ts';
import { getStepMethod } from '#/oxlint/utils/workflow.ts';

/**
 * The smallest number that is a plausible time in milliseconds, which is in 2001. A delay
 * and a time in seconds are both smaller.
 */
const MIN_EPOCH_TIME = 1_000_000_000_000;

const OPERATIONS = new Map<string, (left: number, right: number) => number>([
	['*', (left, right) => left * right],
	['+', (left, right) => left + right],
	['-', (left, right) => left - right],
	['/', (left, right) => left / right],
]);

export const noRelativeAlarmTime = defineRule({
	create: (context) => {
		const times: Array<{ messageId: string; time: ESTree.Node }> = [];
		const constants = new Map<string, number | undefined>();

		/**
		 * Computes an expression made of numbers and of constants of this file.
		 */
		function computeNumber(node: ESTree.Node | undefined): number | undefined {
			if (node?.type === 'Literal') {
				return typeof node.value === 'number' ? node.value : undefined;
			}
			if (node?.type === 'Identifier') {
				return constants.get(node.name);
			}
			if (node?.type !== 'BinaryExpression') {
				return undefined;
			}

			const left = computeNumber(node.left);
			const right = computeNumber(node.right);
			return left === undefined || right === undefined
				? undefined
				: OPERATIONS.get(node.operator)?.(left, right);
		}

		return {
			CallExpression: (node): void => {
				const isAlarm = getStorageMethod(node) === 'setAlarm';
				const isSleep = getStepMethod(node) === 'sleepUntil';
				const time = node.arguments[isAlarm ? 0 : 1];
				if ((!isAlarm && !isSleep) || !time) {
					return;
				}

				times.push({
					messageId: isAlarm ? 'noRelativeAlarmTime' : 'noRelativeSleepTime',
					time,
				});
			},
			'Program:exit': (): void => {
				for (const { messageId, time } of times) {
					const value = computeNumber(time);
					if (value === undefined || value >= MIN_EPOCH_TIME) {
						continue;
					}

					context.report({ messageId, node: time });
				}
			},
			VariableDeclaration: (node): void => {
				if (node.kind !== 'const') {
					return;
				}

				for (const { id, init } of node.declarations) {
					if (id.type !== 'Identifier' || !init) {
						continue;
					}

					// Two functions may each declare the name, and a call could read either.
					const isRepeated = constants.has(id.name);
					constants.set(id.name, isRepeated ? undefined : computeNumber(init));
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a delay as the time of \`setAlarm()\` or \`step.sleepUntil()\`, which take milliseconds since the Unix epoch.`,
		},
		messages: {
			noRelativeAlarmTime: `\`setAlarm()\` takes a time, not a delay. This time is in the past, so the alarm runs at once. Add the delay to \`Date.now()\`.`,
			noRelativeSleepTime: `\`step.sleepUntil()\` takes a time, not a delay. This time is in the past, so the call throws. Use \`step.sleep()\` for a delay.`,
		},
		type: 'problem',
	},
});
