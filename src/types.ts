import type { events } from './schema/events';
import type { matchMaps } from './schema/match-maps';
import type { matches } from './schema/matches';
import type { playerMatchMapStats } from './schema/player-match-map-stats';
import type { players } from './schema/players';
import type { teams } from './schema/teams';

export type Event = typeof events.$inferSelect;
export type InsertEvent = typeof events.$inferInsert;

export type Match = typeof matches.$inferSelect;
export type InsertMatch = typeof matches.$inferInsert;

export type MatchMap = typeof matchMaps.$inferSelect;
export type InsertMatchMap = typeof matchMaps.$inferInsert;

export type Player = typeof players.$inferSelect;
export type InsertPlayer = typeof players.$inferInsert;

export type PlayerMatchMapStats = typeof playerMatchMapStats.$inferSelect;
export type InsertPlayerMatchMapStats = typeof playerMatchMapStats.$inferInsert;

export type Team = typeof teams.$inferSelect;
export type InsertTeam = typeof teams.$inferInsert;
