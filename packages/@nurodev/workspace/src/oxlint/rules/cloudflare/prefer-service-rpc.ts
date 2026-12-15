import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * The bindings that only speak HTTP. Static assets have no RPC methods.
 */
const FETCH_ONLY_BINDINGS = new Set(['ASSETS']);

/**
 * Tells whether an expression reads the bindings of a Worker, as `env`, `this.env` or
 * `c.env` does.
 */
function isEnv(expression: ESTree.Node): boolean {
	const name =
		expression.type === 'MemberExpression' ? expression.property : expression;
	return name.type === 'Identifier' && name.name === 'env';
}

export const preferServiceRpc = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			if (
				callee.type !== 'MemberExpression' ||
				callee.property.type !== 'Identifier' ||
				callee.property.name !== 'fetch'
			) {
				return;
			}

			const binding = callee.object;
			if (
				binding.type !== 'MemberExpression' ||
				binding.property.type !== 'Identifier' ||
				!isEnv(binding.object) ||
				FETCH_ONLY_BINDINGS.has(binding.property.name)
			) {
				return;
			}

			context.report({
				data: { binding: binding.property.name },
				messageId: 'preferServiceRpc',
				node: callee.property,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer an RPC method of a service binding over \`fetch()\`, so two Workers share types instead of an HTTP contract.`,
		},
		messages: {
			preferServiceRpc: `Call an RPC method of \`{{binding}}\` instead of \`fetch()\`. Export a \`WorkerEntrypoint\` from the service, and the caller gets its method types.`,
		},
		type: 'suggestion',
	},
});
