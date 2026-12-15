import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { readManifest } from '#/oxlint/utils/manifest.ts';
import { findRepositoryRoot } from '#/oxlint/utils/workspace.ts';

const CLOUDFLARE_CONFIG = /(?:^|[\\/])cloudflare\.config\.ts$/u;
const CI_WORKFLOW = '.github/workflows/ci.yml';
const WORKER_MATRIX = /^\s+worker: \[(?<workers>.*)\]$/mu;
const SCRIPTS = ['build', 'deploy', 'preview'];

/**
 * Reads the Workers that CI dry-runs a deploy of.
 *
 * @param root File URL of the repository root, with a trailing slash
 * @returns The names in the `worker` matrix, empty when the workflow has none
 */
function readWorkerMatrix(root: URL): Array<string> {
	const workflow = new URL(CI_WORKFLOW, root);
	if (!existsSync(workflow)) {
		return [];
	}

	const matrix = WORKER_MATRIX.exec(readFileSync(workflow, 'utf8'));
	return (matrix?.groups?.['workers'] ?? '').split(',').map((name) => name.trim());
}

export const requireWorkerWiring = defineRule({
	create: (context) => {
		if (!CLOUDFLARE_CONFIG.test(context.filename)) {
			return {};
		}

		const directory = new URL('.', pathToFileURL(context.filename));
		const root = findRepositoryRoot(directory);
		if (root === undefined) {
			return {};
		}

		return {
			Program: (node): void => {
				const worker = directory.pathname.split('/').at(-2) ?? '';
				const { scripts = {} } = readManifest(new URL('package.json', root));
				for (const prefix of SCRIPTS) {
					const script = `${prefix}:${worker}`;
					if (script in scripts) {
						continue;
					}

					context.report({
						data: { script },
						messageId: 'missingScript',
						node,
					});
				}

				if (readWorkerMatrix(root).includes(worker)) {
					return;
				}

				context.report({ data: { worker }, messageId: 'missingDryRun', node });
			},
		};
	},
	meta: {
		docs: {
			description: `Require each Worker to have build, deploy and preview scripts in the root \`package.json\`, and a deploy dry run in CI.`,
		},
		messages: {
			missingDryRun: `Add \`{{worker}}\` to the \`worker\` matrix in \`${CI_WORKFLOW}\`, so CI dry-runs a deploy of this Worker.`,
			missingScript: `Add a \`{{script}}\` script to the root \`package.json\`. CI and the README run this Worker through it.`,
		},
		type: 'problem',
	},
});
