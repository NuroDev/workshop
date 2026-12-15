import { availableParallelism } from 'node:os';

import { coverage, oxfmt, oxlint } from '@nurodev/workspace/vite-plus';
import { defineConfig } from 'vite-plus';

// Keep Wrangler errors visible without repeated secret-source notices.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig({
	fmt: oxfmt,
	lint: {
		env: oxlint.env,
		extends: [oxlint],
		ignorePatterns: oxlint.ignorePatterns,
		overrides: [
			{
				files: ['**/cloudflare.config.ts', '**/vite.config.ts'],
				rules: {
					// Tests must run on the same version of the Workers runtime as production.
					'nurodev/cloudflare/require-compatibility-date': [
						'error',
						{ date: '2026-10-01' },
					],
				},
			},
			{
				files: ['packages/@nurodev/discord-rich-presence/src/client.ts'],
				rules: {
					// A browser loads this entry, and the schema library would bloat its bundle.
					'nurodev/no-reachable-import': ['error', { packages: ['zod'] }],
				},
			},
			{
				files: ['workers/pds/cloudflare.config.ts'],
				rules: {
					// `DATA_LOCATION` is where the live account data is stored, and `DID` is the permanent identity of the account.
					'nurodev/cloudflare/require-pinned-binding': [
						'error',
						{
							bindings: {
								DATA_LOCATION: 'eu',
								DID: 'did:plc:qrn3aabiuek2nu2nb4nxtorp',
							},
						},
					],
				},
			},
			{
				files: ['workers/pds/src/**'],
				rules: {
					// `@getcirrus/pds` owns routing, storage and identity.
					'nurodev/require-reexport-only': [
						'error',
						{ from: '@getcirrus/pds' },
					],
				},
			},
		],
	},
	run: {
		tasks: {
			'repo:check': {
				command: 'vp run -r task:typecheck && vp check',
			},
			'repo:format': {
				cache: false,
				command: 'vp fmt',
			},
			'repo:lint': {
				cache: false,
				command: 'vp lint --fix',
			},
			'repo:test': {
				cache: false,
				command: 'vp test run',
			},
			'repo:test:coverage': {
				cache: false,
				command: 'vp test run --coverage',
			},
		},
	},
	test: {
		coverage: {
			include: ['packages/**/src/**/*.ts', 'workers/**/src/**/*.ts'],
			provider: coverage.provider,
			thresholds: coverage.thresholds,
		},
		maxWorkers: availableParallelism(),
		projects: [
			'packages/@nurodev/discord-rich-presence',
			'packages/@nurodev/workers-utils',
			'packages/@nurodev/workspace',
		],
		silent: 'passed-only',
	},
});
