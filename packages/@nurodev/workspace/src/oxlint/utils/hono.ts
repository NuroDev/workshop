import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

// Methods that add a route to the type of the app, including those of `OpenAPIHono`.
const ROUTE_METHODS = new Set([
	'all',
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
	'query',
	'route',
	'use',
]);
// Methods that return the app without adding a route.
const APP_METHODS = new Set(['basePath', 'notFound', 'onError']);
const APP_CLASSES = new Set(['Hono', 'OpenAPIHono']);

/**
 * Reads the value that a variable is declared with, or `null` when the node is not a
 * variable declared with a value.
 */
function resolveInit(node: ESTree.Node, source: SourceCode): ESTree.Node | null {
	if (node.type !== 'Identifier') return null;

	let scope: ReturnType<SourceCode['getScope']> | null = source.getScope(node);
	while (scope) {
		const variable = scope.set.get(node.name);
		if (variable) {
			const [definition] = variable.defs;
			return definition?.node.type === 'VariableDeclarator'
				? definition.node.init
				: null;
		}

		scope = scope.upper;
	}

	return null;
}

/**
 * Reads the name of the method that a call invokes, such as `get` for `app.get()`.
 *
 * @param call Call to read
 * @returns The method name, or `null` for a call that is not a plain method call
 */
export function getMethodName({ callee }: ESTree.CallExpression): string | null {
	return callee.type === 'MemberExpression' &&
		!callee.computed &&
		callee.property.type === 'Identifier'
		? callee.property.name
		: null;
}

/**
 * Follows a chain of app methods back to where it starts, such as from a route call back
 * to `new Hono()`.
 */
function getAppOrigin(node: ESTree.Node): ESTree.Node {
	let current = node;
	while (
		current.type === 'CallExpression' &&
		current.callee.type === 'MemberExpression'
	) {
		const method = getMethodName(current);
		const isAppMethod =
			method !== null && (ROUTE_METHODS.has(method) || APP_METHODS.has(method));
		if (!isAppMethod) break;

		current = current.callee.object;
	}

	return current;
}

/**
 * Tells whether an expression is `createFactory()` from `hono/factory`, or a variable
 * that holds one.
 */
function isFactory(node: ESTree.Node, source: SourceCode): boolean {
	const factory = resolveInit(node, source) ?? node;
	return (
		factory.type === 'CallExpression' &&
		factory.callee.type === 'Identifier' &&
		factory.callee.name === 'createFactory'
	);
}

/**
 * Tells whether an expression creates a Hono app: `new Hono()`, `new OpenAPIHono()`, or
 * `createApp()` on a factory.
 */
function isAppCreation(node: ESTree.Node, source: SourceCode): boolean {
	if (node.type === 'NewExpression') {
		return node.callee.type === 'Identifier' && APP_CLASSES.has(node.callee.name);
	}

	return (
		node.type === 'CallExpression' &&
		node.callee.type === 'MemberExpression' &&
		getMethodName(node) === 'createApp' &&
		isFactory(node.callee.object, source)
	);
}

/**
 * Reads the route method that a call invokes, such as `get` for `app.get('/', handler)`.
 *
 * @param call Call to read
 * @returns The method name, or `null` when the call is not a route method
 */
export function getRouteMethod(call: ESTree.CallExpression): string | null {
	const method = getMethodName(call);
	return method !== null && ROUTE_METHODS.has(method) ? method : null;
}

/**
 * Tells whether a chain of app methods starts at a variable that holds a Hono app, such
 * as `app` in `app.get('/', handler)` after `const app = new Hono()`.
 *
 * @param node Chain to check, such as a route call
 * @param source Source of the file, to resolve the variable
 * @returns Whether the chain starts at a Hono app variable
 */
export function isHonoAppVariable(node: ESTree.Node, source: SourceCode): boolean {
	const init = resolveInit(getAppOrigin(node), source);
	return init !== null && isAppCreation(getAppOrigin(init), source);
}

/**
 * Tells whether an expression is a Hono app: a chain of app methods that starts where an
 * app is created, or at a variable that holds one.
 *
 * @param node Expression to check, such as the receiver of a route call
 * @param source Source of the file, to resolve a variable
 * @returns Whether the expression is a Hono app
 */
export function isHonoApp(node: ESTree.Node, source: SourceCode): boolean {
	return isAppCreation(getAppOrigin(node), source) || isHonoAppVariable(node, source);
}
