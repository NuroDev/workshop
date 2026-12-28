import { defineRule } from 'vite-plus/lint/plugins';

import { getRouteMethod, isHonoAppVariable } from '#/oxlint/utils/hono.ts';

export const preferChainedRoutes = defineRule({
	create: (context) => {
		const source = context.sourceCode;

		return {
			ExpressionStatement: (node): void => {
				const { expression } = node;
				if (expression.type !== 'CallExpression') return;
				if (getRouteMethod(expression) === null) return;
				if (!isHonoAppVariable(expression, source)) return;

				context.report({
					messageId: 'preferChainedRoutes',
					node,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require Hono routes to be chained onto the app where it is created, so the type of the app carries every route.`,
		},
		messages: {
			preferChainedRoutes: `Chain this route onto the app where it is created, as in \`const app = new Hono().get(...).post(...)\`. A route added in its own statement is missing from the type of the app, so \`hc\` and \`testClient\` cannot see it.`,
		},
		type: 'suggestion',
	},
});
