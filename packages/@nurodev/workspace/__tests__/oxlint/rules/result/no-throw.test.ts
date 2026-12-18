import { noThrow } from '#/oxlint/rules/result/no-throw.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('result/no-throw', noThrow, {
	invalid: [
		{
			code: /* javascript */ `function getUser(id) { throw new Error('not found'); }`,
			errors: [{ messageId: 'noThrow' }],
			filename: 'user.ts',
			name: 'a thrown error',
		},
		{
			code: /* javascript */ `async function getUser(id) { if (!id) { throw new MissingId(); } return load(id); }`,
			errors: 1,
			filename: 'user.ts',
			name: 'a throw in an async function',
		},
		{
			code: /* javascript */ `function getUser(id) { try { return load(id); } catch (error) { throw error; } }`,
			errors: 1,
			filename: 'user.ts',
			name: 'a rethrow',
		},
		{
			code: /* javascript */ `throw new Error('unsupported runtime');`,
			errors: 1,
			filename: 'user.ts',
			name: 'a throw at the top level',
		},
	],
	valid: [
		{
			code: /* javascript */ `function getUser(id) { return id ? Result.ok(load(id)) : Result.err(new MissingId()); }`,
			filename: 'user.ts',
			name: 'a function that returns a `Result`',
		},
		{
			code: /* javascript */ `function readManifest(path) { try { return parse(path); } catch { return null; } }`,
			filename: 'manifest.ts',
			name: 'a `try` that handles its error',
		},
	],
});
