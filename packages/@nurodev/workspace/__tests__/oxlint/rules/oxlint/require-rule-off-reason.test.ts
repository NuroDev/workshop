import { requireRuleOffReason } from '#/oxlint/rules/oxlint/require-rule-off-reason.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('oxlint/require-rule-off-reason', requireRuleOffReason, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'no-console': 'off',
					},
				};
			`,
			errors: [
				{
					messageId: 'requireRuleOffReason',
				},
			],
			filename: 'oxlint.ts',
			name: 'a rule turned off with no comment',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'max-params': [
							'off',
							{
								max: 3,
							},
						],
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off with options',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'no-console': 'off', // Workers log to the console.
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a comment that trails the rule',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						// Workers log to the console.
						'no-console': 'off',
						'no-var': 'off',
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule that follows an explained one',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					overrides: [
						{
							files: ['**/*.test.ts'],
							rules: {
								curly: 'off',
							},
						},
					],
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off in an override',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					'rules': {
						curly: 'off',
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off under a quoted `rules` key',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						// Workers log to the console.
						'no-console': 'off',
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'a line comment above the rule',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						/* Workers log to the console. */ 'max-params': ['off'],
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'a block comment before the rule',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'no-console': 'error',
						'no-var': ['warn'],
						'max-params': [],
						curly: level,
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'rules that are on',
		},
		{
			code: dedent /* javascript */ `
				const input = {
					autocomplete: 'off',
				};
				const options = {
					rules: 'off',
				};
			`,
			filename: 'form.ts',
			name: 'an `off` that is not a rule severity',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: [
						{
							curly: 'off',
						},
					],
					[rules]: {
						curly: 'off',
					},
					other: {
						curly: 'off',
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'an object that is not the value of a `rules` key',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: merge({
						curly: 'off',
					}),
				};
			`,
			filename: 'oxlint.ts',
			name: 'a `rules` key whose value only contains the object',
		},
	],
});
