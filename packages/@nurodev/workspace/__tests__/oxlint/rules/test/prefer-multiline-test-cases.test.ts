import { preferMultilineTestCases } from '#/oxlint/rules/test/prefer-multiline-test-cases.ts';
import { dedent, ruleTester } from '#/tests/oxlint/rule-tester.ts';

const COMPACT_TABLE = dedent /* javascript */ `
	it.for([
		{ expected: 2, input: 1 },
		{ expected: 4, input: 2 },
	])('doubles $input', ({ expected, input }, { expect }) => {
		expect(double(input)).toBe(expected);
	});
`;

const MIXED_TABLE = dedent /* javascript */ `
	it.for([
		{
			expected: 2,
			input: 1,
		},
		{ expected: 4, input: 2 },
	])('doubles $input', ({ expected, input }, { expect }) => {
		expect(double(input)).toBe(expected);
	});
`;

const MODIFIED_TABLE = dedent /* javascript */ `
	describe.skip.each([
		{ expected: 2, input: 1 },
	])('doubles $input', ({ expected, input }, { expect }) => {
		expect(double(input)).toBe(expected);
	});
`;

const LONGEST_TABLE = dedent /* javascript */ `
	it.for([
		{ expected: 2, input: 1 },
		{ expected: 4, input: 2 },
		{ expected: 6, input: 3 },
		{ expected: 8, input: 4 },
		{ expected: 10, input: 5 },
		{ expected: 12, input: 6 },
		{ expected: 14, input: 7 },
		{ expected: 16, input: 8 },
	])('doubles $input', ({ expected, input }, { expect }) => {
		expect(double(input)).toBe(expected);
	});
`;

/**
 * Breaks the line after the `{` of each compact case. `dedent` cannot express this
 * output, because the fix leaves the indentation of the new line to the formatter.
 */
function breakCases(table: string): string {
	return table.replaceAll('{ expected:', '{\n expected:');
}

ruleTester.run('test/prefer-multiline-test-cases', preferMultilineTestCases, {
	invalid: [
		{
			code: COMPACT_TABLE,
			errors: [
				{
					messageId: 'preferMultilineTestCases',
				},
				{
					messageId: 'preferMultilineTestCases',
				},
			],
			name: 'compact cases',
			output: breakCases(COMPACT_TABLE),
		},
		{
			code: MIXED_TABLE,
			errors: [
				{
					messageId: 'preferMultilineTestCases',
				},
			],
			name: 'only the compact case of a mixed table',
			output: breakCases(MIXED_TABLE),
		},
		{
			code: MODIFIED_TABLE,
			errors: [
				{
					messageId: 'preferMultilineTestCases',
				},
			],
			name: 'a table behind a modifier',
			output: breakCases(MODIFIED_TABLE),
		},
		{
			code: LONGEST_TABLE,
			errors: 8,
			name: 'a table of exactly 8 cases',
			output: breakCases(LONGEST_TABLE),
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				it.for([
					{ expected: 2, input: 1 },
					{ expected: 4, input: 2 },
					{ expected: 6, input: 3 },
					{ expected: 8, input: 4 },
					{ expected: 10, input: 5 },
					{ expected: 12, input: 6 },
					{ expected: 14, input: 7 },
					{ expected: 16, input: 8 },
					{ expected: 18, input: 9 },
				])('doubles $input', ({ expected, input }, { expect }) => {
					expect(double(input)).toBe(expected);
				});
			`,
			name: 'a table of 9 cases',
		},
		{
			code: dedent /* javascript */ `
				it.for([
					{
						expected: 2,
						input: 1,
					},
					{
						expected: 4,
						input: 2,
					},
				])('doubles $input', ({ expected, input }, { expect }) => {
					expect(double(input)).toBe(expected);
				});
			`,
			name: 'cases with one property per line',
		},
		{
			code: dedent /* javascript */ `
				it.for([{ input: 1 }, { input: 2 }])('doubles $input', ({ input }) => {});
			`,
			name: 'cases with a single property',
		},
		{
			code: dedent /* javascript */ `
				it.for(['a', 'b'])('accepts a letter', (letter) => {});
			`,
			name: 'cases that are not objects',
		},
		{
			code: dedent /* javascript */ `
				items.for([
					{ expected: 2, input: 1 },
				])('doubles $input', ({ expected, input }, { expect }) => {
					expect(double(input)).toBe(expected);
				});
			`,
			name: 'a table of another object',
		},
		{
			code: dedent /* javascript */ `
				const cases = [{ expected: 2, input: 1 }];
				it.for(cases)('doubles $input', ({ expected, input }) => {});
			`,
			name: 'cases held in a variable',
		},
	],
});
