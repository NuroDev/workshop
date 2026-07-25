/**
 * Optional bindings merged into the generated `Env` (`worker-configuration.d.ts`).
 *
 * `wrangler.jsonc` can only declare *required* secrets (`secrets.required`),
 * so optional ones are typed here instead. Set via `wrangler secret put`
 * in prod / `.dev.vars` locally.
 */
interface Env {
	/**
	 * Discord webhook for operational alerts (abnormal tracker exits).
	 * Alerts fall back to `console.warn` when unset.
	 */
	OPS_WEBHOOK_URL?: string;
}

declare namespace Cloudflare {
	interface Env {
		/**
		 * Discord webhook for operational alerts (abnormal tracker exits).
		 * Alerts fall back to `console.warn` when unset.
		 */
		OPS_WEBHOOK_URL?: string;
	}
}
