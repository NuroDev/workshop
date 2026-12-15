import { it } from 'vite-plus/test';

import { preferNamedTestCases } from '#/oxlint/rules/test/prefer-named-test-cases.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/test/prefer-named-test-cases']).toBe('error');
});

ruleTester.run('test/prefer-named-test-cases', preferNamedTestCases, {
	invalid: [
		{
			code: "it.for([[1, 'one'], [2, 'two']])('%i is %s', ([input, expected], { expect }) => {});",
			errors: [{ messageId: 'preferNamedTestCases' }],
			filename: 'a.test.ts',
			name: 'inline tuples',
		},
		{
			code: "it.for(Object.entries(names))('%s', ([key, value], { expect }) => {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'a destructured tuple from a computed table',
		},
		{
			code: "it.each([[1, 'one']])('%i is %s', (input, expected) => {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'inline tuples with `it.each`',
		},
		{
			code: "test.for([[1, 'one']])('%i is %s', (testCase) => {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'inline tuples with `test.for`',
		},
		{
			code: "describe.for([[1, 'one']])('%i is %s', ([input]) => {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'inline tuples with `describe.for`',
		},
		{
			code: "it.skip.for([[1, 'one']])('%i is %s', ([input]) => {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'inline tuples behind a modifier',
		},
		{
			code: "it.for(cases)('%s', function ([input]) {});",
			errors: 1,
			filename: 'a.test.ts',
			name: 'a destructured tuple in a function expression',
		},
	],
	valid: [
		{
			code: "it.for([{ expected: 'one', input: 1 }])('$input is $expected', ({ expected, input }, { expect }) => {});",
			filename: 'a.test.ts',
			name: 'cases with named properties',
		},
		{
			code: "it.for(['a', 'b'])('%s is a letter', (letter, { expect }) => {});",
			filename: 'a.test.ts',
			name: 'cases of a single value',
		},
		{
			code: "it.for(cases)('$name', ({ name }, { expect }) => {});",
			filename: 'a.test.ts',
			name: 'a computed table of named cases',
		},
		{
			code: "it('adds', ({ expect }) => {});",
			filename: 'a.test.ts',
			name: 'a plain test',
		},
		{
			code: 'for (const [key, value] of [[1, 2]]) {}\nlist.each([[1, 2]])(([a]) => {});',
			filename: 'a.ts',
			name: 'tuples outside a test table',
		},
		{
			code: "it.for([{ input: 1 }])('$input', handler);",
			filename: 'a.test.ts',
			name: 'a table with a callback defined elsewhere',
		},
		{
			code: "suite.create(options)('adds', ([input]) => {});",
			filename: 'a.test.ts',
			name: 'a call returned by a method that is not a table',
		},
	],
});
