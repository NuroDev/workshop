import type { ParsedTeam } from '~/types/team';

/**
 * Lifecycle status of a match
 */
export type MatchStatus = 'upcoming' | 'live' | 'completed';

/**
 * Team info as it appears on a match detail page, including their series score
 */
export interface ParsedMatchTeam extends ParsedTeam {
	/**
	 * Number of maps won in the series, if available
	 */
	score?: number;
}

/**
 * Full match detail scraped from a VLR.gg match page
 */
export interface ParsedMatch {
	/**
	 * Series format (e.g. `3` for a BO3, `5` for a BO5)
	 */
	bestOf?: number;
	/**
	 * VLR.gg event ID parsed from the match header event link
	 */
	eventId?: number;
	/**
	 * Event logo URL parsed from the match header event link
	 */
	eventLogo?: string;
	/**
	 * Event name parsed from the match header event link
	 */
	eventName?: string;
	/**
	 * Event series/phase parsed from the match header event link (e.g. "Regular Phase: Week 3")
	 */
	eventSeries?: string;
	/**
	 * VLR.gg match ID
	 */
	id: number;
	/**
	 * Per-map results and player statistics
	 */
	maps: Array<ParsedMatchMap>;
	/**
	 * Game patch version the match was played on
	 */
	patch?: string;
	/**
	 * ISO 8601 timestamp of the scheduled start time
	 */
	scheduledAt?: string;
	/**
	 * Current match status (upcoming, live, or completed)
	 */
	status: MatchStatus;
	/**
	 * Stream links surfaced on the match page (server-rendered only — streams
	 * collapsed behind "MORE STREAMS" are JS-hydrated and not visible to the parser)
	 */
	streams: Array<ParsedMatchStream>;
	/**
	 * First team in the matchup
	 */
	team1: ParsedMatchTeam;
	/**
	 * Second team in the matchup
	 */
	team2: ParsedMatchTeam;
	/**
	 * Relative URL path to the match detail page on VLR.gg
	 */
	url: string;
}

/**
 * A stream link listed on a match detail page
 */
export interface ParsedMatchStream {
	/**
	 * Display name of the stream (e.g. channel or broadcaster name)
	 */
	name: string;
	/**
	 * Absolute URL to the stream
	 */
	url: string;
}

/**
 * Results and player stats for a single map within a match
 */
export interface ParsedMatchMap {
	/**
	 * Map duration in seconds, or `null` if not available
	 */
	duration: number | null;
	/**
	 * Map name (e.g. `"Ascent"`, `"Bind"`)
	 */
	mapName?: string;
	/**
	 * 1-based index of this map in the series
	 */
	mapNumber: number;
	/**
	 * Individual player performance stats for this map
	 */
	playerStats: Array<ParsedPlayerMapStats>;
	/**
	 * First team's round score breakdown for this map
	 */
	team1Score: TeamMapScore;
	/**
	 * Second team's round score breakdown for this map
	 */
	team2Score: TeamMapScore;
}

/**
 * A single player's performance stats on a map
 */
export interface ParsedPlayerMapStats {
	/**
	 * Average Combat Score
	 */
	acs?: number;
	/**
	 * Average Damage per Round
	 */
	adr?: number;
	/**
	 * Agent played (e.g. `"Jett"`, `"Omen"`)
	 */
	agent?: string;
	/**
	 * Total assists
	 */
	assists?: number;
	/**
	 * Total deaths
	 */
	deaths?: number;
	/**
	 * First deaths (rounds where this player died first)
	 */
	firstDeaths?: number;
	/**
	 * First kills (rounds where this player got the opening kill)
	 */
	firstKills?: number;
	/**
	 * Headshot percentage (0–100)
	 */
	hsPercent?: number;
	/**
	 * KAST percentage — rounds with a Kill, Assist, Survived, or Traded (0–100)
	 */
	kast?: number;
	/**
	 * Total kills
	 */
	kills?: number;
	/**
	 * VLR.gg player ID
	 */
	playerId: number;
	/**
	 * Player's display name
	 */
	playerName: string;
	/**
	 * Relative URL path to the player's VLR.gg page
	 */
	playerUrl: string | null;
	/**
	 * Kill/death differential (kills minus deaths)
	 */
	plusMinus?: number;
	/**
	 * VLR.gg team ID the player belongs to for this map
	 */
	teamId: number;
}

/**
 * Round score breakdown for a team on a single map, split by side
 */
export interface TeamMapScore {
	/**
	 * Rounds won on the attacking side
	 */
	atk?: number;
	/**
	 * Rounds won on the defending side
	 */
	def?: number;
	/**
	 * Rounds won in overtime
	 */
	ot?: number;
	/**
	 * Total rounds won
	 */
	total?: number;
}
