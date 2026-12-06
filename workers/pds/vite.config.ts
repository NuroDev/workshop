import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
	build: {
		rolldownOptions: {
			output: {
				// AT Protocol's CommonJS dependencies require Node built-ins at startup.
				// TODO(@nurodev): Remove when Cloudflare/Vite+ converts these requires to ESM.
				banner: "import { createRequire } from 'node:module'; const require = createRequire('/');",
			},
		},
	},
	plugins: lazyPlugins(() => [cloudflare()]),
	resolve: {
		alias: {
			// Required for dev mode because pino (used by @atproto) doesn't work in Workers
			pino: 'pino/browser.js',
		},
	},
	run: {
		tasks: {
			'task:build': {
				cache: {
					env: ['CLOUDFLARE_PREVIEW_BUILD'],
					input: [
						{
							auto: true,
						},
						'!.cloudflare/**',
					],
				},
				command: 'vp build',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:cf-typegen': {
				cache: false,
				command: 'cf workers types',
			},
			'task:deploy': {
				cache: false,
				command: 'cf deploy',
				dependsOn: ['task:build', 'task:typecheck'],
			},
			'task:deploy:preview': {
				cache: false,
				command: 'cf previews deploy',
				dependsOn: ['task:build', 'task:typecheck'],
			},
			'task:dev': {
				cache: false,
				command: 'vp dev',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:preview': {
				cache: false,
				command: 'vp preview',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:typecheck': {
				command: 'tsc --noEmit',
				dependsOn: ['task:cf-typegen'],
			},
		},
	},
});
