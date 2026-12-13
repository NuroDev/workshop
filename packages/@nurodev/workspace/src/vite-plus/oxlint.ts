import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

export const oxlint = {
	categories: {
		correctness: 'error',
		nursery: 'error',
		perf: 'warn',
		suspicious: 'warn',
	},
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
			files: ['**/__tests__/**'],
			rules: {
				// `describe` and `it` already use both levels.
				'max-nested-callbacks': 'off',
				// A test fails by throwing.
				'nurodev/no-throw': 'off',
				// A test may catch an error to assert on it.
				'nurodev/no-try-catch': 'off',
			},
		},
	],
	plugins: [
		'eslint',
		'import',
		'jsdoc',
		'jsx-a11y',
		'node',
		'oxc',
		'promise',
		'react-perf',
		'react',
		'typescript',
		'unicorn',
		'vitest',
	],
	rules: {
		'func-style': ['error', 'declaration', { allowArrowFunctions: true }],
		'max-nested-callbacks': ['error', { max: 2 }],
		'no-else-return': 'error',
		'nurodev/no-object-spread': 'error',
		'nurodev/no-schema-suffix': 'error',
		'nurodev/no-throw': 'error',
		'nurodev/no-try-catch': 'error',
		'nurodev/prefer-arrow-property': 'error',
		'nurodev/prefer-chained-hono-routes': 'error',
		'nurodev/prefer-early-return': 'error',
		'nurodev/prefer-import-alias': 'warn',
		'nurodev/prefer-inferred-schema-type': 'error',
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
