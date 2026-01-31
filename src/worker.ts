import handler from '@astrojs/cloudflare/entrypoints/server';

export default {
	fetch: (request, env, ctx) => handler.fetch( request, env, ctx),
} satisfies ExportedHandler<Env>;
