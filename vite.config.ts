import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import { defineConfig } from 'vite-plus';

import skillsLock from './skills-lock.json';

const installedSkillPaths = Object.keys(skillsLock.skills).map(
	(skill) => `.agents/skills/${skill}/**`,
);

// Keep Wrangler errors visible without repeated secret-source notices.
process.env.WRANGLER_LOG ??= 'error';

export default defineConfig({
	fmt: {
		arrowParens: 'always',
		bracketSameLine: true,
		bracketSpacing: true,
		endOfLine: 'lf',
		ignorePatterns: [
			...installedSkillPaths,
			'.astro/**/*',
			'.cloudflare/**/*',
			'.wrangler/',
			'dist/**/*',
			'node_modules/**/*',
			'**/fixtures/html/snapshots/**',
			'pnpm-lock.yaml',
			'skills-lock.json',
		],
		jsxSingleQuote: true,
		overrides: [{ files: ['**/*.astro'], options: { astro: true } }],
		printWidth: 90,
		semi: true,
		singleAttributePerLine: true,
		singleQuote: true,
		sortImports: true,
		sortTailwindcss: {
			functions: ['clsx', 'cn', 'cva'],
		},
		tabWidth: 4,
		trailingComma: 'all',
		useTabs: true,
	},
	lint: {
		categories: {
			correctness: 'error',
			suspicious: 'warn',
		},
		env: cloudflare.env,
		extends: [cloudflare],
		globals: {
			Astro: 'readonly',
		},
		ignorePatterns: [...cloudflare.ignorePatterns, ...installedSkillPaths],
		jsPlugins: [
			'./rules/plugin.mjs',
			'./rules/workflows.mjs',
			{
				name: 'vite-plus',
				specifier: 'vite-plus/oxlint-plugin',
			},
		],
		overrides: [
			{
				// The cf config imports its Worker entrypoint as a namespace.
				files: ['**/cloudflare.config.ts'],
				rules: {
					'import/no-namespace': 'off',
				},
			},
			{
				// The listener marks its runtime hooks deprecated for consumers, not for its own classes.
				files: ['packages/@discord/listener/src/**'],
				rules: {
					'typescript/no-deprecated': 'off',
				},
			},
			{
				files: ['workers/site/**'],
				rules: {
					// Preact and Satori accept HTML attribute names that React rejects.
					'react/no-unknown-property': [
						'error',
						{
							ignore: ['class', 'crossorigin', 'referrerpolicy', 'tw'],
						},
					],
				},
			},
			{
				// STYLE_GUIDE allows PascalCase for framework component files.
				files: ['workers/site/src/components/**', 'workers/site/src/layouts/**'],
				rules: {
					'unicorn/filename-case': [
						'error',
						{
							cases: {
								kebabCase: true,
								pascalCase: true,
							},
						},
					],
				},
			},
			{
				files: ['**/__tests__/**'],
				rules: {
					// Tests narrow Result unions with `if` before asserting on the variant.
					'vitest/no-conditional-expect': 'off',
					// `vi.fn(impl)` already infers its type, and bare stubs are only asserted on.
					'vitest/require-mock-type-parameters': 'off',
					// Pinning Zod's error wording would couple tests to the library's messages.
					'vitest/require-to-throw-message': 'off',
					// Vitest's `expect(value, message)` takes a second argument.
					'vitest/valid-expect': [
						'error',
						{
							maxArgs: 2,
						},
					],
					// Drift tests name suites after their page manifests.
					'vitest/valid-title': [
						'error',
						{
							ignoreTypeOfDescribeName: true,
						},
					],
				},
			},
		],
		plugins: ['import', 'jsx-a11y', 'node', 'oxc', 'react', 'typescript'],
		rules: {
			'@typescript-eslint/no-deprecated': 'warn',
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
			'bombshell-dev/require-export-jsdoc': 'warn',
			'consistent-generic-constructors': 'warn',
			'consistent-type-definitions': ['warn', 'interface'],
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
			'id-length': 'off',
			'import/no-commonjs': 'error',
			'import/no-named-export': 'off',
			'import/no-unassigned-import': 'off',
			'jsx-a11y/control-has-associated-label': 'off',
			'jsx-a11y/no-autofocus': 'off',
			'max-params': [
				'error',
				{
					max: 3,
				},
			],
			'max-statements': 'off',
			// STYLE_GUIDE bans `console.log`; Workers Logs collect the other levels.
			'no-console': [
				'error',
				{
					allow: ['debug', 'error', 'info', 'warn'],
				},
			],
			'no-default-export': 'off',
			'no-else-return': 'error',
			'no-inferrable-types': 'error',
			'no-magic-numbers': 'off',
			'no-param-reassign': 'error',
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							message:
								'Use File URLs (`new URL()`) instead. Only use `fileURLToPath()` at third-party module boundaries.',
							name: 'node:path',
						},
						{
							message:
								'Use File URLs (`new URL()`) instead. Only use `fileURLToPath()` at third-party module boundaries.',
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
			'no-ternary': 'off',
			'no-underscore-dangle': 'off',
			'no-unnecessary-template-expression': 'error',
			'no-var': 'error',
			'node/no-path-concat': 'error',
			'prefer-as-const': 'error',
			'prefer-const': 'error',
			'prefer-enum-initializers': 'error',
			'prefer-object-spread': 'off',
			'prefer-template': 'warn',
			// Assertions are narrowed by 'typescript/no-unsafe-type-assertion', which is also off.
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
			'react/react-in-jsx-scope': 'off',
			'react/self-closing-comp': 'error',
			'sort-imports': 'off',
			'sort-keys': 'warn',
			'triple-slash-reference': 'off',
			'typescript/consistent-type-imports': 'error',
			'typescript/explicit-function-return-type': [
				'warn',
				{
					allowExpressions: true,
				},
			],
			// Astro types `App.Locals` by extending an interface through declaration merging.
			'typescript/no-empty-object-type': [
				'error',
				{
					allowInterfaces: 'with-single-extends',
				},
			],
			// Narrowing every DOM, fixture, and mock assertion would be a large rewrite.
			'typescript/no-unsafe-type-assertion': 'off',
			'unicorn/filename-case': [
				'error',
				{
					case: 'kebabCase',
				},
			],
			'unicorn/no-lonely-if': 'error',
			'unicorn/no-nested-ternary': 'error',
			// Its defaults strip the repo's `1_000` separators and split hex signatures and colours.
			'unicorn/numeric-separators-style': 'off',
			'unicorn/prefer-node-protocol': 'error',
			'unicorn/switch-case-braces': 'error',
			'vite-plus/prefer-vite-plus-imports': 'error',
			'workflows/deterministic-replay': 'error',
		},
	},
	run: {
		tasks: {
			'repo:check': {
				// Type-aware lint rules need built workspace packages and generated types.
				command: 'vp run -r task:typecheck && vp check',
			},
			'repo:format': {
				cache: false,
				command: 'vp fmt',
			},
			'repo:lint': {
				cache: false,
				command: 'vp lint --fix',
			},
			'repo:test': {
				cache: false,
				command: 'vp test run',
			},
		},
	},
	test: {
		// Keep forked workers below Node's shared output-stream listener limit.
		maxWorkers: 10,
		projects: [
			'packages/@discord/listener',
			'packages/@result/fetch',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'rules',
			'workers/cf-careers-forwarder',
			'workers/site',
			'workers/syno-registry',
			'workers/valor',
		],
		silent: 'passed-only',
	},
});
