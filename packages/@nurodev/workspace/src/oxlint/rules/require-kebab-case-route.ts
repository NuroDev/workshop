import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getChainRoot } from '#/oxlint/utils/chain.ts';

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const PATH_METHODS = new Set([
	'all',
	'basePath',
	'delete',
	'get',
	'options',
	'patch',
	'post',
	'put',
	'route',
]);
const ROUTER_CLASSES = new Set(['Hono', 'OpenAPIHono']);

/**
 * Tells whether a path segment is literal text, which a parameter such as `:id` and a
 * wildcard are not.
 */
function isLiteralSegment(segment: string): boolean {
	return segment !== '' && segment !== '*' && !segment.startsWith(':');
}

function isRouterChain(call: ESTree.CallExpression): boolean {
	const root = getChainRoot(call);
	return (
		root.type === 'NewExpression' &&
		root.callee.type === 'Identifier' &&
		ROUTER_CLASSES.has(root.callee.name)
	);
}

export const requireKebabCaseRoute = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			const { callee } = node;
			const [path] = node.arguments;
			if (
				callee.type !== 'MemberExpression' ||
				callee.property.type !== 'Identifier' ||
				!PATH_METHODS.has(callee.property.name) ||
				path?.type !== 'Literal' ||
				typeof path.value !== 'string'
			) {
				return;
			}

			const segment = path.value
				.split('/')
				.find((part) => isLiteralSegment(part) && !KEBAB_CASE.test(part));
			if (segment === undefined || !isRouterChain(node)) {
				return;
			}

			context.report({
				data: { segment },
				messageId: 'requireKebabCaseRoute',
				node: path,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require each literal segment of a Hono route path to be in kebab-case.`,
		},
		messages: {
			requireKebabCaseRoute: `Write the path segment '{{segment}}' in kebab-case, such as '/user-profiles/:userId'.`,
		},
		type: 'suggestion',
	},
});
