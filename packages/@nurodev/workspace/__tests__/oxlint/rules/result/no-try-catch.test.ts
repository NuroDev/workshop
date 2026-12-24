import { noTryCatch } from '#/oxlint/rules/result/no-try-catch.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-try-catch', noTryCatch, {
	invalid: [
		{
			code: dedent /* javascript */ `
				function readManifest(path) {
					try {
						return parse(path);
					} catch {
						return undefined;
					}
				}
			`,
			errors: [
				{
					messageId: 'noTryCatch',
				},
			],
			filename: 'manifest.ts',
			name: 'a `catch` that swallows the error',
		},
		{
			code: dedent /* javascript */ `
				async function getUser(id) {
					try {
						return await load(id);
					} catch (error) {
						log(error);
						return null;
					}
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a `catch` around an awaited call',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					try {
						return load(id);
					} catch (error) {
						report(error);
					} finally {
						close();
					}
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a `catch` with a `finally`',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				function readManifest(path) {
					return Result.try(() => parse(path));
				}
			`,
			filename: 'manifest.ts',
			name: 'a call wrapped in `Result.try`',
		},
		{
			code: dedent /* javascript */ `
				async function getUser(id) {
					return Result.tryPromise(() => load(id));
				}
			`,
			filename: 'user.ts',
			name: 'a promise wrapped in `Result.tryPromise`',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					try {
						return load(id);
					} finally {
						close();
					}
				}
			`,
			filename: 'user.ts',
			name: 'a `try` with only a `finally`',
		},
	],
});
