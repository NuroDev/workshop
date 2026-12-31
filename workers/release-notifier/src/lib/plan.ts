import type { StagedRelease } from '#/schemas/staged-release.schema.ts';
import type { TrackedRelease } from '#/schemas/tracked-release.schema.ts';

export type Visibility = 'not-public' | 'public' | 'unknown';

export interface Announcement {
	event: 'rejected' | 'released' | 'staged';
	release: StagedRelease;
	trackedIfPostFails: TrackedRelease | null;
	trackedIfPosted: TrackedRelease | null;
}

export interface RunPlan {
	announcements: Array<Announcement>;
	carriedOver: Array<TrackedRelease>;
}

/**
 * Decides what a run announces and tracks. `visibilityById` holds the visibility of the
 * version of each tracked release that left the npm list.
 */
export function planRun(options: {
	staged: ReadonlyArray<StagedRelease>;
	tracked: ReadonlyArray<TrackedRelease>;
	visibilityById: ReadonlyMap<string, Visibility>;
}): RunPlan {
	const { staged, tracked, visibilityById } = options;
	const stagedById = new Map(staged.map((release) => [release.id, release]));
	const announcements: Array<Announcement> = [];
	const carriedOver: Array<TrackedRelease> = [];

	for (const entry of tracked) {
		const { phase, release } = entry;
		if (stagedById.delete(release.id)) {
			carriedOver.push({
				phase: 'staged',
				release,
			});
			continue;
		}

		const visibility = visibilityById.get(release.id);
		if (visibility !== 'public' && visibility !== 'not-public') {
			carriedOver.push(entry);
			continue;
		}

		if (visibility === 'not-public' && phase === 'staged') {
			carriedOver.push({
				phase: 'awaiting-outcome',
				release,
			});
			continue;
		}

		announcements.push({
			event: visibility === 'public' ? 'released' : 'rejected',
			release,
			trackedIfPostFails: entry,
			trackedIfPosted: null,
		});
	}

	for (const release of stagedById.values()) {
		if (release.status === 'validating') continue;

		announcements.push({
			event: 'staged',
			release,
			trackedIfPostFails: null,
			trackedIfPosted: {
				phase: 'staged',
				release,
			},
		});
	}

	return {
		announcements,
		carriedOver,
	};
}

/**
 * Lists what to track after the posts, given the ids of the releases that were posted.
 */
export function settleRun(
	plan: RunPlan,
	postedIds: ReadonlyArray<string>,
): Array<TrackedRelease> {
	const announced = plan.announcements.map(
		({ release, trackedIfPostFails, trackedIfPosted }) =>
			postedIds.includes(release.id) ? trackedIfPosted : trackedIfPostFails,
	);

	return [...plan.carriedOver, ...announced.filter((entry) => entry !== null)];
}
