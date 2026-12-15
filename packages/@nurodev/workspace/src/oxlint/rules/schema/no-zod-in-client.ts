import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { findManifest, readManifest } from '#/oxlint/utils/manifest.ts';
import { findImportPath, listRuntimeImports } from '#/oxlint/utils/module-graph.ts';

const CLIENT_SUBPATH = './client';

/**
 * Tells whether a file is the one that its package exports as `./client`.
 */
function isClientEntry(file: URL): boolean {
	const manifest = findManifest(new URL('.', file));
	if (manifest === undefined) {
		return false;
	}

	const target = readManifest(manifest).exports?.[CLIENT_SUBPATH];
	return typeof target === 'string' && new URL(target, manifest).href === file.href;
}

function isZod(specifier: string): boolean {
	return specifier === 'zod' || specifier.startsWith('zod/');
}

export const noZodInClient = defineRule({
	create: (context) => {
		const file = pathToFileURL(context.filename);
		if (!isClientEntry(file)) {
			return {};
		}

		return {
			Program: (node): void => {
				for (const { specifier, statement } of listRuntimeImports(node.body)) {
					const path = findImportPath(specifier, file, isZod);
					if (path === undefined) {
						continue;
					}

					context.report({
						data: { path: path.join(' -> ') },
						messageId: 'noZodInClient',
						node: statement,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Disallow the file that a package exports as \`${CLIENT_SUBPATH}\` from loading \`zod\`, directly or through the files it imports, so the bundle that a browser loads stays small.`,
		},
		messages: {
			noZodInClient: `This import loads \`zod\` into the \`${CLIENT_SUBPATH}\` entry, which a browser loads: {{path}}. Use \`import type\`, or move the code you need to a file that does not load it.`,
		},
		type: 'problem',
	},
});
