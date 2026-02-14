import type { z } from 'zod';

import type {
	InsertEventSchema,
	InsertMatchMapSchema,
	InsertMatchSchema,
	InsertPlayerMatchMapStatsSchema,
	InsertPlayerSchema,
	InsertTeamSchema,
	SelectEventSchema,
	SelectMatchMapSchema,
	SelectMatchSchema,
	SelectPlayerMatchMapStatsSchema,
	SelectPlayerSchema,
	SelectTeamSchema,
} from './zod';

export type Event = z.infer<typeof SelectEventSchema>;
export type MatchMap = z.infer<typeof SelectMatchMapSchema>;
export type Match = z.infer<typeof SelectMatchSchema>;
export type PlayerMatchMapStats = z.infer<typeof SelectPlayerMatchMapStatsSchema>;
export type Player = z.infer<typeof SelectPlayerSchema>;
export type Team = z.infer<typeof SelectTeamSchema>;

export type InsertEvent = z.infer<typeof InsertEventSchema>;
export type InsertMatchMap = z.infer<typeof InsertMatchMapSchema>;
export type InsertMatch = z.infer<typeof InsertMatchSchema>;
export type InsertPlayerMatchMapStats = z.infer<typeof InsertPlayerMatchMapStatsSchema>;
export type InsertPlayer = z.infer<typeof InsertPlayerSchema>;
export type InsertTeam = z.infer<typeof InsertTeamSchema>;
