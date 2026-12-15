import { it } from 'vite-plus/test';

import { noEmDash } from '#/oxlint/rules/no-em-dash.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const EM_DASH = '\u2014';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-em-dash']).toBe('error');
});

ruleTester.run('no-em-dash', noEmDash, {
	invalid: [
		{
			code: `// Fast ${EM_DASH} and correct.\nconst a = 1;`,
			errors: [{ column: 8, endColumn: 9, line: 1, messageId: 'noEmDash' }],
			filename: 'prose.ts',
			name: 'a comment',
		},
		{
			code: `const a = 'fast ${EM_DASH} and correct';`,
			errors: 1,
			filename: 'prose.ts',
			name: 'a string',
		},
		{
			code: `const a = \`one ${EM_DASH} two\`;\n/** Three ${EM_DASH} four. */\nconst b = 2;`,
			errors: [
				{ line: 1, messageId: 'noEmDash' },
				{ line: 2, messageId: 'noEmDash' },
			],
			filename: 'prose.ts',
			name: 'each em dash in a file',
		},
	],
	valid: [
		{
			code: "// Fast, and correct - mostly.\nconst a = 'one – two';",
			filename: 'prose.ts',
			name: 'a hyphen and an en dash',
		},
		{
			code: String.raw`const EM_DASH = /\u2014/u;`,
			filename: 'prose.ts',
			name: 'an escape sequence for an em dash',
		},
	],
});
