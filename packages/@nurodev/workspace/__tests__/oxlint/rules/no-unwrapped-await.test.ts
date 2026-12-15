import { it } from 'vite-plus/test';

import { noUnwrappedAwait } from '#/oxlint/rules/no-unwrapped-await.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-unwrapped-await']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({ 'nurodev/no-unwrapped-await': 'off' }),
		}),
	);
});

ruleTester.run('no-unwrapped-await', noUnwrappedAwait, {
	invalid: [
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return await response.json(); }',
			errors: [{ messageId: 'noUnwrappedAwait' }],
			filename: 'user.ts',
			name: 'an awaited method of a value',
		},
		{
			code: "import { load } from 'loader'; async function getUser(): Promise<unknown> { return await load(); }",
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited function of a package',
		},
		{
			code: 'async function getUser(): Promise<unknown> { return await load(); }',
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited global function',
		},
		{
			code: 'async function getUser(pending: Promise<unknown>): Promise<unknown> { return await pending; }',
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited promise that a variable holds',
		},
		{
			code: "import { getName } from './name.ts'; async function getUser(env: Env): Promise<unknown> { return await Promise.all([getName(), env.KV.get('user')]); }",
			errors: 1,
			filename: 'user.ts',
			name: 'a `Promise.all` with a promise that can reject',
		},
		{
			code: 'async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { return await Promise.all(pending); }',
			errors: 1,
			filename: 'user.ts',
			name: 'a `Promise.all` of promises that the file cannot see',
		},
		{
			code: 'async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { return await Promise.race(pending); }',
			errors: 1,
			filename: 'user.ts',
			name: 'another `Promise` method',
		},
		{
			code: "import * as users from './users.ts'; async function getUser(): Promise<unknown> { return await users.load(); }",
			errors: 1,
			filename: 'user.ts',
			name: 'an awaited member of a workspace namespace, which may be any value',
		},
		{
			code: 'const handler = async (c: Context): Promise<unknown> => await c.req.json();',
			errors: 1,
			filename: 'user.ts',
			name: 'an await in an arrow function',
		},
		{
			code: 'const user = await Result.map(async () => await response.json());',
			errors: 1,
			filename: 'user.ts',
			name: 'an await in the callback of another `Result` method',
		},
	],
	valid: [
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return Result.tryPromise(async () => await response.json()); }',
			filename: 'user.ts',
			name: 'an await in a `Result.tryPromise` callback',
		},
		{
			code: 'async function getUser(response: Response): Promise<unknown> { return await Result.tryPromise({ catch: (cause) => cause, try: async () => response.json() }); }',
			filename: 'user.ts',
			name: 'an awaited `Result.tryPromise`',
		},
		{
			code: "import { fetchBody } from '#/utils/fetch.ts'; async function getUser(): Promise<unknown> { return await fetchBody('/user'); }",
			filename: 'user.ts',
			name: 'an awaited function of the workspace, which this rule also checks',
		},
		{
			code: "import { fetchBody } from './fetch.ts'; async function getUser(): Promise<unknown> { return await fetchBody('/user'); }",
			filename: 'user.ts',
			name: 'an awaited function that a relative import brings in',
		},
		{
			code: 'async function getUser(): Promise<unknown> { return await loadUser(); } async function loadUser(): Promise<unknown> { return null; }',
			filename: 'user.ts',
			name: 'an awaited function that the file declares later',
		},
		{
			code: 'const loadUser = async (): Promise<unknown> => null; async function getUser(): Promise<unknown> { return await loadUser(); }',
			filename: 'user.ts',
			name: 'an awaited arrow function of the file',
		},
		{
			code: 'async function getUser(input: unknown): Promise<unknown> { return await UserSchema.safeParseAsync(input); }',
			filename: 'user.ts',
			name: 'an awaited safe parse',
		},
		{
			code: "import { getName } from './name.ts'; async function getUser(pending: Array<Promise<unknown>>): Promise<unknown> { await Promise.all([getName(), getName()]); return await Promise.allSettled(pending); }",
			filename: 'user.ts',
			name: 'a `Promise.all` of workspace functions and a `Promise.allSettled`',
		},
		{
			code: "async function loadPlugin(): Promise<unknown> { return await import('./plugin.ts'); }",
			filename: 'user.ts',
			name: 'a dynamic import',
		},
		{
			code: "class Account { async alarm(): Promise<void> { await this.ctx.storage.put('key', 1); const save = async (): Promise<void> => { await this.ctx.storage.deleteAll(); }; await save(); } }",
			filename: 'user.ts',
			name: 'an await inside a class, whose methods the runtime calls',
		},
	],
});
