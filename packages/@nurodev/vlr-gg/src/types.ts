/**
 * Where a match is in its life. `completed`, `forfeited` and `cancelled` are final. A
 * postponed match stays `upcoming`, because it keeps its page and gets a new time.
 */
export type MatchStatus = 'cancelled' | 'completed' | 'forfeited' | 'live' | 'upcoming';

export type EventStatus = 'completed' | 'ongoing' | 'upcoming';

export type TeamSide = 'team1' | 'team2';

/**
 * A team on the page of a match. Until the team is decided, `id` and `url` are `null` and
 * `name` is `TBD`.
 */
export interface MatchTeam {
	id: number | null;
	logo: string | null;
	name: string;
	/**
	 * The maps that the team has won, or `null` before the match starts.
	 */
	score: number | null;
	/**
	 * The short name, such as `KRX`, or `null` until a map has data.
	 */
	tag: string | null;
	url: string | null;
}

/**
 * The event that a match is part of, as the page of the match names it.
 */
export interface MatchEvent {
	id: number | null;
	logo: string | null;
	name: string | null;
	/**
	 * The stage of the event, such as `Playoffs: Grand Final`.
	 */
	series: string | null;
}

/**
 * One step of the map veto. `team` is the short name of the team.
 */
export type MapVeto =
	| {
			action: 'ban' | 'pick';
			map: string;
			team: string;
	  }
	| {
			action: 'remains';
			map: string;
	  };

export interface MatchStream {
	name: string;
	url: string;
}

/**
 * The rounds that a team has won on a map. A value is `null` until the page shows it.
 */
export interface MapScore {
	attack: number | null;
	defense: number | null;
	overtime: number | null;
	total: number | null;
}

/**
 * A finished round of a map.
 */
export interface MapRound {
	/**
	 * How the round was won, or `null` when the page shows no known icon.
	 */
	method: 'defuse' | 'detonation' | 'elimination' | 'time' | null;
	number: number;
	/**
	 * The side that the winner played.
	 */
	side: 'attack' | 'defense';
	winner: TeamSide;
}

/**
 * How a player did on a map. A stat is `null` when the page does not show it.
 */
export interface PlayerStats {
	acs: number | null;
	adr: number | null;
	agent: string | null;
	assists: number | null;
	deaths: number | null;
	firstDeaths: number | null;
	firstKills: number | null;
	/**
	 * The share of hits that were headshots, from 0 to 100.
	 */
	headshotPercent: number | null;
	id: number;
	/**
	 * The share of rounds with a kill, an assist, a survival or a trade, from 0 to 100.
	 */
	kast: number | null;
	kills: number | null;
	name: string;
	team: TeamSide;
	url: string;
}

export interface MatchMap {
	/**
	 * The length of the map in seconds.
	 */
	duration: number | null;
	name: string | null;
	/**
	 * The place of the map in the match, from 1.
	 */
	number: number;
	players: Array<PlayerStats>;
	rounds: Array<MapRound>;
	team1Score: MapScore;
	team2Score: MapScore;
}

export interface Match {
	/**
	 * The most maps that the match can have, such as 3.
	 */
	bestOf: number | null;
	event: MatchEvent;
	id: number;
	maps: Array<MatchMap>;
	/**
	 * The version of the game, such as `12.04`.
	 */
	patch: string | null;
	/**
	 * When the match is due to start, as an ISO 8601 time in UTC.
	 */
	scheduledAt: string | null;
	status: MatchStatus;
	/**
	 * The streams of the match, official ones and co-streams.
	 */
	streams: Array<MatchStream>;
	team1: MatchTeam;
	team2: MatchTeam;
	url: string;
	vetoes: Array<MapVeto>;
}

/**
 * A team in a list of matches. `name` is `TBD` until the team is decided.
 */
export interface MatchListTeam {
	name: string;
	score: number | null;
}

/**
 * A match in the list of upcoming matches or of results.
 */
export interface MatchListItem {
	event: Pick<MatchEvent, 'name' | 'series'>;
	id: number;
	/**
	 * A list does not tell a forfeit from a played match, and shows a cancelled match as
	 * `upcoming`.
	 */
	status: Extract<MatchStatus, 'completed' | 'live' | 'upcoming'>;
	team1: MatchListTeam;
	team2: MatchListTeam;
	url: string;
	winner: TeamSide | null;
}

/**
 * An event in the list of events. `dates` stays text, because the site leaves out the
 * year.
 */
export interface EventListItem {
	dates: string | null;
	id: number;
	logo: string | null;
	prize: string | null;
	/**
	 * The code of the flag that the event shows, such as `br`.
	 */
	region: string | null;
	status: EventStatus;
	title: string;
	url: string;
}

export interface EventLink {
	name: string;
	url: string;
}

export interface EventDetails {
	dates: string | null;
	id: number;
	logo: string | null;
	prize: string | null;
	region: string | null;
	series: EventLink | null;
	stages: Array<EventLink>;
	subtitle: string | null;
	title: string;
	url: string;
}
