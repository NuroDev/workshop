import { defineRule } from 'vite-plus/lint/plugins';

const LANGUAGE = /^ [a-z][a-z\d+#-]* $/u;

export const requireDedentLanguage = defineRule({
	create: (context) => ({
		TaggedTemplateExpression: ({ quasi, tag }): void => {
			if (tag.type !== 'Identifier' || tag.name !== 'dedent') return;

			const comment = context.sourceCode.getCommentsBefore(quasi).at(-1);
			if (comment?.type === 'Block' && LANGUAGE.test(comment.value)) return;

			context.report({
				messageId: 'requireDedentLanguage',
				node: tag,
			});
		},
	}),
	meta: {
		docs: {
			description: `Require a \`dedent\` template to name its language in a comment, as \`dedent /* typescript */\`.`,
		},
		messages: {
			requireDedentLanguage: `Name the language in a block comment before the backtick, as in \`dedent /* typescript */\`.`,
		},
		type: 'suggestion',
	},
});
