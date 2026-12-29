import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const CHECKS = new Set(['isErr', 'isOk']);
const EXITS = new Set([
	'BreakStatement',
	'ContinueStatement',
	'ReturnStatement',
	'ThrowStatement',
]);
const FUNCTIONS = new Set([
	'ArrowFunctionExpression',
	'FunctionDeclaration',
	'FunctionExpression',
]);

function isNode(value: unknown): value is ESTree.Node {
	return typeof value === 'object' && value !== null && 'type' in value;
}

function isResultCheck(test: ESTree.Node): boolean {
	if (test.type === 'UnaryExpression' && test.operator === '!') {
		return isResultCheck(test.argument);
	}

	return (
		test.type === 'CallExpression' &&
		test.arguments.length === 0 &&
		test.callee.type === 'MemberExpression' &&
		test.callee.property.type === 'Identifier' &&
		CHECKS.has(test.callee.property.name)
	);
}

function hasExit(node: ESTree.Node): boolean {
	if (EXITS.has(node.type)) return true;

	if (FUNCTIONS.has(node.type)) return false;

	return Object.entries(node).some(([key, value]) => {
		if (key === 'parent') return false;

		const children: Array<unknown> = Array.isArray(value) ? value : [value];
		return children.some((child) => isNode(child) && hasExit(child));
	});
}

export const preferMatch = defineRule({
	create: (context) => ({
		ConditionalExpression: (node): void => {
			if (!isResultCheck(node.test)) return;

			context.report({
				messageId: 'preferMatch',
				node: node.test,
			});
		},
		IfStatement: (node): void => {
			if (
				!node.alternate ||
				!isResultCheck(node.test) ||
				hasExit(node.consequent) ||
				hasExit(node.alternate)
			) {
				return;
			}

			context.report({
				messageId: 'preferMatch',
				node: node.test,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer \`result.match()\` over branching on \`isOk()\` or \`isErr()\`, so both outcomes are handled in one expression.`,
		},
		messages: {
			preferMatch: `Handle both outcomes with \`result.match({ err, ok })\` instead of branching on this check.`,
		},
		type: 'suggestion',
	},
});
