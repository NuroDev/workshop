import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Matches an `I` before a capitalized word, as in `IUser`. An initialism such as
 * `IPAddress` or `IOError` has a second capital letter after the `I`, and does not
 * match.
 */
const INTERFACE_PREFIX = /^I(?<name>[A-Z][a-z].*)$/u;

export const noInterfacePrefix = defineRule({
	create: (context) => {
		function check(id: ESTree.BindingIdentifier): void {
			const name = INTERFACE_PREFIX.exec(id.name)?.groups?.['name'];
			if (name === undefined) {
				return;
			}

			context.report({
				data: { name, prefixed: id.name },
				messageId: 'noInterfacePrefix',
				node: id,
			});
		}

		return {
			TSInterfaceDeclaration: (node): void => check(node.id),
			TSTypeAliasDeclaration: (node): void => check(node.id),
		};
	},
	meta: {
		docs: {
			description: `Disallow an \`I\` prefix on the name of an interface or a type.`,
		},
		messages: {
			noInterfacePrefix: `Name the type \`{{name}}\`, not \`{{prefixed}}\`. A type needs no \`I\` prefix.`,
		},
		type: 'suggestion',
	},
});
