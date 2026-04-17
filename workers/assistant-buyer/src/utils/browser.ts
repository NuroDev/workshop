/**
 * Cloudflare Browser Rendering helpers.
 *
 * Phase 5 leaves Browser Rendering as an optional *future* escalation path.
 * To enable it:
 *
 *   1. `bun add @cloudflare/puppeteer` in this worker (requires your OK first).
 *   2. Uncomment the `BROWSER` binding in `wrangler.jsonc`.
 *   3. Replace the `renderWithBrowser` body below with the puppeteer-launch
 *      flow documented at https://developers.cloudflare.com/browser-rendering/
 *
 * We intentionally ship this file as a stub so the adapter layer can reach
 * for `renderWithBrowser` in a feature-flagged way without the dependency
 * being installed yet. Calling the stub today returns a `BlockedError`
 * describing why the escalation is not wired up, rather than pretending it
 * worked.
 */

import { Result } from 'better-result';
import { BlockedError } from '~/adapters/types';

export interface RenderedPage {
	finalUrl: string;
	html: string;
}

export async function renderWithBrowser(
	_url: string,
	_env: Cloudflare.Env,
): Promise<Result<RenderedPage, BlockedError>> {
	return Result.err(
		new BlockedError({
			hint: 'Install @cloudflare/puppeteer + enable BROWSER binding in wrangler.jsonc to wire this up',
			message: 'Browser Rendering fallback is not enabled in this worker',
		}),
	);
}
