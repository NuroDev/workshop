import type { KnipConfig } from 'knip';

export default {
	// TODO(@nurodev): Remove when a workspace uses `cnfast`. Knip cannot ignore one catalog entry.
	exclude: ['catalog'],
	// `astro check` loads `@astrojs/check`, and the release workflow runs `@changesets/cli`.
	ignoreDependencies: ['@astrojs/check', '@changesets/cli'],
	ignoreExportsUsedInFile: true,
	workspaces: {
		'packages/@nurodev/*': {
			entry: ['__tests__/worker.ts'],
		},
	},
} satisfies KnipConfig;
