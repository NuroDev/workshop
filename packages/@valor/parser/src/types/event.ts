/**
 * Parent series information for an event
 */
export interface ParsedEventSeries {
	/**
	 * Series display name (e.g. `"Valorant Challengers League 2026"`)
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
	 * Stage display name (e.g. `"Playoffs"`, `"Regular Phase"`)
	 */
	name: string;

	/**
	 * Absolute URL to the stage page
	 */
	url: string;
}

/**
 * A fully parsed event detail page from VLR.gg
 */
export interface ParsedEvent {
	/**
	 * End date as raw text (e.g. `"Mar 30, 2026"`)
	 */
	dateEnd: string | null;

	/**
	 * Start date as raw text (e.g. `"Jan 28, 2026"`)
	 */
	dateStart: string | null;

	/**
	 * VLR.gg event ID
	 */
	id: number;

	/**
	 * Absolute URL to the event logo image
	 */
	logo: string | null;

	/**
	 * Raw prize text (e.g. `"405,000 BRL ~ $67,091 USD"`)
	 */
	prize: string | null;

	/**
	 * Region flag code (e.g. `"br"`)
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
