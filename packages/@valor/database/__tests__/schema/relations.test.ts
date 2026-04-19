import { describe, expect, it } from 'vitest';
import {
	events,
	eventsRelations,
	matches,
	matchesRelations,
	matchMaps,
	matchMapsRelations,
	playerMatchMapStats,
	playerMatchMapStatsRelations,
	players,
	playersRelations,
	teams,
	teamsRelations,
} from '~/schema';

describe('schema relation declarations', () => {
	it('every table has a relations declaration pointing back at itself', () => {
		expect(eventsRelations.table).toBe(events);
		expect(matchesRelations.table).toBe(matches);
		expect(matchMapsRelations.table).toBe(matchMaps);
		expect(playersRelations.table).toBe(players);
		expect(playerMatchMapStatsRelations.table).toBe(playerMatchMapStats);
		expect(teamsRelations.table).toBe(teams);
	});
});
