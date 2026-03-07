import { type Match, MatchTrackerEntrypoint } from '@valor/workflows';
import { app } from '~/router';
import { scheduled } from '~/scheduled';
import {
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	sendDiscordEmbed,
} from '~/utils/discord';
import { upsertMatchData } from '~/utils/upsert-match';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export class MatchTrackerWorkflow extends MatchTrackerEntrypoint {
	async onInit(match: Match): Promise<void> {
		await upsertMatchData(match);
	}

	async onMatchStart(match: Match): Promise<void> {
		await sendDiscordEmbed(this.env.DISCORD_WEBHOOK_URL, buildMatchStartEmbed(match));
	}

	async onMatchUpdate(match: Match): Promise<void> {
		await upsertMatchData(match);
	}

	async onMatchComplete(match: Match): Promise<void> {
		await Promise.all([
			upsertMatchData(match),
			sendDiscordEmbed(
				this.env.DISCORD_WEBHOOK_URL,
				buildMatchCompleteEmbed(match),
			),
		]);
	}
}
