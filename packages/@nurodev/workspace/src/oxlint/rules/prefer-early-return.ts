import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const JUMP_STATEMENTS = new Set([
	'BreakStatement',
	'ContinueStatement',
	'ReturnStatement',
	'ThrowStatement',
]);

const OPPOSITE_OPERATORS = new Map([
	['!=', '=='],
	['!==', '==='],
	['==', '!='],
	['===', '!=='],
]);
/**
 * The expressions that `!` applies to without parentheses.
 */
const SIMPLE_OPERANDS = new Set(['CallExpression', 'Identifier', 'MemberExpression']);

/**
 * Checks whether a branch already leaves its scope, which makes it a guard.
 */
function endsWithJump(branch: ESTree.Statement): boolean {
	const last = branch.type === 'BlockStatement' ? branch.body.at(-1) : branch;

	return last !== undefined && JUMP_STATEMENTS.has(last.type);
}

/**
 * Lists the statements of a branch, with or without braces.
 */
function getStatements(branch: ESTree.Statement): Array<ESTree.Statement> {
	return branch.type === 'BlockStatement' ? branch.body : [branch];
}

/**
 * Checks whether a branch is one call or assignment, which nests no further code.
 */
function isSingleExpression(branch: ESTree.Statement): boolean {
	const [first, ...others] = getStatements(branch);
	return first?.type === 'ExpressionStatement' && others.length === 0;
}

export const preferEarlyReturn = defineRule({
	create: (context) => {
		const { sourceCode } = context;

		/**
		 * Writes the condition that holds when a test does not.
		 */
		function negate(test: ESTree.Expression): string {
			if (test.type === 'UnaryExpression' && test.operator === '!') {
				return sourceCode.getText(test.argument);
			}

			const operator =
				test.type === 'BinaryExpression'
					? OPPOSITE_OPERATORS.get(test.operator)
					: undefined;
			if (test.type === 'BinaryExpression' && operator !== undefined) {
				return `${sourceCode.getText(test.left)} ${operator} ${sourceCode.getText(test.right)}`;
			}

			const text = sourceCode.getText(test);
			return SIMPLE_OPERANDS.has(test.type) ? `!${text}` : `!(${text})`;
		}

		/**
		 * Tells whether the statements of a branch can move out of it, which a name they
		 * declare prevents when an enclosing scope already has that name.
		 */
		function isMovable(branch: ESTree.IfStatement): boolean {
			const statements = getStatements(branch.consequent);
			const declared = statements.flatMap((statement) =>
				sourceCode.getDeclaredVariables(statement).map(({ name }) => name),
			);
			if (statements.length === 0) {
				return false;
			}

			let scope: ReturnType<typeof sourceCode.getScope> | null =
				sourceCode.getScope(branch);
			while (scope) {
				const { set } = scope;
				if (declared.some((name) => set.has(name))) {
					return false;
				}

				scope = scope.upper;
			}

			return true;
		}

		function check(body: ESTree.Node | null, exit: 'continue' | 'return'): void {
			if (body?.type !== 'BlockStatement') {
				return;
			}

			const last = body.body.at(-1);
			if (last?.type !== 'IfStatement' || last.alternate !== null) {
				return;
			}

			if (endsWithJump(last.consequent) || isSingleExpression(last.consequent)) {
				return;
			}

			context.report({
				data: { exit },
				fix: (fixer) => {
					if (!isMovable(last)) {
						return null;
					}

					const { consequent } = last;
					const moved =
						consequent.type === 'BlockStatement'
							? sourceCode.text
									.slice(
										consequent.range[0] + 1,
										consequent.range[1] - 1,
									)
									.trim()
							: sourceCode.getText(consequent);

					return fixer.replaceText(
						last,
						`if (${negate(last.test)}) {\n${exit};\n}\n\n${moved}`,
					);
				},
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
			description: `Prefer an early \`return\` or \`continue\` over an \`if\` that wraps the rest of a function or loop body. An \`if\` around one call or assignment is exempt.`,
		},
		fixable: 'code',
		messages: {
			preferEarlyReturn: `Invert this condition and \`{{exit}}\` early instead of nesting the code that follows.`,
		},
		type: 'suggestion',
	},
});
