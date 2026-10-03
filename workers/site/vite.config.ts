import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

/**
 * The site worker uses Astro's Cloudflare adapter, which pulls build-time
 * virtual imports (e.g. `virtual:astro-cloudflare:config`) into `src/worker.ts`.
 *
 * Those break `@cloudflare/vitest-plugin` because the pool loads the
 * worker's main script at test start.
 *
 * Since the Durable Objects in `src/` cannot be exercised without that build step,
 * we run tests in a plain Node environment and cover only runtime-agnostic utilities.
 */
export default defineConfig({
	resolve: {
		alias: {
			'~': fileURLToPath(new URL('./src', import.meta.url)),
		},
	},
	run: {
		tasks: {
			'task:build': {
				cache: {
					env: ['CLOUDFLARE_PREVIEW_BUILD'],
					input: [
						{ auto: true },
						'!.astro/**',
						'!.cloudflare/**',
						'!node_modules/.astro/**',
					],
					output: [
						'.astro/**',
						'.cloudflare/output/**',
						'.cloudflare/types/**',
					],
				},
				command: 'astro build',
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
			'task:check': {
				command: 'astro check',
				dependsOn: [
					'task:cf-typegen',
					{ from: ['dependencies', 'devDependencies'], task: 'task:build' },
				],
			},
			'task:deploy': {
				cache: false,
				command: 'cf deploy',
				dependsOn: ['task:build'],
			},
			'task:deploy:preview': {
				cache: false,
				command: 'cf previews deploy',
				dependsOn: ['task:build'],
			},
			'task:dev': {
				cache: false,
				command: 'astro dev',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:preview': {
				cache: false,
				command: 'astro preview',
				dependsOn: [
					{
						from: ['dependencies', 'devDependencies'],
						task: 'task:build',
					},
				],
			},
			'task:test': {
				cache: false,
				command: 'vp test run',
			},
			'task:test:watch': {
				cache: false,
				command: 'vp test',
			},
		},
	},
	test: {
		coverage: {
			include: ['src/utils/**/*.ts'],
			provider: 'v8',
		},
		include: ['__tests__/**/*.test.ts'],
		name: 'site',
		passWithNoTests: true,
	},
});
