import cloudflare from '@cloudflare/oxlint-config/vite-plus';
import type { OxfmtConfig } from 'vite-plus/fmt';
import type { OxlintConfig } from 'vite-plus/lint';

// TODO(@nurodev): Study all new added properties
export const oxfmt = {
	arrowParens: 'always',
	astro: true,
	bracketSameLine: true,
	bracketSpacing: true,
	endOfLine: 'lf',
	ignorePatterns: [
		'.agents/skills/**',
		'.astro/**/*',
		'.cloudflare/**/*',
		'dist/**/*',
		'node_modules/**/*',
		'pnpm-lock.yaml',
		'skills-lock.json',
	],
	jsxSingleQuote: true,
	jsdoc: true,
	overrides: [
		{
			files: ['**/*.astro'],
			options: {
				astro: true,
			},
		},
	],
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
} satisfies OxfmtConfig;

export const oxlint = {
	env: cloudflare.env,
	extends: cloudflare.extends,
	ignorePatterns: [...cloudflare.ignorePatterns],
} satisfies OxlintConfig;
