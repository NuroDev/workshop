import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

function isSetInterval({ callee }: ESTree.CallExpression): boolean {
	if (callee.type === 'Identifier') {
		return callee.name === 'setInterval';
	}

	return (
		callee.type === 'MemberExpression' &&
		callee.object.type === 'Identifier' &&
		callee.object.name === 'globalThis' &&
		callee.property.type === 'Identifier' &&
		callee.property.name === 'setInterval'
	);
}

/**
 * Tells whether a node sits in a class that extends `DurableObject`.
 */
function isInsideDurableObject(node: ESTree.Node): boolean {
	let current: ESTree.Node | null = node;
	while (current) {
		if (
			(current.type === 'ClassDeclaration' || current.type === 'ClassExpression') &&
			current.superClass?.type === 'Identifier' &&
			current.superClass.name === 'DurableObject'
		) {
			return true;
		}

		current = current.parent;
	}

	return false;
}

export const noInterval = defineRule({
	create: (context) => ({
		CallExpression: (node): void => {
			if (!isSetInterval(node) || !isInsideDurableObject(node)) return;

			context.report({
				messageId: 'noInterval',
				node,
			});
		},
	}),
	meta: {
		docs: {
			description: `Disallow \`setInterval()\` in a Durable Object, because the timer prevents hibernation and does not survive a restart.`,
		},
		messages: {
			noInterval: `This timer keeps the Durable Object from hibernating, and a restart loses it. Use \`setAlarm()\`, and set the next alarm in \`alarm()\`.`,
		},
		type: 'problem',
	},
});
