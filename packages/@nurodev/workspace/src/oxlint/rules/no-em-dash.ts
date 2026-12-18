import { defineRule } from 'vite-plus/lint/plugins';

const EM_DASH = /\u2014/gu;

export const noEmDash = defineRule({
	create: (context) => ({
		Program: (): void => {
			const { sourceCode } = context;
			for (const match of sourceCode.text.matchAll(EM_DASH)) {
				context.report({
					loc: {
						end: sourceCode.getLocFromIndex(match.index + 1),
						start: sourceCode.getLocFromIndex(match.index),
					},
					messageId: 'noEmDash',
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Disallow an em dash anywhere in a file, in code, strings and comments alike.`,
		},
		messages: {
			noEmDash: `Use a comma or a separate sentence, not an em dash.`,
		},
		type: 'suggestion',
	},
});
