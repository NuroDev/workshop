import type { Performance } from '~/lib/tnew';

/**
 * Whether a performance can actually be booked right now.
 *
 * TNEW reports a live seat count, so this is the whole rule: a sold-out
 * performance reads `0` and one whose availability could not be resolved reads
 * `-1`. The letter in `availability_status` (`G` good, `L` limited, `S` sold
 * out, `U` unknown) only ever restates the count, so it is carried into the
 * notification for context rather than used as the test.
 *
 * @param performance - A performance from the listing feed.
 *
 * @returns `true` when at least one seat is on sale.
 */
export function isAvailable(performance: Performance): boolean {
	return performance.availableSeats > 0;
}

/**
 * Picks out the performances that have seats now but did not on the last run.
 *
 * Comparing against the previous run's availability (rather than an
 * ever-growing "already announced" set) means a performance that sells out and
 * later reopens is announced again — which is the interesting event here.
 *
 * @param performances - Every performance in the run.
 * @param previouslyAvailable - Ids that had seats on the previous run.
 *
 * @returns The performances to announce, in listing order.
 */
export function selectNewlyAvailable(
	performances: Array<Performance>,
	previouslyAvailable: Set<string>,
): Array<Performance> {
	return performances.filter(
		(performance) =>
			isAvailable(performance) && !previouslyAvailable.has(performance.id),
	);
}
