import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const STORAGE_FILE = /[\\/]storage\.ts$/u;
const ENTRY_METHODS = new Set(['delete', 'get', 'list', 'put', 'transaction']);
const STATE_NAMES = new Set(['ctx', 'state']);

/**
 * Reads the name that a member access ends in, such as `storage` for `this.ctx.storage`.
 */
function getLastName(node: ESTree.Node): string | undefined {
	if (node.type === 'Identifier') {
		return node.name;
	}

	return node.type === 'MemberExpression' && node.property.type === 'Identifier'
		? node.property.name
		: undefined;
}

/**
 * Tells whether an expression is the storage of a Durable Object, such as
 * `this.ctx.storage`, or its synchronous `kv` API.
 */
function isStorage(node: ESTree.Node): boolean {
	if (node.type !== 'MemberExpression') {
		return false;
	}

	const name = getLastName(node);
	return name === 'kv'
		? isStorage(node.object)
		: name === 'storage' && STATE_NAMES.has(getLastName(node.object) ?? '');
}

export const noRawStorageAccess = defineRule({
	create: (context) => {
		if (STORAGE_FILE.test(context.filename)) {
			return {};
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					callee.property.type !== 'Identifier' ||
					!ENTRY_METHODS.has(callee.property.name) ||
					!isStorage(callee.object)
				) {
					return;
				}

				context.report({
					data: { method: callee.property.name },
					messageId: 'noRawStorageAccess',
					node: callee,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a read or a write of a Durable Object storage key outside a \`storage.ts\` file, so one definition owns each key and the schema of its value.`,
		},
		messages: {
			noRawStorageAccess: `Define the key and its schema in a \`storage.ts\` file, and use its helpers. \`storage.{{method}}()\` checks neither the key nor the type of the value.`,
		},
		type: 'problem',
	},
});
