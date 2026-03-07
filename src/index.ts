import { type Match, MatchTrackerEntrypoint } from '@valor/workflows';
import { app } from '~/router';
import { scheduled } from '~/scheduled';
import { upsertMatchData } from '~/utils/upsert-match';

export default {
	fetch: app.fetch,
	scheduled: scheduled.process,
} satisfies ExportedHandler<Env>;

export class MatchTrackerWorkflow extends MatchTrackerEntrypoint {
	async onInit(match: Match): Promise<void> {
		await upsertMatchData(match);
	}

	async onMatchUpdate(match: Match): Promise<void> {
		await upsertMatchData(match);
	}

	async onMatchComplete(match: Match): Promise<void> {
		await upsertMatchData(match);
	}
}
