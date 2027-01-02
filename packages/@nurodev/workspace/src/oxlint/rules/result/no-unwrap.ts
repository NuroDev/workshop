import { defineRule } from 'vite-plus/lint/plugins';

const RESULT_SOURCES = new Set([
	'@nurodev/workers-utils/durable-kv',
	'@nurodev/workers-utils/durable-orm',
	'@nurodev/workers-utils/fetch',
	'@nurodev/workers-utils/json',
	'better-result',
]);

export const noUnwrap = defineRule({
	create: (context) => {
		let hasResults = false;

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					!hasResults ||
					callee.type !== 'MemberExpression' ||
					callee.property.type !== 'Identifier' ||
					callee.property.name !== 'unwrap'
				) {
					return;
				}

				context.report({
					messageId: 'noUnwrap',
					node: callee.property,
				});
			},
			ImportDeclaration: (node): void => {
				if (RESULT_SOURCES.has(node.source.value)) {
					hasResults = true;
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow \`unwrap()\` in a file that imports \`better-result\`, or the \`durable-kv\`, \`durable-orm\`, \`fetch\`, or \`json\` export of \`@nurodev/workers-utils\`, because it throws the error that the \`Result\` was holding.`,
		},
		messages: {
			noUnwrap: `\`unwrap()\` throws when the \`Result\` holds an error. Handle both outcomes with \`match()\`, or fall back with \`unwrapOr()\`.`,
		},
		type: 'problem',
	},
});
