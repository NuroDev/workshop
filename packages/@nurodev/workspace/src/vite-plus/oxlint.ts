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
	ignorePatterns: cloudflare.ignorePatterns,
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
			files: ['**/cloudflare.config.ts'],
			rules: {
				// The cf config imports its Worker entrypoint as a namespace.
				'import/no-namespace': 'off',
			},
		},
		{
			files: ['**/__tests__/**'],
			rules: {
				// TODO(@nurodev): Remove this once tests have been restructured to remove the nesting.
				'max-nested-callbacks': 'off',
				// Tests narrow Result unions with `if` before asserting on the variant.
				'vitest/no-conditional-expect': 'off',
				'vitest/no-identical-title': 'error',
				'vitest/require-mock-type-parameters': 'error',
				'vitest/require-to-throw-message': 'error',
				'vitest/valid-expect': 'error',
				'vitest/valid-title': 'error',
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
		'eslint/arrow-body-style': [
			'error',
			'as-needed',
			{
				requireReturnForObjectLiteral: false,
			},
		],
		'eslint/curly': 'off',
		'eslint/default-param-last': 'error',
		'eslint/eqeqeq': 'error',
		'eslint/func-style': [
			'error',
			'declaration',
			{
				allowArrowFunctions: true,
			},
		],
		'eslint/id-length': 'off',
		'eslint/max-nested-callbacks': [
			'error',
			{
				max: 2,
			},
		],
		'eslint/max-params': [
			'error',
			{
				max: 3,
			},
		],
		'eslint/max-statements': 'off',
		'eslint/no-else-return': 'error',
		'eslint/no-eval': 'error',
		'eslint/no-magic-numbers': 'off',
		'eslint/no-param-reassign': 'error',
		'eslint/no-restricted-imports': [
			'error',
			{
				paths: [
					{
						message: `Use File URLs (\`new URL()\`) instead. Only use \`fileURLToPath()\` at third-party module boundaries.`,
						name: 'node:path',
					},
					{
						message: `Use File URLs (\`new URL()\`) instead. Only use \`fileURLToPath()\` at third-party module boundaries.`,
						name: 'path',
					},
					{
						message: `Use File URLs (\`new URL()\`) instead.`,
						name: 'node:path/posix',
					},
					{
						message: `Use File URLs (\`new URL()\`) instead.`,
						name: 'node:path/win32',
					},
					{
						importNames: ['expect'],
						message: `Destructure \`expect\` from the test context instead, like \`it('...', ({ expect }) => {})\`.`,
						name: 'vite-plus/test',
					},
				],
				patterns: [
					{
						message: `Use a \`#/\` import alias instead of a relative import.`,
						regex: String.raw`^\.{1,2}(/|$)`,
					},
				],
			},
		],
		'eslint/no-shadow': 'error',
		'eslint/no-ternary': 'off',
		'eslint/no-underscore-dangle': 'off',
		'eslint/no-var': 'error',
		'eslint/object-shorthand': ['error', 'properties'],
		'eslint/prefer-const': 'error',
		'eslint/prefer-object-spread': 'off',
		'eslint/prefer-template': 'error',
		'eslint/require-unicode-regexp': 'error',
		'eslint/sort-imports': 'off',
		'eslint/sort-keys': 'error',
		'import/extensions': [
			'error',
			'always',
			{
				ignorePackages: true,
			},
		],
		'import/newline-after-import': 'error',
		'import/no-commonjs': 'error',
		'import/no-cycle': 'error',
		'import/no-default-export': 'off',
		'import/no-duplicates': 'error',
		'import/no-mutable-exports': 'error',
		'import/no-named-export': 'off',
		'import/no-unassigned-import': 'off',
		'jsx-a11y/control-has-associated-label': 'off',
		'jsx-a11y/no-autofocus': 'off',
		'node/no-path-concat': 'error',
		'nurodev/oxlint/require-disable-reason': 'error',
		'nurodev/require-todo-owner': 'error',
		'oxc/branches-sharing-code': 'error',
		'promise/no-new-statics': 'error',
		'react/no-array-index-key': 'error',
		'react/react-in-jsx-scope': 'off',
		'react/self-closing-comp': 'error',
		'typescript/array-type': [
			'error',
			{
				default: 'generic',
			},
		],
		'typescript/consistent-generic-constructors': 'error',
		'typescript/consistent-return': [
			'error',
			{
				treatUndefinedAsUnspecified: true,
			},
		],
		'typescript/consistent-type-assertions': [
			'error',
			// Steers object and array literals to `satisfies` instead of `as`.
			{
				arrayLiteralTypeAssertions: 'never',
				assertionStyle: 'as',
				objectLiteralTypeAssertions: 'never',
			},
		],
		'typescript/consistent-type-definitions': ['error', 'interface'],
		'typescript/consistent-type-exports': 'error',
		'typescript/consistent-type-imports': 'error',
		'typescript/explicit-function-return-type': [
			'warn',
			{
				allowExpressions: true,
			},
		],
		'typescript/method-signature-style': ['error', 'property'],
		'typescript/no-deprecated': 'error',
		'typescript/no-empty-object-type': [
			'error',
			{
				allowInterfaces: 'with-single-extends',
			},
		],
		'typescript/no-inferrable-types': 'error',
		'typescript/no-meaningless-void-operator': 'error',
		'typescript/no-mixed-enums': 'error',
		'typescript/no-unnecessary-template-expression': 'error',
		'typescript/no-useless-empty-export': 'error',
		'typescript/only-throw-error': 'error',
		'typescript/prefer-as-const': 'error',
		'typescript/prefer-enum-initializers': 'error',
		'typescript/prefer-function-type': 'error',
		'typescript/prefer-includes': 'error',
		'typescript/prefer-nullish-coalescing': 'error',
		'typescript/prefer-optional-chain': 'error',
		'typescript/prefer-readonly': 'error',
		'typescript/prefer-string-starts-ends-with': 'error',
		'typescript/promise-function-async': 'error',
		'typescript/restrict-plus-operands': 'error',
		'typescript/strict-void-return': 'error',
		'typescript/triple-slash-reference': 'off',
		'typescript/unbound-method': 'error',
		'unicorn/consistent-assert': 'error',
		'unicorn/custom-error-definition': 'error',
		'unicorn/explicit-timer-delay': ['error', 'always'],
		'unicorn/filename-case': [
			'error',
			{
				case: 'kebabCase',
			},
		],
		'unicorn/no-abusive-eslint-disable': 'off',
		'unicorn/no-lonely-if': 'error',
		'unicorn/no-nested-ternary': 'error',
		'unicorn/no-single-promise-in-promise-methods': 'error',
		'unicorn/no-unnecessary-await': 'error',
		'unicorn/numeric-separators-style': 'off',
		'unicorn/prefer-node-protocol': 'error',
		'unicorn/prefer-top-level-await': 'off',
		'unicorn/switch-case-braces': 'error',
		'vite-plus/prefer-vite-plus-imports': 'error',
	},
} satisfies OxlintConfig;
