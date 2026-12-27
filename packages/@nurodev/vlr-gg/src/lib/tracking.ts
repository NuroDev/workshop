import type { Match, MatchMap } from '#/types.ts';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const ROUNDS_TO_WIN = 13;
const WINNING_LEAD = 2;

const LIVE_INTERVAL = 30 * SECOND;
const NEAR_INTERVAL = 5 * MINUTE;
const RECHECK_INTERVAL = 30 * MINUTE;
const RESCHEDULE_CHECK_INTERVAL = 12 * HOUR;

const POLL_BEFORE_START = 30 * MINUTE;
const DELAYED_AFTER = 30 * MINUTE;

const STALE_AFTER = 24 * HOUR;

const GIVE_UP_AFTER = 72 * HOUR;

/**
 * How the tracking of a match ended. It is `unresolved` when the site showed no result in
 * the three days after the scheduled time.
 */
export type TrackingOutcome = 'cancelled' | 'completed' | 'forfeited' | 'unresolved';

export type Occurrence =
	| {
			hook: 'onMapComplete' | 'onRoundComplete';
			map: MatchMap;
	  }
	| {
			hook: 'onMatchComplete' | 'onMatchDelayed' | 'onMatchStart';
	  }
	| {
			hook: 'onTrackingEnd';
			outcome: TrackingOutcome;
	  };

interface WaitingPhase {
	reportedDelayOf: string | null;
	type: 'waiting';
}

interface LivePhase {
	completedMaps: Array<number>;
	totalRounds: number;
	type: 'live';
}

export interface Tracking {
	consecutiveFailures: number;
	giveUpAt: number;
	lastFailure: string | null;
	match: Match | null;
	/**
	 * A match goes from `waiting` to `live` once, and never back, whatever its page says.
	 */
	phase: LivePhase | WaitingPhase;
}

export interface Poll {
	next:
		| {
				milliseconds: number;
				type: 'wait';
		  }
		| {
				outcome: TrackingOutcome;
				type: 'end';
		  };
	occurrences: Array<Occurrence>;
	tracking: Tracking;
}

/**
 * Starts the tracking of a match that no poll has seen.
 */
export function createTracking(now: number): Tracking {
	return {
		consecutiveFailures: 0,
		giveUpAt: now + GIVE_UP_AFTER,
		lastFailure: null,
		match: null,
		phase: {
			reportedDelayOf: null,
			type: 'waiting',
		},
	};
}

/**
 * Compares a match with what the polls before saw, and finds what happened since.
 */
export function trackMatch(previous: Tracking, match: Match, now: number): Poll {
	const start = match.scheduledAt === null ? null : Date.parse(match.scheduledAt);
	const tracking: Tracking = {
		...previous,
		consecutiveFailures: 0,
		giveUpAt: start === null ? previous.giveUpAt : start + GIVE_UP_AFTER,
		lastFailure: null,
		match,
	};

	if (match.status === 'cancelled') {
		return endTracking(tracking, match.status);
	}

	const { phase } = previous;
	const isStale = start !== null && now - start > STALE_AFTER;
	const liveWait = isStale ? RECHECK_INTERVAL : LIVE_INTERVAL;

	if (match.status === 'upcoming') {
		if (phase.type === 'live') {
			const isPostponed = start !== null && start > now;
			return waitOrGiveUp({
				now,
				occurrences: [],
				tracking,
				wait: isPostponed ? planWait(start - now) : liveWait,
			});
		}

		const isDelayed =
			start !== null &&
			now - start > DELAYED_AFTER &&
			phase.reportedDelayOf !== match.scheduledAt;
		return waitOrGiveUp({
			now,
			occurrences: isDelayed
				? [
						{
							hook: 'onMatchDelayed',
						},
					]
				: [],
			tracking: isDelayed
				? {
						...tracking,
						phase: {
							reportedDelayOf: match.scheduledAt,
							type: 'waiting',
						},
					}
				: tracking,
			wait: start === null ? RECHECK_INTERVAL : planWait(start - now),
		});
	}

	const maps = trackMaps(phase, match);
	const tracked: Tracking = {
		...tracking,
		phase: maps.phase,
	};
	if (match.status !== 'live') {
		return endTracking(tracked, match.status, [
			...maps.occurrences,
			{
				hook: 'onMatchComplete',
			},
		]);
	}

	const wasAbandonedBeforeTracking = isStale && phase.type === 'waiting';
	if (wasAbandonedBeforeTracking) return endTracking(tracking, 'unresolved');

	return waitOrGiveUp({
		now,
		occurrences:
			phase.type === 'live'
				? maps.occurrences
				: [
						{
							hook: 'onMatchStart',
						},
						...maps.occurrences,
					],
		tracking: tracked,
		wait: liveWait,
	});
}

