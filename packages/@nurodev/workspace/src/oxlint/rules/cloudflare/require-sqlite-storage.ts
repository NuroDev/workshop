import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Tells whether an object holds the options of `exports.durableObject()`.
 */
function isDurableObjectExport(node: ESTree.Node): boolean {
	const call = node.parent;
	return (
		call?.type === 'CallExpression' &&
		call.arguments[0] === node &&
		call.callee.type === 'MemberExpression' &&
		call.callee.object.type === 'Identifier' &&
		call.callee.object.name === 'exports' &&
		call.callee.property.type === 'Identifier' &&
		call.callee.property.name === 'durableObject'
	);
}

export const requireSqliteStorage = defineRule({
	create: (context) => ({
		Property: (node): void => {
			const { key, value } = node;
			if (
				node.computed ||
				key.type !== 'Identifier' ||
				key.name !== 'storage' ||
				value.type !== 'Literal' ||
				value.value === 'sqlite' ||
				!isDurableObjectExport(node.parent)
			) {
				return;
			}

			context.report({
				messageId: 'requireSqliteStorage',
				node: value,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require \`exports.durableObject()\` in a \`cloudflare.config.ts\` to use \`storage: 'sqlite'\`, because the key-value backend is the slower legacy one.`,
		},
		messages: {
			requireSqliteStorage: `Use \`storage: 'sqlite'\`. The key-value backend is the slower legacy one, and only SQLite supports \`ctx.storage.sql\` and Containers.`,
		},
		type: 'problem',
	},
});
