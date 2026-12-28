import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

type Export = ESTree.ExportDefaultDeclaration | ESTree.ExportNamedDeclaration;

export const requireExportJsdoc = defineRule({
	create: (context) => {
		function check(node: Export): void {
			const { declaration } = node;
			if (
				declaration?.type !== 'ClassDeclaration' &&
				declaration?.type !== 'FunctionDeclaration'
			) {
				return;
			}

			const comment = context.sourceCode.getCommentsBefore(node).at(-1);
			if (comment?.type === 'Block' && comment.value.startsWith('*')) return;

			context.report({
				data: {
					kind: declaration.type === 'ClassDeclaration' ? 'class' : 'function',
				},
				messageId: 'requireExportJsdoc',
				node: declaration.id ?? node,
			});
		}

		return {
			ExportDefaultDeclaration: check,
			ExportNamedDeclaration: check,
		};
	},
	meta: {
		docs: {
			description: `Require a JSDoc comment on an exported function or class, so its callers can read what it does without opening it.`,
		},
		messages: {
			requireExportJsdoc: `Add a JSDoc comment above this exported {{kind}} that says what it does.`,
		},
		type: 'suggestion',
	},
});
