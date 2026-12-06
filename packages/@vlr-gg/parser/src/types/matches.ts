import type { MatchStatus } from '#/types/match.ts';

/**
 * Abbreviated team info as it appears in a match list entry
 */
export interface ParsedMatchesTeam {
	/**
	 * Team display name, or `null` if TBD
	 */
	name: string | null;
	/**
	 * Team's match score, or `null` if the match hasn't started
	 */
	score: number | null;
}

/**
 * A single match entry scraped from the VLR.gg match list page
 */
export interface ParsedMatchesItem {
	/**
	 * Event display name (for example, `"VCT 2026: Pacific Kickoff"`),
	 * or `null` if no event label is present.
	 */
	eventName: string | null;
	/**
	 * Event series/phase label (for example, `"Regular Phase\u2013Week 3"`),
	 * or `null` if no series label is present.
	 */
	eventSeries: string | null;
	/**
	 * VLR.gg match ID
	 */
	id: number;
	/**
	 * URL slug identifying the match (for example, `"team-a-vs-team-b"`)
	 */
	slug: string;
	/**
	 * Current match status (upcoming, live, or completed)
	 */
	status: MatchStatus;
	/**
	 * First team in the matchup
	 */
	team1: ParsedMatchesTeam;
	/**
	 * Second team in the matchup
	 */
	team2: ParsedMatchesTeam;
	/**
	 * Absolute URL path to the match detail page on VLR.gg
	 */
	url: string;
	/**
	 * Which team VLR marks as the match winner (`mod-winner` on the team
	 * block), or `null` while the match is live/upcoming or unmarked
	 */
	winningTeam: 'team1' | 'team2' | null;
}
