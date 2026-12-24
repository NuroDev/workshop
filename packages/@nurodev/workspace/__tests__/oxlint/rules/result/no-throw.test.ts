import { noThrow } from '#/oxlint/rules/result/no-throw.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-throw', noThrow, {
	invalid: [
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					throw new Error('not found');
				}
			`,
			errors: [
				{
					messageId: 'noThrow',
				},
			],
			filename: 'user.ts',
			name: 'a thrown error',
		},
		{
			code: dedent /* javascript */ `
				async function getUser(id) {
					if (!id) {
						throw new MissingId();
					}
					return load(id);
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a throw in an async function',
		},
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					try {
						return load(id);
					} catch (error) {
						throw error;
					}
				}
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a rethrow',
		},
		{
			code: dedent /* javascript */ `
				throw new Error('unsupported runtime');
			`,
			errors: 1,
			filename: 'user.ts',
			name: 'a throw at the top level',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						if (!event.payload.id) {
							throw new NonRetryableError('missing id');
						}
					}
				}
			`,
			errors: 1,
			filename: 'signup.ts',
			name: 'a throw in a Workflow outside a step',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				function getUser(id) {
					return id ? Result.ok(load(id)) : Result.err(new MissingId());
				}
			`,
			filename: 'user.ts',
			name: 'a function that returns a `Result`',
		},
		{
			code: dedent /* javascript */ `
				function readManifest(path) {
					try {
						return parse(path);
					} catch {
						return null;
					}
				}
			`,
			filename: 'manifest.ts',
			name: 'a `try` that handles its error',
		},
		{
			code: dedent /* javascript */ `
				class Signup extends WorkflowEntrypoint {
					async run(event, step) {
						await step.do('create user', async () => {
							const result = await createUser(event.payload);
							if (result.isErr()) {
								throw result.error;
							}
							return result.value;
						});
					}
				}
			`,
			filename: 'signup.ts',
			name: 'a throw in a Workflow step',
		},
	],
});
