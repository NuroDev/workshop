import { MatchTrackerConfig } from '~/types';

export const DEFAULT_MATCH_TRACKER_CONFIG = {
	maxLifetime: 6,
	pollIntervalMs: 15 * 1000, // 15 seconds
	recentlyPassedThresholdMs: 30 * 60 * 1000, // 30 minutes
	retries: {
		backoff: 'exponential',
		delay: '5 seconds',
		limit: 3,
	},
	staleThresholdMs: 24 * 60 * 60 * 1000, // 1 day
} satisfies MatchTrackerConfig;
