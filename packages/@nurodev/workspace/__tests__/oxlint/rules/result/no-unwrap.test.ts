import { noUnwrap } from '#/oxlint/rules/result/no-unwrap.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-unwrap', noUnwrap, {
	invalid: [
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const user = Result.try(() => load()).unwrap();
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` unwrapped where it is made',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const loaded = await loadUser();
				save(loaded.unwrap());
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` from another function',
		},
		{
			code: dedent /* typescript */ `
				import type { Result } from 'better-result';
				function read(result: Result<string, Error>): string {
					return result.unwrap('missing');
				}
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			filename: 'read.ts',
			name: 'a file that imports only the type',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const name = Result.try(() => load()).unwrapOr('unknown');
			`,
			name: 'a fallback',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				const name = Result.try(() => load()).match({
					err: () => 'unknown',
					ok: (user) => user.name,
				});
			`,
			name: 'a `match`',
		},
		{
			code: dedent /* javascript */ `
				import { parse } from 'some-parser';
				const node = parse(source).unwrap();
			`,
			name: 'an `unwrap` method in a file without `better-result`',
		},
		{
			code: dedent /* javascript */ `
				import { Result } from 'better-result';
				function unwrap(value) {
					return value;
				}
				unwrap(input);
			`,
			name: 'a function named `unwrap`',
		},
	],
});
