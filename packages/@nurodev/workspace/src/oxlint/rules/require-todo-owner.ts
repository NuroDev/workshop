import { defineRule } from 'vite-plus/lint/plugins';

const TODO = /^\s*\*?\s*TODO\b/u;
const OWNED_TODO = /TODO\(@[\w-]+\):? /u;

export const requireTodoOwner = defineRule({
	create: (context) => ({
		Program: (): void => {
			for (const comment of context.sourceCode.getAllComments()) {
				const isUnowned = comment.value
					.split('\n')
					.some((line) => TODO.test(line) && !OWNED_TODO.test(line));
				if (!isUnowned) continue;

				context.report({
					messageId: 'requireTodoOwner',
					node: comment,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require a \`TODO\` comment to name its owner, as \`TODO(@github-username)\`.`,
		},
		messages: {
			requireTodoOwner: `Name who owns this, as in \`// TODO(@github-username): What is left to do.\``,
		},
		type: 'suggestion',
	},
});
