import { DoraListener } from '@nurodev/dora';

export class Dora extends DoraListener<Env> {
	override token = this.env.DORA_DISCORD_BOT_TOKEN;
}
