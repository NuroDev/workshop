import { noPromiseCatch } from '#/oxlint/rules/result/no-promise-catch.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const ERRORS = [
	{
		messageId: 'noPromiseCatch',
	},
];

ruleTester.run('result/no-promise-catch', noPromiseCatch, {
	invalid: [
		{
			code: dedent /* javascript */ `
				write().catch(() => undefined);
			`,
			errors: ERRORS,
			name: 'a rejection swallowed with `catch`',
		},
		{
			code: dedent /* javascript */ `
				const user = await loadUser(id).catch(handleError);
			`,
			errors: ERRORS,
			name: 'a `catch` with a named handler',
		},
		{
			code: dedent /* javascript */ `
				const name = await loadUser(id)
					.then((user) => user.name)
					.catch(() => 'unknown')
					.finally(() => close());
			`,
			errors: ERRORS,
			name: 'a `catch` in the middle of a chain',
		},
		{
			code: dedent /* javascript */ `
				loadUser(id).then(show, showError);
			`,
			errors: ERRORS,
			name: 'a second argument of `then`',
		},
		{
			code: dedent /* javascript */ `
				import { z } from 'zod';
				const user = await loadUser(id).catch(() => null);
			`,
			errors: ERRORS,
			name: 'a promise in a file that imports zod',
		},
		{
			code: dedent /* javascript */ `
				UserSchema.parseAsync(input).then(show, showError);
			`,
			errors: ERRORS,
			name: 'a second argument of `then` on a promise from a schema',
		},
		{
			code: dedent /* javascript */ `
				import { z } from './zones.js';
				z.load().catch(() => null);
			`,
			errors: ERRORS,
			name: 'a `z` that is not from zod',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const user = await Result.tryPromise(() => loadUser(id));
			`,
			name: 'a call wrapped in `Result.tryPromise`',
		},
		{
			code: dedent /* javascript */ `
				loadUser(id).then(show);
			`,
			name: 'a `then` with one argument',
		},
		{
			code: dedent /* javascript */ `
				loadUser(id).finally(() => close());
			`,
			name: 'a `finally`',
		},
		{
			code: dedent /* javascript */ `
				import * as z from 'zod';
				const PageSchema = z.coerce.number().optional().catch(undefined);
			`,
			name: 'a zod fallback on a schema built in place',
		},
		{
			code: dedent /* javascript */ `
				import { string } from 'zod/mini';
				const IdSchema = string().catch(() => crypto.randomUUID());
			`,
			name: 'a zod fallback from a function, with a named import',
		},
		{
			code: dedent /* javascript */ `
				import { UserSchema } from '#/schemas/user.schema.ts';
				const SafeUserSchema = UserSchema.optional().catch(() => null);
			`,
			name: 'a zod fallback on an imported schema',
		},
		{
			code: dedent /* javascript */ `
				recover(() => null);
				handlers.catch;
			`,
			name: 'a function or property that is not a `catch` call',
		},
	],
});
