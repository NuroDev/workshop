import { defineRule } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';

export const noUnsafeJsonParse = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.object.type !== 'Identifier' ||
				callee.object.name !== 'JSON' ||
				callee.property.type !== 'Identifier' ||
				callee.property.name !== 'parse' ||
				isInsideResultCallback(node)
			) {
				return;
			}

			context.report({
				messageId: 'noUnsafeJsonParse',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`JSON.parse\` outside a \`Result.try\` callback, because it throws on invalid JSON.`,
		},
		messages: {
			noUnsafeJsonParse: `\`JSON.parse()\` throws on invalid JSON. Use \`safeJsonParse()\` from \`@nurodev/workers-utils/json\`, with a schema to validate the shape, or call it inside a \`Result.try\` callback.`,
		},
		type: 'problem',
	},
});
