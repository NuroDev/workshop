export const MATCH_STATUSES = ['upcoming', 'live', 'completed'] as const;
export const EVENT_STATUSES = ['upcoming', 'ongoing', 'completed'] as const;

export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type EventStatus = (typeof EVENT_STATUSES)[number];
