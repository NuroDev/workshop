import { defineRule } from 'vite-plus/lint/plugins';

const DISABLE_DIRECTIVE = /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?(?:\s|$)/u;
const NO_RULE_NAME = /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?\s*(?:--|$)/u;
const REASON = /\s--\s+\S/u;

export const requireDisableReason = defineRule({
	create: (context) => ({
		Program: (): void => {
			for (const comment of context.sourceCode.getAllComments()) {
				if (!DISABLE_DIRECTIVE.test(comment.value)) {
					continue;
				}

				// A file-wide disable hides a report that reaches the end of its comment, so
				// report only the text between the comment markers.
				const [commentStart] = comment.range;
				const start = commentStart + 2;
				const loc = {
					end: context.sourceCode.getLocFromIndex(start + comment.value.length),
					start: context.sourceCode.getLocFromIndex(start),
				};
				if (NO_RULE_NAME.test(comment.value)) {
					context.report({ loc, messageId: 'requireRuleName' });
					continue;
				}
				if (REASON.test(comment.value)) {
					continue;
				}

				context.report({ loc, messageId: 'requireDisableReason' });
			}
		},
	}),
	meta: {
		docs: {
			description: `Require a disable comment to name the rule that it disables, and to say why after \`--\`.`,
		},
		messages: {
			requireDisableReason: `Say why the rule is disabled, as in \`// oxlint-disable-next-line rule-name -- The reason.\``,
			requireRuleName: `Name the rule to disable, as in \`// oxlint-disable-next-line rule-name -- The reason.\` Without a name, the comment disables every rule.`,
		},
		type: 'suggestion',
	},
});
