import type { UserConfig } from 'vite-plus';

type Coverage = NonNullable<NonNullable<UserConfig['test']>['coverage']>;

export const coverage = {
	include: ['src/**/*.ts'],
	provider: 'v8',
	// TODO(@nurodev): Increase this to 100%
	thresholds: {
		branches: 80,
		functions: 80,
		lines: 80,
		statements: 80,
	},
} satisfies Coverage;
