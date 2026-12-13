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
	plugins: [],
	rules: {
		'func-style': ['error', 'declaration', { allowArrowFunctions: true }],
		'max-nested-callbacks': ['error', { max: 2 }],
		'no-else-return': 'error',
		'nurodev/no-object-spread': 'error',
		'nurodev/prefer-arrow-property': 'error',
		'nurodev/prefer-early-return': 'error',
		'nurodev/prefer-import-alias': 'warn',
		'nurodev/prefer-named-test-cases': 'error',
		'nurodev/prefer-satisfies': 'warn',
		'nurodev/prefer-test-context-expect': 'error',
		'nurodev/require-jsdoc': 'error',
		'nurodev/verb-first-function-name': 'error',
		// `nurodev/prefer-arrow-property` owns functions, so only shorthand properties are required.
		'object-shorthand': ['error', 'properties'],
		'sort-keys': 'error',
		'typescript/explicit-function-return-type': 'warn',
		'typescript/no-deprecated': 'error',
		'unicorn/filename-case': ['error', { case: 'kebabCase' }],
		'vite-plus/prefer-vite-plus-imports': 'error',
	},
} satisfies OxlintConfig;
