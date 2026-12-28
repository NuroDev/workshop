import { preferTestClient } from '#/oxlint/rules/hono/prefer-test-client.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('hono/prefer-test-client', preferTestClient, {
	invalid: [
		{
			code: dedent /* javascript */ `
				import app from '#/index.ts';
				import { users } from '#/routes/users.ts';

				it('returns the home page', async () => {
					const home = await app.request('/');
					const list = await users.request('/users', { method: 'GET' });
				});
			`,
			errors: [
				{
					messageId: 'preferTestClient',
				},
				{
					messageId: 'preferTestClient',
				},
			],
			name: 'an app imported from the source of the workspace',
		},
		{
			code: dedent /* javascript */ `
				const app = new Hono().get('/', (c) => c.text('home'));
				const response = await app.request('/');
				await new Hono().get('/a', a).request('/a');
			`,
			errors: [
				{
					messageId: 'preferTestClient',
				},
				{
					messageId: 'preferTestClient',
				},
			],
			name: 'an app created in the test',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				import { testClient } from 'hono/testing';
				import { exports } from 'cloudflare:workers';
				import app from '#/index.ts';

				const client = testClient(app);
				const home = await client.index.$get();
				const raw = await exports.default.fetch('https://example.com/');
			`,
			name: '`testClient()` and the Worker export',
		},
		{
			code: dedent /* javascript */ `
				import { server } from '#/tests/mocks/server.mock.ts';
				import { api } from '@nurodev/api';
				import * as routes from '#/routes.ts';

				function send(client) {
					return client.request('/');
				}
				await server.request('/');
				await api.request('/');
				await routes.users.request('/');
				await request('/');
				await undeclared.request('/');
				await app[method]('/');
			`,
			name: 'a test helper, a package, a parameter, and other calls',
		},
	],
});
