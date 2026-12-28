import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { findProperty } from '#/oxlint/utils/vite-config.ts';

type SharedDate = Record<'module' | 'name', string>;

function findSharedDateName(
	program: ESTree.Program,
	{ module, name }: SharedDate,
): string | null {
	for (const statement of program.body) {
		if (statement.type !== 'ImportDeclaration') continue;
		if (statement.source.value !== module) continue;

		const specifier = statement.specifiers.find(
			(candidate) =>
				candidate.type === 'ImportSpecifier' &&
				candidate.imported.type === 'Identifier' &&
				candidate.imported.name === name,
		);
		if (specifier) return specifier.local.name;
	}

	return null;
}

export const requireSharedCompatibilityDate = defineRule({
	create: (context) => {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Oxlint types options as JSON. The schema and the default options guarantee this shape.
		const [sharedDate] = context.options as [SharedDate];

		return {
			ObjectExpression: (node): void => {
				const date = findProperty(node, 'compatibilityDate')?.value;
				if (!date) return;

				const localName = findSharedDateName(context.sourceCode.ast, sharedDate);
				if (date.type === 'Identifier' && date.name === localName) return;

				context.report({
					data: sharedDate,
					messageId: 'requireSharedCompatibilityDate',
					node: date,
				});
			},
		};
	},
	meta: {
		defaultOptions: [
			{
				module: '@nurodev/workspace/cloudflare',
				name: 'compatibilityDate',
			},
		],
		docs: {
			description: `Require a \`compatibilityDate\` in a config file to be the one that a shared module exports, so every Worker and its tests run on the same date.`,
		},
		messages: {
			requireSharedCompatibilityDate: `Use the shared date, with \`import { {{name}} } from '{{module}}'\`.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					module: {
						description: 'Module that exports the shared date.',
						type: 'string',
					},
					name: {
						description: 'Name that the module exports the date under.',
						type: 'string',
					},
				},
				type: 'object',
			},
		],
		type: 'problem',
	},
});
