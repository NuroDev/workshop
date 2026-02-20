import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { getAgentByName } from 'agents';

import { defineTask, ScheduleController } from '~/utils/scheduled';

const scheduleMatches = defineTask(async (ctx) => {
	const response = await client.matches.$get({ query: {} });
	const html = await response.text();
	const result = parseMatchList(html);
	if (result.isErr()) throw result.error;

	const matches = result.value
		.filter((match) => {
			// Note: Some matches have their teams marked as "TBD" and so for now we need to skip them
			const hasValidTeams =
				match.teams[0].name !== null && match.teams[1].name !== null;

			const isLiveOrUpcoming =
				match.status === 'live' || match.status === 'upcoming';

			return isLiveOrUpcoming && hasValidTeams;
		})
		.slice(0, 2);

	const results = await Promise.allSettled(
		matches.map(async (match) => {
			const stub = await getAgentByName(
				ctx.env.VLR_MATCH_TRACKER,
				`match-${match.id}`,
			);
			await stub.startTracking(match);
		}),
	);

	const failed = results.filter((r) => r.status === 'rejected');
	if (failed.length > 0) {
		for (const r of failed) {
			console.error('Failed to dispatch match tracker:', r.reason);
		}
	}

	console.log(
		`Scheduled ${matches.length} matches (${matches.filter((m) => m.status === 'live').length} live, ${matches.filter((m) => m.status === 'upcoming').length} upcoming, ${failed.length} failed)`,
	);
});

export const scheduled = new ScheduleController().handler('0 * * * *', scheduleMatches);
