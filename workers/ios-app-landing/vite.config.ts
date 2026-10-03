import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

/**
 * Astro's Cloudflare adapter injects build-time virtual imports into
 * `src/worker.ts` that `@cloudflare/vitest-plugin` cannot resolve.
 * We run tests in plain Node and scope coverage to runtime-agnostic utilities.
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
		name: 'ios-app-landing',
		passWithNoTests: true,
	},
});
