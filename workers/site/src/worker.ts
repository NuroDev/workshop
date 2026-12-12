import handler from '@astrojs/cloudflare/entrypoints/server';

export { Dora } from './durable-objects/dora.do';
export { Universe } from './durable-objects/universe.do';

const worker: ExportedHandler<Env> = {
	fetch: (request, env, ctx) => handler.fetch(request, env, ctx),
};

export default worker;
