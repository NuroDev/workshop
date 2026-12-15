import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const CLOUDFLARE_CONFIG = /(?:^|[\\/])cloudflare\.config\.ts$/u;

interface Options {
	bindings: Record<string, string>;
}

function isOptions(value: unknown): value is Options {
	return (
		typeof value === 'object' &&
		value !== null &&
		'bindings' in value &&
		typeof value.bindings === 'object' &&
		value.bindings !== null
	);
}

/**
 * Reads the text a `bindings.text('...')` call binds.
 *
 * @returns The text, or `undefined` when the value is another expression
 */
function readTextBinding(value: ESTree.Node): string | undefined {
	if (
		value.type !== 'CallExpression' ||
		value.callee.type !== 'MemberExpression' ||
		value.callee.object.type !== 'Identifier' ||
		value.callee.object.name !== 'bindings' ||
		value.callee.property.type !== 'Identifier' ||
		value.callee.property.name !== 'text'
	) {
		return undefined;
	}

	const [text] = value.arguments;
	return text?.type === 'Literal' && typeof text.value === 'string'
		? text.value
		: undefined;
}

export const requirePinnedBinding = defineRule({
	create: (context) => {
		const [options] = context.options;
		if (!isOptions(options) || !CLOUDFLARE_CONFIG.test(context.filename)) {
			return {};
		}

		const pinned = new Map(Object.entries(options.bindings));
		const bound = new Set<string>();

		return {
			'Program:exit': (node): void => {
				for (const [name, text] of pinned) {
					if (bound.has(name)) {
						continue;
					}

					context.report({
						data: { name, text },
						messageId: 'missingBinding',
						node,
					});
				}
			},
			Property: (node): void => {
				if (node.computed || node.key.type !== 'Identifier') {
					return;
				}

				const { name } = node.key;
				const text = pinned.get(name);
				if (text === undefined) {
					return;
				}

				bound.add(name);
				if (readTextBinding(node.value) === text) {
					return;
				}

				context.report({
					data: { name, text },
					messageId: 'movedBinding',
					node: node.value,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a \`cloudflare.config.ts\` to bind each name in \`bindings\` to the text pinned for it, so a value that live data depends on never moves.`,
		},
		messages: {
			missingBinding: `Bind \`{{name}}\` with \`bindings.text('{{text}}')\`. The lint config pins this binding, because live data depends on it.`,
			movedBinding: `Keep \`{{name}}\` as \`bindings.text('{{text}}')\`. The lint config pins this binding, because live data depends on it.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					bindings: {
						additionalProperties: { type: 'string' },
						type: 'object',
					},
				},
				required: ['bindings'],
				type: 'object',
			},
		],
		type: 'problem',
	},
});
