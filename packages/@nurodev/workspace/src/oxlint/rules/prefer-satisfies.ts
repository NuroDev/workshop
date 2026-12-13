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

			context.report({
				messageId: 'preferSatisfies',
				node,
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
		messages: {
			preferSatisfies: `Use \`satisfies\` or a type annotation instead of a type assertion.`,
		},
		type: 'suggestion',
	},
});
