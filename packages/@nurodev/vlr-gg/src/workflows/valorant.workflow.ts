import { HttpError, isPermanentHttpError } from '@nurodev/workers-utils/fetch';
import { Result } from 'better-result';
import type { AnyTaggedError } from 'better-result';
import { WorkflowEntrypoint } from 'cloudflare:workers';
import type { WorkflowEvent, WorkflowStep, WorkflowStepConfig } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';

import { VlrClient } from '#/client.ts';
import type { EventTier } from '#/client.ts';
import { dispatchMatches, findMatches } from '#/lib/dispatch.ts';
import type { Dispatched } from '#/lib/dispatch.ts';
import { createTracking, trackFailure, trackMatch } from '#/lib/tracking.ts';
import type { Occurrence, Poll, Tracking, TrackingOutcome } from '#/lib/tracking.ts';
import type { Match, MatchListItem, MatchMap } from '#/types.ts';

const RETRIES = {
	retries: {
		backoff: 'exponential',
		delay: '5 seconds',
		limit: 5,
	},
	timeout: '1 minute',
} as const satisfies WorkflowStepConfig;

/**
 * The parameters of a run. Without a `matchId` it looks for matches to track, as a
 * scheduled run does. With one it tracks that match.
 */
export interface ValorantWorkflowParams {
	matchId?: number;
}

/**
 * The logger that a {@link ValorantWorkflowEntrypoint} reports to. `console` and a LogTape
 * `Logger`, such as one from `createLogger` in `@nurodev/workers-utils/logger`, both
 * fit.
 */
export interface ValorantWorkflowLogger {
	error: (
		message: string,
		properties: { error: unknown; hook: string; matchId: number },
	) => void;
}

export interface ValorantWorkflowOptions {
	/**
	 * Logs a hook that still fails after its retries. Defaults to `console`.
	 */
	logger?: ValorantWorkflowLogger;
	/**
	 * The tier of the events to track the matches of. Without one, every match is
	 * tracked.
	 */
	tier?: EventTier;
	/**
	 * The `User-Agent` of each request to VLR.gg. Name your app and a way to reach you,
	 * such as `my-app/1.0 (+https://example.com)`.
	 */
	userAgent: string;
	/**
	 * The binding of the Workflow to itself, through which it starts a run for each
	 * match.
	 */
	workflow: Workflow<ValorantWorkflowParams>;
}

/**
 * What each hook is given.
 */
export interface MatchContext<State> {
	/**
	 * The page of the match when the event was seen.
	 */
	match: Match;
	/**
	 * What the last hook that returned a state returned, or `null` before one did.
	 */
	state: State | null;
}

/**
 * What a hook about one map is given.
 */
export interface MapContext<State> extends MatchContext<State> {
	map: MatchMap;
}

/**
 * What the last hook of a match is given.
 */
export interface TrackingEndContext<State> extends MatchContext<State> {
	outcome: TrackingOutcome;
}

/**
 * What a hook returns: nothing, the state to keep, or an `Err` to run the hook again.
 */
export type ValorantHookResult<State> = Promise<Result<
	State | void,
	AnyTaggedError
> | void>;

/**
 * What a run returns: the matches that it started to track, or how its own match ended.
 */
export type ValorantWorkflowResult =
	| Dispatched
	| {
			matchId: number;
			outcome: TrackingOutcome;
	  };

/**
 * A Workflow that finds Valorant matches on [VLR.gg](https://www.vlr.gg), follows each
 * one until it ends, and calls a hook for each thing that happens. Extend it, and
 * override the hooks that you need.
 *
 * Give the Workflow a schedule. A scheduled run finds the matches and starts one run for
 * each that has none, with the id `match-<id>`. That run sleeps until the match is close
 * to its start, then polls its page every 30 seconds while it is live.
 *
 * ```ts
 * import { VlrClient } from '@nurodev/vlr-gg/client';
 * import { ValorantWorkflowEntrypoint } from '@nurodev/vlr-gg/workflows';
 * import type {
 * 	MatchContext,
 * 	ValorantHookResult,
 * 	ValorantWorkflowOptions,
 * } from '@nurodev/vlr-gg/workflows';
 *
 * export class Matches extends ValorantWorkflowEntrypoint<Env> {
 * 	protected override configure(): ValorantWorkflowOptions {
 * 		return {
 * 			tier: 'vct',
 * 			userAgent: 'my-app/1.0 (+https://example.com)',
 * 			workflow: this.env.MATCHES,
 * 		};
 * 	}
 *
 * 	protected override async onMatchStart({
 * 		match,
 * 	}: MatchContext<null>): ValorantHookResult<null> {
 * 		await this.env.QUEUE.send(
 * 			`${match.team1.name} vs ${match.team2.name} is live`,
 * 		);
 * 	}
 * }
 * ```
 *
 * Each hook runs in a Workflow step of its own. A hook that throws or returns an `Err`
 * runs again, up to five times. After that the failure is logged and the tracking goes
 * on. A hook does not run again when its `Err` is an `HttpError` of
 * `@nurodev/workers-utils/fetch` with a `4xx` status other than `408` or `429`, because
 * the same request fails again. A hook can also run again after it worked, when the
 * Worker stops before the step is saved, so make its effect safe to repeat.
 *
 * A run is spread over many invocations, so class fields do not last between hooks.
 * Return what the next hook needs, such as the id of a message, as the state.
 *
 * @template Env The bindings of the Worker
 * @template State What the hooks pass on to each other. It is stored as the result of a
 *   step, so it must be serializable
 */
