import type { Element } from 'domhandler';
import { describe, expect, it } from 'vite-plus/test';

import {
	parseMapGame,
	parsePlayerStatRow,
	parseTeamFromHeader,
} from '#/parsers/match.ts';
import type { ParsedTeam } from '#/types/team.ts';
import { parseHtml, querySelector } from '#/utils/dom.ts';

describe('parseTeamFromHeader', () => {
	it('should parse team info from a valid header link', () => {
		const doc = parseHtml(`
			<a class="match-header-link mod-1" href="/team/16606/mibr-academy">
				<div class="match-header-link-name mod-1">
					<div class="wf-title-med">MIBR Academy</div>
				</div>
				<img src="//owcdn.net/img/67127fdb2ae3e.png" alt="MIBR Academy">
			</a>
		`);
		const linkEl = querySelector(doc, 'a');
		const team = parseTeamFromHeader(linkEl);

		expect(team).toEqual({
			id: 16606,
			logo: 'https://owcdn.net/img/67127fdb2ae3e.png',
			name: 'MIBR Academy',
			url: 'https://www.vlr.gg/team/16606/mibr-academy',
		});
	});

	it('should return null for null input', () => {
		expect(parseTeamFromHeader(null)).toBeNull();
	});

	it('should return null when href has no valid ID', () => {
		const doc = parseHtml(`
			<a href="/team/">
				<div class="wf-title-med">No ID</div>
			</a>
		`);
		const linkEl = querySelector(doc, 'a');
		expect(parseTeamFromHeader(linkEl)).toBeNull();
	});

	it('should handle missing logo gracefully', () => {
		const doc = parseHtml(`
			<a href="/team/100/some-team">
				<div class="wf-title-med">Some Team</div>
			</a>
		`);
		const linkEl = querySelector(doc, 'a');
		const team = parseTeamFromHeader(linkEl);

		expect(team).toEqual({
			id: 100,
			logo: null,
			name: 'Some Team',
			url: 'https://www.vlr.gg/team/100/some-team',
		});
	});

	it('should handle protocol-relative logo URLs', () => {
		const doc = parseHtml(`
			<a href="/team/200/team-b">
				<div class="wf-title-med">Team B</div>
				<img src="//cdn.example.com/logo.png">
			</a>
		`);
		const linkEl = querySelector(doc, 'a');
		const team = parseTeamFromHeader(linkEl);

		expect(team?.logo).toBe('https://cdn.example.com/logo.png');
	});

	it('should normalize whitespace in team name', () => {
		const doc = parseHtml(`
			<a href="/team/300/spacey-team">
				<div class="wf-title-med">
					Spacey    Team
				</div>
				<img src="//cdn.example.com/logo.png">
			</a>
		`);
		const linkEl = querySelector(doc, 'a');
		const team = parseTeamFromHeader(linkEl);

		expect(team?.name).toBe('Spacey Team');
	});
});

const MOCK_TEAM = {
	id: 1000,
	logo: null,
	name: 'Test Team',
	url: null,
} satisfies ParsedTeam;

function buildStatCell(col: string, value: string): string {
	return `
		<div class="ovw-cell" data-col="${col}">
			<span class="stats-sq">
				<span class="side mod-both">${value}</span>
			</span>
		</div>
	`;
}

function buildKdaCell(kills: string, deaths: string, assists: string): string {
	return `
		<div class="ovw-cell mod-kda">
			<span class="stats-sq mod-kda">
				<span class="ovw-kda-stat" data-col="kills"><span class="side mod-both">${kills}</span></span>
				<span class="num-space">/</span>
				<span class="ovw-kda-stat" data-col="deaths"><span class="side mod-both">${deaths}</span></span>
				<span class="num-space">/</span>
				<span class="ovw-kda-stat" data-col="assists"><span class="side mod-both">${assists}</span></span>
			</span>
		</div>
	`;
}

