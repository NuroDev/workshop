import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const JUMP_STATEMENTS = new Set([
	'BreakStatement',
	'ContinueStatement',
	'ReturnStatement',
	'ThrowStatement',
]);

/**
 * Checks whether a branch already leaves its scope, which makes it a guard.
 */
function endsWithJump(branch: ESTree.Statement): boolean {
	const last = branch.type === 'BlockStatement' ? branch.body.at(-1) : branch;

	return last !== undefined && JUMP_STATEMENTS.has(last.type);
}

export const preferEarlyReturn = defineRule({
	create: (context) => {
		function check(body: ESTree.Node | null, exit: 'continue' | 'return'): void {
			if (body?.type !== 'BlockStatement') {
				return;
			}

			const last = body.body.at(-1);
			if (last?.type !== 'IfStatement' || last.alternate !== null) {
				return;
			}

			if (endsWithJump(last.consequent)) {
				return;
			}

			context.report({
				data: { exit },
				messageId: 'preferEarlyReturn',
				node: last.test,
			});
		}

		return {
			ArrowFunctionExpression: (node): void => check(node.body, 'return'),
			DoWhileStatement: (node): void => check(node.body, 'continue'),
			ForInStatement: (node): void => check(node.body, 'continue'),
			ForOfStatement: (node): void => check(node.body, 'continue'),
			ForStatement: (node): void => check(node.body, 'continue'),
			FunctionDeclaration: (node): void => check(node.body, 'return'),
			FunctionExpression: (node): void => check(node.body, 'return'),
			WhileStatement: (node): void => check(node.body, 'continue'),
		};
	},
	meta: {
		docs: {
			description: `Prefer an early \`return\` or \`continue\` over an \`if\` that wraps the rest of a function or loop body.`,
		},
		messages: {
			preferEarlyReturn: `Invert this condition and \`{{exit}}\` early instead of nesting the code that follows.`,
		},
		type: 'suggestion',
	},
});
