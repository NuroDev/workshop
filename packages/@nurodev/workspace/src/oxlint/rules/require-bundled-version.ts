import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import { isRootViteConfig } from '#/oxlint/utils/vite-config.ts';

const VITE_PLUS_MANIFEST = 'node_modules/vite-plus/package.json';
const WORKSPACE_FILE = 'pnpm-workspace.yaml';

/**
 * Each package that must match Vite+, with the dependency of Vite+ that sets its version.
 */
const BUNDLED_PACKAGES = {
	'@vitest/coverage-v8': 'vitest',
	tsrs: 'tsrs',
	vite: 'vite',
	vitest: 'vitest',
};

const CATALOGS = /^catalogs:\n(?<entries>(?:(?:[ \t#].*)?\n)*)/mu;

/**
 * Lists the versions that the catalogs give a package.
 *
 * @param settings The text of `pnpm-workspace.yaml`
 * @param name The name of the package
 * @returns Each version, empty when no catalog lists the package
 */
function listCatalogVersions(settings: string, name: string): Array<string> {
	const entries = CATALOGS.exec(`${settings}\n`)?.groups?.['entries'] ?? '';

	return entries.split('\n').flatMap((line) => {
		const [key = '', ...value] = line.trim().split(': ');
		const version = value.join(': ').replace(/ #.*$/u, '');

		return key.replaceAll(/["']/gu, '') === name
			? [version.replaceAll(/["']/gu, '').trim()]
			: [];
	});
}

export const requireBundledVersion = defineRule({
	create: (context) => {
		if (!isRootViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const root = new URL('.', pathToFileURL(context.filename));
				const manifest = new URL(VITE_PLUS_MANIFEST, root);
				if (!existsSync(manifest)) {
					return;
				}

				const { dependencies, peerDependencies } = readManifest(manifest);
				const bundled = new Map(
					Object.entries(peerDependencies ?? {}).concat(
						Object.entries(dependencies ?? {}),
					),
				);
				const settings = readFileSync(new URL(WORKSPACE_FILE, root), 'utf8');

				for (const [name, source] of Object.entries(BUNDLED_PACKAGES)) {
					const expected = bundled.get(source)?.replace(/^=/u, '');
					if (expected === undefined) {
						continue;
					}

					for (const version of listCatalogVersions(settings, name)) {
						if (version === expected) {
							continue;
						}

						context.report({
							data: { expected, name, version },
							messageId: 'requireBundledVersion',
							node,
						});
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require the catalogs to give each tool that Vite+ bundles the version that the installed Vite+ uses. The root \`vite.config.ts\` reports them, because Oxlint does not lint YAML.`,
		},
		messages: {
			requireBundledVersion: `\`${WORKSPACE_FILE}\` sets \`{{name}}\` to '{{version}}', but the installed Vite+ uses '{{expected}}'. Set it to '{{expected}}', so every command runs the same version.`,
		},
		type: 'problem',
	},
});
