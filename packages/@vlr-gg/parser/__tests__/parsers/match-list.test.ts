import { describe, expect, it } from 'vitest';
import { parseMatches } from '~/parsers/matches';
import type { ParsedMatchesItem } from '~/types/matches';

import MATCH_LIST_LIVE_HTML from '../fixtures/html/match-list-live.html?raw';
import MATCH_LIST_RESULTS_HTML from '../fixtures/html/match-list-results.html?raw';

describe('parseMatchList', () => {
	it('should parse completed match results', () => {
		const result = parseMatches(MATCH_LIST_RESULTS_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(2);

		const [first, second] = items as [ParsedMatchesItem, ParsedMatchesItem];
		expect(first).toMatchObject({
			eventName: 'Challengers 2026: Brazil Gamers Club Stage 1',
			eventSeries: 'Regular Phase\u2013Week 3',
			id: 608883,
			status: 'completed',
			team1: {
				name: 'MIBR Academy',
				score: 2,
			},
			team2: {
				name: '2Game Esports',
				score: 1,
			},
		});
		expect(first.url).toContain('/608883/');

		expect(second).toMatchObject({
			eventName: 'Challengers 2026: Brazil Gamers Club Stage 1',
			eventSeries: 'Regular Phase\u2013Week 3',
			id: 608884,
			team1: {
				name: 'ELEVATE',
				score: 2,
			},
			team2: {
				name: 'Equipe Caos',
				score: 0,
			},
		});
	});

	it('should parse live matches', () => {
		const result = parseMatches(MATCH_LIST_LIVE_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(1);

		const [match] = items;
		expect(match).toMatchObject({
			eventName: 'Challengers 2026: North America ACE Stage 1',
			eventSeries: 'Swiss Stage\u2013Round 7 (3-3)',
			id: 620672,
			status: 'live',
			team1: {
				name: 'NRG Academy',
				score: 1,
			},
			team2: {
				name: 'Azure Dragon Gaming',
				score: 1,
			},
		});
	});

	it('should return empty array for HTML with no matches', () => {
		const result = parseMatches('<div>No matches</div>');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(0);
	});
});
