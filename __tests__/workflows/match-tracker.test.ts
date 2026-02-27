import { env, introspectWorkflowInstance } from 'cloudflare:test';
import type { ParsedMatch, ParsedMatchesItem } from '@valor/scraper/types';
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

	it('should sleep 5 minutes for delayed match (past scheduled time)', async () => {
		const instanceId = 'test-delayed-past-scheduled';

		await using instance = await introspectWorkflowInstance(
			env.MATCH_TRACKER,
			instanceId,
		);

		const pastDate = new Date(Date.now() - 30 * 60 * 1000).toISOString();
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
