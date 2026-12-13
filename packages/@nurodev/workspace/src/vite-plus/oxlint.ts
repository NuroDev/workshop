import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

export const oxlint = {
	...cloudflare,
	ignorePatterns: [...cloudflare.ignorePatterns],
	options: {
		...cloudflare.options,
		typeCheck: true,
	},
	overrides: [
		...(cloudflare.overrides ?? []),
		{
			// The cf config imports its Worker entrypoint as a namespace.
			files: ['**/cloudflare.config.ts'],
			rules: {
				'import/no-namespace': 'off',
			},
		},
	],
} satisfies OxlintConfig;
