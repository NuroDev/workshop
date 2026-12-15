import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isInsideResultCallback } from '#/oxlint/utils/result.ts';
import { createSettlingCheck } from '#/oxlint/utils/settling.ts';

function isInsideClass(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node.parent;
	while (current) {
		if (current.type === 'ClassBody') {
			return true;
		}

		current = current.parent;
	}

	return false;
}

export const noUnwrappedAwait = defineRule({
	create: (context) => {
		const awaits: Array<ESTree.AwaitExpression> = [];
		const settling = createSettlingCheck(context.filename);

		return {
			AwaitExpression: (node): void => {
				awaits.push(node);
			},
			FunctionDeclaration: settling.addFunction,
			ImportDeclaration: settling.addImport,
			'Program:exit': (): void => {
				for (const node of awaits) {
					if (
						settling.isSettling(node.argument) ||
						isInsideClass(node) ||
						isInsideResultCallback(node)
					) {
						continue;
					}

					context.report({ messageId: 'noUnwrappedAwait', node });
				}
			},
			VariableDeclarator: settling.addVariable,
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`await\` that can reject outside a \`Result.tryPromise\` callback, so a function that can fail returns a \`Result\`.`,
		},
		messages: {
			noUnwrappedAwait: `This promise can reject. Await it inside a \`Result.tryPromise\` callback, and return the \`Result\`, so the caller handles the failure.`,
		},
		type: 'problem',
	},
});
