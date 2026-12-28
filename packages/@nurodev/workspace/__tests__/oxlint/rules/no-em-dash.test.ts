import { noEmDash } from '#/oxlint/rules/no-em-dash.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const EM_DASH = '\u2014';

ruleTester.run('no-em-dash', noEmDash, {
	invalid: [
		{
			code: dedent /* javascript */ `
				// Fast ${EM_DASH} and correct.
				const a = 1;
			`,
			errors: [
				{
					column: 8,
					endColumn: 9,
					line: 1,
					messageId: 'noEmDash',
				},
			],
			filename: 'prose.ts',
			name: 'a comment',
		},
		{
			code: dedent /* javascript */ `
				const a = 'fast ${EM_DASH} and correct';
			`,
			errors: 1,
			filename: 'prose.ts',
			name: 'a string',
		},
		{
			code: dedent /* javascript */ `
				const a = \`one ${EM_DASH} two\`;
				/** Three ${EM_DASH} four. */
				const b = 2;
			`,
			errors: [
				{
					line: 1,
					messageId: 'noEmDash',
				},
				{
					line: 2,
					messageId: 'noEmDash',
				},
			],
			filename: 'prose.ts',
			name: 'each em dash in a file',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				// Fast, and correct - mostly.
				const a = 'one – two';
			`,
			filename: 'prose.ts',
			name: 'a hyphen and an en dash',
		},
		{
			code: dedent /* javascript */ `
				const EM_DASH = /\\u2014/u;
			`,
			filename: 'prose.ts',
			name: 'an escape sequence for an em dash',
		},
	],
});
