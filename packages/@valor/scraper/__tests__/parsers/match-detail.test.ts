import { describe, expect, it } from 'vitest';

import { parseMatchDetail } from '~/parsers/matches/detail';
import type { ParsedMatchMap } from '~/types';
import MATCH_DETAIL_HTML from '../fixtures/html/match-detail.html?raw';

describe('parseMatchDetail', () => {
	it('should parse match header info', () => {
		const result = parseMatchDetail(MATCH_DETAIL_HTML, 608883);
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match.id).toBe(608883);
		expect(match.status).toBe('completed');
		expect(match.eventId).toBe(2787);
		expect(match.eventName).toBe('Challengers 2026: Brazil Gamers Club Stage 1');
		expect(match.patch).toBe('12.02');
		expect(match.scheduledAt).toBe('2026-02-11 15:00:00');
	});

	it('should parse teams', () => {
		const result = parseMatchDetail(MATCH_DETAIL_HTML, 608883);
		const match = result.unwrap();

		expect(match.team1.id).toBe(16606);
		expect(match.team1.name).toBe('MIBR Academy');
		expect(match.team1.logo).toBe('//owcdn.net/img/67127fdb2ae3e.png');

		expect(match.team2.id).toBe(15072);
		expect(match.team2.name).toBe('2Game Esports');
	});

	it('should parse match scores', () => {
		const result = parseMatchDetail(MATCH_DETAIL_HTML, 608883);
		const match = result.unwrap();

		// MIBR Academy won 2-1 (they have more map wins)
		// Map 1 (Breeze): MIBR 10 - 13 2Game → 2Game wins
		// Only 1 map in fixture, so we test what we have
		expect(match.scoreTeam1).toBeDefined();
		expect(match.scoreTeam2).toBeDefined();
	});

	it('should parse map data', () => {
		const result = parseMatchDetail(MATCH_DETAIL_HTML, 608883);
		const match = result.unwrap();

		expect(match.maps).toHaveLength(1);

		const [map1] = match.maps as [ParsedMatchMap];
		expect(map1.mapNumber).toBe(1);
		expect(map1.mapName).toBe('Breeze');
		expect(map1.duration).toBe('49:38');
		expect(map1.scoreTeam1).toBe(10);
		expect(map1.scoreTeam2).toBe(13);
	});

	it('should parse player stats on a map', () => {
		const result = parseMatchDetail(MATCH_DETAIL_HTML, 608883);
		const match = result.unwrap();

		const [map1] = match.maps as [ParsedMatchMap];
		expect(map1.playerStats.length).toBeGreaterThanOrEqual(2);

		// Team 1 player (sanoj)
		const sanoj = map1.playerStats.find((p) => p.playerName === 'sanoj');
		expect(sanoj).toBeDefined();
		expect(sanoj?.playerId).toBe(47551);
		expect(sanoj?.agent).toBe('Neon');
		expect(sanoj?.acs).toBe(273);
		expect(sanoj?.kills).toBe(22);
		expect(sanoj?.deaths).toBe(18);
		expect(sanoj?.assists).toBe(1);
		expect(sanoj?.plusMinus).toBe(4);
		expect(sanoj?.kast).toBe(65);
		expect(sanoj?.adr).toBe(171);
		expect(sanoj?.hsPercent).toBe(29);
		expect(sanoj?.firstKills).toBe(6);
		expect(sanoj?.firstDeaths).toBe(3);
		expect(sanoj?.teamId).toBe(16606);

		// Team 2 player (spidey)
		const spidey = map1.playerStats.find((p) => p.playerName === 'spidey');
		expect(spidey).toBeDefined();
		expect(spidey?.playerId).toBe(40123);
		expect(spidey?.agent).toBe('Jett');
		expect(spidey?.acs).toBe(310);
		expect(spidey?.kills).toBe(25);
		expect(spidey?.deaths).toBe(15);
		expect(spidey?.teamId).toBe(15072);
	});

	it('should return error for HTML without match header', () => {
		const result = parseMatchDetail('<div>Empty</div>', 123);
		expect(result.isErr()).toBe(true);
	});
});
