import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Checks whether an asserted type is one `satisfies` cannot stand in for.
 *
 * `as const` narrows instead of checking, and `as unknown` or `as any` erase the type.
 */
function isUnreplaceableBySatisfies(type: ESTree.TSType): boolean {
	if (type.type === 'TSUnknownKeyword' || type.type === 'TSAnyKeyword') {
		return true;
	}

	return (
		type.type === 'TSTypeReference' &&
		type.typeName.type === 'Identifier' &&
		type.typeName.name === 'const'
	);
}

export const preferSatisfies = defineRule({
	create: (context) => {
		function check(node: ESTree.TSAsExpression | ESTree.TSTypeAssertion): void {
			if (isUnreplaceableBySatisfies(node.typeAnnotation)) {
				return;
			}

			const { sourceCode } = context;
			const checked = `${sourceCode.getText(node.expression)} satisfies ${sourceCode.getText(node.typeAnnotation)}`;

			context.report({
				messageId: 'preferSatisfies',
				node,
				suggest: [
					{
						// `satisfies` binds more loosely than the `<Type>value` form it replaces.
						fix: (fixer) =>
							fixer.replaceText(
								node,
								node.type === 'TSAsExpression' ? checked : `(${checked})`,
							),
						messageId: 'useSatisfies',
					},
				],
			});
		}

		return {
			TSAsExpression: check,
			TSTypeAssertion: check,
		};
	},
	meta: {
		docs: {
			description: `Prefer \`satisfies\` over a type assertion.`,
		},
		hasSuggestions: true,
		messages: {
			preferSatisfies: `Use \`satisfies\` or a type annotation instead of a type assertion.`,
			useSatisfies: `Check the value with \`satisfies\`, which keeps its own type.`,
		},
		type: 'suggestion',
	},
});
