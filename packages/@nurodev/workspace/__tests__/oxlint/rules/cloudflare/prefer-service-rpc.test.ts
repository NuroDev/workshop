import { it } from 'vite-plus/test';

import { preferServiceRpc } from '#/oxlint/rules/cloudflare/prefer-service-rpc.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'library/package.json': '{}',
	'worker/cloudflare.config.ts': `
		export default defineConfig({
			worker: {
				env: {
					AUTH: bindings.worker({ worker: 'auth' }),
					BANK: bindings.mtlsCertificate({ id: 'a' }),
					FILES: bindings.assets(),
					'INTRANET': bindings.vpcService({ id: 'b' }),
				},
			},
		});
	`,
	'worker/package.json': '{}',
});
const filename = resolveFixture('worker/src/index.ts');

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
		{
			code: 'const response = await env.AUTH.fetch(request); const other = await env.MISSING.fetch(request);',
			errors: 2,
			filename,
			name: 'a fetch of a binding that the config binds to a Worker, and of one that it does not list',
		},
		{
			code: 'const response = await env.BANK.fetch(request);',
			errors: 1,
			filename: resolveFixture('library/src/index.ts'),
			name: 'a fetch in a package that has no Worker config',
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
			code: 'await env.BANK.fetch(request); await this.env.FILES.fetch(request); await c.env.INTRANET.fetch(request);',
			filename,
			name: 'a fetch of bindings that the config does not bind to a Worker',
		},
		{
			code: 'const response = await client.fetch(request); const other = await services.AUTH.fetch(request);',
			filename: 'worker.ts',
			name: 'a fetch of a value that is not a binding',
		},
	],
});
