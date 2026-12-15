import { defineRule } from 'vite-plus/lint/plugins';

import { getChainRoot } from '#/oxlint/utils/chain.ts';
import { isInsideResultCallback } from '#/oxlint/utils/result.ts';
import { findEnclosingStep } from '#/oxlint/utils/workflow.ts';

const SAFE_METHODS = new Map([
	['parse', 'safeParse'],
	['parseAsync', 'safeParseAsync'],
]);
const SCHEMA_MODULE = /^(?:valibot|zod)(?:\/|$)/u;
const SCHEMA_SUFFIX = /Schema$/u;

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
				if (safeMethod === undefined || root.type !== 'Identifier') {
					return;
				}

				const isJson = root.name === 'JSON';
				const isSchema =
					SCHEMA_SUFFIX.test(root.name) || schemaImports.has(root.name);
				if (!isJson && !isSchema) {
					return;
				}
				if (
					isInsideResultCallback(node) ||
					findEnclosingStep(node) !== undefined
				) {
					return;
				}

				context.report({
					data: { method, safeMethod },
					messageId: isJson ? 'noThrowingJsonParse' : 'noThrowingParse',
					node: callee.property,
				});
			},
			ImportDeclaration: (node): void => {
				if (!SCHEMA_MODULE.test(node.source.value)) {
					return;
				}

				for (const specifier of node.specifiers) {
					schemaImports.add(specifier.local.name);
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow \`JSON.parse()\`, and the \`parse\` and \`parseAsync\` methods of a schema, outside a \`Result.try\` callback, because they throw on invalid input. A Workflow step is exempt, because it fails by throwing.`,
		},
		messages: {
			noThrowingJsonParse: `\`JSON.parse()\` throws on invalid input. Call it inside a \`Result.try\` callback, and handle the failure.`,
			noThrowingParse: `\`{{method}}()\` throws on invalid input. Use \`{{safeMethod}}()\` and handle the failure, or call it inside a \`Result.try\` callback.`,
		},
		type: 'problem',
	},
});
