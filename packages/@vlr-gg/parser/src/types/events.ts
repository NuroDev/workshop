/**
 * Lifecycle status of an event
 */
export type EventStatus = 'upcoming' | 'ongoing' | 'completed';

/**
 * A parsed date range with start and end `Date` objects,
 * or a raw string fallback when the format is unrecognizable.
 */
export type EventDateRange = { end: Date; start: Date } | { raw: string };

/**
 * A parsed prize value with currency and numeric amount,
 * `'TBD'` for undetermined prizes, or `{ raw }` for unrecognizable formats.
 */
export type EventPrize =
	| {
			currency: string;
			local?: { currency: string; value: number };
			value: number;
	  }
	| { raw: string }
	| 'TBD';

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
	 * Parsed prize info, or `null` if no prize is listed
	 */
	prize: EventPrize | null;

	/**
	 * Region flag code (for example, `"br"`, `"us"`)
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
