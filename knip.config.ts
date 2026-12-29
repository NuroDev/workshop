import type { KnipConfig } from 'knip';

export default {
	// `astro check` loads `@astrojs/check`, and the release workflow runs `@changesets/cli`.
	ignoreDependencies: ['@astrojs/check', '@changesets/cli'],
	ignoreExportsUsedInFile: true,
	treatConfigHintsAsErrors: true,
	workspaces: {
		'packages/@nurodev/*': {
			entry: ['__tests__/worker.ts'],
		},
	},
} satisfies KnipConfig;
