import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { getPropertyName } from '#/oxlint/utils/vite-config.ts';
import { findRepositoryRoot, listWorkspaces } from '#/oxlint/utils/workspace.ts';

const CONFIG_FILES = ['cloudflare.config.ts', 'vite.config.ts'];
const CONFIG_FILE = /(?:^|[\\/])(?:cloudflare|vite)\.config\.ts$/u;
const COMPATIBILITY_DATE =
	/\bcompatibilityDate['"]?:\s*['"](?<date>\d{4}-\d{2}-\d{2})['"]/gu;

/**
 * Finds the newest `compatibilityDate` that a config file of any workspace sets.
 *
 * @param root File URL of the repository root, with a trailing slash
 * @returns The date, or `undefined` when no config sets one
 */
function findNewestDate(root: URL): string | undefined {
	return listWorkspaces(root)
		.flatMap((workspace) =>
			CONFIG_FILES.map((name) => new URL(`${workspace}/${name}`, root)),
		)
		.filter((file) => existsSync(file))
		.flatMap((file) =>
			Array.from(
				readFileSync(file, 'utf8').matchAll(COMPATIBILITY_DATE),
				(match) => match.groups?.['date'] ?? '',
			),
		)
		.toSorted()
		.at(-1);
}

export const requireCompatibilityDate = defineRule({
	create: (context) => {
		if (!CONFIG_FILE.test(context.filename)) {
			return {};
		}

		const root = findRepositoryRoot(new URL('.', pathToFileURL(context.filename)));
		const date = root && findNewestDate(root);
		if (date === undefined) {
			return {};
		}

		return {
			Property: (node): void => {
				if (getPropertyName(node) !== 'compatibilityDate') {
					return;
				}

				const { value } = node;
				if (
					value.type === 'Literal' &&
					typeof value.value === 'string' &&
					value.value >= date
				) {
					return;
				}

				context.report({
					data: { date },
					messageId: 'requireCompatibilityDate',
					node: value,
				});
			},
		};
	},
	meta: {
		docs: {
			description: `Require each \`compatibilityDate\` to be the newest one that a config file in the repository sets, so tests run on the same version of the Workers runtime as production.`,
		},
		messages: {
			requireCompatibilityDate: `Set \`compatibilityDate\` to '{{date}}', the newest date that a config file in this repository sets. Tests and production must run on the same version of the Workers runtime.`,
		},
		type: 'problem',
	},
});
