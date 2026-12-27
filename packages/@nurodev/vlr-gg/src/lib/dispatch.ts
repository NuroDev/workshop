import { Result, TaggedError } from 'better-result';

import type { EventTier, VlrClient, VlrError } from '#/client.ts';
import type { MatchListItem } from '#/types.ts';

/**
 * The codes of an instance that `createBatch` did not create because its id is taken, by
 * an instance that exists or by one earlier in the batch.
 */
const DUPLICATE_CODES = new Set([10_405, 10_415]);

const STOPPED_STATUSES = new Set<InstanceStatus['status']>(['errored', 'terminated']);

/**
 * The instances that track matches could not be created or restarted.
 */
export class DispatchError extends TaggedError('DispatchError')<{
	cause: unknown;
	message: string;
}> {
	constructor(args: { cause: unknown }) {
		super({
			cause: args.cause,
			message: `Could not start the tracking of every match: ${args.cause instanceof Error ? args.cause.message : JSON.stringify(args.cause)}`,
		});
	}
}

/**
 * The matches that a discovery started to track. It leaves out those that were tracked
 * already.
 */
export interface Dispatched {
	restarted: Array<number>;
	started: Array<number>;
}

/**
 * Lists the live and upcoming matches of a tier.
 */
export async function findMatches(
	client: VlrClient,
	tier: EventTier | undefined,
): Promise<Result<Array<MatchListItem>, VlrError>> {
	const matches = await client.listMatches();
	if (matches.isErr() || tier === undefined) return matches;

	// A list of matches does not tell the tier, only the name of the event.
	const events = await client.listEvents({
		tier,
	});
	return events.map((list) => {
		const names = new Set<string | null>(list.map((event) => event.title));
		return matches.value.filter((match) => names.has(match.event.name));
	});
}

/**
 * Starts an instance for each match that has none, and restarts an instance that stopped
 * before its match ended.
 *
 * @param matchIds The matches to track, at most 100
 */
export async function dispatchMatches(
	workflow: Workflow<{ matchId?: number }>,
	matchIds: Array<number>,
): Promise<Result<Dispatched, DispatchError>> {
	const batch = await Result.tryPromise({
		catch: (cause) =>
			new DispatchError({
				cause,
			}),
		try: async () =>
			workflow.createBatch({
				instances: matchIds.map((matchId) => ({
					id: getInstanceId(matchId),
					params: {
						matchId,
					},
				})),
			}),
	});
	if (batch.isErr()) return Result.err(batch.error);

	const { errors } = batch.value;
	const failures = errors.filter((error) => !DUPLICATE_CODES.has(error.code));
	if (failures.length > 0) {
		return Result.err(
			new DispatchError({
				cause: failures,
			}),
		);
	}

	const taken = new Set(errors.map((error) => error.index));
	const restarted = await Result.tryPromise({
		catch: (cause) =>
			new DispatchError({
				cause,
			}),
		try: async () =>
			Promise.all(
				matchIds.map(async (matchId, index) =>
					taken.has(index) ? restartStopped(workflow, matchId) : [],
				),
			),
	});

	return restarted.map((matches) => ({
		restarted: matches.flat(),
		started: matchIds.filter((_, index) => !taken.has(index)),
	}));
}

async function restartStopped(
	workflow: Workflow,
	matchId: number,
): Promise<Array<number>> {
	const instance = await workflow.get(getInstanceId(matchId));
	const { status } = await instance.status();
	if (!STOPPED_STATUSES.has(status)) return [];

	await instance.restart();
	return [matchId];
}

function getInstanceId(matchId: number): string {
	return `match-${matchId}`;
}
