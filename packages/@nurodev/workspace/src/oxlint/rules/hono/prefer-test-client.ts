import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';
import { isHonoApp } from '#/oxlint/utils/hono.ts';

/**
 * Tells whether a name is imported from the source of its own workspace, such as `app` in
 * `import app from '#/index.ts'`. A helper from `#/tests/` does not count.
 */
function isOwnSourceImport(identifier: ESTree.Node, source: SourceCode): boolean {
	if (identifier.type !== 'Identifier') return false;

	let scope: ReturnType<SourceCode['getScope']> | null = source.getScope(identifier);
	while (scope) {
		const variable = scope.set.get(identifier.name);
		if (variable) {
			const [definition] = variable.defs;
			if (definition?.parent?.type !== 'ImportDeclaration') return false;

			const specifier = definition.parent.source.value;
			return specifier.startsWith('#/') && !specifier.startsWith('#/tests/');
		}

		scope = scope.upper;
	}

	return false;
}

export const preferTestClient = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (callee.type !== 'MemberExpression') return;
				if (getMethodName(node) !== 'request') return;
				if (
					!isHonoApp(callee.object, source) &&
					!isOwnSourceImport(callee.object, source)
				) {
					return;
				}

				context.report({
					messageId: 'preferTestClient',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require a test to call a Hono app through \`testClient()\` from \`hono/testing\` instead of \`app.request()\`.`,
		},
		messages: {
			preferTestClient: `Call the app through \`testClient(app)\` from \`hono/testing\`, so each request is typed against its routes. For a raw request, use \`exports.default.fetch()\` of the Worker.`,
		},
		type: 'suggestion',
	},
});
