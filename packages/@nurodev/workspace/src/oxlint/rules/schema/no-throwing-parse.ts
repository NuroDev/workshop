import { defineRule } from 'vite-plus/lint/plugins';

import { getChainRoot } from '#/oxlint/utils/chain.ts';
import { isInsideResultCallback } from '#/oxlint/utils/result.ts';

const SAFE_METHODS = new Map([
	['parse', 'safeParse'],
	['parseAsync', 'safeParseAsync'],
]);
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;

export const noThrowingParse = defineRule({
	create: (context) => {
		const schemaImports = new Set<string>();

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					callee.property.type !== 'Identifier'
				) {
					return;
				}

				const method = callee.property.name;
				const safeMethod = SAFE_METHODS.get(method);
				const root = getChainRoot(callee.object);
				if (safeMethod === undefined || root.type !== 'Identifier') return;

				const isSchema =
					root.name.endsWith('Schema') || schemaImports.has(root.name);
				if (!isSchema || isInsideResultCallback(node)) return;

				context.report({
					data: {
						method,
						safeMethod,
					},
					messageId: 'noThrowingParse',
					node: callee.property,
				});
			},
			ImportDeclaration: (node): void => {
				if (!SCHEMA_MODULE.test(node.source.value)) return;

				for (const specifier of node.specifiers) {
					schemaImports.add(specifier.local.name);
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow the \`parse\` and \`parseAsync\` methods of a schema outside a \`Result.try\` callback, because they throw on invalid input.`,
		},
		messages: {
			noThrowingParse: `\`{{method}}()\` throws on invalid input. Use \`{{safeMethod}}()\` and handle the failure, or call it inside a \`Result.try\` callback.`,
		},
		type: 'problem',
	},
});
