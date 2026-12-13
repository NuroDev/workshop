import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const HONO_MODULE = /^hono(?:\/|$)/u;
const OPENAPI_MODULE = '@hono/zod-openapi';
/**
 * The methods that return a router with a new type.
 */
const ROUTE_METHODS = new Set([
	'all',
	'basePath',
	'delete',
	'doc',
	'doc31',
	'get',
	'on',
	'openapi',
	'options',
	'patch',
	'post',
	'put',
	'route',
	'use',
]);

/**
 * Finds the expression that a chain of calls and member accesses starts from.
 */
function getChainRoot(expression: ESTree.Expression): ESTree.Node {
	let root: ESTree.Node = expression;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}

/**
 * Names the router class that a module exports, or `undefined` for any other module.
 */
function getRouterClass(source: string): string | undefined {
	if (source === OPENAPI_MODULE) {
		return 'OpenAPIHono';
	}

	return HONO_MODULE.test(source) ? 'Hono' : undefined;
}

export const preferChainedHonoRoutes = defineRule({
	create: (context) => {
		const constructors = new Set<string>();
		const routers = new Set<string>();

		return {
			ExpressionStatement: (node): void => {
				const { expression } = node;
				if (
					expression.type !== 'CallExpression' ||
					expression.callee.type !== 'MemberExpression'
				) {
					return;
				}

				const { property } = expression.callee;
				if (property.type !== 'Identifier' || !ROUTE_METHODS.has(property.name)) {
					return;
				}

				const root = getChainRoot(expression);
				if (root.type !== 'Identifier' || !routers.has(root.name)) {
					return;
				}

				context.report({
					data: { method: property.name, router: root.name },
					messageId: 'preferChainedHonoRoutes',
					node: expression.callee,
				});
			},
			ImportDeclaration: (node): void => {
				const routerClass = getRouterClass(node.source.value);
				if (routerClass === undefined) {
					return;
				}

				for (const specifier of node.specifiers) {
					if (
						specifier.type !== 'ImportSpecifier' ||
						specifier.imported.type !== 'Identifier' ||
						specifier.imported.name !== routerClass
					) {
						continue;
					}

					constructors.add(specifier.local.name);
				}
			},
			VariableDeclarator: (node): void => {
				if (node.id.type !== 'Identifier' || !node.init) {
					return;
				}

				const root = getChainRoot(node.init);
				if (
					root.type !== 'NewExpression' ||
					root.callee.type !== 'Identifier' ||
					!constructors.has(root.callee.name)
				) {
					return;
				}

				routers.add(node.id.name);
			},
		};
	},
	meta: {
		docs: {
			description: `Require the handlers of a Hono router to chain from \`new Hono()\` or \`new OpenAPIHono()\`, so the router keeps its route types.`,
		},
		messages: {
			preferChainedHonoRoutes: `Chain \`.{{method}}()\` onto the expression that creates \`{{router}}\`. A separate statement drops the route from the router's type.`,
		},
		type: 'suggestion',
	},
});
