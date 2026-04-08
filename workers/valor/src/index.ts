import { MatchTrackerContext, MatchTrackerEntrypoint } from '@valor/workflows';
import { app } from '~/router';
import { scheduled } from '~/scheduled';
import {
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	sendDiscordEmbed,
} from '~/utils/discord';
// import { upsertMatchData } from '~/utils/upsert-match';

export class MatchTrackerWorkflow extends MatchTrackerEntrypoint {
	// async onInit(ctx: MatchTrackerContext): Promise<void> {
	// 	await upsertMatchData(ctx.match);
	// }

	async onMatchStart(ctx: MatchTrackerContext): Promise<void> {
		await sendDiscordEmbed(
			this.env.DISCORD_WEBHOOK_URL,
			buildMatchStartEmbed(ctx.match),
		);
	}

	// async onMatchUpdate(ctx: MatchTrackerContext): Promise<void> {
	// 	await upsertMatchData(ctx.match);
	// }

	async onMatchComplete(ctx: MatchTrackerContext): Promise<void> {
		// await upsertMatchData(ctx.match);

		await sendDiscordEmbed(
			this.env.DISCORD_WEBHOOK_URL,
			buildMatchCompleteEmbed(ctx.match),
		);
	}
}

export default {
	fetch: app.fetch,
	scheduled: scheduled.scheduled,
} satisfies ExportedHandler<Env>;
