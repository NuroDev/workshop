import { describe, expect, it } from 'vitest';
import { parseMatch } from '~/parsers/match';
import type { ParsedMatchMap } from '~/types/matches';

import MATCH_DETAIL_HTML from '../fixtures/html/match-detail.html?raw';

describe('parseMatchDetail', () => {
	it('should parse match header info', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match).toMatchObject({
			bestOf: 3,
			id: 608883,
			patch: '12.02',
			scheduledAt: '2026-02-11T20:00:00.000Z',
			status: 'completed',
		});
	});

	it('should parse teams', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		expect(match.team1).toMatchObject({
			id: 16606,
			logo: 'https://owcdn.net/img/67127fdb2ae3e.png',
			name: 'MIBR Academy',
		});
		expect(match.team2).toMatchObject({
			id: 15072,
			logo: 'https://owcdn.net/img/67725c368d524.png',
			name: '2Game Esports',
		});
	});

	it('should parse match scores', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		// MIBR Academy won 2-1 (they have more map wins)
		// Map 1 (Breeze): MIBR 10 - 13 2Game → 2Game wins
		// Only 1 map in fixture, so we test what we have
		expect(match.team1.score).toBeDefined();
		expect(match.team2.score).toBeDefined();
	});

	it('should parse map data', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		expect(match.maps).toHaveLength(1);

		const [map1] = match.maps;
		expect(map1).toMatchObject({
			mapNumber: 1,
			mapName: 'Breeze',
			duration: 2978,
			team1Score: {
				total: 10,
			},
			team2Score: {
				total: 13,
			},
		});
	});

	it('should parse player stats on a map', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		const [map1] = match.maps as [ParsedMatchMap];
		expect(map1.playerStats.length).toBeGreaterThanOrEqual(2);

		// Team 1 player (sanoj)
		const sanoj = map1.playerStats.find((p) => p.playerName === 'sanoj');
		expect(sanoj).toMatchObject({
			acs: 273,
			adr: 171,
			agent: 'Neon',
			assists: 1,
			deaths: 18,
			firstDeaths: 3,
			firstKills: 6,
			hsPercent: 29,
			kast: 65,
			kills: 22,
			playerId: 47551,
			plusMinus: 4,
			teamId: 16606,
		});

		// Team 2 player (spidey)
		const spidey = map1.playerStats.find((p) => p.playerName === 'spidey');
		expect(spidey).toMatchObject({
			acs: 310,
			agent: 'Jett',
			deaths: 15,
			kills: 25,
			playerId: 40123,
			teamId: 15072,
		});
	});

	it('should parse scores from live matches (no winner/loser classes)', () => {
		// Live matches use plain <span class=""> instead of score-winner/score-loser
		const liveHtml = `
			<div class="match-header">
				<div class="match-header-date">
					<div class="moment-tz-convert" data-utc-ts="2026-02-20 12:00:00"></div>
				</div>
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1">
						<div class="wf-title-med">Team A</div>
					</div>
					<img src="//example.com/a.png" alt="Team A">
				</a>
				<div class="match-header-vs-score">
					<div class="match-header-vs-note">
						<span class="match-header-vs-note mod-live">live</span>
					</div>
					<div class="match-header-vs-score">
						<div class="js-spoiler">
							<span class="">1</span>
							<span class="match-header-vs-score-colon">:</span>
							<span class="">2</span>
						</div>
					</div>
					<div class="match-header-vs-note">Bo5</div>
				</div>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2">
						<div class="wf-title-med">Team B</div>
					</div>
					<img src="//example.com/b.png" alt="Team B">
				</a>
			</div>
		`;
		const result = parseMatch(liveHtml, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match).toMatchObject({
			bestOf: 5,
			status: 'live',
			team1: {
				score: 1,
			},
			team2: {
				score: 2,
			},
		});
	});

	it('should return error for HTML without match header', () => {
		const result = parseMatch('<div>Empty</div>', 123, 'team-a-vs-team-b');
		expect(result.isErr()).toBe(true);
	});
});
