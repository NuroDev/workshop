import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

const MAX_MULTILINE_ELEMENTS = 8;

function isInCompactElement(object: ESTree.ObjectExpression): boolean {
	const { line } = object.loc.start;

	let element: ESTree.Node = object;
	let ancestor: ESTree.Node | null = object.parent;
	while (ancestor && element.loc.start.line === line) {
		if (
			ancestor.type === 'ArrayExpression' &&
			ancestor.elements.length > MAX_MULTILINE_ELEMENTS
		) {
			return true;
		}

		element = ancestor;
		ancestor = ancestor.parent;
	}

	return false;
}

export const preferMultilineObjects = defineRule({
	create: (context) => ({
		ObjectExpression: (node): void => {
			const [first] = node.properties;
			if (first?.loc.start.line !== node.loc.start.line) return;
			if (isInCompactElement(node)) return;

			const [start] = node.range;
			context.report({
				// The formatter expands an object that has a newline after its `{`.
				fix: (fixer) => fixer.insertTextAfterRange([start, start + 1], '\n'),
				messageId: 'preferMultilineObjects',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Prefer one property per line in each object literal, except in the one-line elements of an array with more than ${MAX_MULTILINE_ELEMENTS} elements.`,
		},
		fixable: 'code',
		messages: {
			preferMultilineObjects: `Put each property of the object on its own line. Run the formatter after the fix, which only adds the first line break.`,
		},
		type: 'layout',
	},
});
