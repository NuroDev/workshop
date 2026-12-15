import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const TEST_FILE = /[\\/]__tests__[\\/]/u;

/**
 * Reads the text a path argument starts with, from a string or a template literal.
 */
function readPathStart(path: ESTree.Node | undefined): string | undefined {
	if (path?.type === 'Literal' && typeof path.value === 'string') {
		return path.value;
	}

	return path?.type === 'TemplateLiteral' ? path.quasis[0]?.value.raw : undefined;
}

export const preferTestClient = defineRule({
	create: (context) => {
		if (!TEST_FILE.test(context.filename)) {
			return {};
		}

		return {
			CallExpression: (node): void => {
				const { callee } = node;
				if (
					callee.type !== 'MemberExpression' ||
					callee.computed ||
					callee.property.type !== 'Identifier' ||
					callee.property.name !== 'request' ||
					readPathStart(node.arguments[0])?.startsWith('/') !== true
				) {
					return;
				}

				context.report({ messageId: 'preferTestClient', node: callee.property });
			},
		};
	},
	meta: {
		docs: {
			description: `Prefer the \`testClient\` of \`hono/testing\` over \`app.request()\` in a test, so the test is typed by the routes of the router.`,
		},
		messages: {
			preferTestClient: `Call the route through \`testClient(app)\` from \`hono/testing\`. It types the path, the input and the response from the router, and \`request()\` takes any string.`,
		},
		type: 'suggestion',
	},
});