/** Order: rating, ACS, K, D, A, +/-, KAST, ADR, HS%, FK, FD, FK +/- */
function buildStatCells(stats: Array<string>): string {
	const [
		rating = '',
		acs = '',
		kills = '',
		deaths = '',
		assists = '',
		kdDiff = '',
		kast = '',
		adr = '',
		hsp = '',
		fb = '',
		fd = '',
		fkDiff = '',
	] = stats;

	return [
		buildStatCell('rating2', rating),
		buildStatCell('acs', acs),
		buildKdaCell(kills, deaths, assists),
		buildStatCell('kd-diff', kdDiff),
		buildStatCell('kast', kast),
		buildStatCell('adr', adr),
		buildStatCell('hsp', hsp),
		buildStatCell('fb', fb),
		buildStatCell('fd', fd),
		buildStatCell('fk-diff', fkDiff),
	].join('\n');
}

function buildPlayerRow(opts: {
	agent?: string;
	href?: string;
	name?: string;
	stats?: Array<string>;
}): string {
	const {
		agent = 'Jett',
		href = '/player/123/test-player',
		name = 'TestPlayer',
		stats = [
			'1.20',
			'250',
			'20',
			'15',
			'5',
			'+5',
			'70%',
			'160',
			'25%',
			'3',
			'2',
			'+1',
		],
	} = opts;

	return `
		<div class="ovw-table">
			<div class="ovw-row">
				<div class="ovw-cell mod-player">
					<div class="ovw-player">
						<a href="${href}">
							<div class="ovw-player-name text-of">${name}</div>
						</a>
					</div>
					<div class="ovw-agents">
						<span class="stats-sq mod-agent small">
							<img src="/img/vlr/game/agents/${agent.toLowerCase()}.png" title="${agent}">
						</span>
					</div>
				</div>
				${buildStatCells(stats)}
			</div>
		</div>
	`;
}

describe('parsePlayerStatRow', () => {
	it('should parse all stat values from a complete row', () => {
		const doc = parseHtml(buildPlayerRow({}));
		const row = querySelector(doc, 'div.ovw-row');

		expect(row).not.toBeNull();

		const result = parsePlayerStatRow(row as Element, MOCK_TEAM);

		expect(result).toEqual({
			acs: 250,
			adr: 160,
			agent: 'Jett',
			assists: 5,
			deaths: 15,
			firstDeaths: 2,
			firstKills: 3,
			hsPercent: 25,
			kast: 70,
			kills: 20,
			playerId: 123,
			playerName: 'TestPlayer',
			playerUrl: 'https://www.vlr.gg/player/123/test-player',
			plusMinus: 5,
			teamId: 1000,
		});
	});

	it('should return null when row has no player link', () => {
		const doc = parseHtml(`
			<div class="ovw-table"><div class="ovw-row">
				<div class="ovw-cell mod-player"><div>No link here</div></div>
			</div></div>
		`);
		const row = querySelector(doc, 'div.ovw-row');
		expect(row).not.toBeNull();
		expect(parsePlayerStatRow(row as Element, MOCK_TEAM)).toBeNull();
	});

	it('should return null when player href has no valid ID', () => {
		const doc = parseHtml(buildPlayerRow({ href: '/player/' }));
		const row = querySelector(doc, 'div.ovw-row');
		expect(row).not.toBeNull();
		expect(parsePlayerStatRow(row as Element, MOCK_TEAM)).toBeNull();
	});

	it('should parse agent from title attribute', () => {
		const doc = parseHtml(buildPlayerRow({ agent: 'Omen' }));
		const row = querySelector(doc, 'div.ovw-row');

		expect(row).not.toBeNull();

		const result = parsePlayerStatRow(row as Element, MOCK_TEAM);

		expect(result?.agent).toBe('Omen');
	});

	it('should handle missing agent gracefully', () => {
		const html = `
			<div class="ovw-table"><div class="ovw-row">
				<div class="ovw-cell mod-player">
					<div class="ovw-player">
						<a href="/player/50/noagent"><div class="ovw-player-name text-of">NoAgent</div></a>
					</div>
					<div class="ovw-agents"></div>
				</div>
				${buildStatCell('rating2', '1.00')}
			</div></div>
		`;
		const doc = parseHtml(html);
		const row = querySelector(doc, 'div.ovw-row');

		expect(row).not.toBeNull();

		const result = parsePlayerStatRow(row as Element, MOCK_TEAM);

		expect(result?.agent).toBeUndefined();
		expect(result?.playerId).toBe(50);
	});

	it('should handle negative +/- values', () => {
		const doc = parseHtml(
			buildPlayerRow({
				stats: [
					'0.80',
					'150',
					'10',
					'20',
					'3',
					'-10',
					'50%',
					'120',
					'15%',
					'1',
					'5',
					'-4',
				],
			}),
		);
		const row = querySelector(doc, 'div.ovw-row');

		expect(row).not.toBeNull();

		const result = parsePlayerStatRow(row as Element, MOCK_TEAM);

		expect(result?.plusMinus).toBe(-10);
		expect(result?.kills).toBe(10);
		expect(result?.deaths).toBe(20);
	});

	it('should assign teamId from the provided team', () => {
		const team: ParsedTeam = { id: 9999, logo: null, name: 'Custom', url: null };
		const doc = parseHtml(buildPlayerRow({}));
		const row = querySelector(doc, 'div.ovw-row');

		expect(row).not.toBeNull();

		const result = parsePlayerStatRow(row as Element, team);

		expect(result?.teamId).toBe(9999);
	});
});

