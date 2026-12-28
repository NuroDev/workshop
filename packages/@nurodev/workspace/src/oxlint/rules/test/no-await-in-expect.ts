import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

function isExpect(callee: ESTree.Node): boolean {
	const root = callee.type === 'MemberExpression' ? callee.object : callee;

	return root.type === 'Identifier' && root.name === 'expect';
}

function isFunction(node: ESTree.Node): boolean {
	return (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression'
	);
}

function isInExpectArgument(node: ESTree.Node): boolean {
	let child = node;
	let current = node.parent;
	while (current && !isFunction(current)) {
		if (
			current.type === 'CallExpression' &&
			current.callee !== child &&
			isExpect(current.callee)
		) {
			return true;
		}

		child = current;
		current = current.parent;
	}

	return false;
}

export const noAwaitInExpect = defineRule({
	create: (context) => ({
		AwaitExpression: (node): void => {
			if (!isInExpectArgument(node)) return;

			context.report({
				messageId: 'noAwaitInExpect',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`await\` inside the argument of \`expect()\`, so each awaited result gets a name before a test asserts on it.`,
		},
		messages: {
			noAwaitInExpect: `Await the value into a variable that names the result, then pass that variable to \`expect()\`.`,
		},
		type: 'suggestion',
	},
});
