import { defineRule } from 'vite-plus/lint/plugins';

export const noResultUnwrap = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.computed ||
				callee.property.type !== 'Identifier' ||
				callee.property.name !== 'unwrap'
			) {
				return;
			}

			context.report({ messageId: 'noResultUnwrap', node: callee.property });
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`unwrap()\` on a \`Result\`, because it throws when the \`Result\` is an error.`,
		},
		messages: {
			noResultUnwrap: `\`unwrap()\` throws when the \`Result\` is an error. Handle the failure with \`match()\`, \`unwrapOr()\` or \`isErr()\`, or return the \`Result\`.`,
		},
		type: 'problem',
	},
});
