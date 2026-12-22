import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { getMethodName } from '#/oxlint/utils/chain.ts';
import { getRouteMethod, isHonoApp } from '#/oxlint/utils/hono.ts';

const KEBAB_SEGMENT = /^\.?[\da-z]+(?:[-.][\da-z]+)*$/u;

function getPathArguments(
	call: ESTree.CallExpression,
	method: string,
): Array<ESTree.Node> {
	const path = call.arguments[method === 'on' ? 1 : 0];
	if (path === undefined) return [];

	return path.type === 'ArrayExpression'
		? path.elements.filter((element) => element !== null)
		: [path];
}

function getCreateRoutePath(call: ESTree.CallExpression): ESTree.Node | null {
	const [config] = call.arguments;
	if (
		call.callee.type !== 'Identifier' ||
		call.callee.name !== 'createRoute' ||
		config?.type !== 'ObjectExpression'
	) {
		return null;
	}

	for (const property of config.properties) {
		if (
			property.type === 'Property' &&
			!property.computed &&
			property.key.type === 'Identifier' &&
			property.key.name === 'path'
		) {
			return property.value;
		}
	}

	return null;
}

function findInvalidSegment(path: string): string | null {
	for (const segment of path.split('/')) {
		const isExempt =
			segment === '' ||
			segment.startsWith(':') ||
			segment.startsWith('{') ||
			segment.includes('*');
		if (!isExempt && !KEBAB_SEGMENT.test(segment)) return segment;
	}

	return null;
}

export const requireKebabCaseRoute = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		function check(path: ESTree.Node): void {
			if (path.type !== 'Literal' || typeof path.value !== 'string') return;

			const segment = findInvalidSegment(path.value);
			if (segment === null) return;

			context.report({
				data: {
					segment,
				},
				messageId: 'requireKebabCaseRoute',
				node: path,
			});
		}

		return {
			CallExpression: (node): void => {
				const createRoutePath = getCreateRoutePath(node);
				if (createRoutePath !== null) {
					check(createRoutePath);
					return;
				}

				const { callee } = node;
				if (callee.type !== 'MemberExpression') return;

				const method = getMethodName(node);
				const takesPath = method === 'basePath' || getRouteMethod(node) !== null;
				if (method === null || !takesPath || !isHonoApp(callee.object, source)) {
					return;
				}

				for (const path of getPathArguments(node, method)) {
					check(path);
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require each fixed segment of a Hono route path to be kebab case, such as \`/my-user-info\`.`,
		},
		messages: {
			requireKebabCaseRoute: `Write the route segment \`{{ segment }}\` in kebab case: lowercase words joined by \`-\`, such as \`/my-user-info\`.`,
		},
		type: 'suggestion',
	},
});
