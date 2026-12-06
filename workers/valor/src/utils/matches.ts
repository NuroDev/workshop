import { parseEvents, parseMatches } from '@vlr-gg/parser';
import { client } from '@vlr-gg/vlr-client';
import type { EventTier } from '@vlr-gg/vlr-client/constants';
import { env } from 'cloudflare:workers';

interface ScheduleMatchesOptions {
	limit?: number;
	tier?: EventTier | null;
}

interface DispatchTarget {
	id: string;
	matchId: number;
}

/**
 * Fetches the event names for `tier` that are currently ongoing or upcoming.
 */
export async function fetchTierEventNames(tier: EventTier): Promise<Array<string>> {
	const response = await client('/events', { tier });
	if (!response.ok)
		throw new Error(
			`VLR.gg /events?tier=${tier} failed: ${response.status} ${response.statusText}`,
		);

	const html = await response.text();
	const result = parseEvents(html);
	if (result.isErr()) throw result.error;

	const names: Array<string> = [];
	for (const event of result.value) {
		if (event.status === 'completed') continue;
		names.push(event.title);
	}

	return names;
}

/**
 * Fetches VLR.gg matches and returns up to `limit` live or upcoming ones whose
 * event is in `allowedEventNames` (`null` allows any event).
 */
export async function selectTrackableMatches(
	allowedEventNames: Array<string> | null,
	limit: number,
): Promise<Array<DispatchTarget>> {
	const allowed = allowedEventNames === null ? null : new Set(allowedEventNames);
	if (allowed !== null) {
		console.debug(`[discovery] Allowed events (${allowed.size}):`);
		for (const eventName of allowed) {
			console.debug(`[discovery]  - ${eventName})`);
		}
	}

	console.debug('[discovery] Fetching match list from VLR.gg');

	const response = await client('/matches', {});
	const html = await response.text();
	const result = parseMatches(html);
	if (result.isErr()) {
		console.error(`[discovery] Failed to parse match list: ${result.error}`);
		throw result.error;
	}

	console.debug(`[discovery] Parsed ${result.value.length} total matches`);

	const matches = result.value
		.filter((match) => {
			const hasValidTeam1 =
				match.team1.name !== null && match.team1.name.toLowerCase() !== 'tbd';
			if (!hasValidTeam1) return false;

			const hasValidTeam2 =
				match.team2.name !== null && match.team2.name.toLowerCase() !== 'tbd';
			if (!hasValidTeam2) return false;

			const isLiveOrUpcoming =
				match.status === 'live' || match.status === 'upcoming';
			if (!isLiveOrUpcoming) return false;

			if (allowed !== null) {
				if (!match.eventName) return false;
				if (!allowed.has(match.eventName)) return false;
			}

			return true;
		})
		.slice(0, limit);

	console.debug(`[discovery] Selected ${matches.length} matches:`);
	for (const m of matches) {
		console.debug(
			`[discovery] - ${m.id} (${m.status}, ${m.eventName ?? 'no event'})`,
		);
	}

	return matches.map((match) => ({
		id: `match-${match.id}`,
		matchId: match.id,
	}));
}

// Stops a crash-looping match from re-seeding forever.
const MAX_TRACKER_SEEDS = 3;

/**
 * Dispatches a tracking workflow per target, skipping any match that already
 * has a live or finished tracker and re-seeding dead ones.
 *
 * Workflow instance ids are permanent, so a tracker that errored or was
 * terminated is re-seeded under a `-r<n>` suffixed id.
 */
export async function dispatchTrackers(
	targets: Array<DispatchTarget>,
	tier: EventTier | null,
): Promise<void> {
	const dispatches: Array<DispatchTarget> = [];
	for (const target of targets) {
		const id = await resolveTrackerId(target.id);
		if (id === null) {
			console.debug(`[discovery] ${target.id} already tracked, skipping`);
			continue;
		}
		if (id !== target.id) {
			console.debug(`[discovery] ${target.id} died, re-seeding as ${id}`);
		}

		dispatches.push({
			id,
			matchId: target.matchId,
		});
	}

	if (dispatches.length === 0) {
		console.debug('[discovery] No new matches to dispatch');
		return;
	}

	await env.MATCH_TRACKER.createBatch(
		dispatches.map((target) => ({
			id: target.id,
			params: { matchId: target.matchId, tier },
		})),
	);

	console.debug(`[discovery] Dispatched ${dispatches.length} trackers`);
}

async function resolveTrackerId(baseId: string): Promise<string | null> {
	for (let seed = 0; seed < MAX_TRACKER_SEEDS; seed++) {
		const id = seed === 0 ? baseId : `${baseId}-r${seed}`;
		const state = await getTrackerState(id);
		if (state === 'none') return id;
		if (state === 'active' || state === 'finished') return null;
	}

	console.warn(`[discovery] ${baseId} exhausted ${MAX_TRACKER_SEEDS} seeds, giving up`);
	return null;
}

async function getTrackerState(
	id: string,
): Promise<'active' | 'dead' | 'finished' | 'none'> {
	let instance: Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
	try {
		instance = await env.MATCH_TRACKER.get(id);
	} catch {
		// `Workflow.get` rejects for an unknown instance id.
		return 'none';
	}

	try {
		const { status } = await instance.status();
		if (status === 'errored' || status === 'terminated') return 'dead';
		if (status === 'complete') return 'finished';
		return 'active';
	} catch {
		// Status unavailable. Treat it as active rather than risk a duplicate tracker.
		return 'active';
	}
}

/**
 * Discovers live/upcoming matches for the configured tier and dispatches a
 * tracking workflow for each (capped to `limit`).
 */
export async function scheduleMatches(
	options: ScheduleMatchesOptions = {},
): Promise<void> {
	const tier = options.tier === undefined ? 'vct' : options.tier;
	const limit = options.limit ?? 3;

	const allowedEventNames = tier === null ? null : await fetchTierEventNames(tier);
	const targets = await selectTrackableMatches(allowedEventNames, limit);
	await dispatchTrackers(targets, tier);
}
