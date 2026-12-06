import { availableParallelism } from 'node:os';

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
		globals: {
			Astro: 'readonly',
		},
		ignorePatterns: installedSkillPaths,
		jsPlugins: [
			'./rules/plugin.mjs',
			{
				name: 'vite-plus',
				specifier: 'vite-plus/oxlint-plugin',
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
			'unicorn/filename-case': [
				'error',
				{
					case: 'kebabCase',
				},
			],
			'unicorn/no-lonely-if': 'error',
			'unicorn/no-nested-ternary': 'error',
			'unicorn/prefer-node-protocol': 'error',
			'unicorn/switch-case-braces': 'error',
			'vite-plus/prefer-vite-plus-imports': 'error',
		},
	},
	run: {
		tasks: {
			'repo:check': {
				command: 'vp check',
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
		// Keep forked workers below Node's shared output-stream listener limit,
		// and no more than the machine has cores.
		maxWorkers: Math.min(10, availableParallelism()),
		projects: [
			'packages/@discord/listener',
			'packages/@result/fetch',
			'packages/@vlr-gg/parser',
			'packages/@vlr-gg/vlr-client',
			'packages/@workers/utils',
			'workers/cf-careers-forwarder',
			'workers/site',
			'workers/syno-registry',
			'workers/valor',
		],
		silent: 'passed-only',
	},
});
