import { it } from 'vite-plus/test';

import { requireKebabCaseRoute } from '#/oxlint/rules/require-kebab-case-route.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-kebab-case-route']).toBe('error');
});

ruleTester.run('require-kebab-case-route', requireKebabCaseRoute, {
	invalid: [
		{
			code: "const app = new Hono().get('/userProfiles', listProfiles);",
			errors: [
				{ data: { segment: 'userProfiles' }, messageId: 'requireKebabCaseRoute' },
			],
			filename: 'app.ts',
			name: 'a camelCase segment',
		},
		{
			code: "const app = new Hono().get('/users', listUsers).post('/users/:userId/reset_password', resetPassword);",
			errors: [
				{
					data: { segment: 'reset_password' },
					messageId: 'requireKebabCaseRoute',
				},
			],
			filename: 'app.ts',
			name: 'a snake_case segment later in the chain',
		},
		{
			code: "const app = new OpenAPIHono().basePath('/API');",
			errors: 1,
			filename: 'app.ts',
			name: 'an uppercase base path',
		},
		{
			code: "const app = new Hono<{ Bindings: Env }>().route('/Admin', admin);",
			errors: 1,
			filename: 'app.ts',
			name: 'a mounted router with a capitalized segment',
		},
	],
	valid: [
		{
			code: "const app = new Hono().get('/user-profiles/:userId', getProfile).get('/v1/*', proxy).get('/', home);",
			filename: 'app.ts',
			name: 'kebab-case segments, a parameter, a wildcard and the root',
		},
		{
			code: "const app = new Hono().get('/posts/:postId{[0-9]+}/:slug?', getPost);",
			filename: 'app.ts',
			name: 'a parameter with a pattern and an optional parameter',
		},
		{
			code: "const user = await client.get('/Users/me'); const cached = cache.get('/userProfiles');",
			filename: 'app.ts',
			name: 'a path that is not a route of a Hono router',
		},
		{
			code: 'const app = new Hono().get(path, getProfile).use(logger());',
			filename: 'app.ts',
			name: 'a path that is not a string, and middleware',
		},
	],
});
