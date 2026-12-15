import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

interface Options {
	from: string;
}

function isOptions(value: unknown): value is Options {
	return (
		typeof value === 'object' &&
		value !== null &&
		'from' in value &&
		typeof value.from === 'string'
	);
}

function isReExportFrom(statement: ESTree.Node, from: string): boolean {
	const isReExport =
		statement.type === 'ExportAllDeclaration' ||
		statement.type === 'ExportNamedDeclaration';

	return isReExport && statement.source?.value === from;
}

export const requireReexportOnly = defineRule({
	create: (context) => {
		const [options] = context.options;
		if (!isOptions(options)) {
			return {};
		}

		const { from } = options;

		return {
			Program: (node): void => {
				if (node.body.length === 0) {
					context.report({
						data: { from },
						messageId: 'missingReexport',
						node,
					});
				}

				for (const statement of node.body) {
					if (isReExportFrom(statement, from)) {
						continue;
					}

					context.report({
						data: { from },
						messageId: 'requireReexportOnly',
						node: statement,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require a file to hold nothing but re-exports of the package it names in \`from\`, so the package keeps owning the behaviour.`,
		},
		messages: {
			missingReexport: `Re-export from '{{from}}'. The lint config makes this file only a re-export of that package.`,
			requireReexportOnly: `Keep this file only a re-export of '{{from}}', which owns the behaviour. Change the package or its configuration instead.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					from: { type: 'string' },
				},
				required: ['from'],
				type: 'object',
			},
		],
		type: 'problem',
	},
});
