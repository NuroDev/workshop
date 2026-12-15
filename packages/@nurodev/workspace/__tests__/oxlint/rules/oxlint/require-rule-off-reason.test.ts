import { it } from 'vite-plus/test';

import { requireRuleOffReason } from '#/oxlint/rules/oxlint/require-rule-off-reason.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/oxlint/require-rule-off-reason']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({
				'nurodev/oxlint/require-rule-off-reason': 'off',
			}),
		}),
	);
});
ruleTester.run('oxlint/require-rule-off-reason', requireRuleOffReason, {
	invalid: [
		{
			code: "const config = { rules: { 'no-console': 'off' } };",
			errors: [{ messageId: 'requireRuleOffReason' }],
			filename: 'oxlint.ts',
			name: 'a rule turned off with no comment',
		},
		{
			code: "const config = { rules: { 'max-params': ['off', { max: 3 }] } };",
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off with options',
		},
		{
			code: "const config = { rules: { 'no-console': 'off', // Workers log to the console.\n } };",
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a comment that trails the rule',
		},
		{
			code: "const config = { rules: {\n// Workers log to the console.\n'no-console': 'off',\n'no-var': 'off' } };",
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule that follows an explained one',
		},
		{
			code: "const config = { overrides: [{ files: ['**/*.test.ts'], rules: { curly: 'off' } }] };",
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off in an override',
		},
		{
			code: "const config = { 'rules': { curly: 'off' } };",
			errors: 1,
			filename: 'oxlint.ts',
			name: 'a rule turned off under a quoted `rules` key',
		},
	],
	valid: [
		{
			code: "const config = { rules: {\n// Workers log to the console.\n'no-console': 'off' } };",
			filename: 'oxlint.ts',
			name: 'a line comment above the rule',
		},
		{
			code: "const config = { rules: { /* Workers log to the console. */ 'max-params': ['off'] } };",
			filename: 'oxlint.ts',
			name: 'a block comment before the rule',
		},
		{
			code: "const config = { rules: { 'no-console': 'error', 'no-var': ['warn'], 'max-params': [], curly: level } };",
			filename: 'oxlint.ts',
			name: 'rules that are on',
		},
		{
			code: "const input = { autocomplete: 'off' }; const options = { rules: 'off' };",
			filename: 'form.ts',
			name: 'an `off` that is not a rule severity',
		},
		{
			code: "const config = { rules: [{ curly: 'off' }], [rules]: { curly: 'off' }, other: { curly: 'off' } };",
			filename: 'oxlint.ts',
			name: 'an object that is not the value of a `rules` key',
		},
		{
			code: "const config = { rules: merge({ curly: 'off' }) };",
			filename: 'oxlint.ts',
			name: 'a `rules` key whose value only contains the object',
		},
	],
});
