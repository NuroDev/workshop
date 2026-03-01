import type { ParsedMatch, ParsedMatchesItem } from '@valor/parser/types';
import { env, introspectWorkflowInstance } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

function createMockInput(overrides?: Partial<ParsedMatchesItem>): ParsedMatchesItem {
	return {
		id: 12345,
		slug: 'team-a-vs-team-b',
		status: 'upcoming',
		team1: { name: 'Team A', score: null },
		team2: { name: 'Team B', score: null },
		url: '/12345/team-a-vs-team-b',
		...overrides,
	};
}

function createMockDetail(overrides?: Partial<ParsedMatch>): ParsedMatch {
	return {
		id: 12345,
		maps: [],
		status: 'upcoming',
		team1: { id: 1, logo: null, name: 'Team A', url: '/team/1', score: 0 },
		team2: { id: 2, logo: null, name: 'Team B', url: '/team/2', score: 0 },
		url: '/12345/team-a-vs-team-b',
		...overrides,
	};
}

describe('MatchTrackerWorkflow', () => {
	it('should skip workflow when match has TBD teams', async () => {
		const instanceId = 'test-tbd-teams';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		await instance.modify(async (m) => {
			await m.disableSleeps();
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					team1: { name: 'TBD', score: null },
					team2: { name: 'Team B', score: null },
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: null,
			status: 'skipped',
		});
	});

	it('should complete immediately when initial fetch returns completed', async () => {
		const instanceId = 'test-already-completed';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'completed',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should complete when live match completes on first poll', async () => {
		const instanceId = 'test-live-completes-first-poll';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const liveDetail = createMockDetail({ status: 'live' });
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
			await m.mockStepResult({ name: 'fetch-0' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'live',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should sleep until scheduled start for upcoming match with future time', async () => {
		const instanceId = 'test-upcoming-future-scheduled';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const futureDate = new Date(Date.now() + 60 * 60 * 1000).toISOString();
		const upcomingDetail = createMockDetail({
			scheduledAt: futureDate,
			status: 'upcoming',
		});
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, upcomingDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
			await m.mockStepResult({ name: 'fetch-0' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput(),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should poll immediately for recently-passed scheduled time (<= 30 min ago)', async () => {
		const instanceId = 'test-recently-passed-scheduled';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const recentPastDate = new Date(Date.now() - 5 * 60 * 1000).toISOString(); // 5 min ago
		const recentlyPassedDetail = createMockDetail({
			scheduledAt: recentPastDate,
			status: 'upcoming',
		});
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, recentlyPassedDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
			await m.mockStepResult({ name: 'fetch-0' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput(),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should sleep 5 minutes for delayed match (past scheduled time > 30 min)', async () => {
		const instanceId = 'test-delayed-past-scheduled';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const pastDate = new Date(Date.now() - 45 * 60 * 1000).toISOString(); // 45 min ago
		const delayedDetail = createMockDetail({
			scheduledAt: pastDate,
			status: 'upcoming',
		});
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, delayedDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
			await m.mockStepResult({ name: 'fetch-0' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput(),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should sleep 5 minutes for upcoming match without scheduled time', async () => {
		const instanceId = 'test-upcoming-no-scheduled';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const upcomingDetail = createMockDetail({ status: 'upcoming' });
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, upcomingDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
			await m.mockStepResult({ name: 'fetch-0' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput(),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should poll multiple iterations before completing', async () => {
		const instanceId = 'test-multiple-polls';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const liveDetail = createMockDetail({ status: 'live' });
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();

			await m.mockStepResult({ name: 'fetch-initial' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);

			// Three polls that stay live
			for (let i = 0; i < 3; i++) {
				await m.mockStepResult({ name: `fetch-${i}` }, liveDetail);
				await m.mockStepResult({ name: `upsert-${i}` }, null);
			}

			// Fourth poll completes
			await m.mockStepResult({ name: 'fetch-3' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-3' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'live',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});

	it('should cancel workflow when live match is stale (scheduled >1 day ago)', async () => {
		const instanceId = 'test-stale-live-match';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const staleDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days ago
		const staleLiveDetail = createMockDetail({
			scheduledAt: staleDate,
			status: 'live',
		});

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, staleLiveDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'live',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: null,
			status: 'stale',
		});
	});

	it('should cancel workflow when match becomes stale during polling', async () => {
		const instanceId = 'test-stale-during-poll';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const recentDate = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1 hour ago
		const staleDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days ago
		const liveDetail = createMockDetail({
			scheduledAt: recentDate,
			status: 'live',
		});
		const staleLiveDetail = createMockDetail({
			scheduledAt: staleDate,
			status: 'live',
		});

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);

			// First poll is fine
			await m.mockStepResult({ name: 'fetch-0' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);

			// Second poll returns stale data
			await m.mockStepResult({ name: 'fetch-1' }, staleLiveDetail);
			await m.mockStepResult({ name: 'upsert-1' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'live',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: null,
			status: 'stale',
		});
	});

	it('should continue polling when match returns upcoming during poll loop', async () => {
		const instanceId = 'test-upcoming-during-poll';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const upcomingDetail = createMockDetail({ status: 'upcoming' });
		const liveDetail = createMockDetail({ status: 'live' });
		const completedDetail = createMockDetail({ status: 'completed' });

		await instance.modify(async (m) => {
			await m.disableSleeps();
			await m.mockStepResult({ name: 'fetch-initial' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-initial' }, null);

			// First poll returns live
			await m.mockStepResult({ name: 'fetch-0' }, liveDetail);
			await m.mockStepResult({ name: 'upsert-0' }, null);

			// Second poll returns upcoming (match reverted)
			await m.mockStepResult({ name: 'fetch-1' }, upcomingDetail);
			await m.mockStepResult({ name: 'upsert-1' }, null);

			// Third poll completes
			await m.mockStepResult({ name: 'fetch-2' }, completedDetail);
			await m.mockStepResult({ name: 'upsert-2' }, null);
		});

		await env.MATCH_TRACKER.create({
			id: instanceId,
			params: {
				match: createMockInput({
					status: 'live',
				}),
			},
		});

		await expect(instance.waitForStatus('complete')).resolves.not.toThrow();

		const output = await instance.getOutput();
		expect(output).toEqual({
			data: completedDetail,
			status: 'complete',
		});
	});
});
