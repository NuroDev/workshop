import { describe, it } from 'vite-plus/test';

import { planRun, settleRun } from '#/lib/plan.ts';
import { buildRelease, buildTracked } from '#/tests/helpers/release.ts';

const release = buildRelease();

describe('a release that is not tracked', () => {
	it('is announced as staged, and tracked only once it is posted', ({ expect }) => {
		const plan = planRun({
			staged: [release],
			tracked: [],
			visibilityById: new Map(),
		});

		expect(plan.announcements).toMatchObject([
			{
				event: 'staged',
				release,
			},
		]);
		expect(settleRun(plan, [release.id])).toEqual([buildTracked('staged')]);
		expect(settleRun(plan, [])).toEqual([]);
	});

	it('is announced once when npm lists it twice', ({ expect }) => {
		const plan = planRun({
			staged: [release, release],
			tracked: [],
			visibilityById: new Map(),
		});

		expect(plan.announcements).toHaveLength(1);
	});

	it('is not announced or tracked while npm still validates it', ({ expect }) => {
		const plan = planRun({
			staged: [
				buildRelease({
					status: 'validating',
				}),
			],
			tracked: [],
			visibilityById: new Map(),
		});

		expect(plan.announcements).toEqual([]);
		expect(settleRun(plan, [])).toEqual([]);
	});
});

describe('a tracked release with nothing to announce', () => {
	it.for([
		{
			isListed: true,
			name: 'stays staged while npm lists it',
			next: 'staged',
			phase: 'staged',
			visibility: 'unknown',
		},
		{
			isListed: true,
			name: 'is staged again when npm lists it again',
			next: 'staged',
			phase: 'awaiting-outcome',
			visibility: 'unknown',
		},
		{
			isListed: false,
			name: 'awaits its outcome when it leaves the list and is not public',
			next: 'awaiting-outcome',
			phase: 'staged',
			visibility: 'not-public',
		},
		{
			isListed: false,
			name: 'stays staged when its check failed',
			next: 'staged',
			phase: 'staged',
			visibility: 'unknown',
		},
		{
			isListed: false,
			name: 'keeps awaiting its outcome when its check failed',
			next: 'awaiting-outcome',
			phase: 'awaiting-outcome',
			visibility: 'unknown',
		},
	] as const)('$name', ({ isListed, next, phase, visibility }, { expect }) => {
		const plan = planRun({
			staged: isListed ? [release] : [],
			tracked: [buildTracked(phase)],
			visibilityById: new Map([[release.id, visibility]]),
		});

		expect(plan.announcements).toEqual([]);
		expect(settleRun(plan, [])).toEqual([buildTracked(next)]);
	});
});

describe('a tracked release with an outcome', () => {
	it.for([
		{
			event: 'released',
			phase: 'staged',
			visibility: 'public',
		},
		{
			event: 'released',
			phase: 'awaiting-outcome',
			visibility: 'public',
		},
		{
			event: 'rejected',
			phase: 'awaiting-outcome',
			visibility: 'not-public',
		},
	] as const)(
		'is $event from $phase, and stays as it was until that is posted',
		({ event, phase, visibility }, { expect }) => {
			const plan = planRun({
				staged: [],
				tracked: [buildTracked(phase)],
				visibilityById: new Map([[release.id, visibility]]),
			});

			expect(plan.announcements).toMatchObject([
				{
					event,
					release,
				},
			]);
			expect(settleRun(plan, [release.id])).toEqual([]);
			expect(settleRun(plan, [])).toEqual([buildTracked(phase)]);
		},
	);
});
