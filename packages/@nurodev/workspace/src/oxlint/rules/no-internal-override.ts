import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { parseStatements } from '#/oxlint/utils/module-graph.ts';
import { listInheritedMembers } from '#/oxlint/utils/superclass.ts';
import { getPropertyName } from '#/oxlint/utils/vite-config.ts';

const INTERNAL_MARK = '@deprecated Do not override';

/**
 * Reads the name after `extends`, and whether the class calls it.
 */
function getSuperclass(
	node: ESTree.Class,
): { isCall: boolean; name: string } | undefined {
	const { superClass } = node;
	const isCall = superClass?.type === 'CallExpression';
	const reference = isCall ? superClass.callee : superClass;

	return reference?.type === 'Identifier'
		? { isCall, name: reference.name }
		: undefined;
}

export const noInternalOverride = defineRule({
	create: (context) => {
		function checkClass(node: ESTree.Class): void {
			const superclass = getSuperclass(node);
			if (superclass === undefined) {
				return;
			}

			const file = pathToFileURL(context.filename);
			const { text } = context.sourceCode;
			const statements = parseStatements(file, text);
			const internal = listInheritedMembers(
				superclass,
				{ file, statements, text },
				INTERNAL_MARK,
			);

			for (const member of node.body.body) {
				if (!('key' in member) || member.static) {
					continue;
				}

				const name = getPropertyName(member);
				if (name === undefined || !internal.has(name)) {
					continue;
				}

				context.report({
					data: { name },
					messageId: 'noInternalOverride',
					node: member.key,
				});
			}
		}

		return {
			ClassDeclaration: checkClass,
			ClassExpression: checkClass,
		};
	},
	meta: {
		docs: {
			description: `Disallow a class from overriding a member that a parent class marks with \`${INTERNAL_MARK}\`, because TypeScript has no \`final\` modifier.`,
		},
		messages: {
			noInternalOverride: `Do not override \`{{name}}\`. A parent class marks it as internal, and stops working when it is replaced.`,
		},
		type: 'problem',
	},
});