/**
 * Records a poll that could not read the match, and waits longer after each one in a row.
 */
export function trackFailure(
	previous: Tracking,
	failure: { message: string; retryAfterMs: number },
	now: number,
): Poll {
	return waitOrGiveUp({
		now,
		occurrences: [],
		tracking: {
			...previous,
			consecutiveFailures: previous.consecutiveFailures + 1,
			lastFailure: failure.message,
		},
		wait: Math.max(
			Math.min(LIVE_INTERVAL * 2 ** previous.consecutiveFailures, NEAR_INTERVAL),
			Math.min(failure.retryAfterMs, RECHECK_INTERVAL),
		),
	});
}

function trackMaps(
	phase: Tracking['phase'],
	match: Match,
): { occurrences: Array<Occurrence>; phase: LivePhase } {
	const previous: Omit<LivePhase, 'type'> =
		phase.type === 'live'
			? phase
			: {
					completedMaps: [],
					totalRounds: 0,
				};
	const isLive = match.status === 'live';
	const played = match.maps.filter((map) => countRounds(map) > 0);
	const active = played.at(-1);
	const totalRounds = played.reduce((total, map) => total + countRounds(map), 0);
	const hasEnded = (map: MatchMap): boolean =>
		!isLive || map !== active || isDecided(map);
	const completed = played.filter(
		(map) => !previous.completedMaps.includes(map.number) && hasEnded(map),
	);

	return {
		occurrences: [
			...(isLive && active && totalRounds > previous.totalRounds
				? [
						{
							hook: 'onRoundComplete' as const,
							map: active,
						},
					]
				: []),
			...completed.map((map) => ({
				hook: 'onMapComplete' as const,
				map,
			})),
		],
		phase: {
			completedMaps: [
				...previous.completedMaps,
				...completed.map((map) => map.number),
			],
			// The page can lose a score for a poll, and those rounds are not new when it is back.
			totalRounds: Math.max(previous.totalRounds, totalRounds),
			type: 'live',
		},
	};
}

function endTracking(
	tracking: Tracking,
	outcome: TrackingOutcome,
	occurrences: Array<Occurrence> = [],
): Poll {
	return {
		next: {
			outcome,
			type: 'end',
		},
		occurrences: [
			...occurrences,
			{
				hook: 'onTrackingEnd',
				outcome,
			},
		],
		tracking,
	};
}

function waitOrGiveUp({
	now,
	occurrences,
	tracking,
	wait,
}: Pick<Poll, 'occurrences' | 'tracking'> & { now: number; wait: number }): Poll {
	if (now >= tracking.giveUpAt) return endTracking(tracking, 'unresolved', occurrences);

	return {
		next: {
			milliseconds: wait,
			type: 'wait',
		},
		occurrences,
		tracking,
	};
}

function planWait(untilStart: number): number {
	if (untilStart > POLL_BEFORE_START) {
		const wait = Math.min(untilStart - POLL_BEFORE_START, RESCHEDULE_CHECK_INTERVAL);
		return Math.max(wait, LIVE_INTERVAL);
	}
	if (untilStart > 0) {
		return Math.max(Math.min(untilStart, NEAR_INTERVAL), LIVE_INTERVAL);
	}
	return untilStart > -DELAYED_AFTER ? LIVE_INTERVAL : NEAR_INTERVAL;
}

function readScores(map: MatchMap): [team1: number, team2: number] {
	return [map.team1Score.total ?? 0, map.team2Score.total ?? 0];
}

function countRounds(map: MatchMap): number {
	const [team1, team2] = readScores(map);
	return team1 + team2;
}

function isDecided(map: MatchMap): boolean {
	const [team1, team2] = readScores(map);
	return (
		Math.max(team1, team2) >= ROUNDS_TO_WIN && Math.abs(team1 - team2) >= WINNING_LEAD
	);
}
