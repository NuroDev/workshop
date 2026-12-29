import { requireThrowMessage } from '#/oxlint/rules/test/require-throw-message.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-throw-message', requireThrowMessage, {
	invalid: [
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(parse).toThrow();
				});
			`,
			errors: [
				{
					data: {
						method: 'toThrow',
					},
					messageId: 'requireThrowMessage',
				},
			],
			name: 'toThrow with no argument',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(parse).toThrowError();
				});
			`,
			errors: [
				{
					data: {
						method: 'toThrowError',
					},
					messageId: 'requireThrowMessage',
				},
			],
			name: 'toThrowError with no argument',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					await expect(loadUser()).rejects.toThrow();
				});
			`,
			errors: [
				{
					data: {
						method: 'toThrow',
					},
					messageId: 'requireThrowMessage',
				},
			],
			name: 'a rejected promise',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect.soft(parse).toThrow();
					await expect.poll(loadUser).toThrow();
				});
			`,
			errors: [
				{
					data: {
						method: 'toThrow',
					},
					messageId: 'requireThrowMessage',
				},
				{
					data: {
						method: 'toThrow',
					},
					messageId: 'requireThrowMessage',
				},
			],
			name: 'a soft or polled assertion',
		},
		{
			code: dedent /* javascript */ `
				import { expect } from 'vite-plus/test';

				expect(parse).toThrow();
			`,
			errors: [
				{
					data: {
						method: 'toThrow',
					},
					messageId: 'requireThrowMessage',
				},
			],
			name: 'an imported expect',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(parse).toThrow('missing');
					expect(parse).toThrow(/missing/u);
					expect(parse).toThrowError(TypeError);
					await expect(loadUser()).rejects.toThrow('missing');
				});
			`,
			name: 'an argument that names the error',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(parse).not.toThrow();
					expect(parse).not.toThrowError();
					await expect(loadUser()).resolves.not.toThrow();
				});
			`,
			name: 'an assertion that nothing is thrown',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user).toBeNull();
				});
			`,
			name: 'another matcher with no argument',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					stub.toThrow();
					getStub().toThrow();
					toThrow();
				});
			`,
			name: 'a toThrow method that is not on an expect chain',
		},
	],
});
