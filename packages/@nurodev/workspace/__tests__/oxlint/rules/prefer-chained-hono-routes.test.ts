import { it } from 'vite-plus/test';

import { preferChainedHonoRoutes } from '#/oxlint/rules/prefer-chained-hono-routes.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-chained-hono-routes']).toBe('error');
});

ruleTester.run('prefer-chained-hono-routes', preferChainedHonoRoutes, {
	invalid: [
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono();\napp.get('/users', listUsers);",
			errors: [
				{
					data: { method: 'get', router: 'app' },
					messageId: 'preferChainedHonoRoutes',
				},
			],
			filename: 'router.ts',
			name: 'a route in its own statement',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono();\napp.get('/users', listUsers);\napp.post('/users', createUser);",
			errors: 2,
			filename: 'router.ts',
			name: 'every route in its own statement',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono();\napp.get('/users', listUsers).post('/users', createUser);",
			errors: 1,
			filename: 'router.ts',
			name: 'a chain that starts in its own statement',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono<{ Bindings: Env }>().basePath('/api');\napp.use(logger());",
			errors: 1,
			filename: 'router.ts',
			name: 'middleware added to a router with a base path',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono();\napp.route('/users', users);",
			errors: 1,
			filename: 'router.ts',
			name: 'a mounted sub-router',
		},
		{
			code: "import { Hono as Router } from 'hono/tiny';\nconst app = new Router();\napp.get('/users', listUsers);",
			errors: 1,
			filename: 'router.ts',
			name: 'a renamed import from a preset',
		},
		{
			code: "import { Hono } from 'hono';\nfunction createApp() { const app = new Hono(); app.get('/users', listUsers); return app; }",
			errors: 1,
			filename: 'router.ts',
			name: 'a router built inside a function',
		},
		{
			code: "import { OpenAPIHono } from '@hono/zod-openapi';\nconst app = new OpenAPIHono();\napp.openapi(getUserRoute, getUser);",
			errors: [
				{
					data: { method: 'openapi', router: 'app' },
					messageId: 'preferChainedHonoRoutes',
				},
			],
			filename: 'router.ts',
			name: 'an OpenAPI route in its own statement',
		},
		{
			code: "import { OpenAPIHono } from '@hono/zod-openapi';\nconst app = new OpenAPIHono().openapi(getUserRoute, getUser);\napp.doc('/doc', document);\napp.doc31('/doc31', document);",
			errors: 2,
			filename: 'router.ts',
			name: 'OpenAPI document endpoints in their own statements',
		},
		{
			code: "import { OpenAPIHono } from '@hono/zod-openapi';\nconst app = new OpenAPIHono();\napp.get('/health', getHealth);",
			errors: 1,
			filename: 'router.ts',
			name: 'a plain route on an OpenAPI router',
		},
	],
	valid: [
		{
			code: "import { OpenAPIHono } from '@hono/zod-openapi';\nconst users = new OpenAPIHono().openapi(getUserRoute, getUser);\nconst app = new OpenAPIHono().route('/', users).doc('/doc', document);\nexport default app;",
			filename: 'router.ts',
			name: 'chained OpenAPI routes',
		},
		{
			code: "import { OpenAPIHono } from '@hono/zod-openapi';\nconst app = new OpenAPIHono().openapi(getUserRoute, getUser);\napp.openAPIRegistry.registerComponent('securitySchemes', 'Bearer', scheme);",
			filename: 'router.ts',
			name: 'a call on the OpenAPI registry',
		},
		{
			code: "import { OpenAPIHono } from 'hono';\nconst app = new OpenAPIHono();\napp.openapi(getUserRoute, getUser);",
			filename: 'router.ts',
			name: 'an `OpenAPIHono` class from the wrong module',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono().get('/users', listUsers).post('/users', createUser);\nexport default app;",
			filename: 'router.ts',
			name: 'chained routes',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono().get('/users', listUsers);\napp.onError(handleError);\napp.notFound(handleNotFound);",
			filename: 'router.ts',
			name: 'handlers that leave the route types alone',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono().get('/users', listUsers);\nconst response = await app.request('/users');",
			filename: 'router.ts',
			name: 'a request to the router',
		},
		{
			code: "const app = express();\napp.get('/users', listUsers);",
			filename: 'server.ts',
			name: 'a router from another library',
		},
		{
			code: "import { Hono } from 'other';\nconst app = new Hono();\napp.get('/users', listUsers);",
			filename: 'server.ts',
			name: 'a `Hono` class from another module',
		},
		{
			code: "import { Hono } from 'hono';\nconst app = new Hono();\nstart(app);",
			filename: 'server.ts',
			name: 'a statement that calls a plain function',
		},
		{
			code: "import { Hono } from 'hono';\nlet app;\nconst { routes } = config;",
			filename: 'server.ts',
			name: 'a declaration with no initializer or a destructured name',
		},
	],
});
