import { describe, expect, it } from 'vitest';

import { parseMatchList } from '~/parsers/matches/index';
import type { ParsedMatchListItem } from '~/types';
import MATCH_LIST_LIVE_HTML from '../fixtures/html/match-list-live.html?raw';
import MATCH_LIST_RESULTS_HTML from '../fixtures/html/match-list-results.html?raw';

describe('parseMatchList', () => {
	it('should parse completed match results', () => {
		const result = parseMatchList(MATCH_LIST_RESULTS_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(2);

		const [first, second] = items as [ParsedMatchListItem, ParsedMatchListItem];
		expect(first.id).toBe(608883);
		expect(first.status).toBe('completed');
		expect(first.team1Name).toBe('MIBR Academy');
		expect(first.team2Name).toBe('2Game Esports');
		expect(first.scoreTeam1).toBe(2);
		expect(first.scoreTeam2).toBe(1);
		expect(first.scheduledAt).toBe('8:00 PM');
		expect(first.eta).toBe('3h 25m');
		expect(first.url).toContain('/608883/');

		expect(second.id).toBe(608884);
		expect(second.team1Name).toBe('ELEVATE');
		expect(second.team2Name).toBe('Equipe Caos');
		expect(second.scoreTeam1).toBe(2);
		expect(second.scoreTeam2).toBe(0);
	});

	it('should parse live matches', () => {
		const result = parseMatchList(MATCH_LIST_LIVE_HTML);
		expect(result.isOk()).toBe(true);

		const items = result.unwrap();
		expect(items).toHaveLength(1);

		const [match] = items as [ParsedMatchListItem];
		expect(match.id).toBe(620672);
		expect(match.status).toBe('live');
		expect(match.team1Name).toBe('NRG Academy');
		expect(match.team2Name).toBe('Azure Dragon Gaming');
		expect(match.scoreTeam1).toBe(1);
		expect(match.scoreTeam2).toBe(1);
	});

	it('should return empty array for HTML with no matches', () => {
		const result = parseMatchList('<div>No matches</div>');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(0);
	});
});
