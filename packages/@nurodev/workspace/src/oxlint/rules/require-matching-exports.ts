import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';
import type { ESTree } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import {
	findConfigObject,
	findObject,
	isWorkspaceViteConfig,
} from '#/oxlint/utils/vite-config.ts';

interface Entry {
	node: ESTree.Node;
	source: string;
	subpath: string;
	target: string;
}

/**
 * Lists the entry points that `pack.entry` builds.
 *
 * @param entry The `pack.entry` object
 * @returns Each entry, with the subpath that exports it and the file that the build
 *   writes
 */
function listEntries(entry: ESTree.ObjectExpression): Array<Entry> {
	return entry.properties.flatMap((node) => {
		if (node.type !== 'Property' || node.value.type !== 'Literal') {
			return [];
		}

		const { key, value } = node;
		const keyValue = key.type === 'Literal' ? key.value : undefined;
		const name = key.type === 'Identifier' && !node.computed ? key.name : keyValue;

		return typeof name === 'string' && typeof value.value === 'string'
			? [
					{
						node,
						source: `./${value.value}`,
						subpath: name === 'index' ? '.' : `./${name}`,
						target: `./dist/${name}.mjs`,
					},
				]
			: [];
	});
}

export const requireMatchingExports = defineRule({
	create: (context) => {
		if (!isWorkspaceViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (program): void => {
				const config = findConfigObject(program);
				const entry = config && findObject(config, ['pack', 'entry']);
				const file = new URL('package.json', pathToFileURL(context.filename));
				if (entry === undefined || !existsSync(file)) {
					return;
				}

				const manifest = readManifest(file);
				const { exports: workspace = {} } = manifest;
				const published =
					manifest.private === true
						? undefined
						: (manifest.publishConfig?.exports ?? {});

				const entries = listEntries(entry);
				for (const { node, source, subpath, target } of entries) {
					if (workspace[subpath] !== source) {
						context.report({
							data: { field: 'exports', subpath, target: source },
							messageId: 'wrongTarget',
							node,
						});
					}
					if (!(published && published[subpath] !== target)) {
						continue;
					}

					context.report({
						data: { field: 'publishConfig.exports', subpath, target },
						messageId: 'wrongTarget',
						node,
					});
				}

				const built = new Set(entries.map(({ subpath }) => subpath));
				const maps = { exports: workspace, 'publishConfig.exports': published };
				for (const [field, map] of Object.entries(maps)) {
					for (const [subpath, target] of Object.entries(map ?? {})) {
						const isFile =
							typeof target === 'string' &&
							existsSync(new URL(target, file));
						const isShared =
							published === undefined ||
							workspace[subpath] === published[subpath];
						if (built.has(subpath) || (isFile && isShared)) {
							continue;
						}

						context.report({
							data: { field, subpath },
							messageId: 'staleExport',
							node: entry,
						});
					}
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require the \`exports\` and \`publishConfig.exports\` of a \`package.json\` to match \`pack.entry\`, so the published package has the same entry points as the workspace.`,
		},
		messages: {
			staleExport: `\`{{field}}\` in \`package.json\` has '{{subpath}}', which is not in \`pack.entry\`, and is not the same existing file in both maps. Run \`pnpm build\`, which writes both maps.`,
			wrongTarget: `\`{{field}}\` in \`package.json\` must map '{{subpath}}' to '{{target}}'. Run \`pnpm build\`, which writes both maps.`,
		},
		type: 'problem',
	},
});
