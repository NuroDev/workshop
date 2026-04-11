import type { Hono } from 'hono';
import type { PayKitInstance } from '~/types/instance';
import type { PayKitOptions } from '~/types/options';

/**
 * Mount a PayKit instance onto a Hono app.
 *
 * All PayKit API routes will be handled under `basePath/api/*`.
 * Webhook routes are at `basePath/api/webhook/:providerId`.
 *
 * @example
 * ```ts
 * import { Hono } from 'hono';
 * import { createPayKit } from '@paykitjs/workers';
 * import { mountPayKit } from '@paykitjs/workers/handlers/hono';
 *
 * const paykit = createPayKit({ ... });
 * const app = new Hono();
 * mountPayKit(app, paykit);
 * ```
 */
export function mountPayKit<TOptions extends PayKitOptions>(
	app: Hono,
	paykit: PayKitInstance<TOptions>,
	basePath?: string,
): void {
	const prefix = basePath ?? paykit.options.basePath ?? '/paykit';

	app.all(`${prefix}/api/*`, (c) => paykit.handler(c.req.raw));
	app.all(`${prefix}/*`, (c) => paykit.handler(c.req.raw));
}
