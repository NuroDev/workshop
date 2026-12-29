import { describe, it } from 'vite-plus/test';

import { parseMatch } from '#/parser.ts';
import MATCH_COMPLETED from '#/tests/fixtures/match-completed.html?raw';
import MATCH_OVERTIME from '#/tests/fixtures/match-overtime.html?raw';
import MATCH_UPCOMING from '#/tests/fixtures/match-upcoming.html?raw';
import NOT_FOUND from '#/tests/fixtures/not-found.html?raw';
import { buildMatchPage } from '#/tests/helpers/pages.ts';

describe('the page of a completed match', () => {
	const match = parseMatch(MATCH_COMPLETED, 608_883).unwrap();

	it('has the event, the teams and the result', ({ expect }) => {
		expect(match).toMatchObject({
			bestOf: 3,
			event: {
				id: 2_787,
				logo: 'https://owcdn.net/img/66203e302897c.png',
				name: 'Challengers 2026: Brazil Gamers Club Stage 1',
				series: 'Regular Phase: Week 3',
			},
			id: 608_883,
			patch: '12.02',
			scheduledAt: '2026-02-11T20:00:00.000Z',
			status: 'completed',
			team1: {
				id: 16_606,
				logo: 'https://owcdn.net/img/67127fdb2ae3e.png',
				name: 'MIBR Academy',
				score: 2,
				tag: 'MIBR.AC',
				url: 'https://www.vlr.gg/team/16606/mibr-academy',
			},
			team2: {
				id: 15_072,
				name: '2Game Esports',
				score: 1,
				tag: '2G',
			},
			url: 'https://www.vlr.gg/608883',
		});
	});

	it('has the map veto', ({ expect }) => {
		expect(match.vetoes).toEqual([
			{
				action: 'ban',
				map: 'Split',
				team: 'MIBR.AC',
			},
			{
				action: 'ban',
				map: 'Corrode',
				team: '2G',
			},
			{
				action: 'pick',
				map: 'Breeze',
				team: 'MIBR.AC',
			},
			{
				action: 'pick',
				map: 'Bind',
				team: '2G',
			},
			{
				action: 'ban',
				map: 'Pearl',
				team: 'MIBR.AC',
			},
			{
				action: 'ban',
				map: 'Abyss',
				team: '2G',
			},
			{
				action: 'remains',
				map: 'Haven',
			},
		]);
	});

	it('has the score of each map, without the totals of all maps', ({ expect }) => {
		expect(match.maps).toHaveLength(1);
		expect(match.maps[0]).toMatchObject({
			duration: 2_978,
			name: 'Breeze',
			number: 1,
			team1Score: {
				attack: 5,
				defense: 5,
				overtime: 0,
				total: 10,
			},
			team2Score: {
				attack: 7,
				defense: 6,
				overtime: 0,
				total: 13,
			},
		});
	});

	it('has the rounds that were played', ({ expect }) => {
		const rounds = match.maps[0]?.rounds;
		expect(rounds).toHaveLength(23);
		expect(rounds?.[0]).toEqual({
			method: 'elimination',
			number: 1,
			side: 'attack',
			winner: 'team2',
		});
		expect(rounds?.[4]).toMatchObject({
			method: 'detonation',
			number: 5,
		});
		expect(rounds?.[5]).toEqual({
			method: 'elimination',
			number: 6,
			side: 'defense',
			winner: 'team1',
		});
	});

	it('has the stats of the players of both teams', ({ expect }) => {
		const players = match.maps[0]?.players;
		expect(players?.map((player) => player.team)).toEqual(['team1', 'team2']);
		expect(players?.[0]).toEqual({
			acs: 273,
			adr: 171,
			agent: 'Neon',
			assists: 1,
			deaths: 18,
			firstDeaths: 3,
			firstKills: 6,
			headshotPercent: 29,
			id: 47_551,
			kast: 65,
			kills: 22,
			name: 'sanoj',
			team: 'team1',
			url: 'https://www.vlr.gg/player/47551/sanoj',
		});
	});
});

describe('the page of a match with overtime', () => {
	it('splits the overtime from the halves', ({ expect }) => {
		const match = parseMatch(MATCH_OVERTIME, 802_310).unwrap();

		expect(match.maps[0]).toMatchObject({
			team1Score: {
				attack: 7,
				defense: 5,
				overtime: 2,
				total: 14,
			},
			team2Score: {
				attack: 7,
				defense: 5,
				overtime: 0,
				total: 12,
			},
		});
	});
});

describe('the page of an upcoming match', () => {
	const match = parseMatch(MATCH_UPCOMING, 800_955).unwrap();

	it('names a team TBD until it is decided', ({ expect }) => {
		expect(match).toMatchObject({
			status: 'upcoming',
			team1: {
				id: 14,
				name: 'T1',
				score: null,
				tag: 'T1',
			},
			team2: {
				id: null,
				name: 'TBD',
				score: null,
				tag: null,
				url: null,
			},
		});
	});

	it('has no name, score or veto for a map before it is known', ({ expect }) => {
		expect(match.vetoes).toEqual([]);
		expect(match.maps[0]).toMatchObject({
			duration: null,
			name: null,
			rounds: [],
			team1Score: {
				attack: null,
				defense: null,
				overtime: null,
			},
		});
	});

	it('has the streams that play on the page and those that link away', ({ expect }) => {
		expect(match.streams).toEqual([
			{
				name: 'VAL Pacific',
				url: 'https://www.twitch.tv/valorant_pacific',
			},
			{
				name: 'VAL JP',
				url: 'https://www.twitch.tv/valorant_jpn',
			},
			{
				name: 'VAL KR',
				url: 'https://chzzk.naver.com/live/4e10683fd32d6fb6d38924cb9bf483a3',
			},
		]);
	});
});

