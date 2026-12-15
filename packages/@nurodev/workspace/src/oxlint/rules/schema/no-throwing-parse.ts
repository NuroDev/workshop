import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';

const SAFE_METHODS = new Map([
	['parse', 'safeParse'],
	['parseAsync', 'safeParseAsync'],
]);
const SCHEMA_SUFFIX = /Schema$/u;

/**
 * Finds the expression that a chain of calls and member accesses starts from.
 */
function getChainRoot(expression: ESTree.Expression): ESTree.Node {
	let root: ESTree.Node = expression;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}

export const noThrowingParse = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.property.type !== 'Identifier'
			) {
				return;
			}

			const safeMethod = SAFE_METHODS.get(callee.property.name);
			const root = getChainRoot(callee.object);
			if (
				safeMethod === undefined ||
				root.type !== 'Identifier' ||
				!SCHEMA_SUFFIX.test(root.name)
			) {
				return;
			}
			if (isInsideResultCallback(node)) {
				return;
			}

			context.report({
				data: { method: callee.property.name, safeMethod },
				messageId: 'noThrowingParse',
				node: callee.property,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow the \`parse\` and \`parseAsync\` methods of a schema outside a \`Result.try\` callback, because they throw on invalid input.`,
		},
		messages: {
			noThrowingParse: `\`{{method}}()\` throws on invalid input. Use \`{{safeMethod}}()\` and handle the failure, or call it inside a \`Result.try\` callback.`,
		},
		type: 'problem',
	},
});
