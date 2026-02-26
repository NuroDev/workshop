import { parseMatches } from '@valor/scraper';
import { client } from '@valor/vlr-client';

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
	console.debug('[scheduleMatches] Fetching match list from VLR.gg');

	const response = await client.matches.$get({ query: {} });
	const html = await response.text();
	const result = parseMatches(html);
	if (result.isErr()) {
		console.error(`[scheduleMatches] Failed to parse match list: ${result.error}`);
		throw result.error;
	}

	console.debug(`[scheduleMatches] Parsed ${result.value.length} total matches`);

	const matches = result.value
		.filter((match) => {
			// Note: Some matches have their teams marked as "TBD" and so for now we need to skip them
			const hasValidTeams = match.team1.name !== null && match.team2.name !== null;

			const isLiveOrUpcoming =
				match.status === 'live' || match.status === 'upcoming';

			return isLiveOrUpcoming && hasValidTeams;
		})
		.slice(0, 5);

	// TODO: Add a check to see if a workflow with the same ID already exists

	console.debug(
		`[scheduleMatches] Dispatching ${matches.length} workflows: ${matches.map((m) => `${m.id} (${m.status})`).join(', ')}`,
	);

	await env.MATCH_TRACKER.createBatch(
		matches.map((match) => ({
			id: `match-${match.id}`,
			params: { match },
		})),
	);

	const summary = {
		// TODO: Add error handling
		failed: 0,
		live: matches.filter((m) => m.status === 'live').length,
		total: matches.length,
		upcoming: matches.filter((m) => m.status === 'upcoming').length,
	} satisfies ScheduleMatchesResult;

	console.debug(
		`Scheduled ${summary.total} matches (${summary.live} live, ${summary.upcoming} upcoming)`,
	);

	return summary;
}
