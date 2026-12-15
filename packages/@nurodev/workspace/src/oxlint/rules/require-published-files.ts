import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import { isWorkspaceViteConfig } from '#/oxlint/utils/vite-config.ts';

const MANIFEST_PATH = './package.json';
const RELATIVE_PATH = /"(?<path>\.\.?\/[^"]+)"/gu;

/**
 * Lists the paths in a manifest field, through any conditions such as `types`.
 */
function listPaths(value: unknown): Array<string> {
	if (typeof value === 'string') {
		return [`./${value.replace(/^\.\//u, '')}`];
	}

	return typeof value === 'object' && value !== null
		? Object.values(value).flatMap((nested) => listPaths(nested))
		: [];
}

/**
 * Lists the files that an exported JSON file such as a tsconfig refers to.
 *
 * @param path Path of the JSON file, relative to the package
 * @param manifest File URL of the `package.json`
 * @returns The path of each file that exists, relative to the package
 */
function listReferences(path: string, manifest: URL): Array<string> {
	const file = new URL(path, manifest);
	if (!path.endsWith('.json') || !existsSync(file)) {
		return [];
	}

	const directory = new URL('.', manifest).href;
	return Array.from(
		readFileSync(file, 'utf8').matchAll(RELATIVE_PATH),
		(match) => new URL(match.groups?.['path'] ?? '', file),
	)
		.filter((reference) => existsSync(reference))
		.map((reference) => `./${reference.href.slice(directory.length)}`);
}

/**
 * Tells whether an entry of `files` publishes a path, as the file, a directory above it,
 * or a pattern such as `dist/**`.
 */
function isPublishedBy(path: string, entry: string): boolean {
	const prefix = `./${entry
		.replace(/^\.?\//u, '')
		.replace(/\*.*$/u, '')
		.replace(/\/$/u, '')}`;
	return prefix === './' || path === prefix || path.startsWith(`${prefix}/`);
}

export const requirePublishedFiles = defineRule({
	create: (context) => {
		if (!isWorkspaceViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const file = new URL('package.json', pathToFileURL(context.filename));
				if (!existsSync(file)) {
					return;
				}

				const manifest = readManifest(file);
				const { files = [], publishConfig } = manifest;
				if (manifest.private === true || publishConfig?.exports === undefined) {
					return;
				}

				// npm always publishes the manifest.
				const targets = listPaths([publishConfig.exports, manifest.bin]).filter(
					(path) => path !== MANIFEST_PATH,
				);
				const required = new Set(
					targets.concat(targets.flatMap((path) => listReferences(path, file))),
				);
				for (const path of required) {
					if (files.some((entry) => isPublishedBy(path, entry))) {
						continue;
					}

					context.report({ data: { path }, messageId: 'missingFile', node });
				}

				for (const entry of files) {
					const isExclusion = entry.startsWith('!');
					if (
						isExclusion ||
						Array.from(required).some((path) => isPublishedBy(path, entry))
					) {
						continue;
					}

					context.report({ data: { entry }, messageId: 'staleFile', node });
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require the \`files\` of a published \`package.json\` to hold every file that its exports and commands need, and nothing else.`,
		},
		messages: {
			missingFile: `Add '{{path}}', or the directory that holds it, to \`files\` in \`package.json\`. The published package needs the file, and npm leaves it out until it is listed.`,
			staleFile: `Remove '{{entry}}' from \`files\` in \`package.json\`. No export or command of the published package needs it.`,
		},
		type: 'problem',
	},
});
