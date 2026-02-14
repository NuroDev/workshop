// ─── Match List ──────────────────────────────────────────────────────

export interface ParsedMatchListItem {
	eta?: string;
	eventLogo?: string;
	eventName?: string;
	id: number;
	scheduledAt?: string;
	scoreTeam1?: number;
	scoreTeam2?: number;
	slug: string;
	status: 'upcoming' | 'live' | 'completed';
	team1Logo?: string;
	team1Name?: string;
	team2Logo?: string;
	team2Name?: string;
	url: string;
}

// ─── Match Detail ────────────────────────────────────────────────────

export interface ParsedMatchDetail {
	bestOf?: number;
	eventId?: number;
	eventName?: string;
	eventUrl?: string;
	id: number;
	maps: Array<ParsedMatchMap>;
	patch?: string;
	scheduledAt?: string;
	scoreTeam1?: number;
	scoreTeam2?: number;
	status: 'upcoming' | 'live' | 'completed';
	team1: ParsedTeam;
	team2: ParsedTeam;
	url: string;
}

export interface ParsedMatchMap {
	duration?: string;
	mapName?: string;
	mapNumber: number;
	playerStats: Array<ParsedPlayerMapStats>;
	scoreTeam1?: number;
	scoreTeam1Atk?: number;
	scoreTeam1Def?: number;
	scoreTeam1Ot?: number;
	scoreTeam2?: number;
	scoreTeam2Atk?: number;
	scoreTeam2Def?: number;
	scoreTeam2Ot?: number;
}

export interface ParsedPlayerMapStats {
	acs?: number;
	adr?: number;
	agent?: string;
	assists?: number;
	deaths?: number;
	firstDeaths?: number;
	firstKills?: number;
	hsPercent?: number;
	kast?: number;
	kills?: number;
	playerId: number;
	playerName: string;
	plusMinus?: number;
	teamId: number;
}

// ─── Team ────────────────────────────────────────────────────────────

export interface ParsedTeam {
	id: number;
	logo?: string;
	name: string;
	url?: string;
}

// ─── Event ───────────────────────────────────────────────────────────

export interface ParsedEventListItem {
	dateEnd?: string;
	dateStart?: string;
	id: number;
	logo?: string;
	prize?: string;
	region?: string;
	status: 'upcoming' | 'ongoing' | 'completed';
	tier?: string;
	title: string;
	url: string;
}

// ─── News ────────────────────────────────────────────────────────────

export interface ParsedNewsItem {
	id: number;
	publishedAt?: string;
	region?: string;
	title: string;
	url: string;
}
