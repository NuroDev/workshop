import type { MatchStatus } from '@valor/database/enums';
import type { ParsedMatchesItem } from '@valor/scraper/types';
import { Agent, callable, getAgentByName } from 'agents';
import { TRACKER_MANAGER_INSTANCE_NAME } from '~/constants';

const CLEANUP_INTERVAL_SECONDS = 300; // 5 min sweep
const STALE_THRESHOLD_MS = 10 * 60 * 1_000; // 10 min no-heartbeat = stale

interface TrackedMatch {
	lastReportedAt: number;
	matchId: number;
	slug: string;
	startedAt: number;
	status: MatchStatus;
}

interface MatchTrackerManagerState {
	registry: Record<number, TrackedMatch>;
}

export class MatchTrackerManager extends Agent<Env, MatchTrackerManagerState> {
	initialState: MatchTrackerManagerState = {
		registry: {},
	};

	@callable()
	public async trackMatch(
		match: ParsedMatchesItem,
	): Promise<'started' | 'already_tracking'> {
		const { registry } = this.state;
		if (registry[match.id]) {
			return 'already_tracking';
		}

		const now = Date.now();
		this.setState({
			...this.state,
			registry: {
				...registry,
				[match.id]: {
					lastReportedAt: now,
					matchId: match.id,
					slug: match.slug,
					startedAt: now,
					status: match.status,
				},
			},
		});

		const stub = await getAgentByName(this.env.MATCH_TRACKER, `match-${match.id}`);
		await stub.startTracking(match);

		await this.ensureCleanupInterval();

		return 'started';
	}

	@callable()
	public async trackMatches(
		matches: Array<ParsedMatchesItem>,
	): Promise<{ alreadyTracking: number; failed: number; started: number }> {
		const results = await Promise.allSettled(
			matches.map((match) => this.trackMatch(match)),
		);

		let alreadyTracking = 0;
		let failed = 0;
		let started = 0;
		for (const result of results) {
			if (result.status === 'rejected') {
				failed++;
				console.error(
					`[${TRACKER_MANAGER_INSTANCE_NAME}] Failed to track match:`,
					result.reason,
				);
				continue;
			}

			if (result.value === 'started') {
				started++;
				continue;
			}

			alreadyTracking++;
		}

		return { alreadyTracking, failed, started };
	}

	@callable()
	public async stopMatch(matchId: number): Promise<'stopped' | 'not_found'> {
		const { registry } = this.state;
		if (!registry[matchId]) {
			return 'not_found';
		}

		const entry = registry[matchId];
		await this.forceStopChild(entry.matchId, entry.slug);

		const { [matchId]: _, ...rest } = registry;
		this.setState({ ...this.state, registry: rest });

		return 'stopped';
	}

	@callable()
	public async stopAllMatches(): Promise<number> {
		const { registry } = this.state;
		const entries = Object.values(registry);

		await Promise.allSettled(
			entries.map((entry) => this.forceStopChild(entry.matchId, entry.slug)),
		);

		this.setState({ ...this.state, registry: {} });

		// Cancel cleanup interval since registry is empty
		for (const schedule of this.getSchedules()) {
			await this.cancelSchedule(schedule.id);
		}

		return entries.length;
	}

	@callable()
	public listTrackers(): Array<TrackedMatch> {
		return Object.values(this.state.registry);
	}

	@callable()
	public reportStatus(matchId: number, status: MatchStatus): void {
		const { registry } = this.state;

		const entry = registry[matchId];
		if (!entry) {
			return;
		}

		if (status === 'completed') {
			const { [matchId]: _, ...rest } = registry;
			this.setState({ ...this.state, registry: rest });
			return;
		}

		this.setState({
			...this.state,
			registry: {
				...registry,
				[matchId]: {
					...entry,
					lastReportedAt: Date.now(),
					status,
				},
			},
		});
	}

	public async cleanupSweep(): Promise<void> {
		const { registry } = this.state;
		const entries = Object.values(registry);
		const now = Date.now();
		let removed = 0;

		for (const entry of entries) {
			if (now - entry.lastReportedAt > STALE_THRESHOLD_MS) {
				console.warn(
					`[${TRACKER_MANAGER_INSTANCE_NAME}] Stale tracker detected, force-stopping`,
					{
						lastReportedAt: new Date(entry.lastReportedAt).toISOString(),
						matchId: entry.matchId,
					},
				);
				await this.forceStopChild(entry.matchId, entry.slug);

				const { [entry.matchId]: _, ...rest } = this.state.registry;
				this.setState({ ...this.state, registry: rest });
				removed++;
			}
		}

		if (removed > 0) {
			console.log(`[${TRACKER_MANAGER_INSTANCE_NAME}] Cleanup sweep completed`, {
				remaining: Object.keys(this.state.registry).length,
				removed,
			});
		}

		// Cancel interval if registry is now empty
		if (Object.keys(this.state.registry).length === 0) {
			for (const schedule of this.getSchedules()) {
				await this.cancelSchedule(schedule.id);
			}
		}
	}

	private async forceStopChild(matchId: number, _slug: string): Promise<void> {
		try {
			const stub = await getAgentByName(this.env.MATCH_TRACKER, `match-${matchId}`);
			await stub.stopTracking();
		} catch (error) {
			console.error(`[${TRACKER_MANAGER_INSTANCE_NAME}] Failed to stop child`, {
				error: error instanceof Error ? error.message : String(error),
				matchId,
			});
		}
	}

	private async ensureCleanupInterval(): Promise<void> {
		const schedules = this.getSchedules();

		const hasInterval = schedules.some((s) => s.type === 'interval');
		if (!hasInterval) {
			await this.scheduleEvery(CLEANUP_INTERVAL_SECONDS, 'cleanupSweep');
		}
	}
}
