import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import { findConfigObject, findProperty } from '#/oxlint/utils/vite-config.ts';
import { listWorkspaces } from '#/oxlint/utils/workspace.ts';

const BUMP_CONFIG = /(?:^|[\\/])bump\.config\.ts$/u;

/**
 * Lists the manifests that `pnpm publish` publishes, which are the ones that are not
 * private.
 *
 * @param root File URL of the repository root, with a trailing slash
 * @returns The path of each manifest, relative to the root
 */
function listPublishedManifests(root: URL): Array<string> {
	return listWorkspaces(root)
		.map((workspace) => `${workspace}/package.json`)
		.filter((path) => readManifest(new URL(path, root)).private !== true);
}

export const requireReleaseFiles = defineRule({
	create: (context) => {
		if (!BUMP_CONFIG.test(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const config = findConfigObject(node);
				const files = config && findProperty(config, 'files')?.value;
				const elements = files?.type === 'ArrayExpression' ? files.elements : [];
				const listed = elements.flatMap((element) =>
					element?.type === 'Literal' && typeof element.value === 'string'
						? [{ element, path: element.value }]
						: [],
				);

				const root = new URL('.', pathToFileURL(context.filename));
				const published = new Set(listPublishedManifests(root));
				const missing = published.difference(
					new Set(listed.map(({ path }) => path)),
				);
				for (const path of missing) {
					context.report({
						data: { path },
						messageId: 'missingFile',
						node: files ?? config ?? node,
					});
				}

				for (const { element, path } of listed) {
					if (published.has(path)) {
						continue;
					}

					context.report({
						data: { path },
						messageId: 'staleFile',
						node: element,
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require \`bump.config.ts\` to list the \`package.json\` of each package that is not private, and no other, so a release bumps every package that it publishes.`,
		},
		messages: {
			missingFile: `Add '{{path}}' to \`files\`. The package is not private, so a release publishes it without a new version until it is listed.`,
			staleFile: `Remove '{{path}}' from \`files\`. It is not the manifest of a package that a release publishes.`,
		},
		type: 'problem',
	},
});
