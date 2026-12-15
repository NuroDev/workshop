import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const CLOUDFLARE_CONFIG = /(?:^|[\\/])cloudflare\.config\.ts$/u;
const PLAIN_HELPERS = new Set(['json', 'text']);
const PUBLIC_NAME = /(?:^|_)PUBLIC(?:_|$)/u;
const SECRET_NAME = /(?:^|_)(?:KEY|PASSWORD|SECRET|TOKEN)(?:_|$)/u;

function isPlainBinding(value: ESTree.Node): boolean {
	return (
		value.type === 'CallExpression' &&
		value.callee.type === 'MemberExpression' &&
		value.callee.object.type === 'Identifier' &&
		value.callee.object.name === 'bindings' &&
		value.callee.property.type === 'Identifier' &&
		PLAIN_HELPERS.has(value.callee.property.name)
	);
}

export const noPlainSecretBinding = defineRule({
	create: (context) => {
		if (!CLOUDFLARE_CONFIG.test(context.filename)) {
			return {};
		}

		return {
			Property: (node): void => {
				if (node.computed || node.key.type !== 'Identifier') {
					return;
				}

				const { name } = node.key;
				const isSecretName = SECRET_NAME.test(name) && !PUBLIC_NAME.test(name);
				if (!isSecretName || !isPlainBinding(node.value)) {
					return;
				}

				context.report({
					data: { name },
					messageId: 'noPlainSecretBinding',
					node: node.value,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a binding in a \`cloudflare.config.ts\` whose name reads as a secret from holding its value in the file, which is committed.`,
		},
		messages: {
			noPlainSecretBinding: `\`{{name}}\` reads as a secret, and this value is committed. Bind it with \`bindings.secret()\`, or put \`PUBLIC\` in the name when the value is safe to publish.`,
		},
		type: 'problem',
	},
});
