import { describe, expect, it } from 'vite-plus/test';

import { parseMatches } from '#/parsers/matches.ts';
import MATCH_LIST_LIVE_HTML from '#/tests/fixtures/html/match-list-live.html?raw';
import MATCH_LIST_RESULTS_HTML from '#/tests/fixtures/html/match-list-results.html?raw';
import type { ParsedMatchesItem } from '#/types/matches.ts';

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
			winningTeam: 'team1',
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
			winningTeam: null,
		});
	});

	it('should fall back to completed when a winner is marked but the status text is unusable', () => {
		const html = `
			<a href="/700123/team-a-vs-team-b" class="wf-module-item match-item">
				<div class="match-item-time">3:00 PM</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name"><div class="text-of">Team A</div></div>
						<div class="match-item-vs-team-score">0</div>
					</div>
					<div class="match-item-vs-team mod-winner">
						<div class="match-item-vs-team-name"><div class="text-of">Team B</div></div>
						<div class="match-item-vs-team-score">2</div>
					</div>
				</div>
			</a>
		`;
		const result = parseMatches(html);
		expect(result.isOk()).toBe(true);

		const [match] = result.unwrap();
		expect(match).toMatchObject({
			id: 700123,
			status: 'completed',
			team1: { name: 'Team A' },
			team2: { name: 'Team B' },
			winningTeam: 'team2',
		});
	});

	it('should return empty array for HTML with no matches', () => {
		const result = parseMatches('<div>No matches</div>');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap()).toHaveLength(0);
	});
});
