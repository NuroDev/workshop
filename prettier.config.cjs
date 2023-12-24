// @ts-check

/** @type {import("prettier").Config} */
const config = {
	arrowParens: 'always',
	bracketSpacing: true,
	jsxBracketSameLine: true,
	overrides: [
		{
			files: '*.astro',
			options: {
				parser: 'astro',
			},
		},
	],
	plugins: [require.resolve('prettier-plugin-astro')],
	printWidth: 100,
	semi: true,
	singleQuote: true,
	tabWidth: 4,
	trailingComma: 'all',
	useTabs: true,
};

module.exports = Object.assign({}, require('prettier-config-standard'), config);
