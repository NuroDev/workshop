import { preferTaggedErrors } from '#/oxlint/rules/result/prefer-tagged-errors.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/prefer-tagged-errors', preferTaggedErrors, {
	invalid: [
		{
			code: dedent /* typescript */ `
				function load(): Result<User, Error> {
					return Result.err(new Error('not found'));
				}
				async function save(): Promise<Result<void, NotFoundError | TypeError>> {
					return Result.err(new RangeError('too large'));
				}
			`,
			errors: [
				{
					data: {
						name: 'Error',
					},
					messageId: 'preferTaggedErrors',
				},
				{
					data: {
						name: 'Error',
					},
					messageId: 'preferTaggedErrors',
				},
				{
					data: {
						name: 'TypeError',
					},
					messageId: 'preferTaggedErrors',
				},
				{
					data: {
						name: 'RangeError',
					},
					messageId: 'preferTaggedErrors',
				},
			],
			filename: 'user.ts',
			name: 'a built-in error in a `Result` type and in `Result.err()`',
		},
	],
	valid: [
		{
			code: dedent /* typescript */ `
				class NotFoundError extends TaggedError('NotFoundError')<{ message: string }> {}
				function load(): Result<User, NotFoundError | ParseError> {
					return Result.err(new NotFoundError({ message: 'not found' }));
				}
			`,
			filename: 'user.ts',
			name: 'tagged errors',
		},
		{
			code: dedent /* typescript */ `
				type Loaded = Result<User>;
				type Raw = Result<User, unknown>;
				type Other = Outcome<User, Error>;
				type Namespaced = better.Result<User, Error>;
				type Wrapped = Result<User, Array<Error>>;
				type Qualified = Result<User, errors.Error>;
				const plain = new Error('not wrapped');
				const second = Result.err(cause, new Error('second argument'));
				const other = Outcome.err(new Error('other'));
				const value = Result.ok(new Error('a value'));
				const computed = Result['err'](new Error('computed'));
				const called = fail(new Error('fail'));
				const custom = Result.err(new errors.Error('qualified'));
			`,
			filename: 'user.ts',
			name: 'errors outside the error of a `Result`',
		},
	],
});
