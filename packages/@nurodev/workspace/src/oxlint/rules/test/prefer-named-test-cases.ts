import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isTableCall } from '#/oxlint/utils/test-table.ts';

const PLACEHOLDER = /%[#Odfijos]/u;

function findTuple(
	cases: ESTree.Node | undefined,
	callback: ESTree.Node | undefined,
): ESTree.Node | null {
	if (cases?.type === 'ArrayExpression') {
		const tuple = cases.elements.find(
			(element) => element?.type === 'ArrayExpression',
		);
		if (tuple) return tuple;
	}

	if (
		callback?.type !== 'ArrowFunctionExpression' &&
		callback?.type !== 'FunctionExpression'
	) {
		return null;
	}

	return callback.params.find((parameter) => parameter.type === 'ArrayPattern') ?? null;
}

export const preferNamedTestCases = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isTableCall(node.callee)) return;

			const [title, callback] = node.arguments;
			const tuple = findTuple(node.callee.arguments[0], callback);
			if (tuple) {
				context.report({
					messageId: 'preferNamedTestCases',
					node: tuple,
				});
			}

			if (
				title?.type === 'Literal' &&
				typeof title.value === 'string' &&
				PLACEHOLDER.test(title.value)
			) {
				context.report({
					messageId: 'preferNamedPlaceholder',
					node: title,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Prefer an object with named properties over a positional tuple for each case of a test table, and a named placeholder over \`%s\` in its title.`,
		},
		messages: {
			preferNamedPlaceholder: `Name the value in the title, as in \`$name\`, instead of a positional placeholder such as \`%s\`.`,
			preferNamedTestCases: `Give each case named properties, as in \`it.for([{ input, expected }])\`, instead of a positional tuple.`,
		},
		type: 'suggestion',
	},
});
