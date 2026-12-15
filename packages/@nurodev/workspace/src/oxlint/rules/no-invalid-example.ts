import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { listExampleProblems } from '#/oxlint/utils/example.ts';

const LEADING_ASTERISK = /^[\t ]*\* ?/gmu;

export const noInvalidExample = defineRule({
	create: (context) => ({
		Program: (): void => {
			const file = pathToFileURL(context.filename);
			for (const comment of context.sourceCode.getAllComments()) {
				if (comment.type !== 'Block' || !comment.value.startsWith('*')) {
					continue;
				}

				const text = comment.value.replaceAll(LEADING_ASTERISK, '');
				for (const problem of listExampleProblems(text, file)) {
					context.report({
						data: { problem },
						messageId: 'noInvalidExample',
						node: comment,
					});
				}
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow a code example in a JSDoc comment that does not parse, or that imports something a workspace does not export.`,
		},
		messages: {
			noInvalidExample: `Fix the code example in this comment: {{problem}}.`,
		},
		type: 'problem',
	},
});
