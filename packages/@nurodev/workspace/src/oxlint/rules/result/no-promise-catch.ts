import { defineRule } from 'vite-plus/lint/plugins';

import { getChainRoot, getMethodName } from '#/oxlint/utils/chain.ts';

const REJECTION_HANDLER_POSITIONS = new Map([
	['catch', 0],
	['then', 1],
]);
const ZOD_MODULE = /^zod(?:\/|$)/u;

export const noPromiseCatch = defineRule({
	create: (context) => {
		const zodImports = new Set<string>();

		return {
			CallExpression: (node): void => {
				const method = getMethodName(node);
				const position = REJECTION_HANDLER_POSITIONS.get(method ?? '');
				if (position === undefined || node.arguments.length <= position) return;

				const root = getChainRoot(node);
				const isSchema =
					root.type === 'Identifier' &&
					(root.name.endsWith('Schema') || zodImports.has(root.name));
				if (isSchema && method === 'catch') return;

				context.report({
					messageId: 'noPromiseCatch',
					node,
				});
			},
			ImportDeclaration: (node): void => {
				if (!ZOD_MODULE.test(node.source.value)) return;

				for (const specifier of node.specifiers) {
					zodImports.add(specifier.local.name);
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a callback that handles a rejection, in \`promise.catch()\` or the second argument of \`promise.then()\`, so a call that can fail returns a \`Result\`. The \`catch()\` of a zod schema sets a fallback value, so it is allowed.`,
		},
		messages: {
			noPromiseCatch: `Do not handle a rejection in a callback. Wrap the call in \`Result.tryPromise()\` from \`better-result\`, and handle the \`Result\`.`,
		},
		type: 'suggestion',
	},
});
