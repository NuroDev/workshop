import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import { isRootViteConfig } from '#/oxlint/utils/vite-config.ts';
import { listWorkspaces } from '#/oxlint/utils/workspace.ts';

const CATALOG_VERSION = /^(?:catalog|workspace):/u;

/**
 * Lists the dependencies of a manifest that name a version of their own.
 *
 * @param file File URL of the `package.json`
 * @returns Each dependency, with the version it names
 */
function listPinnedDependencies(file: URL): Array<{ name: string; version: string }> {
	const manifest = readManifest(file);

	return [
		manifest.dependencies,
		manifest.devDependencies,
		manifest.optionalDependencies,
		manifest.peerDependencies,
	]
		.flatMap((dependencies) => Object.entries(dependencies ?? {}))
		.flatMap(([name, version]) =>
			CATALOG_VERSION.test(version) ? [] : [{ name, version }],
		);
}

export const requireCatalogVersion = defineRule({
	create: (context) => {
		if (!isRootViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const root = new URL('.', pathToFileURL(context.filename));
				const manifests = listWorkspaces(root)
					.map((workspace) => `${workspace}/package.json`)
					.concat('package.json');

				for (const path of manifests) {
					for (const { name, version } of listPinnedDependencies(
						new URL(path, root),
					)) {
						context.report({
							data: { name, path, version },
							messageId: 'requireCatalogVersion',
							node,
						});
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require every \`package.json\` to take its versions from a catalog or from the workspace, so the repository uses one version of each dependency. The root \`vite.config.ts\` reports them, because Oxlint does not lint JSON.`,
		},
		messages: {
			requireCatalogVersion: `\`{{path}}\` pins \`{{name}}\` to '{{version}}'. Move the version into a catalog in \`pnpm-workspace.yaml\`, and reference it as \`catalog:<name>\`.`,
		},
		type: 'problem',
	},
});
