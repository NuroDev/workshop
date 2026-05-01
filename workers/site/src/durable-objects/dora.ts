import { DoraListener } from '@discord/listener';

export class Dora extends DoraListener<Env> {
	override token = this.env.DORA_DISCORD_BOT_TOKEN;
}
