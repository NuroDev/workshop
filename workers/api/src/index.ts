import { Scalar } from '@scalar/hono-api-reference';
import { Hono } from 'hono';
import { openAPIRouteHandler } from 'hono-openapi';

const app = new Hono().get(
	'/',
	Scalar<{ Bindings: Env }>((c) => ({
		showToolbar: c.env.ENVIRONMENT === 'production' ? 'never' : undefined,
		theme: 'saturn',
		url: '/spec',
	})),
);

app.get(
	'/spec',
	openAPIRouteHandler(app, {
		// TODO(@nurodev): Add documentation info / servers
		defaultOptions: {},
		documentation: {},
	}),
);

export default {
	fetch: app.fetch,
} satisfies ExportedHandler<Env>;