const TEAM1 = {
	id: 100,
	logo: null,
	name: 'Team Alpha',
	url: null,
} satisfies ParsedTeam;

const TEAM2 = {
	id: 200,
	logo: null,
	name: 'Team Beta',
	url: null,
} satisfies ParsedTeam;

function buildMapGameHtml(opts?: {
	duration?: string;
	mapName?: string;
	playerRows?: boolean;
	team1Scores?: {
		ct?: string;
		t?: string;
		total?: string;
	};
	team2Scores?: {
		ct?: string;
		t?: string;
		total?: string;
	};
}): string {
	const {
		duration = '35:22',
		mapName = 'Haven',
		playerRows = true,
		team1Scores = { ct: '6', t: '7', total: '13' },
		team2Scores = { ct: '5', t: '4', total: '9' },
	} = opts ?? {};

	const playerTable = playerRows
		? `
		<div class="ovw-table">
			<div class="ovw-row mod-head"><div class="ovw-th"></div></div>
			<div class="ovw-row">
				<div class="ovw-cell mod-player">
					<div class="ovw-player">
						<a href="/player/10/alpha-player"><div class="ovw-player-name text-of">AlphaPlayer</div></a>
					</div>
					<div class="ovw-agents">
						<span><img src="/img/agents/sage.png" title="Sage"></span>
					</div>
				</div>
				${buildStatCells(['1.10', '200', '15', '12', '4', '+3', '72%', '140', '20%', '2', '1', '+1'])}
			</div>
		</div>
		<div class="ovw-table">
			<div class="ovw-row mod-head"><div class="ovw-th"></div></div>
			<div class="ovw-row">
				<div class="ovw-cell mod-player">
					<div class="ovw-player">
						<a href="/player/20/beta-player"><div class="ovw-player-name text-of">BetaPlayer</div></a>
					</div>
					<div class="ovw-agents">
						<span><img src="/img/agents/reyna.png" title="Reyna"></span>
					</div>
				</div>
				${buildStatCells(['0.90', '180', '12', '16', '2', '-4', '60%', '130', '18%', '1', '3', '-2'])}
			</div>
		</div>
	`
		: '';

	return `
		<div class="vm-stats-game" data-game-id="99999">
			<div class="vm-stats-game-header">
				<div class="team">
					<div class="score">${team1Scores.total}</div>
					<div>
						<span class="mod-ct">${team1Scores.ct}</span> /
						<span class="mod-t">${team1Scores.t}</span>
					</div>
				</div>
				<div class="map">
					<div><span>${mapName}</span></div>
					<div class="map-duration">${duration}</div>
				</div>
				<div class="team mod-right">
					<div>
						<span class="mod-t">${team2Scores.t}</span> /
						<span class="mod-ct">${team2Scores.ct}</span>
					</div>
					<div class="score">${team2Scores.total}</div>
				</div>
			</div>
			${playerTable}
		</div>
	`;
}

