import { generateKeyPairSync } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { createBuilder } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
	const root = fileURLToPath(new URL('.', import.meta.url));

	// Equivalent to the build script: tests need Flue's generated Worker and DO exports.
	const builder = await createBuilder({
		configFile: `${root}vite.config.ts`,
		logLevel: 'error',
		root,
	});
	await builder.buildApp();

	const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

	return {
		plugins: [
			cloudflareTest({
				miniflare: {
					bindings: {
						GITHUB_APP_ID: '123',
						GITHUB_APP_PRIVATE_KEY: privateKey
							.export({ format: 'pem', type: 'pkcs8' })
							.toString(),
						GITHUB_WEBHOOK_SECRET: 'test-secret',
					},
				},
				// Tests exercise coordination without AI inference; live AI needs a deployed smoke test.
				remoteBindings: false,
				verbose: false,
				wrangler: { configPath: `${root}dist/software_factory/wrangler.json` },
			}),
		],
		test: {
			// Flue imports CommonJS partial-json; unbundled workerd cannot load its named parse export.
			deps: {
				optimizer: {
					ssr: {
						enabled: true,
						include: ['@flue/github'],
						rolldownOptions: { external: [/^node:/] },
					},
				},
			},
			include: ['__tests__/**/*.test.ts'],
			name: '@workers/factory',
		},
	};
});
