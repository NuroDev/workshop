import handler from '@astrojs/cloudflare/entrypoints/server';

export { Dora } from '~/durable-objects/dora';
export { Universe } from '~/durable-objects/universe';

export default {
	fetch: (request, env, ctx) => handler.fetch(request, env, ctx),
} satisfies ExportedHandler<Env>;