describe('parseMapGame', () => {
	it('should parse map name, duration, and scores', () => {
		const doc = parseHtml(buildMapGameHtml());
		const gameEl = querySelector(doc, 'div.vm-stats-game');

		expect(gameEl).not.toBeNull();

		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result).toMatchObject({
			duration: 2122, // 35*60 + 22
			mapName: 'Haven',
			mapNumber: 1,
			team1Score: {
				atk: 7,
				def: 6,
				total: 13,
			},
			team2Score: {
				atk: 4,
				def: 5,
				total: 9,
			},
		});
	});

	it('should return null when game header is missing', () => {
		const doc = parseHtml('<div class="vm-stats-game"></div>');
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		expect(
			parseMapGame({
				gameEl: gameEl as Element,
				mapNumber: 1,
				team1: TEAM1,
				team2: TEAM2,
			}),
		).toBeNull();
	});

	it('should strip PICK suffix from map name', () => {
		const doc = parseHtml(buildMapGameHtml({ mapName: 'Ascent PICK' }));
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 2,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.mapName).toBe('Ascent');
		expect(result?.mapNumber).toBe(2);
	});

	it('should calculate overtime scores', () => {
		const doc = parseHtml(
			buildMapGameHtml({
				team1Scores: { ct: '6', t: '6', total: '15' },
				team2Scores: { ct: '6', t: '6', total: '13' },
			}),
		);
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.team1Score).toEqual({
			atk: 6,
			def: 6,
			ot: 3,
			total: 15,
		});
		expect(result?.team2Score).toEqual({
			atk: 6,
			def: 6,
			ot: 1,
			total: 13,
		});
	});

	it('should not set ot when total equals sum of halves', () => {
		const doc = parseHtml(
			buildMapGameHtml({
				team1Scores: { ct: '7', t: '6', total: '13' },
			}),
		);
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.team1Score.ot).toBeUndefined();
	});

	it('should parse player stats from both team tables', () => {
		const doc = parseHtml(buildMapGameHtml());
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.playerStats).toHaveLength(2);

		const alphaPlayer = result?.playerStats.find(
			(p) => p.playerName === 'AlphaPlayer',
		);
		expect(alphaPlayer).toMatchObject({
			acs: 200,
			agent: 'Sage',
			kills: 15,
			playerId: 10,
			teamId: 100,
		});

		const betaPlayer = result?.playerStats.find((p) => p.playerName === 'BetaPlayer');
		expect(betaPlayer).toMatchObject({
			acs: 180,
			agent: 'Reyna',
			kills: 12,
			playerId: 20,
			teamId: 200,
		});
	});

	it('should handle map with no player tables', () => {
		const doc = parseHtml(buildMapGameHtml({ playerRows: false }));
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.playerStats).toEqual([]);
		expect(result?.mapName).toBe('Haven');
	});

	it('should handle null duration', () => {
		const doc = parseHtml(buildMapGameHtml({ duration: '' }));
		const gameEl = querySelector(doc, 'div.vm-stats-game');
		expect(gameEl).not.toBeNull();
		const result = parseMapGame({
			gameEl: gameEl as Element,
			mapNumber: 1,
			team1: TEAM1,
			team2: TEAM2,
		});

		expect(result?.duration).toBeNull();
	});
});
