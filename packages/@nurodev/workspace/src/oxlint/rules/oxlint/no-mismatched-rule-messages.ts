import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findObject } from '#/oxlint/utils/vite-config.ts';

/**
 * Lists the string literals an expression can evaluate to, through any ternaries.
 *
 * @param value Value of a `messageId` property
 * @returns The literals, or `undefined` when the value is not known until runtime
 */
function listMessageIds(value: ESTree.Node): Array<ESTree.StringLiteral> | undefined {
	if (value.type === 'Literal') {
		return typeof value.value === 'string' ? [value] : undefined;
	}
	if (value.type !== 'ConditionalExpression') {
		return undefined;
	}

	const consequent = listMessageIds(value.consequent);
	const alternate = listMessageIds(value.alternate);
	return consequent && alternate ? consequent.concat(alternate) : undefined;
}

export const noMismatchedRuleMessages = defineRule({
	create: (context) => {
		const defined = new Map<string, ESTree.Node>();
		const reported: Array<ESTree.StringLiteral> = [];
		let hasDynamicMessageId = false;

		return {
			CallExpression: (node): void => {
				const [rule] = node.arguments;
				if (
					node.callee.type !== 'Identifier' ||
					node.callee.name !== 'defineRule' ||
					rule?.type !== 'ObjectExpression'
				) {
					return;
				}

				const messages = findObject(rule, ['meta', 'messages']);
				for (const property of messages?.properties ?? []) {
					if (
						property.type !== 'Property' ||
						property.key.type !== 'Identifier'
					) {
						continue;
					}

					defined.set(property.key.name, property.key);
				}
			},
			'Program:exit': (): void => {
				if (defined.size === 0) {
					return;
				}

				for (const literal of reported) {
					if (defined.has(literal.value)) {
						continue;
					}

					context.report({
						data: { name: literal.value },
						messageId: 'unknownMessage',
						node: literal,
					});
				}
				if (hasDynamicMessageId) {
					return;
				}

				const used = new Set(reported.map((literal) => literal.value));
				for (const [name, node] of defined) {
					if (used.has(name)) {
						continue;
					}

					context.report({ data: { name }, messageId: 'unusedMessage', node });
				}
			},
			Property: (node): void => {
				if (
					node.computed ||
					node.key.type !== 'Identifier' ||
					node.key.name !== 'messageId'
				) {
					return;
				}

				const messageIds = listMessageIds(node.value);
				if (messageIds === undefined) {
					hasDynamicMessageId = true;
					return;
				}

				reported.push(...messageIds);
			},
		};
	},
	meta: {
		docs: {
			description: `Require a lint rule to report only the messages that its \`meta.messages\` defines, and to report each one.`,
		},
		messages: {
			unknownMessage: `\`meta.messages\` has no \`{{name}}\`, so this report fails when it runs. Define the message, or fix the name.`,
			unusedMessage: `No report uses \`{{name}}\`. Remove the message, or report it.`,
		},
		type: 'problem',
	},
});
