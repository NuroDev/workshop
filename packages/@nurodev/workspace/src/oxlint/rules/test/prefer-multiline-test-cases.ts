import { defineRule } from 'vite-plus/lint/plugins';

import { isTableCall } from '#/oxlint/utils/test-table.ts';

const MAX_MULTILINE_CASES = 8;

export const preferMultilineTestCases = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isTableCall(node)) return;

			const [cases] = node.arguments;
			if (
				cases?.type !== 'ArrayExpression' ||
				cases.elements.length > MAX_MULTILINE_CASES
			) {
				return;
			}

			for (const element of cases.elements) {
				if (element?.type !== 'ObjectExpression') continue;

				const [first, second] = element.properties;
				if (!first || !second) continue;
				if (first.loc.start.line !== element.loc.start.line) continue;

				const [start] = element.range;
				context.report({
					// The formatter expands an object that has a newline after its `{`.
					fix: (fixer) => fixer.insertTextAfterRange([start, start + 1], '\n'),
					messageId: 'preferMultilineTestCases',
					node: element,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Prefer one property per line in each case of a test table, unless the table has more than ${MAX_MULTILINE_CASES} cases.`,
		},
		fixable: 'code',
		messages: {
			preferMultilineTestCases: `Put each property of the case on its own line. Run the formatter after the fix, which only adds the first line break.`,
		},
		type: 'layout',
	},
});
