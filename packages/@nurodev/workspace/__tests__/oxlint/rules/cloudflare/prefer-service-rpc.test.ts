import { it } from 'vite-plus/test';

import { preferServiceRpc } from '#/oxlint/rules/cloudflare/prefer-service-rpc.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/prefer-service-rpc']).toBe('error');
});

ruleTester.run('cloudflare/prefer-service-rpc', preferServiceRpc, {
	invalid: [
		{
			code: 'const response = await env.AUTH.fetch(request);',
			errors: [{ data: { binding: 'AUTH' }, messageId: 'preferServiceRpc' }],
			filename: 'worker.ts',
			name: 'a fetch of a service binding',
		},
		{
			code: "const response = await this.env.AUTH.fetch('https://auth/session');",
			errors: 1,
			filename: 'worker.ts',
			name: 'a fetch of a service binding of a class',
		},
		{
			code: 'const app = new Hono().get("/session", async (c) => c.env.AUTH.fetch(c.req.raw));',
			errors: 1,
			filename: 'worker.ts',
			name: 'a fetch of a service binding in a Hono handler',
		},
	],
	valid: [
		{
			code: 'const session = await env.AUTH.getSession(token);',
			filename: 'worker.ts',
			name: 'an RPC method of a service binding',
		},
		{
			code: 'const response = await env.ASSETS.fetch(request);',
			filename: 'worker.ts',
			name: 'a fetch of static assets, which have no RPC methods',
		},
		{
			code: 'const response = await env.ACCOUNT.get(id).fetch(request);',
			filename: 'worker.ts',
			name: 'a fetch of a Durable Object stub',
		},
		{
			code: 'const response = await client.fetch(request); const other = await services.AUTH.fetch(request);',
			filename: 'worker.ts',
			name: 'a fetch of a value that is not a binding',
		},
	],
});
