import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

function isOffSeverity(value: ESTree.Node | null | undefined): boolean {
	return value?.type === 'Literal' && value.value === 'off';
}

/**
 * Tells whether a property is an entry of an object literal assigned to a `rules` key.
 */
function isRuleEntry(property: ESTree.Node): boolean {
	const owner = property.parent?.parent;
	if (owner?.type !== 'Property' || owner.value !== property.parent || owner.computed) {
		return false;
	}

	const { key } = owner;
	return (
		(key.type === 'Identifier' && key.name === 'rules') ||
		(key.type === 'Literal' && key.value === 'rules')
	);
}

export const requireRuleOffReason = defineRule({
	create: (context) => ({
		Property: (node): void => {
			const { value } = node;
			const isOff =
				isOffSeverity(value) ||
				(value.type === 'ArrayExpression' && isOffSeverity(value.elements[0]));
			if (!isOff || !isRuleEntry(node)) {
				return;
			}
			if (context.sourceCode.getCommentsBefore(node).length > 0) {
				return;
			}

			context.report({ messageId: 'requireRuleOffReason', node: node.key });
		},
	}),
	meta: {
		docs: {
			description: `Require a comment above each lint rule that a config turns off, saying why.`,
		},
		messages: {
			requireRuleOffReason: `Add a comment above this rule that says why it is off.`,
		},
		type: 'suggestion',
	},
});
