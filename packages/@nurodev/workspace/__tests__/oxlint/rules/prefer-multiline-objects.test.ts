import { preferMultilineObjects } from '#/oxlint/rules/prefer-multiline-objects.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const COMPACT_ARGUMENT = `const calls = mockTailscale({ spks: SPKS });`;

const COMPACT_SPREAD = `const options = { ...defaults };`;

const NESTED_OBJECTS = `const task = { options: { coverage: true } };`;

const MIXED_ARRAY = dedent /* javascript */ `
	const cases = [
		{
			expected: 2,
			input: 1,
		},
		{ expected: 4, input: 2 },
	];
`;

const LONGEST_ARRAY = dedent /* javascript */ `
	const cases = [
		{ expected: 2, input: 1 },
		{ expected: 4, input: 2 },
		{ expected: 6, input: 3 },
		{ expected: 8, input: 4 },
		{ expected: 10, input: 5 },
		{ expected: 12, input: 6 },
		{ expected: 14, input: 7 },
		{ expected: 16, input: 8 },
	];
`;

const EXPANDED_ELEMENT = dedent /* javascript */ `
	const cases = [
		{
			input: 1,
			options: { coverage: true },
		},
		{ input: 2 },
		{ input: 3 },
		{ input: 4 },
		{ input: 5 },
		{ input: 6 },
		{ input: 7 },
		{ input: 8 },
		{ input: 9 },
	];
`;

/**
 * Breaks the line after each `{` that a space follows. `dedent` cannot express this
 * output, because the fix leaves the indentation of the new line to the formatter.
 */
function breakObjects(code: string): string {
	return code.replaceAll('{ ', '{\n ');
}

ruleTester.run('prefer-multiline-objects', preferMultilineObjects, {
	invalid: [
		{
			code: COMPACT_ARGUMENT,
			errors: [
				{
					messageId: 'preferMultilineObjects',
				},
			],
			name: 'a call argument with a single property',
			output: breakObjects(COMPACT_ARGUMENT),
		},
		{
			code: COMPACT_SPREAD,
			errors: 1,
			name: 'an object that only spreads another',
			output: breakObjects(COMPACT_SPREAD),
		},
		{
			code: NESTED_OBJECTS,
			errors: 2,
			name: 'nested objects, both in one pass',
			output: breakObjects(NESTED_OBJECTS),
		},
		{
			code: MIXED_ARRAY,
			errors: 1,
			name: 'only the compact element of a mixed array',
			output: breakObjects(MIXED_ARRAY),
		},
		{
			code: LONGEST_ARRAY,
			errors: 8,
			name: 'the elements of an array of exactly 8',
			output: breakObjects(LONGEST_ARRAY),
		},
		{
			code: EXPANDED_ELEMENT,
			errors: 1,
			name: 'a compact object nested in an expanded element of an array of 9',
			output: EXPANDED_ELEMENT.replace('{ coverage', '{\n coverage'),
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const cases = [
					{ expected: 2, input: 1 },
					{ expected: 4, input: 2 },
					{ expected: 6, input: 3 },
					{ expected: 8, input: 4 },
					{ expected: 10, input: 5 },
					{ expected: 12, input: 6 },
					{ expected: 14, input: 7 },
					{ expected: 16, input: 8 },
					{ expected: 18, input: 9, options: [{ coverage: true }] },
				];
			`,
			name: 'compact elements of an array of 9, with what they nest',
		},
		{
			code: dedent /* javascript */ `
				const calls = mockTailscale({
					spks: SPKS,
				});
			`,
			name: 'an object with one property per line',
		},
		{
			code: `const options = {};`,
			name: 'an empty object',
		},
		{
			code: `const { expected, input } = testCase;`,
			name: 'a destructuring pattern',
		},
		{
			code: `type Options = { coverage: boolean };`,
			filename: 'options.ts',
			name: 'a type literal',
		},
	],
});
