import { requireDedentLanguage } from '#/oxlint/rules/require-dedent-language.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-dedent-language', requireDedentLanguage, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const code = dedent\`run();\`;
			`,
			errors: [
				{
					messageId: 'requireDedentLanguage',
				},
			],
			name: 'a template with no comment',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /**/ \`run();\`;
			`,
			errors: 1,
			name: 'an empty comment',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent // typescript
					\`run();\`;
			`,
			errors: 1,
			name: 'a line comment',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /* the code to lint */ \`run();\`;
			`,
			errors: 1,
			name: 'a comment of several words',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /*typescript*/ \`run();\`;
			`,
			errors: 1,
			name: 'a language with no space inside the comment markers',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /* TypeScript */ \`run();\`;
			`,
			errors: 1,
			name: 'a language that is not lowercase',
		},
		{
			code: dedent /* javascript */ `
				const code = /* typescript */ dedent\`run();\`;
			`,
			errors: 1,
			name: 'a language before the tag',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /* typescript */ /* the code to lint */ \`run();\`;
			`,
			errors: 1,
			name: 'a language that is not the comment closest to the template',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const code = dedent /* typescript */ \`run();\`;
				const header = dedent /* c++ */ \`#include <vector>\`;
			`,
			name: 'a language',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent /* typescript */\`run();\`;
			`,
			name: 'a language with no space before the template',
		},
		{
			code: dedent /* javascript */ `
				const query = sql\`SELECT 1\`;
				const code = testing.dedent\`run();\`;
			`,
			name: 'a template with another tag',
		},
		{
			code: dedent /* javascript */ `
				const code = dedent(strings);
				const name = \`run\`;
			`,
			name: 'a call, and a template with no tag',
		},
	],
});
