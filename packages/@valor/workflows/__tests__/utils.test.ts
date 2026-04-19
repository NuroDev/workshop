import type { ParsedMatch as Match } from '@valor/parser/types';
import type { WorkflowStep } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleUpcomingMatch, isMatchStale } from '~/utils';

function createMatch(overrides: Partial<Match> = {}): Match {
	return {
		bestOf: 3,
		event: null,
		id: 1,
		maps: [],
		patch: null,
		scheduledAt: null,
		scoreTeam1: null,
		scoreTeam2: null,
		status: 'live',
		team1: null,
		team2: null,
		url: '/match/1',
		...overrides,
	} as Match;
}

function createStep(): WorkflowStep {
	return {
		sleep: vi.fn().mockResolvedValue(undefined),
		sleepUntil: vi.fn().mockResolvedValue(undefined),
	} as unknown as WorkflowStep;
}

describe('isMatchStale', () => {
	const threshold = 24 * 60 * 60 * 1000; // 24 hours

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
	});

	it('returns `false` for non-live matches', () => {
		expect(
			isMatchStale(
				createMatch({ scheduledAt: '2020-01-01T00:00:00Z', status: 'upcoming' }),
				threshold,
			),
		).toBe(false);
		expect(
			isMatchStale(
				createMatch({ scheduledAt: '2020-01-01T00:00:00Z', status: 'completed' }),
				threshold,
			),
		).toBe(false);
	});

	it('returns `false` for live matches without a scheduled time', () => {
		expect(
			isMatchStale(
				createMatch({
					// @ts-expect-error Intentionally provide an invalid `scheduledAt` value
					scheduledAt: null,
					status: 'live',
				}),
				threshold,
			),
		).toBe(false);
	});

	it('returns `false` for live matches within the threshold', () => {
		const justBefore = new Date(Date.now() - threshold + 1000).toISOString();
		expect(
			isMatchStale(
				createMatch({
					scheduledAt: justBefore,
					status: 'live',
				}),
				threshold,
			),
		).toBe(false);
	});

	it('returns `true` for live matches past the threshold', () => {
		const longPast = new Date(Date.now() - threshold - 1000).toISOString();
		expect(
			isMatchStale(
				createMatch({ scheduledAt: longPast, status: 'live' }),
				threshold,
			),
		).toBe(true);
	});

	it('returns `false` exactly at the threshold boundary', () => {
		const exact = new Date(Date.now() - threshold).toISOString();
		expect(
			isMatchStale(createMatch({ scheduledAt: exact, status: 'live' }), threshold),
		).toBe(false);
	});
});

describe('handleUpcomingMatch', () => {
	const recentlyPassedMs = 30 * 60 * 1000; // 30 mins

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
	});

	it('sleeps for 5 minutes when no scheduled time is provided', async () => {
		const step = createStep();

		await handleUpcomingMatch(step, 'step-1', undefined, '[test]', recentlyPassedMs);

		expect(step.sleep).toHaveBeenCalledWith('wait-delayed-step-1', '5 minutes');
		expect(step.sleepUntil).not.toHaveBeenCalled();
	});

	it('sleeps until the scheduled time when future', async () => {
		const step = createStep();
		const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

		await handleUpcomingMatch(step, 'step-2', future, '[test]', recentlyPassedMs);

		expect(step.sleepUntil).toHaveBeenCalledTimes(1);

		const [name, when] = (step.sleepUntil as ReturnType<typeof vi.fn>).mock.calls[0]!;

		expect(name).toBe('wait-for-start-step-2');
		expect(when).toBeInstanceOf(Date);
	});

	it('skips sleep when scheduled time recently passed', async () => {
		const step = createStep();
		const recent = new Date(Date.now() - recentlyPassedMs + 1000).toISOString();

		await handleUpcomingMatch(step, 'step-3', recent, '[test]', recentlyPassedMs);

		expect(step.sleep).not.toHaveBeenCalled();
		expect(step.sleepUntil).not.toHaveBeenCalled();
	});

	it('sleeps for 5 minutes when scheduled time is long past', async () => {
		const step = createStep();
		const longPast = new Date(Date.now() - recentlyPassedMs - 1000).toISOString();

		await handleUpcomingMatch(step, 'step-4', longPast, '[test]', recentlyPassedMs);

		expect(step.sleep).toHaveBeenCalledWith('wait-delayed-step-4', '5 minutes');
	});
});
