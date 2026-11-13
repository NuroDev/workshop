import { DoraListener } from '@discord/listener';

/**
 * Durable Object that tracks Discord presence via the bot token, exposing it to the site
 */
export class Dora extends DoraListener<Env> {
	override token = this.env.DORA_DISCORD_BOT_TOKEN;

	/**
	 * Only the production deployment may hold a Discord Gateway session.
	 *
	 * Preview deployments share the production bot token, so a second listener
	 * would compete with production for the same gateway session.
	 */
	protected override get gatewayEnabled(): boolean {
		return this.env.ENVIRONMENT === 'production';
	}
}
