import handler from '@astrojs/cloudflare/entrypoints/server';

export default {
	// @ts-expect-error Mismatched `@cloudflare/worker-types` types
	fetch: (request, env, ctx) =>
		handler.fetch(
			// @ts-expect-error Mismatched `@cloudflare/worker-types` types
			request,
			env,
			ctx,
		),
} satisfies ExportedHandler<Env>;
