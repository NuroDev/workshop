import { requireKebabCaseRoute } from '#/oxlint/rules/hono/require-kebab-case-route.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('hono/require-kebab-case-route', requireKebabCaseRoute, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const app = new Hono()
					.get('/myUserInfo', getUserInfo)
					.post('/users/:userId/Avatar', setAvatar)
					.put('/user_settings', saveSettings);
			`,
			errors: [
				{
					data: {
						segment: 'myUserInfo',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'Avatar',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'user_settings',
					},
					messageId: 'requireKebabCaseRoute',
				},
			],
			name: 'camel case, capitals and snake case in a chain',
		},
		{
			code: dedent /* javascript */ `
				const api = new Hono().basePath('/apiV2');
				api.use('/adminPanel/*', auth);
				api.route('/userGroups', groups);
				api.on(['GET', 'POST'], ['/ok', '/notOk'], handle);
				api.on('GET', '/healthCheck', health);
			`,
			errors: [
				{
					data: {
						segment: 'apiV2',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'adminPanel',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'userGroups',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'notOk',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'healthCheck',
					},
					messageId: 'requireKebabCaseRoute',
				},
			],
			name: 'a base path, middleware, a sub-app, and `on()`',
		},
		{
			code: dedent /* javascript */ `
				const getUser = createRoute({ method: 'get', path: '/users/{id}/fullName' });
				const app = new OpenAPIHono().doc('/openApi.json', config);
				const admin = createFactory().createApp().get('/listAll', list);
			`,
			errors: [
				{
					data: {
						segment: 'fullName',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'openApi.json',
					},
					messageId: 'requireKebabCaseRoute',
				},
				{
					data: {
						segment: 'listAll',
					},
					messageId: 'requireKebabCaseRoute',
				},
			],
			name: 'an OpenAPI route, an OpenAPI document, and a factory app',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const app = new Hono()
					.basePath('/api/v2')
					.get('/', home)
					.get('/my-user-info', getUserInfo)
					.get('/users/:userId/:fileName{[a-z]+\\\\.png}', getFile)
					.get('/.well-known/did.json', getDid)
					.get('/robots.txt', robots)
					.get('/assets/*', assets)
					.get('*', fallback)
					.use(logger())
					.on('GET', ['/a', '/b-c'], handle)
					.openapi(getUserRoute, getUser);
				const route = createRoute({ method: 'get', path: '/users/{userId}' });
			`,
			name: 'kebab case, parameters, dots and wildcards',
		},
		{
			code: dedent /* javascript */ `
				const app = new Hono();
				app.get(\`/\${prefix}/camelCase\`, handle);
				app.get(PATHS.userInfo, handle);
				app.on('GET');
				app.on('GET', [, '/a']);
				createRoute({ path: dynamicPath });
				createRoute({ ['path']: '/camelCase' });
				createRoute({ ...base });
				createRoute(config);
				other.createRoute({ path: '/camelCase' });
			`,
			name: 'paths that are not string literals, and other calls',
		},
		{
			code: dedent /* javascript */ `
				const cache = new Map();
				cache.get('/myKey');
				router.get('/myUserInfo', handle);
				app[method]('/myUserInfo', handle);
				app.fetch('/myUserInfo');
			`,
			name: 'receivers that are not a Hono app, and other methods',
		},
	],
});
