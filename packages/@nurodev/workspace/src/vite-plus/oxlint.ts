import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

// An override replaces the options of a rule, so each one spreads these to keep them.
const RESTRICTED_IMPORTS = {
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
};

const VALUE_IMPORT_OF_DISCORD_API_TYPES = {
	allowTypeImports: true,
	message: `Use \`import type\`. The package is CommonJS, so a value import bundles all of it. Mirror an enum member that the code needs at runtime in \`discord-enums.ts\`.`,
	regex: '^discord-api-types(/|$)',
};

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
			name: 'durability',
			specifier: import.meta.resolve('@durability/lint'),
		},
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
		reportUnusedDisableDirectives: 'error',
		typeAware: true,
		typeCheck: true,
	},
	overrides: [
		{
			env: {
				astro: true,
			},
			files: ['**/*.astro'],
			rules: {
				'import/no-unassigned-import': [
					'error',
					{
						allow: ['**/*.css'],
					},
				],
			},
		},
		{
			files: ['**/cloudflare.config.ts'],
			rules: {
				// The cf config imports its Worker entrypoint as a namespace.
				'import/no-namespace': 'off',
				'nurodev/cloudflare/no-plain-secret-binding': 'error',
				'nurodev/cloudflare/require-env-example': 'error',
				'nurodev/cloudflare/require-observability': 'error',
				'nurodev/cloudflare/require-preview-isolation': 'error',
				'nurodev/cloudflare/require-readme-secrets': 'error',
				'nurodev/cloudflare/require-shared-compatibility-date': 'error',
				'nurodev/cloudflare/require-sqlite-storage': 'error',
				'nurodev/cloudflare/require-worker-name': 'error',
			},
		},
		{
			files: ['**/vite.config.ts'],
			rules: {
				// A Vite config imports the shared presets as the `vp` namespace.
				'import/no-namespace': 'off',
				'nurodev/cloudflare/require-shared-compatibility-date': 'error',
			},
		},
		{
			files: ['*/**/vite.config.ts'],
			rules: {
				'nurodev/test/require-binding-types': 'error',
				'nurodev/test/require-exported-test-class': 'error',
				'nurodev/test/require-shared-config': 'error',
				'nurodev/vite-plus/no-workspace-tool-config': 'error',
				'nurodev/vite-plus/require-build-before-test': 'error',
				'nurodev/vite-plus/require-workspace-tasks': 'error',
			},
		},
		{
			// The package exports its source and its content, so it has no build to run or to watch.
			files: ['packages/@nurodev/astro/vite.config.ts'],
			rules: {
				'nurodev/vite-plus/require-workspace-tasks': [
					'error',
					{
						tasks: ['task:typecheck'],
					},
				],
			},
		},
		{
			files: ['workers/*/vite.config.ts'],
			rules: {
				'nurodev/vite-plus/require-workspace-tasks': [
					'error',
					{
						tasks: [
							'task:build',
							'task:cf-typegen',
							'task:dev',
							'task:set-watch-paths',
							'task:typecheck',
						],
					},
				],
			},
		},
		{
			// A dev server of the gateway cannot serve its designs, so it has a preview of the built Workers instead.
			files: ['workers/site/vite.config.ts'],
			rules: {
				'nurodev/vite-plus/require-workspace-tasks': [
					'error',
					{
						tasks: [
							'task:build',
							'task:cf-typegen',
							'task:preview',
							'task:set-watch-paths',
							'task:typecheck',
						],
					},
				],
			},
		},
		{
			files: ['**/src/**'],
			rules: {
				'eslint/no-restricted-imports': [
					'error',
					{
						...RESTRICTED_IMPORTS,
						patterns: [
							...RESTRICTED_IMPORTS.patterns,
							VALUE_IMPORT_OF_DISCORD_API_TYPES,
						],
					},
				],
			},
		},
		{
			excludeFiles: ['**/queues.ts'],
			files: ['packages/@nurodev/workers-utils/src/**'],
			rules: {
				'eslint/no-restricted-imports': [
					'error',
					{
						...RESTRICTED_IMPORTS,
						patterns: [
							...RESTRICTED_IMPORTS.patterns,
							VALUE_IMPORT_OF_DISCORD_API_TYPES,
							{
								allowTypeImports: true,
								message: `Only \`queues\` may import a \`cloudflare:\` module. The other exports also run outside the Workers runtime.`,
								regex: '^cloudflare:',
							},
						],
					},
				],
			},
		},
		{
			files: ['**/__tests__/**'],
			rules: {
				'eslint/max-nested-callbacks': [
					'error',
					{
						max: 3,
					},
				],
				// A test names each Durable Object it creates, often with a fixed string.
				'nurodev/cloudflare/durable-objects/no-global-singleton': 'off',
				'nurodev/hono/prefer-test-client': 'error',
				// A test mirrors the name of the file it tests, then ends in `.test`.
				'nurodev/require-file-suffix': [
					'error',
					{
						suffixes: [
							{
								folder: 'fixtures',
								suffix: 'fixture',
							},
							{
								folder: 'mocks',
								suffix: 'mock',
							},
						],
					},
				],
				// A test fails by throwing, and a mock throws to stand in for a failure.
				'nurodev/result/no-throw': 'off',
				// A test calls a mocked network, so a rejected request is a failing test.
				'nurodev/result/no-unsafe-fetch': 'off',
				// A test parses JSON that it built, so invalid JSON is a failing test.
				'nurodev/result/no-unsafe-json-parse': 'off',
				// A test of a schema asserts on what `parse` returns, and that it throws.
				'nurodev/schema/no-throwing-parse': 'off',
				// A test builds a small schema to feed the code that it tests.
				'nurodev/schema/require-schemas-folder': 'off',
				// Tests narrow Result unions with `if` before asserting on the variant.
				'vitest/no-conditional-expect': 'off',
				'vitest/no-identical-title': 'error',
				'vitest/require-mock-type-parameters': 'error',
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
		'durability/abort-after-sync': 'error',
		'durability/alarm-runner-only': 'error',
		'durability/await-workflow-steps': 'error',
		'durability/deterministic-step-name': 'error',
		'durability/no-alarm-changes-in-alarm-handler': 'error',
		'durability/no-alarm-changes-in-constructor': 'error',
		'durability/no-console-outside-step': 'error',
		'durability/no-deferred-storage-writes': 'error',
		'durability/no-delete-all-in-transaction': 'error',
		'durability/no-nested-steps': 'error',
		'durability/no-nondeterminism-outside-step': 'error',
		'durability/no-step-outer-mutation': 'error',
		'durability/no-unsafe-promise-race': 'error',
		'durability/no-wait-until-in-durable-object': 'error',
		'durability/no-workflow-event-mutation': 'error',
		'durability/no-zero-retries': 'error',
		'durability/transaction-sync-callback': 'error',
		'durability/transform-next-once': 'error',
		'durability/workflow-await-promises': 'error',
		'eslint/arrow-body-style': [
			'error',
			'as-needed',
			{
				requireReturnForObjectLiteral: false,
			},
		],
		// A one-line guard may omit its braces.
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
		// Short names such as `z`, `v` and `id` are idiomatic.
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
		// The length of a function is a review call, not a count.
		'eslint/max-statements': 'off',
		// `eslint/no-restricted-properties` reports `console` and names the logger to use instead.
		'eslint/no-console': 'off',
		'eslint/no-else-return': 'error',
		'eslint/no-eval': 'error',
		// It flags status codes, sizes and thresholds that read clearly in place.
		'eslint/no-magic-numbers': 'off',
		'eslint/no-param-reassign': 'error',
		'eslint/no-restricted-imports': ['error', RESTRICTED_IMPORTS],
		'eslint/no-restricted-properties': [
			'error',
			{
				message: `Log through \`createLogger\` from \`@nurodev/workers-utils/logger\` instead.`,
				object: 'console',
			},
			{
				message: `It fails open, so an unhandled error reaches the origin and goes unseen. Catch the error and return a 500 instead.`,
				property: 'passThroughOnException',
			},
		],
		'eslint/no-shadow': 'error',
		// A single ternary is fine. `unicorn/no-nested-ternary` forbids nesting them.
		'eslint/no-ternary': 'off',
		// A leading underscore marks a parameter that is unused on purpose.
		'eslint/no-underscore-dangle': 'off',
		'eslint/no-var': 'error',
		'eslint/object-shorthand': ['error', 'properties'],
		'eslint/prefer-const': 'error',
		'eslint/prefer-object-spread': 'error',
		'eslint/prefer-template': 'error',
		'eslint/require-unicode-regexp': 'error',
		// The formatter sorts imports.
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
		// Config files and Worker entrypoints must export a default.
		'import/no-default-export': 'off',
		'import/no-duplicates': 'error',
		'import/no-mutable-exports': 'error',
		// Named exports are the house style.
		'import/no-named-export': 'off',
		// esbuild keeps all of zod, with every locale, when it is imported as `{ z }`.
		'import/no-namespace': [
			'error',
			{
				ignore: ['zod'],
			},
		],
		'import/no-unassigned-import': 'error',
		// It cannot see a label that a composed component provides.
		'jsx-a11y/control-has-associated-label': 'off',
		// A dialog or search field focuses its first input on purpose.
		'jsx-a11y/no-autofocus': 'off',
		'node/no-path-concat': 'error',
		'nurodev/avoid-returning-undefined': 'error',
		'nurodev/cloudflare/durable-objects/no-await-between-writes': 'error',
		'nurodev/cloudflare/durable-objects/no-block-concurrency-outside-constructor':
			'error',
		'nurodev/cloudflare/durable-objects/no-global-singleton': 'error',
		'nurodev/cloudflare/durable-objects/no-interval': 'error',
		'nurodev/cloudflare/durable-objects/no-io-between-read-and-write': 'error',
		'nurodev/cloudflare/durable-objects/no-io-in-block-concurrency': 'error',
		'nurodev/cloudflare/durable-objects/no-pragma-user-version': 'error',
		'nurodev/cloudflare/durable-objects/no-schema-outside-constructor': 'error',
		'nurodev/cloudflare/durable-objects/no-websocket-class-state': 'error',
		'nurodev/cloudflare/durable-objects/prefer-get-by-name': 'error',
		'nurodev/cloudflare/durable-objects/prefer-hibernatable-websocket': 'error',
		'nurodev/cloudflare/durable-objects/prefer-rpc': 'error',
		'nurodev/cloudflare/durable-objects/require-alarm-handler': 'error',
		'nurodev/cloudflare/no-direct-database-url': 'error',
		'nurodev/cloudflare/prefer-binding': 'error',
		'nurodev/cloudflare/require-test-secrets': 'error',
		'nurodev/cloudflare/workflows/no-io-outside-step': 'error',
		'nurodev/cloudflare/workflows/no-long-step-timeout': 'error',
		'nurodev/drizzle/prefer-dot-notation-queries': 'error',
		'nurodev/drizzle/require-snake-case-table': 'error',
		'nurodev/hono/prefer-chained-routes': 'error',
		'nurodev/hono/require-kebab-case-route': 'error',
		'nurodev/no-em-dash': 'error',
		'nurodev/no-interpolated-sql': 'error',
		'nurodev/no-random-token': 'error',
		'nurodev/no-restricted-export-imports': [
			'error',
			{
				restrictions: [
					{
						export: './client',
						message: `A client runs in a browser, where zod is most of the bundle. Validate with a hand-written check instead.`,
						pattern: '^zod(/|$)',
					},
				],
			},
		],
		'nurodev/no-timing-unsafe-compare': 'error',
		'nurodev/oxlint/require-disable-reason': 'error',
		'nurodev/oxlint/require-group-prefix': 'error',
		'nurodev/oxlint/require-rule-off-reason': 'error',
		'nurodev/prefer-import-attributes': 'error',
		'nurodev/prefer-multiline-objects': 'error',
		'nurodev/require-constant-case': 'error',
		'nurodev/require-dedent-language': 'error',
		'nurodev/require-export-jsdoc': 'error',
		'nurodev/require-file-suffix': [
			'error',
			{
				suffixes: [
					{
						folder: 'schemas',
						suffix: 'schema',
					},
					{
						folder: 'src/workers',
						suffix: 'worker',
					},
					{
						folder: 'src/workflows',
						suffix: 'workflow',
					},
				],
			},
		],
		'nurodev/require-todo-owner': 'error',
		'nurodev/result/no-promise-catch': 'error',
		'nurodev/result/no-throw': 'error',
		'nurodev/result/no-try-catch': 'error',
		'nurodev/result/no-unsafe-fetch': 'error',
		'nurodev/result/no-unsafe-json-parse': 'error',
		'nurodev/result/no-unwrap': 'error',
		'nurodev/result/prefer-match': 'error',
		'nurodev/result/prefer-tagged-errors': 'error',
		'nurodev/schema/no-throwing-parse': 'error',
		'nurodev/schema/prefer-inferred-schema-type': 'error',
		'nurodev/schema/require-schema-suffix': 'error',
		'nurodev/schema/require-schemas-folder': 'error',
		'nurodev/test/no-await-in-expect': 'error',
		'nurodev/test/prefer-named-test-cases': 'error',
		'nurodev/test/require-expect-matcher': 'error',
		'nurodev/test/require-throw-message': 'error',
		'nurodev/typescript/no-interface-prefix': 'error',
		'nurodev/typescript/prefer-json-type-argument': 'error',
		'oxc/branches-sharing-code': 'error',
		'promise/no-new-statics': 'error',
		'react/no-array-index-key': 'error',
		// The automatic JSX runtime needs no `React` import.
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
		// It reports a grouped name such as `nurodev/oxlint/require-disable-reason` as naming no rule. That rule checks this instead.
		'unicorn/no-abusive-eslint-disable': 'off',
		'unicorn/no-lonely-if': 'error',
		'unicorn/no-nested-ternary': 'error',
		'unicorn/no-single-promise-in-promise-methods': 'error',
		'unicorn/no-unnecessary-await': 'error',
		'unicorn/numeric-separators-style': [
			'error',
			{
				binary: {
					onlyIfContainsSeparator: true,
				},
				hexadecimal: {
					onlyIfContainsSeparator: true,
				},
				number: {
					groupLength: 3,
					minimumDigits: 4,
				},
				octal: {
					onlyIfContainsSeparator: true,
				},
			},
		],
		'unicorn/prefer-node-protocol': 'error',
		// Only really used for scripts now, which most runtimes now support.
		'unicorn/prefer-top-level-await': 'off',
		'unicorn/switch-case-braces': 'error',
		'vite-plus/prefer-vite-plus-imports': 'error',
	},
} satisfies OxlintConfig;
