/**
 * Parent series information for an event
 */
export interface ParsedEventSeries {
	/**
	 * Series display name (for example, `"Valorant Challengers League 2026"`)
	 */
	name: string;

	/**
	 * Absolute URL to the series page, or `null` if unavailable
	 */
	url: string | null;
}

/**
 * A stage/phase within an event
 */
export interface ParsedEventStage {
	/**
	 * Stage display name (for example, `"Playoffs"`, `"Regular Phase"`)
	 */
	name: string;

	/**
	 * Absolute URL to the stage page
	 */
	url: string;
}

import type { EventDateRange, EventPrize } from '#/types/events.ts';

/**
 * A fully parsed event detail page from VLR.gg
 */
export interface ParsedEvent {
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
	 * Region flag code (for example, `"br"`)
	 */
	region: string | null;

	/**
	 * Parent series info, or `null` if standalone
	 */
	series: ParsedEventSeries | null;

	/**
	 * Event stages/phases
	 */
	stages: Array<ParsedEventStage>;

	/**
	 * Event subtitle/description
	 */
	subtitle: string | null;

	/**
	 * Event display title
	 */
	title: string;

	/**
	 * Absolute URL to the event page on VLR.gg
	 */
	url: string;
}
