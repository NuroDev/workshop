import { noAwaitInExpect } from '#/oxlint/rules/test/no-await-in-expect.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/no-await-in-expect', noAwaitInExpect, {
	invalid: [
		{
			code: dedent /* javascript */ `
				it('loads the user', async ({ expect }) => {
					expect(await loadUser()).toBe(true);
				});
			`,
			errors: [
				{
					messageId: 'noAwaitInExpect',
				},
			],
			name: 'an awaited call as the argument',
		},
		{
			code: dedent /* javascript */ `
				it('responds', async ({ expect }) => {
					expect((await request('/')).status).toBe(200);
				});
			`,
			errors: [
				{
					messageId: 'noAwaitInExpect',
				},
			],
			name: 'a property of an awaited value',
		},
		{
			code: dedent /* javascript */ `
				it('responds', async ({ expect }) => {
					expect(await (await request('/')).json()).toBeNull();
				});
			`,
			errors: [
				{
					messageId: 'noAwaitInExpect',
				},
				{
					messageId: 'noAwaitInExpect',
				},
			],
			name: 'an await nested in an await',
		},
		{
			code: dedent /* javascript */ `
				it('loads the user', async ({ expect }) => {
					expect.soft(await loadUser()).toBe(true);
				});
			`,
			errors: [
				{
					messageId: 'noAwaitInExpect',
				},
			],
			name: 'a soft assertion',
		},
		{
			code: dedent /* javascript */ `
				it('parses the body', async ({ expect }) => {
					expect(parse(await response.text())).toEqual({});
				});
			`,
			errors: [
				{
					messageId: 'noAwaitInExpect',
				},
			],
			name: 'an await inside a call in the argument',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				it('loads the user', async ({ expect }) => {
					const isLoaded = await loadUser();
					expect(isLoaded).toBe(true);
				});
			`,
			name: 'a result that is named first',
		},
		{
			code: dedent /* javascript */ `
				it('loads the user', async ({ expect }) => {
					await expect(loadUser()).resolves.toBe(true);
				});
			`,
			name: 'an awaited assertion on a promise',
		},
		{
			code: dedent /* javascript */ `
				it('fails to load', async ({ expect }) => {
					await expect(async () => {
						await loadUser();
					}).rejects.toThrow('missing');
				});
			`,
			name: 'an await inside a function passed to expect',
		},
		{
			code: dedent /* javascript */ `
				it('loads the user', async ({ expect }) => {
					const user = await loadUser();
					expect(user).toEqual(await loadExpected());
					assert(await loadUser());
				});
			`,
			name: 'an await in a matcher argument, and in another call',
		},
	],
});
