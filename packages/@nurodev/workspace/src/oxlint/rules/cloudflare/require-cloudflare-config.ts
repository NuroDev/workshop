import { defineRule } from 'vite-plus/lint/plugins';

import { hasSibling, isWorkspaceViteConfig } from '#/oxlint/utils/vite-config.ts';

const CLOUDFLARE_CONFIG = 'cloudflare.config.ts';
const WORKER_CONFIG = /[\\/]workers[\\/][^\\/]+[\\/]vite\.config\.ts$/u;
const WRANGLER_CONFIGS = ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'];

export const requireCloudflareConfig = defineRule({
	create: (context) => {
		if (!isWorkspaceViteConfig(context.filename)) {
			return {};
		}

		return {
			Program: (node): void => {
				const isWorker = WORKER_CONFIG.test(context.filename);
				if (isWorker && !hasSibling(context.filename, CLOUDFLARE_CONFIG)) {
					context.report({ messageId: 'missingConfig', node });
				}

				for (const file of WRANGLER_CONFIGS) {
					if (!hasSibling(context.filename, file)) {
						continue;
					}

					context.report({ data: { file }, messageId: 'wranglerConfig', node });
				}
			},
		};
	},
	meta: {
		docs: {
			description: `Require a Worker to be configured through a \`${CLOUDFLARE_CONFIG}\` beside its \`vite.config.ts\`, and no workspace to hold a Wrangler config.`,
		},
		messages: {
			missingConfig: `Create \`${CLOUDFLARE_CONFIG}\` beside this file. A workspace under \`workers\` is a Worker, and \`cf\` reads its configuration from that file.`,
			wranglerConfig: `Remove \`{{file}}\` beside this file, and configure the Worker in \`${CLOUDFLARE_CONFIG}\`.`,
		},
		type: 'problem',
	},
});
