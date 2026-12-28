import { describe, it } from 'vite-plus/test';

import { parseEvent, parseEvents, parseMatches } from '#/parser.ts';
import EVENT from '#/tests/fixtures/event.html?raw';
import EVENTS_EMPTY from '#/tests/fixtures/events-empty.html?raw';
import EVENTS from '#/tests/fixtures/events.html?raw';
import MATCHES from '#/tests/fixtures/matches.html?raw';
import NOT_FOUND from '#/tests/fixtures/not-found.html?raw';
import RESULTS from '#/tests/fixtures/results.html?raw';

describe('parseMatches', () => {
	it('reads live and upcoming matches', ({ expect }) => {
		const matches = parseMatches(MATCHES).unwrap();
		expect(matches).toEqual([
			{
				event: {
					name: 'TESFED Turkish Cup 2026',
					series: 'Main Event–Grand Final',
				},
				id: 802_310,
				status: 'live',
				team1: {
					name: 'FUT Esports',
					score: 2,
				},
				team2: {
					name: 'Eternal Fire',
					score: 0,
				},
				url: 'https://www.vlr.gg/802310/fut-esports-vs-eternal-fire-tesfed-turkish-cup-2026-main-event-gf',
				winner: null,
			},
			expect.objectContaining({
				event: {
					name: 'VCT 2027: Pacific Kickoff',
					series: 'Main Event–Upper Round 1',
				},
				id: 800_951,
				status: 'upcoming',
				team1: {
					name: 'QT DIG∞',
					score: null,
				},
			}),
			expect.objectContaining({
				status: 'upcoming',
				team1: {
					name: 'T1',
					score: null,
				},
				team2: {
					name: 'TBD',
					score: null,
				},
			}),
		]);
	});

	it('reads the winner of a completed match', ({ expect }) => {
		const [first] = parseMatches(RESULTS).unwrap();
		expect(first).toMatchObject({
			status: 'completed',
			team1: {
				name: 'PCIFIC Esports',
				score: 0,
			},
			team2: {
				name: 'Trigon Titans',
				score: 3,
			},
			winner: 'team2',
		});
	});

	it('reads a match that shows only its winner', ({ expect }) => {
		const page = `
			<a class="match-item">No link</a>
			<a class="match-item" href="/1/a-vs-b">
				<div class="match-item-vs-team mod-winner"></div>
			</a>
			<a class="match-item" href="/2/a-vs-b"><div class="match-item-event">Cup</div></a>
		`;

		const matches = parseMatches(page).unwrap();
		expect(matches).toMatchObject([
			{
				event: {
					name: null,
					series: null,
				},
				id: 1,
				status: 'completed',
				team1: {
					name: 'TBD',
					score: null,
				},
				winner: 'team1',
			},
			{
				event: {
					name: 'Cup',
					series: null,
				},
				id: 2,
				status: 'upcoming',
				winner: null,
			},
		]);
	});

	it('is an error for a page without a match', ({ expect }) => {
		const result = parseMatches(NOT_FOUND);
		expect(result).toMatchObject({
			error: {
				_tag: 'MarkupError',
				page: 'matches',
			},
		});
	});
});

describe('parseEvents', () => {
	it('reads each event', ({ expect }) => {
		const events = parseEvents(EVENTS).unwrap();
		expect(events).toHaveLength(3);
		expect(events[0]).toEqual({
			dates: 'Jan 12\u{2014}31',
			id: 3_181,
			logo: 'https://owcdn.net/img/640f5ae002674.png',
			prize: 'TBD',
			region: 'th',
			status: 'upcoming',
			title: 'VCT 2027: Pacific Kickoff',
			url: 'https://www.vlr.gg/event/3181/vct-2027-pacific-kickoff',
		});
		expect(events[2]?.status).toBe('completed');
	});

	it('reads an event that shows only its title', ({ expect }) => {
		const page = `
			<div class="events-container">
				<a class="event-item">No link</a>
				<a class="event-item" href="/event/1/one"><div class="event-item-title">One</div></a>
			</div>
		`;

		const events = parseEvents(page).unwrap();
		expect(events).toEqual([
			{
				dates: null,
				id: 1,
				logo: null,
				prize: null,
				region: null,
				status: 'upcoming',
				title: 'One',
				url: 'https://www.vlr.gg/event/1/one',
			},
		]);
	});

	it('is empty when no event fits the filters', ({ expect }) => {
		const events = parseEvents(EVENTS_EMPTY).unwrap();
		expect(events).toEqual([]);
	});

	it('is an error for a page without a list', ({ expect }) => {
		const result = parseEvents(NOT_FOUND);
		expect(result).toMatchObject({
			error: {
				_tag: 'MarkupError',
				page: 'events',
			},
		});
	});
});

describe('parseEvent', () => {
	it('reads the header and the stages', ({ expect }) => {
		const event = parseEvent(EVENT, 2_787).unwrap();
		expect(event).toEqual({
			dates: 'Jan 28 – Apr 10, 2026',
			id: 2_787,
			logo: 'https://owcdn.net/img/66203e302897c.png',
			prize: '405,000 BRL ~ $67,091',
			region: 'br',
			series: {
				name: 'Valorant Challengers League 2026',
				url: 'https://www.vlr.gg/series/85/valorant-challengers-league-2026',
			},
			stages: [
				{
					name: 'Playoffs',
					url: 'https://www.vlr.gg/event/2787/challengers-2026-brazil-gamers-club-stage-1/playoffs',
				},
				{
					name: 'Play-In',
					url: 'https://www.vlr.gg/event/2787/challengers-2026-brazil-gamers-club-stage-1/play-in',
				},
			],
			subtitle:
				"Part of the Valorant Champions Tour, Riot's official 2026 tournament circuit.",
			title: 'Challengers 2026: Brazil Gamers Club Stage 1',
			url: 'https://www.vlr.gg/event/2787',
		});
	});

	it('has null for what the page does not show', ({ expect }) => {
		const event = parseEvent('<h1 class="event-header-main-title">One</h1>', 1);
		expect(event.unwrap()).toMatchObject({
			dates: null,
			logo: null,
			prize: null,
			region: null,
			series: null,
			stages: [],
			subtitle: null,
		});
	});

	it('is an error for a page without an event', ({ expect }) => {
		const result = parseEvent(NOT_FOUND, 1);
		expect(result).toMatchObject({
			error: {
				_tag: 'MarkupError',
				page: 'event',
			},
		});
	});
});
