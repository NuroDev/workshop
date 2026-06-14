import { DoraListener } from '@discord/listener';

/**
 * Durable Object that tracks Discord presence via the bot token, exposing it to the site
 */
export class Dora extends DoraListener<Env> {
	override token = this.env.DORA_DISCORD_BOT_TOKEN;
}
