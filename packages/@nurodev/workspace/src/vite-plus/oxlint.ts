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
			files: ['**/cloudflare.config.ts'],
			rules: {
				// The cf config imports its Worker entrypoint as a namespace.
				'import/no-namespace': 'off',
			},
		},
		{
			files: ['**/__tests__/**'],
			rules: {
				// `describe` and `it` already use both levels.
				'max-nested-callbacks': 'off',
				// A test prepares and inspects storage that the code under test owns.
				'nurodev/cloudflare/no-raw-storage-access': 'off',
				// A test asserts on a config that turns a rule off.
				'nurodev/oxlint/require-rule-off-reason': 'off',
				// A test fails by throwing, and unwraps a `Result` it expects to be ok.
				'nurodev/result/no-result-unwrap': 'off',
				// A test fails by throwing.
				'nurodev/result/no-throw': 'off',
				// A test may catch an error to assert on it.
				'nurodev/result/no-try-catch': 'off',
				// A test lets a rejected promise fail the test.
				'nurodev/result/no-unwrapped-await': 'off',
				// A test lets a failed request fail the test.
				'nurodev/result/no-unwrapped-fetch': 'off',
				// A test lets a rejected promise fail the test.
				'nurodev/result/require-result-method': 'off',
				// A test fails by throwing, and asserts that a schema throws.
				'nurodev/schema/no-throwing-parse': 'off',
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
		'array-type': [
			'warn',
			{
				default: 'generic',
			},
		],
		'arrow-body-style': [
			'warn',
			'as-needed',
			{
				requireReturnForObjectLiteral: false,
			},
		],
		'consistent-generic-constructors': 'warn',
		'consistent-type-definitions': ['warn', 'interface'],
		// A one-line guard may omit its braces.
		curly: 'off',
		'default-param-last': 'error',
		eqeqeq: 'warn',
		'func-style': [
			'error',
			'declaration',
			{
				allowArrowFunctions: true,
			},
		],
		// Short names such as `z`, `v` and `id` are idiomatic.
		'id-length': 'off',
		'import/extensions': ['error', 'always', { ignorePackages: true }],
		'import/no-commonjs': 'error',
		'import/no-cycle': 'error',
		'import/no-duplicates': 'error',
		'import/no-mutable-exports': 'error',
		// Named exports are the house style.
		'import/no-named-export': 'off',
		// Side-effect imports load `ts-reset` and stylesheets.
		'import/no-unassigned-import': 'off',
		// It cannot see a label that a composed component provides.
		'jsx-a11y/control-has-associated-label': 'off',
		// A dialog or search field focuses its first input on purpose.
		'jsx-a11y/no-autofocus': 'off',
		'max-nested-callbacks': [
			'error',
			{
				max: 2,
			},
		],
		'max-params': [
			'error',
			{
				max: 3,
			},
		],
		// The length of a function is a review call, not a count.
		'max-statements': 'off',
		// Config files and Worker entrypoints must export a default.
		'no-default-export': 'off',
		'no-else-return': 'error',
		'no-inferrable-types': 'error',
		// It flags status codes, sizes and thresholds that read clearly in place.
		'no-magic-numbers': 'off',
		'no-param-reassign': 'error',
		'no-restricted-imports': [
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
						message: 'Use File URLs (`new URL()`) instead.',
						name: 'node:path/posix',
					},
					{
						message: 'Use File URLs (`new URL()`) instead.',
						name: 'node:path/win32',
					},
				],
			},
		],
		'no-shadow': 'error',
		// A single ternary is fine. `unicorn/no-nested-ternary` forbids nesting them.
		'no-ternary': 'off',
		// A leading underscore marks a parameter that is unused on purpose.
		'no-underscore-dangle': 'off',
		'no-unnecessary-template-expression': 'error',
		'no-var': 'error',
		'node/no-path-concat': 'error',
		'nurodev/cloudflare/no-async-transaction-sync': 'error',
		'nurodev/cloudflare/no-durable-object-interval': 'error',
		'nurodev/cloudflare/no-nested-step': 'error',
		'nurodev/cloudflare/no-nondeterministic-workflow': 'error',
		'nurodev/cloudflare/no-plain-secret-binding': 'error',
		'nurodev/cloudflare/no-raw-storage-access': 'error',
		'nurodev/cloudflare/no-relative-alarm-time': 'error',
		'nurodev/cloudflare/no-step-closure-mutation': 'error',
		'nurodev/cloudflare/no-unguarded-constructor-alarm': 'error',
		'nurodev/cloudflare/no-unsupported-sql': 'error',
		'nurodev/cloudflare/prefer-hibernatable-websocket': 'error',
		'nurodev/cloudflare/prefer-service-rpc': 'error',
		'nurodev/cloudflare/require-alarm-handler': 'error',
		'nurodev/cloudflare/require-alarm-rearm': 'error',
		'nurodev/cloudflare/require-cloudflare-config': 'error',
		'nurodev/cloudflare/require-compatibility-date': 'error',
		'nurodev/cloudflare/require-preview-isolation': 'error',
		'nurodev/cloudflare/require-secret-example': 'error',
		'nurodev/cloudflare/require-worker-wiring': 'error',
		'nurodev/no-em-dash': 'error',
		'nurodev/no-interface-prefix': 'error',
		'nurodev/no-internal-override': 'error',
		'nurodev/no-interpolated-sql': 'error',
		'nurodev/no-invalid-example': 'error',
		'nurodev/no-object-spread': 'error',
		'nurodev/no-workspace-tool-config': 'error',
		'nurodev/oxlint/no-mismatched-rule-messages': 'error',
		'nurodev/oxlint/require-disable-reason': 'error',
		'nurodev/oxlint/require-registered-rule': 'error',
		'nurodev/oxlint/require-rule-off-reason': 'error',
		'nurodev/prefer-arrow-property': 'error',
		'nurodev/prefer-chained-hono-routes': 'error',
		'nurodev/prefer-early-return': 'error',
		'nurodev/prefer-import-alias': 'warn',
		'nurodev/prefer-satisfies': 'warn',
		'nurodev/prefer-shared-coverage': 'error',
		'nurodev/require-bundled-version': 'error',
		'nurodev/require-catalog-version': 'error',
		'nurodev/require-constant-case': 'error',
		'nurodev/require-jsdoc': 'error',
		'nurodev/require-kebab-case-route': 'error',
		'nurodev/require-matching-exports': 'error',
		'nurodev/require-published-files': 'error',
		'nurodev/require-release-files': 'error',
		'nurodev/require-snake-case-table': 'error',
		'nurodev/require-test-projects': 'error',
		'nurodev/require-todo-owner': 'error',
		'nurodev/require-workspace-tasks': 'error',
		'nurodev/result/no-result-unwrap': 'error',
		'nurodev/result/no-throw': 'error',
		'nurodev/result/no-try-catch': 'error',
		'nurodev/result/no-unwrapped-await': 'error',
		'nurodev/result/no-unwrapped-fetch': 'error',
		'nurodev/result/require-result-method': 'error',
		'nurodev/schema/no-handwritten-schema-type': 'error',
		'nurodev/schema/no-throwing-parse': 'error',
		'nurodev/schema/no-zod-in-client': 'error',
		'nurodev/schema/prefer-inferred-schema-type': 'error',
		'nurodev/schema/require-schema-suffix': 'error',
		'nurodev/schema/require-schemas-folder': 'error',
		'nurodev/test/prefer-named-test-cases': 'error',
		'nurodev/test/prefer-test-client': 'error',
		'nurodev/test/prefer-test-context-expect': 'error',
		'nurodev/test/require-tests-folder': 'error',
		'nurodev/verb-first-function-name': 'error',
		// `nurodev/prefer-arrow-property` owns functions, so only shorthand properties are required.
		'object-shorthand': ['error', 'properties'],
		'oxc/branches-sharing-code': 'error',
		'prefer-as-const': 'error',
		'prefer-const': 'error',
		'prefer-enum-initializers': 'error',
		// `nurodev/no-object-spread` forbids the spread this rule asks for.
		'prefer-object-spread': 'off',
		'prefer-template': 'warn',
		// `nurodev/prefer-satisfies` reports the assertions that this rule would.
		'quality/no-chained-type-assertions': 'off',
		// Conditional spreads are the idiomatic way to omit optional keys.
		'quality/no-conditional-empty-object-spread': 'off',
		// Conflicts with 'typescript/explicit-function-return-type'.
		'quality/no-known-value-widening': 'off',
		// Validator contracts such as `parse: (input: unknown) => unknown` are unknown by design.
		'quality/no-unknown-returns': 'off',
		// JSON request bodies are open `Record<string, unknown>` payloads.
		'quality/no-unsafe-dictionary-type': 'off',
		'react/no-array-index-key': 'warn',
		// The automatic JSX runtime needs no `React` import.
		'react/react-in-jsx-scope': 'off',
		'react/self-closing-comp': 'error',
		'require-unicode-regexp': 'error',
		// The formatter sorts imports.
		'sort-imports': 'off',
		'sort-keys': 'error',
		// Ambient `.d.ts` files pull in framework types with a reference directive.
		'triple-slash-reference': 'off',
		'typescript/consistent-type-exports': 'error',
		'typescript/consistent-type-imports': 'error',
		'typescript/explicit-function-return-type': [
			'warn',
			{
				allowExpressions: true,
			},
		],
		'typescript/method-signature-style': 'error',
		'typescript/no-deprecated': 'error',
		// Astro types `App.Locals` by extending an interface through declaration merging.
		'typescript/no-empty-object-type': [
			'error',
			{
				allowInterfaces: 'with-single-extends',
			},
		],
		'typescript/no-mixed-enums': 'error',
		// `nurodev/prefer-satisfies` reports every assertion that this rule would.
		'typescript/no-unsafe-type-assertion': 'off',
		'typescript/only-throw-error': 'error',
		'typescript/prefer-nullish-coalescing': 'error',
		'typescript/prefer-readonly': 'error',
		'typescript/promise-function-async': 'error',
		'typescript/restrict-plus-operands': 'error',
		'typescript/strict-void-return': 'error',
		'unicorn/consistent-assert': 'error',
		'unicorn/custom-error-definition': 'error',
		'unicorn/explicit-timer-delay': 'error',
		'unicorn/filename-case': [
			'error',
			{
				case: 'kebabCase',
			},
		],
		// `nurodev/oxlint/require-disable-reason` checks this, and also accepts a rule in a group.
		'unicorn/no-abusive-eslint-disable': 'off',
		'unicorn/no-lonely-if': 'error',
		'unicorn/no-nested-ternary': 'error',
		// Its defaults strip the repo's `1_000` separators and split hex signatures and colours.
		'unicorn/numeric-separators-style': 'off',
		'unicorn/prefer-node-protocol': 'error',
		'unicorn/switch-case-braces': 'error',
		'vite-plus/prefer-vite-plus-imports': 'error',
		'vitest/no-identical-title': 'error',
	},
} satisfies OxlintConfig;
