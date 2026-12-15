import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';

const WORKSPACE_SPECIFIER = /^[.#~]/u;
const SETTLING_METHODS = new Set(['safeParseAsync']);
const FUNCTION_TYPES = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

/**
 * Finds the expression that a chain of calls and member accesses starts from.
 */
function getChainRoot(expression: ESTree.Node): ESTree.Node {
	let root = expression;
	while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
		root = root.type === 'CallExpression' ? root.callee : root.object;
	}

	return root;
}

function isInsideClass(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node.parent;
	while (current) {
		if (current.type === 'ClassBody') {
			return true;
		}

		current = current.parent;
	}

	return false;
}

/**
 * Reads the name of the `Promise` method a call invokes, such as `all`.
 */
function getPromiseCombinator(call: ESTree.CallExpression): string | undefined {
	const { callee } = call;
	const isPromiseMember =
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'Promise' &&
		callee.property.type === 'Identifier';

	return isPromiseMember && callee.property.type === 'Identifier'
		? callee.property.name
		: undefined;
}

export const noUnwrappedAwait = defineRule({
	create: (context) => {
		const awaits: Array<ESTree.AwaitExpression> = [];
		const workspaceFunctions = new Set<string>();

		/**
		 * Tells whether a promise settles without rejecting, as far as one file can show.
		 */
		function isSettling(expression: ESTree.Node): boolean {
			if (expression.type === 'ImportExpression') {
				return true;
			}
			if (expression.type !== 'CallExpression') {
				return false;
			}

			const { callee } = expression;
			if (callee.type === 'Identifier') {
				return workspaceFunctions.has(callee.name);
			}

			const combinator = getPromiseCombinator(expression);
			const [promises] = expression.arguments;
			if (combinator === 'allSettled') {
				return true;
			}
			if (combinator === 'all' && promises?.type === 'ArrayExpression') {
				return promises.elements.every(
					(element) => element !== null && isSettling(element),
				);
			}

			const root = getChainRoot(callee);
			const isResultChain = root.type === 'Identifier' && root.name === 'Result';
			const isSettlingMethod =
				callee.type === 'MemberExpression' &&
				callee.property.type === 'Identifier' &&
				SETTLING_METHODS.has(callee.property.name);

			return isResultChain || isSettlingMethod;
		}

		return {
			AwaitExpression: (node): void => {
				awaits.push(node);
			},
			FunctionDeclaration: (node): void => {
				if (!node.id) {
					return;
				}

				workspaceFunctions.add(node.id.name);
			},
			ImportDeclaration: (node): void => {
				if (!WORKSPACE_SPECIFIER.test(node.source.value)) {
					return;
				}

				for (const specifier of node.specifiers) {
					workspaceFunctions.add(specifier.local.name);
				}
			},
			'Program:exit': (): void => {
				for (const node of awaits) {
					if (
						isSettling(node.argument) ||
						isInsideClass(node) ||
						isInsideResultCallback(node)
					) {
						continue;
					}

					context.report({ messageId: 'noUnwrappedAwait', node });
				}
			},
			VariableDeclarator: (node): void => {
				const isFunction = node.init && FUNCTION_TYPES.has(node.init.type);
				if (node.id.type !== 'Identifier' || !isFunction) {
					return;
				}

				workspaceFunctions.add(node.id.name);
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`await\` that can reject outside a \`Result.tryPromise\` callback, so a function that can fail returns a \`Result\`.`,
		},
		messages: {
			noUnwrappedAwait: `This promise can reject. Await it inside a \`Result.tryPromise\` callback, and return the \`Result\`, so the caller handles the failure.`,
		},
		type: 'problem',
	},
});
