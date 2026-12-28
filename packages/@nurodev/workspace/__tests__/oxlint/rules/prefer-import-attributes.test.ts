import { preferImportAttributes } from '#/oxlint/rules/prefer-import-attributes.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERRORS = [
	{
		messageId: 'preferImportAttributes',
	},
];

ruleTester.run('prefer-import-attributes', preferImportAttributes, {
	invalid: [
		{
			code: dedent /* javascript */ `
				import data from './data.json';
			`,
			errors: ERRORS,
			name: 'a default import',
			output: dedent /* javascript */ `
				import data from './data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				import './data.json'
				run();
			`,
			errors: ERRORS,
			name: 'a side-effect import without a semicolon',
			output: dedent /* javascript */ `
				import './data.json' with { type: 'json' }
				run();
			`,
		},
		{
			code: dedent /* javascript */ `
				import data from 'https://example.com/data.json';
			`,
			errors: ERRORS,
			name: 'a URL',
			output: dedent /* javascript */ `
				import data from 'https://example.com/data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				import data from './data.json' with {};
			`,
			errors: ERRORS,
			name: 'an empty `with` clause',
			output: dedent /* javascript */ `
				import data from './data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				export { default } from './data.json';
			`,
			errors: ERRORS,
			name: 'a named re-export',
			output: dedent /* javascript */ `
				export { default } from './data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				export { default } from './data.json' with {};
			`,
			errors: ERRORS,
			name: 'a named re-export with an empty `with` clause',
			output: dedent /* javascript */ `
				export { default } from './data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				export * as data from './data.json';
			`,
			errors: ERRORS,
			name: 'a re-export of everything',
			output: dedent /* javascript */ `
				export * as data from './data.json' with { type: 'json' };
			`,
		},
		{
			code: dedent /* javascript */ `
				const data = await import('./data.json');
			`,
			errors: ERRORS,
			name: 'a dynamic import',
			output: dedent /* javascript */ `
				const data = await import('./data.json', { with: { type: 'json' } });
			`,
		},
		{
			code: dedent /* javascript */ `
				const data = await import('./data.json',);
			`,
			errors: ERRORS,
			name: 'a dynamic import with a trailing comma',
			output: dedent /* javascript */ `
				const data = await import('./data.json', { with: { type: 'json' } });
			`,
		},
		{
			code: dedent /* javascript */ `
				const data = await import(('./data.json'));
			`,
			errors: ERRORS,
			name: 'a dynamic import with a parenthesized specifier',
			output: dedent /* javascript */ `
				const data = await import(('./data.json'), { with: { type: 'json' } });
			`,
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import data from './data.json' with { type: 'json' };
				export { default } from './data.json' with { type: 'json' };
				export * as all from './data.json' with { type: 'json' };
				await import('./data.json', { with: { type: 'json' } });
			`,
			name: 'the `json` attribute',
		},
		{
			code: dedent /* javascript */ `
				import text from './data.json' with { type: 'text' };
				await import('./data.json', options);
			`,
			name: 'another attribute or second argument',
		},
		{
			code: dedent /* javascript */ `
				import raw from './data.json?raw';
				export { default } from './data.json?url';
				await import('./data.json?raw');
			`,
			name: 'a Vite query',
		},
		{
			code: dedent /* javascript */ `
				import a from './data.ts';
				export { b } from './json';
				export * from './data.json5';
				await import('./styles.css');
			`,
			name: 'a file that is not JSON',
		},
		{
			code: dedent /* javascript */ `
				await import(path);
				await import(\`./\${name}.json\`);
			`,
			name: 'a specifier that is not a string literal',
		},
		{
			code: dedent /* javascript */ `
				export const path = './data.json';
				export { path as other };
			`,
			name: 'an export without a source',
		},
		{
			code: dedent /* typescript */ `
				import type data from './data.json';
				export type { default } from './data.json';
				export type * from './data.json';
			`,
			filename: 'example.ts',
			name: 'a type-only import or export',
		},
	],
});
