import type { UserConfig } from 'vite-plus';

type Coverage = NonNullable<NonNullable<UserConfig['test']>['coverage']>;

export const coverage = {
	exclude: ['**/src/content.config.ts', '**/src/pages/**'],
	include: ['src/**/*.ts'],
	provider: 'v8',
	thresholds: {
		branches: 100,
		functions: 100,
		lines: 100,
		statements: 100,
	},
} satisfies Coverage;
