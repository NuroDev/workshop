export const EVENT_STATUSES = ['upcoming', 'ongoing', 'completed'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_TIERS = [
	'vct',
	'vcl',
	't3',
	'game_changers',
	'collegiate',
	'offseason',
] as const;
export type EventTier = (typeof EVENT_TIERS)[number];

export const MATCH_STATUSES = ['upcoming', 'live', 'completed'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];
