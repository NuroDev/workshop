import { requireGroupPrefix } from '#/oxlint/rules/oxlint/require-group-prefix.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('oxlint/require-group-prefix', requireGroupPrefix, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'id-length': 'off',
					},
				};
			`,
			errors: [
				{
					data: {
						name: 'id-length',
					},
					messageId: 'requireGroupPrefix',
				},
			],
			filename: 'oxlint.ts',
			name: 'a quoted rule with no plugin',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						curly: 'error',
					},
				};
			`,
			errors: [
				{
					data: {
						name: 'curly',
					},
					messageId: 'requireGroupPrefix',
				},
			],
			filename: 'oxlint.ts',
			name: 'an unquoted rule with no plugin',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'max-params': [
							'error',
							{
								max: 3,
							},
						],
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule with options and no plugin',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					overrides: [
						{
							files: ['**/*.test.ts'],
							rules: {
								'max-nested-callbacks': 'off',
							},
						},
					],
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule with no plugin in an override',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'eslint/curly': 'error',
						'no-var': 'warn',
					},
				};
			`,
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule with no plugin beside one that has it',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'eslint/id-length': 'off',
						'typescript/array-type': [
							'error',
							{
								default: 'generic',
							},
						],
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'rules that name their plugin',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						'nurodev/oxlint/require-group-prefix': 'error',
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'a rule in a group of a plugin',
		},
		{
			code: dedent /* javascript */ `
				const form = {
					rules: {
						required: true,
						email: 'strict',
						length: [1, 2],
					},
				};
			`,
			filename: 'form.ts',
			name: 'a `rules` object whose values are not severities',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					other: {
						curly: 'error',
					},
					rules: [
						{
							curly: 'error',
						},
					],
				};
			`,
			filename: 'oxlint.ts',
			name: 'an object that is not the value of a `rules` key',
		},
		{
			code: dedent /* javascript */ `
				const config = {
					rules: {
						[name]: 'error',
						...shared,
					},
				};
			`,
			filename: 'oxlint.ts',
			name: 'a computed rule name and a spread',
		},
	],
});
