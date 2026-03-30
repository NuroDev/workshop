import type { EventStatus } from '@valor/database/enums';

/**
 * A parsed date range with start and end `Date` objects,
 * or a raw string fallback when the format is unrecognizable.
 */
export type EventDateRange = { end: Date; start: Date } | { raw: string };

/**
 * A single event entry scraped from the VLR.gg events list page
 */
export interface ParsedEventsItem {
	/**
	 * Parsed date range, or `null` if no dates are present
	 */
	dates: EventDateRange | null;

	/**
	 * VLR.gg event ID
	 */
	id: number;

	/**
	 * Absolute URL to the event logo image
	 */
	logo: string | null;

	/**
	 * Raw prize text (e.g. `"$67,091"`)
	 */
	prize: string | null;

	/**
	 * Region flag code (e.g. `"br"`, `"us"`)
	 */
	region: string | null;

	/**
	 * URL slug identifying the event
	 */
	slug: string;

	/**
	 * Current event status
	 */
	status: EventStatus;

	/**
	 * Event display title
	 */
	title: string;

	/**
	 * Absolute URL to the event page on VLR.gg
	 */
	url: string;
}
