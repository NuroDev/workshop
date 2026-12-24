import { noUnsafeJsonParse } from '#/oxlint/rules/result/no-unsafe-json-parse.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-unsafe-json-parse', noUnsafeJsonParse, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const value = JSON.parse(text);
			`,
			errors: [
				{
					messageId: 'noUnsafeJsonParse',
				},
			],
			name: 'a bare `JSON.parse`',
		},
		{
			code: dedent /* javascript */ `
				const value = JSON.parse(await readFile(path, 'utf8'));
			`,
			errors: 1,
			name: 'a `JSON.parse` of an awaited value',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const value = Result.try(() => load()).map((text) => JSON.parse(text));
			`,
			errors: 1,
			name: 'a `JSON.parse` in a callback that is not the `try` callback',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const value = Result.try(() => JSON.parse(text));
			`,
			name: 'a `JSON.parse` inside `Result.try`',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const value = Result.try({
					catch: (cause) => cause,
					try: () => JSON.parse(text),
				});
			`,
			name: 'a `JSON.parse` inside the `try` option of `Result.try`',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const value = await Result.tryPromise(async () => JSON.parse(await read()));
			`,
			name: 'a `JSON.parse` inside `Result.tryPromise`',
		},
		{
			code: dedent /* javascript */ `
				const text = JSON.stringify(value);
			`,
			name: 'a `JSON.stringify`',
		},
		{
			code: dedent /* javascript */ `
				const value = parser.parse(text);
			`,
			name: 'a `parse` method of another object',
		},
	],
});
