import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { listMarkedMembers, listSuperclasses } from '#/oxlint/utils/superclass.ts';
import { getPropertyName } from '#/oxlint/utils/vite-config.ts';

const INTERNAL_MARK = '@deprecated Do not override';

export const noInternalOverride = defineRule({
	create: (context) => {
		function checkClass(node: ESTree.Class): void {
			const { text } = context.sourceCode;
			const internal = new Set(
				listSuperclasses(node, context.filename, text).flatMap((source) =>
					listMarkedMembers(source, INTERNAL_MARK),
				),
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
