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
 * A match selected for tracking, ready to dispatch as a workflow instance
 */
interface DispatchTarget {
	/** Workflow instance id (`match-<id>`) */
	id: string;
	/** VLR.gg match id passed to the tracker as a workflow param */
	matchId: number;
}

/**
 * Fetches the event names for `tier` that are currently ongoing or upcoming.
 *
 * Used to filter the global match list to a single competitive tier without
 * relying on event-name regexes. Returns a plain array (not a `Set`) so the
 * value can cross a workflow `step.do()` boundary, which JSON-serializes
 * returns.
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
 * Fetches the VLR.gg match list and filters to live/upcoming matches with valid
 * teams that belong to an event in `allowedEventNames` (pass `null` to skip the
 * tier filter), capped to `limit`. Returns serializable dispatch targets; does
 * not create any workflows.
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

/**
 * Maximum tracker instances (the initial seed plus re-seeds of dead ones)
 * per match id. Bounds the probe loop and stops a crash-looping match from
 * re-seeding forever.
 */
const MAX_TRACKER_SEEDS = 3;

/**
 * Dispatches a tracking workflow per target, skipping any match that already
 * has a live or finished tracker and re-seeding dead ones.
 *
 * A `MatchTrackerWorkflow` runs for up to 6h, so a match still live across an
 * hourly discovery boundary is re-selected with the same `match-<id>`. Since
 * `createBatch` rejects the entire batch on a duplicate id, each target's
 * instance id is resolved first: already-tracked targets are filtered out,
 * and a tracker that died mid-match (errored/terminated) is re-seeded under
 * a `-r<n>` suffixed id (instance ids are permanent, so the original id
 * cannot be reused). Each tracker receives `tier` to tag its Discord thread.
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

/**
 * Resolves the instance id a tracker for `baseId` should be created under,
 * or `null` when the match needs no new tracker.
 *
 * Probes `match-<id>`, then `match-<id>-r1`, … up to {@link MAX_TRACKER_SEEDS}
 * slots: the first free slot is used, probing continues past dead
 * (errored/terminated) instances, and any active or finished instance means
 * the match is already handled.
 */
async function resolveTrackerId(baseId: string): Promise<string | null> {
	for (let seed = 0; seed < MAX_TRACKER_SEEDS; seed++) {
		const id = seed === 0 ? baseId : `${baseId}-r${seed}`;
		const state = await getTrackerState(id);
		if (state === 'none') return id;
		if (state === 'active' || state === 'finished') return null;
		// state === 'dead' — probe the next slot
	}

	console.warn(`[discovery] ${baseId} exhausted ${MAX_TRACKER_SEEDS} seeds, giving up`);
	return null;
}

/**
 * Classifies a tracker instance's lifecycle state. `Workflow.get` rejects
 * when the instance is unknown, which we treat as "none".
 */
async function getTrackerState(
	id: string,
): Promise<'active' | 'dead' | 'finished' | 'none'> {
	let instance: Awaited<ReturnType<typeof env.MATCH_TRACKER.get>>;
	try {
		instance = await env.MATCH_TRACKER.get(id);
	} catch {
		return 'none';
	}

	try {
		const { status } = await instance.status();
		if (status === 'errored' || status === 'terminated') return 'dead';
		if (status === 'complete') return 'finished';
		return 'active';
	} catch {
		// Status unavailable — treat as active rather than risk a duplicate
		return 'active';
	}
}

/**
 * Discovers live/upcoming matches for the configured tier and dispatches a
 * tracking workflow for each (capped to `limit`).
 *
 * Thin composition of {@link fetchTierEventNames}, {@link selectTrackableMatches},
 * and {@link dispatchTrackers}. The `MatchDiscoveryWorkflow` runs the same pieces as
 * separate, independently-retrying steps.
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
