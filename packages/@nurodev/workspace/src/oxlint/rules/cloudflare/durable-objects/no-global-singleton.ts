import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const NAMED_LOOKUPS = new Set(['getByName', 'idFromName']);

/**
 * Tells whether an argument is a fixed string, such as `'global'` or a template with no
 * values in it.
 */
function isFixedString(node: ESTree.Node | undefined): boolean {
	if (node?.type === 'Literal') return typeof node.value === 'string';

	return node?.type === 'TemplateLiteral' && node.expressions.length === 0;
}

export const noGlobalSingleton = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.property.type !== 'Identifier' ||
				!NAMED_LOOKUPS.has(callee.property.name) ||
				!isFixedString(node.arguments[0])
			) {
				return;
			}

			context.report({
				messageId: 'noGlobalSingleton',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`getByName()\` and \`idFromName()\` with a fixed name, because every request then goes through one Durable Object.`,
		},
		messages: {
			noGlobalSingleton: `A fixed name sends every request to one Durable Object, which becomes a bottleneck. Name the instance after the thing it coordinates, such as a room, a user or a document. For a deliberate singleton, disable this rule and say why.`,
		},
		type: 'suggestion',
	},
});
