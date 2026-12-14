import { defineRule } from 'vite-plus/lint/plugins';

const DISABLE_DIRECTIVE = /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?(?:\s|$)/u;
const REASON = /\s--\s+\S/u;

export const requireDisableReason = defineRule({
	create: (context) => ({
		Program: (): void => {
			for (const comment of context.sourceCode.getAllComments()) {
				if (
					!DISABLE_DIRECTIVE.test(comment.value) ||
					REASON.test(comment.value)
				) {
					continue;
				}

				context.report({ messageId: 'requireDisableReason', node: comment });
			}
		},
	}),
	meta: {
		docs: {
			description: `Require a disable comment to say why, after \`--\`.`,
		},
		messages: {
			requireDisableReason: `Say why the rule is disabled, as in \`// oxlint-disable-next-line rule-name -- The reason.\``,
		},
		type: 'suggestion',
	},
});
