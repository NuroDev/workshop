import { preferNamedTestCases } from '#/oxlint/rules/test/prefer-named-test-cases.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/prefer-named-test-cases', preferNamedTestCases, {
	invalid: [
		{
			code: /* javascript */ `it.for([[1, 2], [3, 4]])('doubles a number', ([input, expected], { expect }) => { expect(double(input)).toBe(expected); });`,
			errors: [{ messageId: 'preferNamedTestCases' }],
			name: 'cases written as tuples',
		},
		{
			code: /* javascript */ `it.for(cases)('doubles a number', ([input, expected], { expect }) => { expect(double(input)).toBe(expected); });`,
			errors: [{ messageId: 'preferNamedTestCases' }],
			name: 'a callback that destructures a tuple',
		},
		{
			code: /* javascript */ `it.for([{ input: 1 }])('doubles %s', ({ input }, { expect }) => { expect(double(input)).toBe(2); });`,
			errors: [{ messageId: 'preferNamedPlaceholder' }],
			name: 'a positional placeholder in the title',
		},
		{
			code: /* javascript */ `test.each([[1, 2]])('doubles %i to %i', (input, expected) => {});`,
			errors: [
				{ messageId: 'preferNamedTestCases' },
				{ messageId: 'preferNamedPlaceholder' },
			],
			name: 'tuples and positional placeholders together',
		},
		{
			code: /* javascript */ `describe.skip.each([['a', 1]])('group', (name, value) => {});`,
			errors: [{ messageId: 'preferNamedTestCases' }],
			name: 'a table behind a modifier',
		},
		{
			code: /* javascript */ `it.for(cases)('doubles a number', function ([input, expected], { expect }) { expect(double(input)).toBe(expected); });`,
			errors: [{ messageId: 'preferNamedTestCases' }],
			name: 'a function expression that destructures a tuple',
		},
	],
	valid: [
		{
			code: /* javascript */ `it.for([{ expected: 2, input: 1 }])('doubles $input', ({ expected, input }, { expect }) => { expect(double(input)).toBe(expected); });`,
			name: 'cases with named properties',
		},
		{
			code: /* javascript */ `it.for(cases)('doubles $input', ({ expected, input }, { expect }) => { expect(double(input)).toBe(expected); });`,
			name: 'cases held in a variable',
		},
		{
			code: /* javascript */ `it.for([{ rate: 50 }])('keeps 50% of $rate', ({ rate }) => {});`,
			name: 'a percent sign that is not a placeholder',
		},
		{
			code: /* javascript */ `it('reads %s literally', () => {});\nitems.each([[1, 2]])('%s', () => {});`,
			name: 'a test that is not a table, and a table of another object',
		},
		{
			code: /* javascript */ `it.skipIf(isCI)('reads %s literally', () => {});`,
			name: 'a conditional test that is not a table',
		},
		{
			code: /* javascript */ `it.for(cases)('doubles $input', testDouble);`,
			name: 'a test function held in a variable',
		},
	],
});
