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
		denyWarnings: true,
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
		{
			// `describe` and `it` already use both levels.
			files: ['**/__tests__/**'],
			rules: {
				'max-nested-callbacks': 'off',
			},
		},
	],
	rules: {
		'func-style': ['error', 'declaration', { allowArrowFunctions: true }],
		'max-nested-callbacks': ['error', { max: 2 }],
		'no-else-return': 'error',
		'nurodev/no-object-spread': 'error',
		'nurodev/prefer-import-alias': 'warn',
		'nurodev/prefer-satisfies': 'warn',
		'sort-keys': 'error',
		'typescript/explicit-function-return-type': 'warn',
		'unicorn/filename-case': ['error', { case: 'kebabCase' }],
		'vite-plus/prefer-vite-plus-imports': 'error',
	},
} satisfies OxlintConfig;
