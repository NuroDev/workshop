import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { findImportPath, listRuntimeImports } from '#/oxlint/utils/module-graph.ts';

interface Options {
	packages: Array<string>;
}

function isOptions(value: unknown): value is Options {
	return (
		typeof value === 'object' &&
		value !== null &&
		'packages' in value &&
		Array.isArray(value.packages)
	);
}

export const noReachableImport = defineRule({
	create: (context) => {
		const [options] = context.options;
		if (!isOptions(options)) {
			return {};
		}

		const { packages } = options;

		function isForbidden(specifier: string): boolean {
			return packages.some(
				(name) => specifier === name || specifier.startsWith(`${name}/`),
			);
		}

		return {
			Program: (node): void => {
				const importer = pathToFileURL(context.filename);
				for (const { specifier, statement } of listRuntimeImports(node.body)) {
					const path = findImportPath(specifier, importer, isForbidden);
					if (path === undefined) {
						continue;
					}

					context.report({
						data: { name: path.at(-1) ?? specifier, path: path.join(' -> ') },
						messageId: 'noReachableImport',
						node: statement,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow a file from loading one of \`packages\`, directly or through the files it imports, so an entry point stays small.`,
		},
		messages: {
			noReachableImport: `This import loads '{{name}}', which the lint config keeps out of this file: {{path}}. Use \`import type\`, or move the code you need to a file that does not load it.`,
		},
		schema: [
			{
				additionalProperties: false,
				properties: {
					packages: { items: { type: 'string' }, type: 'array' },
				},
				required: ['packages'],
				type: 'object',
			},
		],
		type: 'problem',
	},
});
