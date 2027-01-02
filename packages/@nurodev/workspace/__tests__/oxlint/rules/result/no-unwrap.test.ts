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
		{
			code: dedent /* javascript */ `
				import { safeFetch } from '@nurodev/workers-utils/fetch';
				const file = await safeFetch(url);
				save(file.unwrap());
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` from `safeFetch`',
		},
		{
			code: dedent /* javascript */ `
				import { safeJsonParse } from '@nurodev/workers-utils/json';
				const user = safeJsonParse(text).unwrap();
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` from `safeJsonParse`',
		},
		{
			code: dedent /* javascript */ `
				import { DurableORM } from '@nurodev/workers-utils/durable-orm';
				const orm = new DurableORM({ schema, storage });
				const users = orm.query.users().unwrap();
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` from `DurableORM`',
		},
		{
			code: dedent /* javascript */ `
				import { DurableKV } from '@nurodev/workers-utils/durable-kv';
				const kv = new DurableKV({ keys, storage });
				const presence = kv.get.presence(userId).unwrap();
			`,
			errors: [
				{
					messageId: 'noUnwrap',
				},
			],
			name: 'a `Result` from `DurableKV`',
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
			name: 'an `unwrap` method in a file with no source of a `Result`',
		},
		{
			code: dedent /* javascript */ `
				import { createLogger } from '@nurodev/workers-utils/logger';
				const node = parse(source).unwrap();
			`,
			name: 'an `unwrap` method in a file that imports another export of `@nurodev/workers-utils`',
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
