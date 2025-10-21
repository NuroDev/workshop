/**
 * Cron schedules used in the application.
 *
 * If you change any of these, make sure you also update the `wrangler.jsonc` triggers section accordingly.
 */
export const CRON_SCHEDULES = {
	/**
	 * Every 30 minutes.
	 */
	EVERY_30_MINUTES: '*/30 * * * *',
	/**
	 * Every 2 hours.
	 */
	EVERY_2_HOURS: '0 */2 * * *',
	/**
	 * Every 6 hours (at :00).
	 */
	EVERY_6_HOURS: '0 */6 * * *',
	/**
	 * Daily at midnight.
	 */
	DAILY: '0 0 * * *',
	/**
	 * Weekly on Sunday at midnight.
	 */
	WEEKLY: '0 0 * * 7',
} as const;
