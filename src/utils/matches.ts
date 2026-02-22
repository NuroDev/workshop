import { parseMatchList } from '@valor/scraper';
import { client } from '@valor/vlr-client';
import { getAgentByName } from 'agents';
import { TRACKER_MANAGER_INSTANCE_NAME } from '~/constants';

export interface ScheduleMatchesResult {
	failed: number;
	live: number;
	total: number;
	upcoming: number;
}

/**
 * Fetches the VLR.gg match list, filters to live/upcoming matches with valid teams,
 * and dispatches tracking via the MatchTrackerManager (up to 3 matches).
 *
 * Used by both the hourly cron job and the manual `POST /matches/track` endpoint.
 */
export async function scheduleMatches(env: Env): Promise<ScheduleMatchesResult> {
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
		.slice(0, 3);

	const manager = await getAgentByName(
		env.TRACKER_MANAGER,
		TRACKER_MANAGER_INSTANCE_NAME,
	);
	const { failed } = await manager.trackMatches(matches);

	const summary = {
		failed,
		live: matches.filter((m) => m.status === 'live').length,
		total: matches.length,
		upcoming: matches.filter((m) => m.status === 'upcoming').length,
	} satisfies ScheduleMatchesResult;

	console.log(
		`Scheduled ${summary.total} matches (${summary.live} live, ${summary.upcoming} upcoming, ${summary.failed} failed)`,
	);

	return summary;
}
