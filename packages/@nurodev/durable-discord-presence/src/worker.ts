import { panic } from 'better-result';

import type { DurableDiscordPresence } from '#/durable-discord-presence.ts';

const INSTANCE_NAME = 'default';

// The part of `ctx.exports` the Worker reads. A library cannot name its consumer's main
// module, so the runtime types `ctx.exports` as `{}` here. The export may be absent, and
// a class not declared as a Durable Object has none of the namespace's methods.
interface WorkerExports {
	DurableDiscordPresence?: Partial<DurableObjectNamespace<DurableDiscordPresence>>;
}

/**
 * A Worker that forwards every request to one {@link DurableDiscordPresence}, which
 * serves the user named by the last path segment. A `GET` whose last path segment is
 * `health` is answered by the Worker instead, with the object's
 * {@link DurableDiscordPresence.getHealth} as JSON, without the session ID.
 *
 * It reaches the object through `ctx.exports`, so the Worker must export the class under
 * the name `DurableDiscordPresence` and declare it as a SQLite-backed Durable Object,
 * with no binding:
 *
 * ```ts
 * export {
 * 	default,
 * 	DurableDiscordPresence,
 * } from '@nurodev/durable-discord-presence';
 * ```
 */
export default {
	async fetch(request: Request, _env, ctx) {
		const { DurableDiscordPresence: namespace }: WorkerExports = ctx.exports;
		if (namespace?.getByName === undefined) {
			panic(
				'The Worker does not export `DurableDiscordPresence` as a Durable Object. Export the class under that name, and declare it with `exports.durableObject({ storage: "sqlite" })`.',
			);
		}

		const stub = namespace.getByName(INSTANCE_NAME);
		const url = new URL(request.url);

		if (
			request.method === 'GET' &&
			url.pathname.slice(url.pathname.lastIndexOf('/') + 1) === 'health'
		) {
			const {
				//
				connected,
				lastClose,
				lastSequence,
				retryAt,
				status,
			} = await stub.getHealth();
			return Response.json({
				connected,
				lastClose,
				lastSequence,
				retryAt,
				status,
			});
		}

		return stub.fetch(request);
	},
} satisfies ExportedHandler;
