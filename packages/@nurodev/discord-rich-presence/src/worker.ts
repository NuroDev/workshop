import { panic } from 'better-result';

import type { DiscordRichPresence } from '#/discord-rich-presence.ts';

const INSTANCE_NAME = 'default';

// The part of `ctx.exports` the Worker reads. A library cannot name its consumer's main
// module, so the runtime types `ctx.exports` as `{}` here. The export may be absent, and
// a class not declared as a Durable Object has none of the namespace's methods.
interface WorkerExports {
	DiscordRichPresence?: Partial<DurableObjectNamespace<DiscordRichPresence>>;
}

/**
 * A Worker that forwards every request to one {@link DiscordRichPresence}, which serves
 * the user named by the last path segment.
 *
 * It reaches the object through `ctx.exports`, so the Worker must export the class under
 * the name `DiscordRichPresence` and declare it as a SQLite-backed Durable Object, with
 * no binding:
 *
 * ```ts
 * export { default, DiscordRichPresence } from '@nurodev/discord-rich-presence';
 * ```
 */
export default {
	async fetch(request: Request, _env, ctx) {
		const { DiscordRichPresence: namespace }: WorkerExports = ctx.exports;
		if (namespace?.getByName === undefined) {
			panic(
				'The Worker does not export `DiscordRichPresence` as a Durable Object. Export the class under that name, and declare it with `exports.durableObject({ storage: "sqlite" })`.',
			);
		}

		return namespace.getByName(INSTANCE_NAME).fetch(request);
	},
} satisfies ExportedHandler;
