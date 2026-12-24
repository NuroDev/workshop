import { preferChainedRoutes } from '#/oxlint/rules/hono/prefer-chained-routes.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('hono/prefer-chained-routes', preferChainedRoutes, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const app = new Hono();
				app.get('/', (c) => c.text('home'));
				app.post('/users', (c) => c.json({}));
				export default app;
			`,
			errors: [
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
			],
			name: 'routes added in their own statements',
		},
		{
			code: dedent /* javascript */ `
				const api = new Hono().basePath('/api').use(logger());
				api.use(cors());
				api.get('/a', a).post('/b', b);
				api.route('/users', users);
				api.query('/search', search);
			`,
			errors: [
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
			],
			name: 'middleware, a partial chain, a sub-app, and a v5 method on a chained app',
		},
		{
			code: dedent /* typescript */ `
				const app = new Hono<{ Bindings: Env }>();
				function register(): void {
					app.on(['GET', 'HEAD'], '/health', health);
				}
			`,
			errors: [
				{
					messageId: 'preferChainedRoutes',
				},
			],
			filename: 'app.ts',
			name: 'a generic app used from a function',
		},
		{
			code: dedent /* javascript */ `
				const app = new OpenAPIHono().basePath('/api');
				app.openapi(getUserRoute, getUser);
				app.doc('/openapi.json', { info, openapi: '3.0.0' });
				app.doc31('/openapi-31.json', { info, openapi: '3.1.0' });
			`,
			errors: [
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
			],
			name: 'an `OpenAPIHono` app',
		},
		{
			code: dedent /* javascript */ `
				const factory = createFactory({ initApp });
				const app = factory.createApp();
				const admin = createFactory().createApp().use(auth);
				app.get('/', home);
				admin.onError(handleError).post('/users', createUser);
			`,
			errors: [
				{
					messageId: 'preferChainedRoutes',
				},
				{
					messageId: 'preferChainedRoutes',
				},
			],
			name: 'apps from a factory, in a variable or inline',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const app = new Hono()
					.use(logger())
					.get('/', (c) => c.text('home'))
					.post('/users', (c) => c.json({}));
				export default app;
			`,
			name: 'routes chained at creation',
		},
		{
			code: dedent /* javascript */ `
				const app = new Hono().get('/', home);
				const routes = app.post('/users', createUser);
				app.onError(handleError);
				app.notFound(handleNotFound);
				export default routes;
			`,
			name: 'a chain kept in a variable, and handlers that add no route',
		},
		{
			code: dedent /* javascript */ `
				const cache = new Map();
				cache.get('/users');
				let app;
				app.get('/');
				router.get('/');
				getApp().get('/');
				this.app.get('/');
				function setup(app) {
					app.get('/');
				}
				new Hono();
				doSomething();
			`,
			name: 'receivers that are not a Hono app this file creates',
		},
		{
			code: dedent /* javascript */ `
				const server = new Server();
				server.get('/');
				const factory = createStore();
				const store = factory.createApp();
				store.get('/');
				const built = makeFactory().createApp();
				built.get('/');
				const other = new Hono().fetch(request);
				other.get('/');
				const app = new Hono();
				app[method]('/', handler);
			`,
			name: 'other classes, factories and computed methods',
		},
	],
});
