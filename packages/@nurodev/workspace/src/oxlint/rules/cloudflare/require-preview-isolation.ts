import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

const CLOUDFLARE_CONFIG = /(?:^|[\\/])cloudflare\.config\.ts$/u;
const PREVIEW_FLAG = 'isPreview';

// The options that pick which stored resource each binding helper connects to.
const RESOURCE_OPTIONS = new Map([
	['d1', ['id', 'name']],
	['kv', ['id']],
	['queue', ['name']],
	['r2', ['name']],
	['vectorize', ['name']],
]);

/**
 * Reads the name of the `bindings` helper that a call uses, such as `r2` for
 * `bindings.r2()`.
 */
function getBindingHelper(node: ESTree.CallExpression): string | undefined {
	const { callee } = node;
	if (
		callee.type !== 'MemberExpression' ||
		callee.computed ||
		callee.object.type !== 'Identifier' ||
		callee.object.name !== 'bindings' ||
		callee.property.type !== 'Identifier'
	) {
		return undefined;
	}

	return callee.property.name;
}

export const requirePreviewIsolation = defineRule({
	create: (context) => {
		if (!CLOUDFLARE_CONFIG.test(context.filename)) {
			return {};
		}

		function isSharedWithPreviews(value: ESTree.Node): boolean {
			if (value.type === 'Literal') {
				return typeof value.value === 'string';
			}

			return (
				value.type === 'TemplateLiteral' &&
				!context.sourceCode.getText(value).includes(PREVIEW_FLAG)
			);
		}

		return {
			CallExpression: (node): void => {
				const helper = getBindingHelper(node);
				const [options] = node.arguments;
				if (helper === undefined || options?.type !== 'ObjectExpression') {
					return;
				}

				for (const option of RESOURCE_OPTIONS.get(helper) ?? []) {
					const value = findProperty(options, option)?.value;
					if (value === undefined || !isSharedWithPreviews(value)) {
						continue;
					}

					context.report({
						data: { helper, option },
						messageId: 'sharedWithPreviews',
						node: value,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require a stored resource that a \`cloudflare.config.ts\` binds by a fixed \`name\` or \`id\` to pick a different one for a preview.`,
		},
		messages: {
			sharedWithPreviews: `A preview of this Worker would read and write the same resource as production. Choose the \`{{option}}\` of \`bindings.{{helper}}()\` with \`ctx.${PREVIEW_FLAG}\`.`,
		},
		type: 'problem',
	},
});
