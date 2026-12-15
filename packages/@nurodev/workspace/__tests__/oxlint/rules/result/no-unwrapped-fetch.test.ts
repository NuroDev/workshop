import { it } from 'vite-plus/test';

import { noUnwrappedFetch } from '#/oxlint/rules/result/no-unwrapped-fetch.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/no-unwrapped-fetch']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({
				'nurodev/result/no-unwrapped-fetch': 'off',
			}),
		}),
	);
});
ruleTester.run('result/no-unwrapped-fetch', noUnwrappedFetch, {
	invalid: [
		{
			code: 'const response = await fetch(url);',
			errors: [{ messageId: 'noUnwrappedFetch' }],
			filename: 'user.ts',
			name: 'a bare fetch',
		},
		{
			code: 'const body = await read(async () => fetch(url));',
			errors: 1,
			filename: 'user.ts',
			name: 'a fetch in the callback of another function',
		},
		{
			code: 'const response = await Result.tryPromise({ catch: async () => fetch(fallback), try: load });',
			errors: 1,
			filename: 'user.ts',
			name: 'a fetch in the `catch` handler of a `Result.tryPromise`',
		},
	],
	valid: [
		{
			code: 'const response = await Result.tryPromise(async () => fetch(url));',
			filename: 'user.ts',
			name: 'a fetch in a `Result.tryPromise` callback',
		},
		{
			code: 'const response = await Result.tryPromise({ catch: (cause) => cause, try: async () => { const first = await fetch(url); return first.json(); } });',
			filename: 'user.ts',
			name: 'a fetch in the `try` option of a `Result.tryPromise`',
		},
		{
			code: 'const response = await env.SERVICE.fetch(request); const handled = app.fetch(request);',
			filename: 'user.ts',
			name: 'a `fetch` method',
		},
		{
			code: 'const handler = { fetch };',
			filename: 'user.ts',
			name: 'a reference to `fetch` that does not call it',
		},
		{
			code: "await step.do('load', async () => { const response = await fetch(url); return response.status; });",
			filename: 'order.ts',
			name: 'a fetch in a Workflow step, which a rejection fails',
		},
	],
});
