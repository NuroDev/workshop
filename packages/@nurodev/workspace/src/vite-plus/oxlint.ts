import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

export const oxlint = {
	env: cloudflare.env,
	extends: [cloudflare],
	ignorePatterns: [...cloudflare.ignorePatterns],
	jsPlugins: [
		{
			name: 'nurodev',
			specifier: import.meta.resolve('@nurodev/workspace/oxlint/plugin'),
		},
		{
			name: 'vite-plus',
			specifier: 'vite-plus/oxlint-plugin',
		},
	],
	options: {
		typeAware: true,
		typeCheck: true,
	},
	overrides: [
		{
			// The cf config imports its Worker entrypoint as a namespace.
			files: ['**/cloudflare.config.ts'],
			rules: {
				'import/no-namespace': 'off',
			},
		},
	],
	rules: {
		'nurodev/no-object-spread': 'error',
		'nurodev/prefer-import-alias': 'warn',
		'nurodev/prefer-satisfies': 'warn',
		'typescript/explicit-function-return-type': 'warn',
		'vite-plus/prefer-vite-plus-imports': 'error',
	},
} satisfies OxlintConfig;
