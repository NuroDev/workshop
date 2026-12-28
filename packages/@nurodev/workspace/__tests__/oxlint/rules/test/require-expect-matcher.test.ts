import { requireExpectMatcher } from '#/oxlint/rules/test/require-expect-matcher.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('test/require-expect-matcher', requireExpectMatcher, {
	invalid: [
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user);
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'no matcher',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user).toBe;
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'a matcher that is not called',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user).not;
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'a chain that ends in a modifier',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					await expect(loadUser()).resolves;
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'an awaited promise with no matcher',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect.soft(user);
					await expect.poll(loadUser);
					await expect.element(button).not;
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
				{
					messageId: 'requireMatcher',
				},
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'no matcher on a soft, polled, or element assertion',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					check(expect(user));
					check(expect(user).toBe);
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'an assertion passed to another call',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					matchers[expect(user)]();
				});
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'an assertion used as a computed key',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect().toBe(1);
					expect.soft().toBe(1);
				});
			`,
			errors: [
				{
					messageId: 'requireArgument',
				},
				{
					messageId: 'requireArgument',
				},
			],
			name: 'no argument',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect();
				});
			`,
			errors: [
				{
					messageId: 'requireArgument',
				},
			],
			name: 'no argument and no matcher',
		},
		{
			code: dedent /* javascript */ `
				import { expect } from 'vite-plus/test';

				expect(user);
			`,
			errors: [
				{
					messageId: 'requireMatcher',
				},
			],
			name: 'an imported expect',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user).toBe(1);
				});
			`,
			name: 'a called matcher',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user).not.toBe(1);
					await expect(loadUser()).resolves.toBe(1);
					await expect(loadUser()).rejects.toThrow('missing');
					await expect(loadUser()).resolves.not.toBe(1);
				});
			`,
			name: 'a called matcher after a modifier',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect(user, 'the user').toBe(1);
				});
			`,
			name: 'a message for the assertion',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect.soft(user).toBe(1);
					await expect.poll(loadUser, { timeout: 100 }).toBe(1);
					await expect.element(button).toBeVisible();
				});
			`,
			name: 'a soft, polled, or element assertion',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					expect.assertions(1);
					expect.hasAssertions();
					expect.extend({});
					expect.unreachable();
					expect(user).toEqual(expect.objectContaining({ id: expect.any(String) }));
				});
			`,
			name: 'helpers on expect itself',
		},
		{
			code: dedent /* javascript */ `
				import { expect, test } from '@playwright/test';

				test('loads', async ({ page }) => {
					await expect(page.getByRole('main')).toBeVisible();
					await expect(page).toHaveScreenshot();
				});
			`,
			name: 'a Playwright assertion',
		},
		{
			code: dedent /* javascript */ `
				it('works', async ({ expect }) => {
					assert(user);
					chai.expect(user);
					user.soft(1);
				});
			`,
			name: 'calls that are not expect',
		},
	],
});
