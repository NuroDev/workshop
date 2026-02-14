import { createInsertSchema, createSelectSchema } from 'drizzle-zod';

import {
	events,
	matches,
	matchMaps,
	playerMatchMapStats,
	players,
	teams,
} from './schema';

// ─── Select Schemas ──────────────────────────────────────────────────

export const SelectEvent = createSelectSchema(events);
export const SelectMatch = createSelectSchema(matches);
export const SelectMatchMap = createSelectSchema(matchMaps);
export const SelectPlayer = createSelectSchema(players);
export const SelectPlayerMatchMapStats = createSelectSchema(playerMatchMapStats);
export const SelectTeam = createSelectSchema(teams);

// ─── Insert Schemas ──────────────────────────────────────────────────

export const InsertEvent = createInsertSchema(events);
export const InsertMatch = createInsertSchema(matches);
export const InsertMatchMap = createInsertSchema(matchMaps);
export const InsertPlayer = createInsertSchema(players);
export const InsertPlayerMatchMapStats = createInsertSchema(playerMatchMapStats);
export const InsertTeam = createInsertSchema(teams);
