import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const PREVIEW_FLAG = 'isPreview';

// The options that pick which stored resource each binding helper connects to.
const RESOURCE_OPTIONS = new Map([
	['d1', new Set(['id', 'name'])],
	['hyperdrive', new Set(['id'])],
	['kv', new Set(['id'])],
	['queue', new Set(['name'])],
	['r2', new Set(['name'])],
	['vectorize', new Set(['name'])],
]);

/**
 * Reads the name of the `bindings` helper that a call uses, such as `r2` for
 * `bindings.r2()`.
 */
function getBindingHelper({ callee }: ESTree.CallExpression): string | null {
	if (
		callee.type !== 'MemberExpression' ||
		callee.computed ||
		callee.object.type !== 'Identifier' ||
		callee.object.name !== 'bindings' ||
		callee.property.type !== 'Identifier'
	) {
		return null;
	}

	return callee.property.name;
}

function getOptionName(key: ESTree.Node): string | null {
	if (key.type === 'Identifier') return key.name;

	return key.type === 'Literal' && typeof key.value === 'string' ? key.value : null;
}

export const requirePreviewIsolation = defineRule({
	create: (context) => {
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
				const resourceOptions =
					helper === null ? undefined : RESOURCE_OPTIONS.get(helper);
				const [options] = node.arguments;
				if (
					resourceOptions === undefined ||
					options?.type !== 'ObjectExpression'
				) {
					return;
				}

				for (const property of options.properties) {
					if (property.type !== 'Property' || property.computed) continue;

					const option = getOptionName(property.key);
					if (
						option === null ||
						!resourceOptions.has(option) ||
						!isSharedWithPreviews(property.value)
					) {
						continue;
					}

					context.report({
						data: { helper, option },
						messageId: 'sharedWithPreviews',
						node: property.value,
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
