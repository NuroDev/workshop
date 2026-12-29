import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { defineRule } from 'vite-plus/lint/plugins';

import { listSecrets } from '#/oxlint/utils/worker-secrets.ts';

export const requireReadmeSecrets = defineRule({
	create: (context) => ({
		ObjectExpression: (node): void => {
			const secrets = listSecrets(node);
			if (secrets.size === 0) return;

			// A repository test reports a Worker without a README.
			const file = new URL('README.md', pathToFileURL(context.filename));
			if (!existsSync(file)) return;

			const readme = readFileSync(file, 'utf8');
			for (const [name, property] of secrets) {
				if (readme.includes(`\`${name}\``)) continue;

				context.report({
					data: {
						name,
					},
					messageId: 'undocumentedSecret',
					node: property,
				});
			}
		},
	}),
	meta: {
		docs: {
			description: `Require the \`README.md\` beside a \`cloudflare.config.ts\` to name each secret that the Worker binds, in backticks. A command that sets the secret does not count.`,
		},
		messages: {
			undocumentedSecret: `Describe \`{{name}}\` in the \`README.md\` beside this file, with its name in backticks. Whoever deploys the Worker needs to know what the secret is for.`,
		},
		type: 'problem',
	},
});
