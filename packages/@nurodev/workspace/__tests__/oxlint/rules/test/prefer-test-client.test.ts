import { it } from 'vite-plus/test';

import { preferTestClient } from '#/oxlint/rules/test/prefer-test-client.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/test/prefer-test-client']).toBe('error');
});

ruleTester.run('test/prefer-test-client', preferTestClient, {
	invalid: [
		{
			code: "const response = await app.request('/users');",
			errors: [{ messageId: 'preferTestClient' }],
			filename: '/repo/__tests__/app.test.ts',
			name: 'a request by path',
		},
		{
			code: "const response = await app.request(`/users/${id}`, { method: 'DELETE' });",
			errors: 1,
			filename: '/repo/__tests__/app.test.ts',
			name: 'a request by a path with a value',
		},
		{
			code: "const response = await routers.users.request('/', {}, env);",
			errors: 1,
			filename: '/repo/__tests__/routes/users.test.ts',
			name: 'a request of a router that is a member',
		},
	],
	valid: [
		{
			code: 'const client = testClient(app); const response = await client.users.$get();',
			filename: '/repo/__tests__/app.test.ts',
			name: 'a request through the test client',
		},
		{
			code: "const response = await worker.fetch(new Request('https://example.com/users'), env);",
			filename: '/repo/__tests__/worker.test.ts',
			name: 'a fetch of a Worker that is not a Hono router',
		},
		{
			code: "const response = await api.request('https://example.com/users'); const other = await app.request(new Request(url));",
			filename: '/repo/__tests__/app.test.ts',
			name: 'a request by URL and by `Request`',
		},
		{
			code: "const response = await app.request('/users');",
			filename: '/repo/src/app.ts',
			name: 'a request outside a test',
		},
	],
});
