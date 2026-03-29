export const RouteTag = {
	MATCHES: 'Matches',
	SERVICE: 'Service',
	TRACKERS: 'Trackers',
} as const;

/**
 * Cache TTL values in seconds for different match statuses
 */
export const CacheTTL = {
	/** 1 hour for completed matches */
	COMPLETED: 3600,
	/** 10 minutes stale-while-revalidate for completed matches */
	COMPLETED_SWR: 600,
	/** 1 minute for 404 responses */
	NOT_FOUND: 60,
	/** 5 minutes for upcoming matches */
	UPCOMING: 300,
	/** 2 minutes stale-while-revalidate for upcoming matches */
	UPCOMING_SWR: 120,
} as const;