export abstract class ValorantWorkflowEntrypoint<
	Env = Cloudflare.Env,
	State extends Rpc.Serializable<State> = null,
> extends WorkflowEntrypoint<Env, ValorantWorkflowParams> {
	/**
	 * Decides what to track, and how. It runs again in each invocation, so return the
	 * same options each time.
	 */
	protected abstract configure(): ValorantWorkflowOptions;

	/**
	 * Decides whether to track a match that was found in the tier. Tracks each one by
	 * default.
	 */
	protected shouldTrack(_match: MatchListItem): boolean {
		return true;
	}

	/**
	 * Runs once, when the match goes live.
	 */
	protected async onMatchStart(
		_context: MatchContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Runs when the match has not started 30 minutes after its scheduled time, once for
	 * each time that it is scheduled for.
	 */
	protected async onMatchDelayed(
		_context: MatchContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Runs when the live match has more rounds than in any poll before, with the map
	 * being played. Rounds that ended between two polls count as one.
	 */
	protected async onRoundComplete(
		_context: MapContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Runs once for each map that was played, the last one too, before
	 * {@link ValorantWorkflowEntrypoint.onMatchComplete}. It also runs for the maps that
	 * were complete when the tracking began.
	 */
	protected async onMapComplete(
		_context: MapContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Runs once, when the match has a result. `match.status` tells `completed` from
	 * `forfeited`.
	 */
	protected async onMatchComplete(
		_context: MatchContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Runs last, however the tracking ended, so that a hook can clean up. A cancelled
	 * match, and one that never showed a result, get only this hook at the end. A match
	 * whose page could never be read gets no hook at all.
	 */
	protected async onTrackingEnd(
		_context: TrackingEndContext<State>,
	): ValorantHookResult<State> {}

	/**
	 * Finds the matches to track, or tracks the match in the parameters.
	 */
	override async run(
		event: Readonly<WorkflowEvent<ValorantWorkflowParams | undefined>>,
		step: WorkflowStep,
	): Promise<ValorantWorkflowResult> {
		const { logger = console, tier, userAgent, workflow } = this.configure();
		const client = new VlrClient({
			userAgent,
		});

		const matchId = event.payload?.matchId;
		if (matchId === undefined) {
			const matchIds = await step.do('find-matches', RETRIES, async () => {
				const matches = await findMatches(client, tier);
				if (matches.isErr()) throw matches.error;

				return matches.value
					.filter((match) => this.shouldTrack(match))
					.map((match) => match.id);
			});
			if (matchIds.length === 0) {
				return {
					restarted: [],
					started: [],
				};
			}

			return step.do('track-matches', RETRIES, async () => {
				const dispatched = await dispatchMatches(workflow, matchIds);
				if (dispatched.isErr()) throw dispatched.error;

				return dispatched.value;
			});
		}

		let state: State | null = null;
		let tracking = createTracking(event.timestamp.getTime());
		/* oxlint-disable no-await-in-loop -- Each step waits for the one before. */
		for (let index = 0; ; index++) {
			const poll: Poll = await step.do(`poll-${index}`, async () =>
				pollMatch(client, matchId, tracking),
			);
			({ tracking } = poll);

			for (const occurrence of poll.occurrences) {
				const { match } = poll.tracking;
				if (match === null) continue;

				const { hook } = occurrence;
				const name =
					'map' in occurrence
						? `${hook}-${occurrence.map.number}-${index}`
						: `${hook}-${index}`;
				const context: MatchContext<State> = {
					match,
					state,
				};
				const result = await Result.tryPromise(async () =>
					step.do(name, RETRIES, async () => {
						const returned =
							(await this.#callHook(occurrence, context)) ?? Result.ok();
						if (returned.isErr()) {
							throw isPermanentHttpError(returned.error)
								? new NonRetryableError(returned.error.message)
								: returned.error;
						}

						return {
							state: returned.value ?? context.state,
						};
					}),
				);
				if (result.isErr()) {
					await step.do(`report-${name}`, async () => {
						logger.error('A hook failed after its retries', {
							error: result.error.cause,
							hook,
							matchId,
						});
					});
					continue;
				}

				({ state } = result.value);
			}

			if (poll.next.type === 'end') {
				return {
					matchId,
					outcome: poll.next.outcome,
				};
			}
			await step.sleep(`wait-${index}`, poll.next.milliseconds);
		}
		/* oxlint-enable no-await-in-loop */
	}

	async #callHook(
		occurrence: Occurrence,
		context: MatchContext<State>,
	): ValorantHookResult<State> {
		if ('map' in occurrence) {
			return this[occurrence.hook]({
				...context,
				map: occurrence.map,
			});
		}
		if ('outcome' in occurrence) {
			return this[occurrence.hook]({
				...context,
				outcome: occurrence.outcome,
			});
		}
		return this[occurrence.hook](context);
	}
}

async function pollMatch(
	client: VlrClient,
	matchId: number,
	tracking: Tracking,
): Promise<Poll> {
	const result = await client.getMatch(matchId);

	return result.match({
		err: (error) =>
			trackFailure(
				tracking,
				{
					message: error.message,
					retryAfterMs: HttpError.is(error)
						? readRetryAfter(error.response)
						: 0,
				},
				Date.now(),
			),
		ok: (match) => trackMatch(tracking, match, Date.now()),
	});
}

function readRetryAfter(response: Response): number {
	const seconds = Number(response.headers.get('Retry-After'));
	return Number.isNaN(seconds) ? 0 : seconds * 1_000;
}
