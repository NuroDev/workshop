import type { UserConfig } from 'vite-plus';

type Staged = NonNullable<UserConfig['staged']>;

export const staged = {
	'*': 'vp check --fix',
} as const satisfies Staged;
