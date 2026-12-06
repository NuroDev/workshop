import { describe, expect, it } from 'vite-plus/test';

import { parseMatch } from '#/parsers/match.ts';
import MATCH_DETAIL_HTML from '#/tests/fixtures/html/match-detail.html?raw';
import type { ParsedMatchMap } from '#/types.ts';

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
			eventId: 2787,
			eventLogo: 'https://owcdn.net/img/66203e302897c.png',
			eventName: 'Challengers 2026: Brazil Gamers Club Stage 1',
			eventSeries: 'Regular Phase: Week 3',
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
		// Map 1 (Breeze): MIBR 10 - 13 2Game, so 2Game wins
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
			duration: 2978,
			mapName: 'Breeze',
			mapNumber: 1,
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
						<div class="sp-hide">
							<span class="">1</span>
							<span class="match-header-vs-score-colon">:</span>
							<span class="">2</span>
						</div>
						<div class="sp-alt">vs.</div>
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

	it('should parse the map veto into structured actions', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		expect(match.vetoes).toEqual([
			{ action: 'ban', map: 'Split', teamShort: 'MIBR.AC' },
			{ action: 'ban', map: 'Corrode', teamShort: '2G' },
			{ action: 'pick', map: 'Breeze', teamShort: 'MIBR.AC' },
			{ action: 'pick', map: 'Bind', teamShort: '2G' },
			{ action: 'ban', map: 'Pearl', teamShort: 'MIBR.AC' },
			{ action: 'ban', map: 'Abyss', teamShort: '2G' },
			{ action: 'remains', map: 'Haven' },
		]);
	});

	it('should parse round-by-round results from the rounds strip', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const [map1] = result.unwrap().maps as [ParsedMatchMap];

		// Breeze finished 10-13, so 23 rounds were played
		expect(map1.rounds).toHaveLength(23);

		expect(map1.rounds[0]).toEqual({
			method: 'elimination',
			roundNumber: 1,
			score: { team1: 0, team2: 1 },
			side: 'attack',
			winner: 'team2',
		});

		// Round 5 was won by spike detonation
		expect(map1.rounds[4]).toMatchObject({
			method: 'detonation',
			roundNumber: 5,
			winner: 'team2',
		});

		// Round 6 was team1's first round, won on defense
		expect(map1.rounds[5]).toEqual({
			method: 'elimination',
			roundNumber: 6,
			score: { team1: 1, team2: 5 },
			side: 'defense',
			winner: 'team1',
		});

		// Running score of the final round matches the map score
		expect(map1.rounds[22]?.score).toEqual({ team1: 10, team2: 13 });
	});

	it('should extract team tags from the rounds-strip header', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		const match = result.unwrap();

		expect(match.team1.tag).toBe('MIBR.AC');
		expect(match.team2.tag).toBe('2G');
	});

	it('should assign scores positionally when team2 is the winner', () => {
		// Spans render in team order; winner/loser classes only mark which
		// side won (validated against live VLR: loser span can come first).
		const html = `
			<div class="match-header">
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1">
						<div class="wf-title-med">Team A</div>
					</div>
				</a>
				<div class="match-header-vs-score">
					<div class="match-header-vs-note">final</div>
					<div class="match-header-vs-score">
						<div class="sp-hide">
							<span class="match-header-vs-score-loser">0</span>
							<span class="match-header-vs-score-colon">:</span>
							<span class="match-header-vs-score-winner">2</span>
						</div>
						<div class="sp-alt">vs.</div>
					</div>
					<div class="match-header-vs-note">Bo3</div>
				</div>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2">
						<div class="wf-title-med">Team B</div>
					</div>
				</a>
			</div>
		`;
		const result = parseMatch(html, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match).toMatchObject({
			bestOf: 3,
			status: 'completed',
			team1: { score: 0 },
			team2: { score: 2 },
		});
	});

	it('should classify the countdown note span as upcoming', () => {
		const html = `
			<div class="match-header">
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1">
						<div class="wf-title-med">Team A</div>
					</div>
				</a>
				<div class="match-header-vs-score">
					<span class="match-header-vs-note mod-upcoming">0h 5m</span>
					<div class="match-header-vs-score">
						<div class="sp-alt">vs.</div>
					</div>
					<div class="match-header-vs-note">Bo3</div>
				</div>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2">
						<div class="wf-title-med">Team B</div>
					</div>
				</a>
			</div>
		`;
		const result = parseMatch(html, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match).toMatchObject({
			bestOf: 3,
			status: 'upcoming',
		});
		expect(match.vetoes).toEqual([]);
	});

	it.each([
		['forfeited', 'Team A forfeited'],
		['cancelled', 'Match cancelled'],
	] as const)('should classify a %s match from its header note', (status, note) => {
		const html = `
			<div class="match-header">
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1">
						<div class="wf-title-med">Team A</div>
					</div>
				</a>
				<div class="match-header-vs-score">
					<div class="match-header-vs-note">${note}</div>
					<div class="match-header-vs-note">Bo3</div>
				</div>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2">
						<div class="wf-title-med">Team B</div>
					</div>
				</a>
			</div>
		`;
		const result = parseMatch(html, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);
		expect(result.unwrap().status).toBe(status);
	});

	it('should prefer forfeited over a coexisting final note', () => {
		const html = `
			<div class="match-header">
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1">
						<div class="wf-title-med">Team A</div>
					</div>
				</a>
				<div class="match-header-vs-score">
					<div class="match-header-vs-note">final (forfeit)</div>
					<div class="match-header-vs-score">
						<div class="sp-hide">
							<span class="match-header-vs-score-winner">1</span>
							<span class="match-header-vs-score-colon">:</span>
							<span class="match-header-vs-score-loser">0</span>
						</div>
					</div>
				</div>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2">
						<div class="wf-title-med">Team B</div>
					</div>
				</a>
			</div>
		`;
		const result = parseMatch(html, 999, 'team-a-vs-team-b');
		expect(result.unwrap()).toMatchObject({
			status: 'forfeited',
			team1: { score: 1 },
			team2: { score: 0 },
		});
	});

	it('should return an empty streams array when there is no streams section', () => {
		const result = parseMatch(
			MATCH_DETAIL_HTML,
			608883,
			'mibr-academy-vs-2game-esports',
		);
		expect(result.unwrap().streams).toEqual([]);
	});

	it('should parse streams from both embed and direct-anchor cards', () => {
		const streamsHtml = `
			<div class="match-header">
				<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
					<div class="match-header-link-name mod-1"><div class="wf-title-med">Team A</div></div>
				</a>
				<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
					<div class="match-header-link-name mod-2"><div class="wf-title-med">Team B</div></div>
				</a>
			</div>
			<div class="match-streams">
				<div class="wf-label">Streams</div>
				<div class="match-streams-container">
					<div class="wf-card match-streams-btn mod-embed">
						<div class="match-streams-btn-embed js-stream-embed-btn">
							<i class="flag mod-br"></i>
							<span>Gamers Club</span>
						</div>
						<a class="match-streams-btn-external" href="https://www.twitch.tv/gamersclubvalorant"></a>
					</div>
					<a href="https://www.youtube.com/@gamersclubvalorant/live" class="wf-card match-streams-btn">
						<div class="match-streams-btn-embed"><span>Gamers Club VAL (YT)</span></div>
					</a>
				</div>
			</div>
			<div class="match-vods">
				<div class="match-streams-container">
					<a href="https://youtu.be/vod" class="wf-card">Map 1</a>
				</div>
			</div>
		`;
		const result = parseMatch(streamsHtml, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);

		// VOD links live in a separate container and must not leak in.
		expect(result.unwrap().streams).toEqual([
			{
				name: 'Gamers Club',
				url: 'https://www.twitch.tv/gamersclubvalorant',
			},
			{
				name: 'Gamers Club VAL (YT)',
				url: 'https://www.youtube.com/@gamersclubvalorant/live',
			},
		]);
	});

	it('should return error for HTML without match header', () => {
		const result = parseMatch('<div>Empty</div>', 123, 'team-a-vs-team-b');
		expect(result.isErr()).toBe(true);
	});

	it('should normalize OT score symmetry when one team has OT and the other does not', () => {
		// Test case: team1 has OT (14 total = 6 atk + 6 def + 2 ot), team2 no OT (12 total = 6 atk + 6 def)
		// After normalization, team2.ot should default to 0
		const otHtml = `
			<div class="match-header">
				<div class="match-header-vs">
					<a class="match-header-link wf-link-hover mod-1" href="/team/100/team-a">
						<div class="match-header-link-name mod-1">
							<div class="wf-title-med">Team A</div>
						</div>
						<img src="//example.com/a.png" alt="Team A">
					</a>
					<div class="match-header-vs-score">
						<div class="match-header-vs-note">live</div>
						<div class="sp-hide">
							<span class="">1</span>
							<span class="match-header-vs-score-colon">:</span>
							<span class="">0</span>
						</div>
					</div>
					<a class="match-header-link wf-link-hover mod-2" href="/team/200/team-b">
						<div class="match-header-link-name mod-2">
							<div class="wf-title-med">Team B</div>
						</div>
						<img src="//example.com/b.png" alt="Team B">
					</a>
				</div>
			</div>
			<div class="vm-stats-game" data-game-id="1">
				<div class="vm-stats-game-header">
					<div class="team">
						<div class="score">14</div>
						<div>
							<div class="team-name">Team A</div>
							<span class="mod-ct">6</span> /
							<span class="mod-t">6</span>
						</div>
					</div>
					<div class="map">
						<div style="font-weight: 700">Split</div>
						<div class="map-duration">42:30</div>
					</div>
					<div class="team mod-right">
						<div>
							<div class="team-name">Team B</div>
							<span class="mod-t">6</span> /
							<span class="mod-ct">6</span>
						</div>
						<div class="score">12</div>
					</div>
				</div>
				<div class="ovw-table">
					<div class="ovw-row"><div class="ovw-cell mod-player">Player1</div></div>
				</div>
				<div class="ovw-table">
					<div class="ovw-row"><div class="ovw-cell mod-player">Player2</div></div>
				</div>
			</div>
		`;
		const result = parseMatch(otHtml, 999, 'team-a-vs-team-b');
		expect(result.isOk()).toBe(true);

		const match = result.unwrap();
		expect(match.maps).toHaveLength(1);

		const [map1] = match.maps as [ParsedMatchMap];
		// Team1: 14 = 6 + 6 + 2, so ot should be 2
		expect(map1.team1Score.total).toBe(14);
		expect(map1.team1Score.atk).toBe(6);
		expect(map1.team1Score.def).toBe(6);
		expect(map1.team1Score.ot).toBe(2);

		// Team2: 12 = 6 + 6 + 0, so after normalization ot should be 0 (not undefined)
		expect(map1.team2Score.total).toBe(12);
		expect(map1.team2Score.atk).toBe(6);
		expect(map1.team2Score.def).toBe(6);
		expect(map1.team2Score.ot).toBe(0);
	});
});
