import { parseEvents, parseMatches } from '@vlr-gg/parser';
import { client } from '@vlr-gg/vlr-client';
import type { EventTier } from '@vlr-gg/vlr-client/constants';
import { env } from 'cloudflare:workers';

interface ScheduleMatchesOptions {
	/**
	 * Maximum number of workflows to dispatch in a single run.
	 *
	 * @default 3
	 */
	limit?: number;

	/**
	 * VLR.gg event tier to scope dispatches to. We fetch
	 * `/events?tier=<tier>` first, build the set of ongoing/upcoming event
	 * names, and only dispatch matches whose event is in that set. Pass
	 * `null` to skip the tier filter and dispatch any live/upcoming match.
	 *
	 * @default 'vct'
	 */
	tier?: EventTier | null;
}

/**
 * Fetches the set of event names for `tier` that are currently ongoing or
 * upcoming.
 *
 * Used to filter the global match list to a single competitive tier without
 * relying on event-name regexes.
 */
async function fetchEventNamesForTier(tier: EventTier): Promise<Set<string>> {
	const response = await client('/events', { tier });
	if (!response.ok)
		throw new Error(
			`VLR.gg /events?tier=${tier} failed: ${response.status} ${response.statusText}`,
		);

	const html = await response.text();
	const result = parseEvents(html);
	if (result.isErr()) throw result.error;

	const names = new Set<string>();
	for (const event of result.value) {
		if (event.status === 'completed') continue;
		names.add(event.title);
	}

	return names;
}

/**
 * Fetches the VLR.gg match list, filters to live/upcoming matches with valid
 * teams that belong to an event in the configured tier, and dispatches
 * tracking workflows (capped to `limit`).
 *
 * Used by both the hourly cron job and any manual track endpoint.
 */
export async function scheduleMatches(
	options: ScheduleMatchesOptions = {},
): Promise<void> {
	const tier = options.tier === undefined ? 'vct' : options.tier;
	const limit = options.limit ?? 3;

	const allowedEventNames = tier === null ? null : await fetchEventNamesForTier(tier);
	if (allowedEventNames !== null) {
		console.debug(`[scheduled] Allowed ${tier} events (${allowedEventNames.size}):`);
		for (const eventName of allowedEventNames) {
			console.debug(`[scheduled]  - ${eventName})`);
		}
	}

	console.debug('[scheduled] Fetching match list from VLR.gg');

	const response = await client('/matches', {});
	const html = await response.text();
	const result = parseMatches(html);
	if (result.isErr()) {
		console.error(`[scheduled] Failed to parse match list: ${result.error}`);
		throw result.error;
	}

	console.debug(`[scheduled] Parsed ${result.value.length} total matches`);

	const matches = result.value
		.filter((match) => {
			// Note: Some matches have their teams marked as "TBD" and so for now we need to skip them
			const hasValidTeam1 =
				match.team1.name !== null && match.team1.name.toLowerCase() !== 'tbd';
			if (!hasValidTeam1) return false;

			const hasValidTeam2 =
				match.team2.name !== null && match.team2.name.toLowerCase() !== 'tbd';
			if (!hasValidTeam2) return false;

			const isLiveOrUpcoming =
				match.status === 'live' || match.status === 'upcoming';
			if (!isLiveOrUpcoming) return false;

			if (allowedEventNames !== null) {
				if (!match.eventName) return false;
				if (!allowedEventNames.has(match.eventName)) return false;
			}

			return true;
		})
		.slice(0, limit);

	console.debug(`[scheduled] Dispatching ${matches.length} workflows:`);
	for (const m of matches) {
		console.debug(
			`[scheduled] - ${m.id} (${m.status}, ${m.eventName ?? 'no event'})`,
		);
	}

	await env.MATCH_TRACKER.createBatch(
		matches.map((match) => ({
			id: `match-${match.id}`,
			params: { matchId: match.id },
		})),
	);

	const numLiveMatches = matches.filter((m) => m.status === 'live').length;
	const numUpcomingMatches = matches.filter((m) => m.status === 'upcoming').length;
	console.debug(
		`Scheduled ${matches.length} matches (${numLiveMatches} live, ${numUpcomingMatches} upcoming)`,
	);
}
