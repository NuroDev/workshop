import type { ParsedTeam } from '#/types/team.ts';

/**
 * Lifecycle status of a match.
 *
 * `forfeited` and `cancelled` are terminal states detected from the match
 * header notes; a cancelled match never produces a result, while a forfeited
 * one resolves with a walkover score.
 */
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'forfeited' | 'cancelled';

/**
 * A single step of the map veto phase, parsed from the match header note
 * (for example, `"KRX ban Split; TS pick Haven; Sunset remains"`)
 */
export type MatchVetoAction =
	| {
			/**
			 * Whether the team banned or picked the map
			 */
			action: 'ban' | 'pick';
			/**
			 * Map the action applies to (for example, `"Split"`)
			 */
			map: string;
			/**
			 * Abbreviated team name as it appears in the veto note (for example, `"KRX"`)
			 */
			teamShort: string;
	  }
	| {
			/**
			 * The leftover map that was never picked or banned
			 */
			action: 'remains';
			/**
			 * Map the action applies to (for example, `"Sunset"`)
			 */
			map: string;
	  };

/**
 * How a round was won, derived from the round-strip icon
 */
export type RoundWinMethod = 'defuse' | 'detonation' | 'elimination' | 'time';

/**
 * A single completed round parsed from a map's round strip
 */
export interface ParsedMapRound {
	/**
	 * How the round was won, or `null` when the icon is missing/unknown
	 */
	method: RoundWinMethod | null;
	/**
	 * 1-based round number within the map
	 */
	roundNumber: number;
	/**
	 * Running map score after this round (`title="4-2"` on the round column),
	 * or `null` when the attribute is absent
	 */
	score: { team1: number; team2: number } | null;
	/**
	 * Side the winning team was playing (`mod-t` = attack, `mod-ct` = defense)
	 */
	side: 'attack' | 'defense';
	/**
	 * Which team won the round
	 */
	winner: 'team1' | 'team2';
}

/**
 * Team info as it appears on a match detail page, including their series score
 */
export interface ParsedMatchTeam extends ParsedTeam {
	/**
	 * Number of maps won in the series, if available
	 */
	score?: number;
	/**
	 * Abbreviated team name (for example, `"KRX"`), sourced from the round-strip
	 * header with a scoreboard player-tag fallback. Absent until a map has
	 * data on the page.
	 */
	tag?: string;
}

/**
 * Full match detail scraped from a VLR.gg match page
 */
export interface ParsedMatch {
	/**
	 * Series format (for example, `3` for a BO3, `5` for a BO5)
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
	 * Event series/phase parsed from the match header event link (for example, "Regular Phase: Week 3")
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
	 * Stream links surfaced on the match page, server-rendered only. Streams collapsed
	 * behind "MORE STREAMS" are JS-hydrated and not visible to the parser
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
	/**
	 * Map veto steps in order, or an empty array when no veto note is present
	 * (for example, before the veto phase has happened)
	 */
	vetoes: Array<MatchVetoAction>;
}

/**
 * A stream link listed on a match detail page
 */
export interface ParsedMatchStream {
	/**
	 * Display name of the stream (for example, channel or broadcaster name)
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
	 * Map name (for example, `"Ascent"`, `"Bind"`)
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
	 * Completed rounds in order, or an empty array for unplayed maps
	 * (VLR pre-renders empty round grids before a map starts)
	 */
	rounds: Array<ParsedMapRound>;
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
	 * Agent played (for example, `"Jett"`, `"Omen"`)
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
	 * Headshot percentage (0 to 100)
	 */
	hsPercent?: number;
	/**
	 * KAST percentage, the share of rounds with a Kill, Assist, Survived, or Traded (0 to 100)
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
