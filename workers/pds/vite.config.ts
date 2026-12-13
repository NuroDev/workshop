import { task } from '@nurodev/workspace/vite-plus';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig(({ mode }) => ({
	build: {
		rolldownOptions: {
			output: {
				// AT Protocol's CommonJS dependencies require Node built-ins at startup.
				// TODO(@nurodev): Remove when Cloudflare/Vite+ converts these requires to ESM.
				banner: "import { createRequire } from 'node:module'; const require = createRequire('/');",
			},
		},
	},
	plugins: lazyPlugins(async () => {
		if (mode === 'test') {
			const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
			return [cloudflareTest({ config: true })];
		}

		const { cloudflare } = await import('@cloudflare/vite-plugin');
		return [cloudflare()];
	}),
	resolve: {
		alias: {
			// Required for dev mode because pino (used by @atproto) doesn't work in Workers
			pino: 'pino/browser.js',
		},
	},
	run: {
		tasks: {
			'task:build': task.build(),
			'task:cf-typegen': task.typegen(),
			'task:deploy': task.deploy(),
			'task:deploy:preview': task.deploy({ preview: true }),
			'task:dev': task.dev(),
			'task:preview': task.preview(),
			'task:test': task.test(),
			'task:typecheck': task.typecheck({
				dependsOn: ['task:cf-typegen'],
				projects: ['tsconfig.json', '__tests__/tsconfig.json'],
			}),
		},
	},
	test: {
		include: ['__tests__/**/*.test.ts'],
		name: '@workers/pds',
	},
}));