describe('the status of a match', () => {
	it.for([
		{
			note: '16d 18h',
			status: 'upcoming',
		},
		{
			note: 'live',
			status: 'live',
		},
		{
			note: 'final',
			status: 'completed',
		},
		{
			note: 'Match cancelled',
			status: 'cancelled',
		},
		{
			note: 'Team A forfeited',
			status: 'forfeited',
		},
		{
			note: 'final (forfeit)',
			status: 'forfeited',
		},
	] as const)('for the note `$note` is $status', ({ note, status }, { expect }) => {
		const page = buildMatchPage({
			note,
		});

		const match = parseMatch(page, 1).unwrap();
		expect(match.status).toBe(status);
	});

	it('is completed when the page marks a winner without a note', ({ expect }) => {
		const page = buildMatchPage({
			note: '',
			winner: 'team2',
		});

		const match = parseMatch(page, 1).unwrap();
		expect(match.status).toBe('completed');
	});
});

describe('the scheduled time', () => {
	it.for([
		{
			expected: '2026-07-01T16:00:00.000Z',
			time: '2026-07-01 12:00:00',
		},
		{
			expected: '2026-12-01T17:00:00.000Z',
			time: '2026-12-01 12:00:00',
		},
		{
			expected: '2026-12-01T05:30:00.000Z',
			time: '2026-12-01 00:30:00',
		},
		{
			expected: '2026-03-08T07:30:00.000Z',
			time: '2026-03-08 02:30:00',
		},
	])('$time in US Eastern is $expected', ({ expected, time }, { expect }) => {
		const page = buildMatchPage({
			time,
		});

		const match = parseMatch(page, 1).unwrap();
		expect(match.scheduledAt).toBe(expected);
	});

	it.for([
		{
			time: undefined,
		},
		{
			time: 'TBD',
		},
	])('is null when the page has `$time`', ({ time }, { expect }) => {
		const page = buildMatchPage({
			time,
		});

		const match = parseMatch(page, 1).unwrap();
		expect(match.scheduledAt).toBeNull();
	});
});

describe('a page that is not that of a match', () => {
	it.for([
		{
			html: NOT_FOUND,
			name: 'the page for a wrong id',
			selector: 'div.match-header',
		},
		{
			html: '<div class="match-header"></div>',
			name: 'a header without teams',
			selector: 'a.match-header-link',
		},
	])('is an error for $name', ({ html, selector }, { expect }) => {
		const result = parseMatch(html, 1);
		expect(result).toMatchObject({
			error: {
				_tag: 'MarkupError',
				page: 'match',
				selector,
			},
		});
	});
});

describe('a page with parts missing', () => {
	it('has null for what it does not show', ({ expect }) => {
		const page = `
			<div class="match-header">
				<div class="match-header-note">Coin toss; T1 pick Haven</div>
				<a class="match-header-link mod-1"><img src="https://"></a>
				<a class="match-header-link mod-2"></a>
			</div>
			<div class="sm-pane-streams"><div class="sm-btn"><a>No name</a></div></div>
			<div class="vm-stats-game" data-game-id="1">
				<div class="vlr-rounds">
					<div class="vlr-rounds-row-col">
						<div class="rnd-num">1</div>
						<div class="rnd-sq mod-win mod-t"></div>
						<div class="rnd-sq"></div>
					</div>
				</div>
				<div class="ovw-table">
					<div class="ovw-row"><a href="/player/1/one"><div class="text-of">One</div></a></div>
					<div class="ovw-row"><a>No link</a></div>
				</div>
			</div>
		`;

		const match = parseMatch(page, 1).unwrap();
		expect(match).toMatchObject({
			bestOf: null,
			event: {
				id: null,
				logo: null,
				name: null,
				series: null,
			},
			patch: null,
			status: 'upcoming',
			streams: [],
			team1: {
				id: null,
				logo: null,
				name: 'TBD',
				score: null,
				tag: null,
			},
			vetoes: [
				{
					action: 'pick',
					map: 'Haven',
					team: 'T1',
				},
			],
		});
		expect(match.maps).toEqual([
			{
				duration: null,
				name: null,
				number: 1,
				players: [
					{
						acs: null,
						adr: null,
						agent: null,
						assists: null,
						deaths: null,
						firstDeaths: null,
						firstKills: null,
						headshotPercent: null,
						id: 1,
						kast: null,
						kills: null,
						name: 'One',
						team: 'team1',
						url: 'https://www.vlr.gg/player/1/one',
					},
				],
				rounds: [
					{
						method: null,
						number: 1,
						side: 'attack',
						winner: 'team1',
					},
				],
				team1Score: {
					attack: null,
					defense: null,
					overtime: null,
					total: null,
				},
				team2Score: {
					attack: null,
					defense: null,
					overtime: null,
					total: null,
				},
			},
		]);
	});
});
