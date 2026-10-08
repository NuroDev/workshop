import type {
	ParsedMatch as Match,
	ParsedMatchMap,
	ParsedPlayerMapStats,
} from '@vlr-gg/parser/types';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
	buildMapMessage,
	buildMatchCompleteMessage,
	buildMatchSummaryMessage,
	createDiscordThread,
	editDiscordMessage,
	sendDiscordMessage,
} from '#utils/discord';

import { server } from '../mocks/server';

function createMatch(overrides: Partial<Match> = {}): Match {
	return {
		bestOf: 3,
		id: 1,
		maps: [],
		status: 'live',
		streams: [],
		team1: { id: 10, logo: null, name: 'Team A', score: 0, url: '/team/10' },
		team2: { id: 20, logo: null, name: 'Team B', score: 0, url: '/team/20' },
		url: '/match/1/team-a-vs-team-b',
		vetoes: [],
		...overrides,
	};
}

function makeMap(overrides: Partial<ParsedMatchMap> = {}): ParsedMatchMap {
	return {
		duration: null,
		mapNumber: 1,
		playerStats: [],
		rounds: [],
		team1Score: {},
		team2Score: {},
		...overrides,
	};
}

function makePlayer(overrides: Partial<ParsedPlayerMapStats> = {}): ParsedPlayerMapStats {
	return {
		playerId: 1,
		playerName: 'spidey',
		playerUrl: null,
		teamId: 10,
		...overrides,
	};
}

interface Component {
	accessory?: Component;
	components?: Array<Component>;
	content?: string;
	type: number;
}

function flatten(components: Array<Component>): Array<Component> {
	return components.flatMap((component) => [
		component,
		...flatten(component.components ?? []),
		...(component.accessory ? flatten([component.accessory]) : []),
	]);
}

function getText(message: { components: Array<Component> }): string {
	return flatten(message.components)
		.filter((component) => component.type === 10)
		.map((component) => component.content)
		.join('\n');
}

const builders = [
	{ build: buildMatchSummaryMessage, name: 'summary' },
	{
		build: (match: Match) => buildMapMessage({ ...match, status: 'completed' }, 1),
		name: 'map',
	},
	{
		build: (match: Match) =>
			buildMatchCompleteMessage({ ...match, status: 'completed' }),
		name: 'complete',
	},
	{
		build: (match: Match) =>
			buildMatchCompleteMessage({ ...match, status: 'forfeited' }),
		name: 'forfeit',
	},
];
const updated = '-# Match Live | Updated <t:1767268800:t>';

beforeEach(() => {
	vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T12:00:00Z'));
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('message layouts', () => {
	it('builds the exact summary container with event/match header, series, slots, links and status', () => {
		expect(buildMatchSummaryMessage(createMatch({ eventName: 'Masters' }))).toEqual({
			components: [
				{
					accent_color: 0xfe5360,
					components: [
						{ content: 'Masters\n## Team A vs Team B', type: 10 },
						{ divider: true, spacing: 1, type: 14 },
						{ content: '## Match Summary\nTeam A 0 : 0 Team B', type: 10 },
						{ divider: true, spacing: 1, type: 14 },
						{ content: 'Best of 3', type: 10 },
						{ divider: true, spacing: 1, type: 14 },
						{
							content:
								'Map 1: TBD | Waiting\nMap 2: TBD | Waiting\nMap 3: TBD | Waiting',
							type: 10,
						},
						{ divider: true, spacing: 1, type: 14 },
						{
							components: [
								{
									label: 'View Match',
									style: 5,
									type: 2,
									url: 'https://www.vlr.gg/match/1/team-a-vs-team-b',
								},
							],
							type: 1,
						},
						{ content: updated, type: 10 },
					],
					type: 17,
				},
			],
		});
	});

	it.each(['https://cdn.example.com/event.png', 'http://cdn.example.com/event.png'])(
		'uses a Section thumbnail accessory for the valid logo %s',
		(eventLogo) => {
			const message = buildMatchSummaryMessage(createMatch({ eventLogo }));
			expect(flatten(message.components)[1]).toEqual({
				accessory: { media: { url: eventLogo }, type: 11 },
				components: [{ content: 'VLR\\.gg\n## Team A vs Team B', type: 10 }],
				type: 9,
			});
		},
	);

	it.each([
		undefined,
		'',
		'/logo.png',
		'invalid',
		'ftp://example.com/logo.png',
		`https://example.com/${'x'.repeat(512)}`,
	])('falls back to a text header for missing/invalid logo %s', (eventLogo) => {
		const message = buildMatchSummaryMessage(createMatch({ eventLogo }));
		expect(flatten(message.components)[1]).toEqual({
			content: 'VLR\\.gg\n## Team A vs Team B',
			type: 10,
		});
		expect(
			flatten(message.components).some((component) => component.type === 11),
		).toBe(false);
	});

	it.each(builders)(
		'$name uses only strict, non-interactive V2 component shapes',
		({ build }) => {
			const message = build(
				createMatch({
					eventLogo: 'https://cdn.example.com/logo.png',
					maps: [makeMap({ mapName: 'Ascent', team1Score: { total: 13 } })],
					streams: [{ name: 'Official', url: 'https://twitch.tv/valorant' }],
				}),
			);
			expect(message).not.toBeNull();
			if (!message) throw new Error('Expected a message');
			expect(Object.keys(message)).toEqual(['components']);
			expect(message.components).toHaveLength(1);
			expect(message.components[0]?.type).toBe(17);
			for (const component of flatten(message.components)) {
				expect(component).not.toHaveProperty('custom_id');
				switch (component.type) {
					case 17:
						expect(component).toEqual({
							accent_color: 0xfe5360,
							components: expect.any(Array),
							type: 17,
						});
						expect(
							component.components?.every((child) =>
								[1, 9, 10, 14].includes(child.type),
							),
						).toBe(true);
						break;
					case 9:
						expect(component).toEqual({
							accessory: {
								media: { url: 'https://cdn.example.com/logo.png' },
								type: 11,
							},
							components: [{ content: expect.any(String), type: 10 }],
							type: 9,
						});
						break;
					case 10:
						expect(component).toEqual({
							content: expect.any(String),
							type: 10,
						});
						break;
					case 11:
						expect(component).toEqual({
							media: { url: 'https://cdn.example.com/logo.png' },
							type: 11,
						});
						break;
					case 14:
						expect(component).toEqual({
							divider: true,
							spacing: 1,
							type: 14,
						});
						break;
					case 1:
						expect(component).toEqual({
							components: expect.any(Array),
							type: 1,
						});
						expect(component.components).toEqual([
							{
								label: 'View Match',
								style: 5,
								type: 2,
								url: 'https://www.vlr.gg/match/1/team-a-vs-team-b',
							},
							{
								label: 'Watch Stream',
								style: 5,
								type: 2,
								url: 'https://twitch.tv/valorant',
							},
						]);
						break;
					case 2:
						expect(component).toEqual({
							label: expect.stringMatching(/^(View Match|Watch Stream)$/),
							style: 5,
							type: 2,
							url: expect.any(String),
						});
						break;
					default:
						throw new Error(`Unexpected component type ${component.type}`);
				}
			}
		},
	);
});

describe('buildMatchSummaryMessage', () => {
	it('includes bestOf, a valid scheduled timestamp and escaped patch in the summary', () => {
		const text = getText(
			buildMatchSummaryMessage(
				createMatch({
					bestOf: 5,
					patch: '12.01',
					scheduledAt: '2026-01-01T12:00:00Z',
				}),
			),
		);
		expect(text).toContain('Best of 5 | Scheduled <t:1767268800:F> | Patch 12\\.01');
		expect(text).toContain(updated);
	});

	it.each([undefined, 0])(
		'omits optional summary fields and skips invalid dates (bestOf %s)',
		(bestOf) => {
			const text = getText(
				buildMatchSummaryMessage(
					createMatch({ bestOf, scheduledAt: 'not a date' }),
				),
			);
			expect(text).not.toMatch(/Best of|Scheduled|NaN|Patch/);
		},
	);

	it('keeps veto order and retains unknown map slots alongside veto metadata', () => {
		const text = getText(
			buildMatchSummaryMessage(
				createMatch({
					maps: [makeMap(), makeMap({ mapNumber: 2 })],
					vetoes: [
						{ action: 'ban', map: 'Split', teamShort: 'KRX' },
						{ action: 'pick', map: 'Haven', teamShort: 'TS' },
						{ action: 'remains', map: 'Sunset' },
					],
				}),
			),
		);
		expect(text).toContain(
			'**Map Veto**\nKRX ban Split\nTS pick Haven\nSunset remains',
		);
		expect(text).toContain(
			'Map 1: TBD | Waiting\nMap 2: TBD | Waiting\nMap 3: TBD | Waiting',
		);
	});

	it('shows known and missing map slots without inventing scores', () => {
		expect(
			getText(buildMatchSummaryMessage(createMatch({ maps: [makeMap()] }))),
		).toContain('Map 1: TBD');
		const text = getText(
			buildMatchSummaryMessage(
				createMatch({
					maps: [makeMap({ mapName: 'Haven' }), makeMap({ mapNumber: 2 })],
					vetoes: [{ action: 'pick', map: 'Haven', teamShort: 'TS' }],
				}),
			),
		);
		expect(text).toContain('**Map Veto**\nTS pick Haven');
		expect(text).toContain(
			'Map 1: Haven | Waiting\nMap 2: TBD | Waiting\nMap 3: TBD | Waiting',
		);
		expect(text).not.toMatch(/0-0|\?-\?/);
	});

	it('retains metadata and summarizes complete, live and waiting slots', () => {
		const text = getText(
			buildMatchSummaryMessage(
				createMatch({
					eventName: 'Masters',
					maps: [
						makeMap({
							mapName: 'Ascent',
							team1Score: { total: 13 },
							team2Score: { total: 9 },
						}),
						makeMap({
							mapName: 'Bind',
							mapNumber: 2,
							team1Score: { total: 5 },
							team2Score: { total: 4 },
						}),
					],
					patch: '12.01',
					scheduledAt: '2026-01-01T12:00:00Z',
					vetoes: [{ action: 'pick', map: 'Ascent', teamShort: 'A' }],
				}),
			),
		);
		expect(text).toContain('Masters\n## Team A vs Team B');
		expect(text).toContain('## Match Summary\nTeam A 0 : 0 Team B');
		expect(text).toContain('Best of 3 | Scheduled <t:1767268800:F> | Patch 12\\.01');
		expect(text).toContain('**Map Veto**\nA pick Ascent');
		expect(text).toContain(
			'Map 1: Ascent | 13-9 | Complete\nMap 2: Bind | 5-4 | LIVE\nMap 3: TBD | Waiting',
		);
		expect(text).toContain(updated);
	});

	it.each([
		{ label: 'Match Upcoming', status: 'upcoming' },
		{ label: 'Match Live', status: 'live' },
		{ label: 'Match Complete', status: 'completed' },
		{ label: 'Match Forfeited', status: 'forfeited' },
		{ label: 'Match Cancelled', status: 'cancelled' },
	] as const)('labels the $status summary and keeps metadata', ({ label, status }) => {
		const text = getText(
			buildMatchSummaryMessage(createMatch({ patch: '12', status })),
		);
		expect(text).toContain('Best of 3');
		expect(text).toContain('Patch 12');
		expect(text).toContain(`-# ${label} | Updated <t:1767268800:t>`);
	});
});

describe('link buttons', () => {
	const rejected = [
		'https://youtube.com/live',
		'https://twitch.tv.evil.com/valorant',
		'https://eviltwitch.tv/valorant',
		'ftp://twitch.tv/valorant',
		'javascript:alert(1)',
		'not a URL',
		'/twitch.tv/valorant',
		`https://twitch.tv/${'x'.repeat(512)}`,
	];

	it.each([
		'https://twitch.tv/valorant',
		'http://www.twitch.tv/valorant',
		'https://player.twitch.tv/?channel=valorant',
	])(
		'chooses the first valid HTTP(S) Twitch URL %s after invalid candidates',
		(url) => {
			const message = buildMatchSummaryMessage(
				createMatch({
					streams: [
						...rejected.map((invalid) => ({ name: 'Invalid', url: invalid })),
						{ name: '@here **Official**', url },
						{ name: 'Later', url: 'https://twitch.tv/tarik' },
					],
				}),
			);
			expect(
				flatten(message.components).filter((component) => component.type === 2),
			).toEqual([
				{
					label: 'View Match',
					style: 5,
					type: 2,
					url: 'https://www.vlr.gg/match/1/team-a-vs-team-b',
				},
				{ label: 'Watch Stream', style: 5, type: 2, url },
			]);
			expect(getText(message)).not.toContain('Official');
		},
	);

	it.each([
		{ streams: [] },
		...rejected.map((url) => ({ streams: [{ name: 'Invalid', url }] })),
	])(
		'omits Watch Stream when no valid Twitch stream exists: $streams',
		({ streams }) => {
			const message = buildMatchSummaryMessage(createMatch({ streams }));
			expect(
				flatten(message.components).filter((component) => component.type === 2),
			).toEqual([
				{
					label: 'View Match',
					style: 5,
					type: 2,
					url: 'https://www.vlr.gg/match/1/team-a-vs-team-b',
				},
			]);
		},
	);

	it.each(['javascript:alert(1)', `https://www.vlr.gg/${'x'.repeat(512)}`])(
		'falls back to the match ID for unsafe or oversized View Match URLs',
		(url) => {
			const message = buildMatchSummaryMessage(createMatch({ url }));
			expect(
				flatten(message.components).find((component) => component.type === 2),
			).toEqual({
				label: 'View Match',
				style: 5,
				type: 2,
				url: 'https://www.vlr.gg/1',
			});
		},
	);
});

describe('series summaries', () => {
	it.each(builders.filter(({ name }) => name !== 'map'))(
		'$name uses tags, falls back to names and defaults missing series scores to zero',
		({ build }) => {
			const match = createMatch({ maps: [makeMap()] });
			match.team1 = { ...match.team1, score: 2, tag: 'A' };
			match.team2 = { ...match.team2, score: undefined };
			const message = build(match);
			expect(getText(message)).toContain('A 2 : 0 Team B');
			match.team1 = { ...match.team1, score: undefined, tag: undefined };
			match.team2 = { ...match.team2, score: 1, tag: 'B' };
			const fallback = build(match);
			expect(getText(fallback)).toContain('Team A 0 : 1 B');
		},
	);

	it.each([
		{ status: 'completed', title: 'Match Complete' },
		{ status: 'forfeited', title: 'Match Forfeited' },
		{ status: 'cancelled', title: 'Match Cancelled' },
	] as const)(
		'renders the $status final series with played and unused map states',
		({ status, title }) => {
			const text = getText(
				buildMatchCompleteMessage(
					createMatch({
						maps: [
							makeMap({
								mapName: 'Ascent',
								team1Score: { total: 13 },
								team2Score: { total: 9 },
							}),
							makeMap({
								mapNumber: 2,
								team1Score: { total: 5 },
								team2Score: { total: 3 },
							}),
							makeMap({
								mapNumber: 3,
								team1Score: { total: 0 },
								team2Score: { total: 0 },
							}),
						],
						status,
						team1: {
							id: 10,
							logo: null,
							name: 'Team A',
							score: 2,
							tag: 'A',
							url: '/team/10',
						},
						team2: {
							id: 20,
							logo: null,
							name: 'Team B',
							score: 0,
							tag: 'B',
							url: '/team/20',
						},
					}),
				),
			);
			expect(text).toContain(`## A 2 : 0 B\n**${title}**`);
			expect(text).toContain(
				`Map 1: Ascent | 13-9 | Complete\nMap 2: TBD | 5-3 | ${status === 'completed' ? 'Complete' : 'Interrupted'}\nMap 3: TBD | Not Played`,
			);
			expect(text).not.toMatch(/0-0|\?-\?|LIVE|Waiting/);
			expect(text).toContain(`-# ${title} | Updated <t:1767268800:t>`);
		},
	);
});

describe('buildMapMessage', () => {
	it.each([
		{ bestOf: 3, conditional: false, mapNumber: 1 },
		{ bestOf: 3, conditional: false, mapNumber: 2 },
		{ bestOf: 3, conditional: true, mapNumber: 3 },
		{ bestOf: 5, conditional: false, mapNumber: 3 },
		{ bestOf: 5, conditional: true, mapNumber: 4 },
		{ bestOf: 5, conditional: true, mapNumber: 5 },
	])(
		'renders a BO$bestOf waiting slot $mapNumber (conditional $conditional)',
		({ bestOf, conditional, mapNumber }) => {
			const text = getText(buildMapMessage(createMatch({ bestOf }), mapNumber));
			expect(text).toContain(`## Map ${mapNumber}: TBD`);
			expect(text).toContain(`**Waiting**${conditional ? ' (if needed)' : ''}`);
			expect(text.includes('(if needed)')).toBe(conditional);
			expect(text).toContain(
				`-# Map ${mapNumber} Waiting | Updated <t:1767268800:t>`,
			);
			expect(text).not.toMatch(/0-0|\?-\?|Series:|Top Performer|LIVE/);
		},
	);

	it('returns a placeholder even when a requested slot is absent from the parse', () => {
		const text = getText(
			buildMapMessage(createMatch({ bestOf: undefined, maps: [makeMap()] }), 4),
		);
		expect(text).toContain('## Map 4: TBD');
		expect(text).toContain('**Waiting**');
		expect(text).not.toContain('(if needed)');
	});

	it('renders the live map score without premature player stats or a series score', () => {
		const text = getText(
			buildMapMessage(
				createMatch({
					maps: [
						makeMap({
							mapName: 'Bind',
							mapNumber: 2,
							playerStats: [makePlayer({ acs: 300 })],
							team1Score: { total: 5 },
							team2Score: { total: 4 },
						}),
					],
				}),
				2,
			),
		);
		expect(text).toContain('## Map 2: Bind\n5-4 | **LIVE**');
		expect(text).toContain('-# Map 2 LIVE | Updated <t:1767268800:t>');
		expect(text).not.toMatch(/Series:|Team A 0 : 0 Team B|Top Performer|ACS|K\/D\/A/);
	});

	it.each([
		{ score1: 13, score2: 12, status: 'LIVE' },
		{ score1: 13, score2: 13, status: 'LIVE' },
		{ score1: 14, score2: 13, status: 'LIVE' },
		{ score1: 14, score2: 12, status: 'Complete' },
		{ score1: 12, score2: 14, status: 'Complete' },
	])('renders overtime $score1-$score2 as $status', ({ score1, score2, status }) => {
		const text = getText(
			buildMapMessage(
				createMatch({
					maps: [
						makeMap({
							team1Score: { total: score1 },
							team2Score: { total: score2 },
						}),
					],
				}),
				1,
			),
		);
		expect(text).toContain(`${score1}-${score2} | **${status}**`);
	});

	it.each(['completed', 'forfeited', 'cancelled'] as const)(
		'marks unused maps Not Played for a $status series without a false 0-0',
		(status) => {
			for (const maps of [
				[],
				[
					makeMap({
						mapNumber: 3,
						team1Score: { total: 0 },
						team2Score: { total: 0 },
					}),
				],
			]) {
				const text = getText(buildMapMessage(createMatch({ maps, status }), 3));
				expect(text).toContain('## Map 3: TBD');
				expect(text).toContain('**Not Played**');
				expect(text).not.toMatch(
					/0-0|\?-\?|if needed|Waiting|LIVE|Complete|Top Performer/,
				);
			}
		},
	);

	it.each(['forfeited', 'cancelled'] as const)(
		'marks an unfinished played map Interrupted when the series is $status',
		(status) => {
			const text = getText(
				buildMapMessage(
					createMatch({
						maps: [
							makeMap({
								mapName: 'Haven',
								playerStats: [makePlayer({ acs: 300 })],
								team1Score: { total: 5 },
								team2Score: { total: 3 },
							}),
						],
						status,
					}),
					1,
				),
			);
			expect(text).toContain('## Map 1: Haven\n5-3 | **Interrupted**');
			expect(text).not.toMatch(/Complete|LIVE|Top Performer|ACS/);
		},
	);

	it('keeps map messages unchanged when only the series score changes', () => {
		const match = createMatch({
			maps: [
				makeMap({
					mapName: 'Ascent',
					team1Score: { total: 13 },
					team2Score: { total: 9 },
				}),
			],
		});
		const next = { ...match, team1: { ...match.team1, score: 1 } };
		expect(buildMapMessage(next, 1)).toEqual(buildMapMessage(match, 1));
		expect(buildMatchSummaryMessage(next)).not.toEqual(
			buildMatchSummaryMessage(match),
		);
	});

	it('selects the highest ACS regardless of order, ignores missing ACS and shows K/D/A', () => {
		const message = buildMapMessage(
			createMatch({
				maps: [
					makeMap({
						mapName: 'Ascent',
						playerStats: [
							makePlayer({ kills: 99, playerName: 'unknown' }),
							makePlayer({ acs: 250, playerName: 'sanoj' }),
							makePlayer({ acs: 310, assists: 2, deaths: 10, kills: 25 }),
							makePlayer({ acs: 280, playerName: 'runner' }),
							makePlayer({ playerName: 'missing' }),
						],
						team1Score: { total: 9 },
						team2Score: { total: 13 },
					}),
				],
			}),
			1,
		);
		expect(getText(message)).toContain('## Map 1: Ascent\n9-13 | **Complete**');
		expect(getText(message)).toContain(
			'**Top Performer**\nspidey | 25/10/2 K/D/A (310 ACS)',
		);
		expect(getText(message)).not.toMatch(/unknown|sanoj|runner|missing/);
		expect(getText(message)).not.toContain('Series:');
		expect(getText(message)).toContain(
			'-# Map 1 Complete | Updated <t:1767268800:t>',
		);
	});

	it('defaults missing K/D/A to zero and accepts zero ACS', () => {
		const message = buildMapMessage(
			createMatch({
				maps: [
					makeMap({
						playerStats: [makePlayer({ acs: 0 })],
						team1Score: { total: 1 },
					}),
				],
				status: 'completed',
			}),
			1,
		);
		expect(getText(message)).toContain('## Map 1: TBD\n1-? | **Complete**');
		expect(getText(message)).toContain('spidey | 0/0/0 K/D/A (0 ACS)');
	});

	it.each([{ playerStats: [] }, { playerStats: [makePlayer()] }])(
		'omits Top Performer without usable ACS: $playerStats',
		({ playerStats }) => {
			const message = buildMapMessage(
				createMatch({
					maps: [
						makeMap({
							playerStats,
							team1Score: { total: 13 },
							team2Score: { total: 9 },
						}),
					],
				}),
				1,
			);
			expect(getText(message)).toContain('13-9 | **Complete**');
			expect(getText(message)).not.toMatch(/Top Performer|ACS|K\/D\/A/);
		},
	);
});

describe('external text and Discord limits', () => {
	const hostile = '[x] *_`~|\\ {}()<>#+-.! @here @everyone\nline';
	const escaped =
		'\\[x\\] \\*\\_\\`\\~\\|\\\\ \\{\\}\\(\\)\\<\\>\\#\\+\\-\\.\\! @\u200bhere @\u200beveryone line';

	it.each(builders)(
		'$name escapes markdown and upstream mentions in every displayed external field',
		({ build, name }) => {
			const match = createMatch({
				eventName: `event ${hostile}`,
				maps: [
					makeMap({
						mapName: `map ${hostile}`,
						playerStats: [
							makePlayer({ acs: 300, playerName: `player ${hostile}` }),
						],
						team1Score: { total: 1 },
					}),
				],
				patch: `patch ${hostile}`,
				vetoes: [
					{
						action: 'ban',
						map: `ban ${hostile}`,
						teamShort: `vetoTeam ${hostile}`,
					},
					{
						action: 'pick',
						map: `pick ${hostile}`,
						teamShort: `vetoTeam ${hostile}`,
					},
					{ action: 'remains', map: `remains ${hostile}` },
				],
			});
			match.team1 = {
				...match.team1,
				name: `teamOne ${hostile}`,
				tag: `tagOne ${hostile}`,
			};
			match.team2 = {
				...match.team2,
				name: `teamTwo ${hostile}`,
				tag: `tagTwo ${hostile}`,
			};
			const message = build(match);
			const text = getText(message);
			const fields = ['event', 'teamOne', 'teamTwo', 'map'];
			if (name === 'summary')
				fields.push('patch', 'ban', 'pick', 'remains', 'vetoTeam');
			if (name !== 'map') fields.push('tagOne', 'tagTwo');
			if (name === 'map') fields.push('player');
			for (const field of fields) expect(text).toContain(`${field} ${escaped}`);
			expect(text).not.toContain(hostile);
			expect(text).not.toMatch(/@here|@everyone/);
		},
	);

	it.each(builders)(
		'$name stays below 4000 text characters including @here and 40 components including all descendants',
		async ({ build }) => {
			const oversized = '* @here @everyone [long] '.repeat(1000);
			const match = createMatch({
				eventLogo: 'https://cdn.example.com/logo.png',
				eventName: oversized,
				maps: Array.from({ length: 100 }, (_, index) =>
					makeMap({
						mapName: oversized,
						mapNumber: index + 1,
						playerStats: [makePlayer({ acs: 300, playerName: oversized })],
						team1Score: { total: 13 },
						team2Score: { total: 9 },
					}),
				),
				patch: oversized,
				streams: [{ name: oversized, url: 'https://twitch.tv/valorant' }],
				vetoes: Array.from({ length: 100 }, () => ({
					action: 'pick',
					map: oversized,
					teamShort: oversized,
				})),
			});
			match.team1 = { ...match.team1, name: oversized, tag: oversized };
			match.team2 = { ...match.team2, name: oversized, tag: oversized };
			const message = build(match);
			let captured: unknown;
			server.use(
				http.post(
					'https://discord.com/api/webhooks/test',
					async ({ request }) => {
						captured = await request.json();
						return HttpResponse.json({ id: '123456789' });
					},
				),
			);
			await sendDiscordMessage('https://discord.com/api/webhooks/test', message, {
				pingHere: true,
			});
			expect(captured).toEqual({
				allowed_mentions: { parse: ['everyone'] },
				components: [{ content: '@here', type: 10 }, ...message.components],
				flags: 32768,
			});
			const all = flatten([{ content: '@here', type: 10 }, ...message.components]);
			expect(all.length).toBeLessThanOrEqual(40);
			const texts = all
				.filter((component) => component.type === 10)
				.map((component) => component.content ?? '');
			expect(
				texts.reduce((length, content) => length + content.length, 0),
			).toBeLessThan(4000);
			expect(texts.slice(1).join('\n')).not.toMatch(/@here|@everyone/);
			expect(texts.join('\n')).not.toContain(oversized);
		},
	);
});

const webhook = 'https://discord.com/api/webhooks/test';

describe('sendDiscordMessage', () => {
	it.each([undefined, false, true])(
		'POSTs exact V2 JSON, mentions and query parameters (pingHere %s)',
		async (pingHere) => {
			const message = buildMatchSummaryMessage(createMatch());
			let captured: unknown;
			server.use(
				http.post(webhook, async ({ request }) => {
					captured = {
						body: await request.json(),
						contentType: request.headers.get('Content-Type'),
						method: request.method,
						url: request.url,
					};
					return HttpResponse.json({ id: '123456789' });
				}),
			);
			const id = await sendDiscordMessage(
				`${webhook}?thread_id=42&token=keep&wait=false&with_components=false`,
				message,
				pingHere === undefined ? undefined : { pingHere },
			);
			expect(id).toBe('123456789');
			expect(captured).toEqual({
				body: {
					allowed_mentions: { parse: pingHere ? ['everyone'] : [] },
					components: pingHere
						? [{ content: '@here', type: 10 }, ...message.components]
						: message.components,
					flags: 32768,
				},
				contentType: 'application/json',
				method: 'POST',
				url: `${webhook}?thread_id=42&token=keep&wait=true&with_components=true`,
			});
		},
	);

	it('overwrites the URL thread target without dropping other query parameters', async () => {
		let target = '';
		server.use(
			http.post(webhook, ({ request }) => {
				target = request.url;
				return HttpResponse.json({ id: '123456789' });
			}),
		);
		await sendDiscordMessage(
			`${webhook}?thread_id=42&token=keep`,
			buildMatchSummaryMessage(createMatch()),
			{ threadId: '99' },
		);
		expect(target).toBe(
			`${webhook}?thread_id=99&token=keep&wait=true&with_components=true`,
		);
	});

	it.each([
		{ name: 'missing ID', response: () => HttpResponse.json({}) },
		{ name: 'empty ID', response: () => HttpResponse.json({ id: '' }) },
		{
			name: 'non-snowflake ID',
			response: () => HttpResponse.json({ id: 'invalid' }),
		},
		{ name: 'zero ID', response: () => HttpResponse.json({ id: '0' }) },
		{ name: 'numeric ID', response: () => HttpResponse.json({ id: 123 }) },
		{ name: 'null ID', response: () => HttpResponse.json({ id: null }) },
		{ name: 'object ID', response: () => HttpResponse.json({ id: {} }) },
		{ name: 'null body', response: () => HttpResponse.json(null) },
		{ name: 'invalid JSON', response: () => HttpResponse.text('not JSON') },
		{ name: '204', response: () => new HttpResponse(null, { status: 204 }) },
	])('throws for $name', async ({ response }) => {
		server.use(http.post(webhook, response));
		await expect(
			sendDiscordMessage(webhook, buildMatchSummaryMessage(createMatch())),
		).rejects.toThrow('invalid message ID');
	});

	it('throws HTTP errors', async () => {
		server.use(
			http.post(webhook, () =>
				HttpResponse.text('nope', {
					status: 429,
					statusText: 'Too Many Requests',
				}),
			),
		);
		await expect(
			sendDiscordMessage(webhook, buildMatchSummaryMessage(createMatch())),
		).rejects.toThrow('Discord webhook send failed: HTTP 429');
	});

	it('throws network errors without exposing the secret URL', async () => {
		server.use(http.post(webhook, () => HttpResponse.error()));
		await expect(
			sendDiscordMessage(
				`${webhook}?token=secret`,
				buildMatchSummaryMessage(createMatch()),
			),
		).rejects.toThrow(/^Discord webhook send request failed$/);
	});
});

describe('editDiscordMessage', () => {
	it('PATCHes exact fields and converts legacy content/embeds before subsequent V2 edits', async () => {
		const requests: Array<unknown> = [];
		let state: Record<string, unknown> = {
			content: '@here',
			embeds: [{ title: 'Legacy start' }],
			flags: 0,
			id: '123456789',
		};
		server.use(
			http.patch(`${webhook}/messages/123456789`, async ({ request }) => {
				const body = (await request.json()) as Record<string, unknown>;
				requests.push({
					body,
					contentType: request.headers.get('Content-Type'),
					method: request.method,
					url: request.url,
				});
				state = { ...state, ...body };
				return HttpResponse.json(state);
			}),
		);
		const messages = [
			buildMapMessage(createMatch(), 2),
			buildMapMessage(
				createMatch({
					maps: [
						makeMap({
							mapNumber: 2,
							team1Score: { total: 4 },
							team2Score: { total: 2 },
						}),
					],
				}),
				2,
			),
		];
		for (const message of messages) {
			expect(
				await editDiscordMessage(
					`${webhook}?thread_id=42&token=keep&wait=false&with_components=false`,
					'123456789',
					message,
				),
			).toBeUndefined();
			const body = {
				allowed_mentions: { parse: [] },
				components: message.components,
				content: null,
				embeds: null,
				flags: 32768,
			};
			expect(requests.at(-1)).toEqual({
				body,
				contentType: 'application/json',
				method: 'PATCH',
				url: `${webhook}/messages/123456789?thread_id=42&token=keep&wait=false&with_components=true`,
			});
			expect(state).toEqual({ ...body, id: '123456789' });
		}
		expect(requests).toHaveLength(2);
	});

	it('overwrites the thread target and preserves other query parameters', async () => {
		let target = '';
		server.use(
			http.patch(`${webhook}/messages/123456789`, ({ request }) => {
				target = request.url;
				return HttpResponse.json({ id: '123456789' });
			}),
		);
		await editDiscordMessage(
			`${webhook}?thread_id=42&token=keep`,
			'123456789',
			buildMatchSummaryMessage(createMatch()),
			'99',
		);
		expect(target).toBe(
			`${webhook}/messages/123456789?thread_id=99&token=keep&with_components=true`,
		);
	});

	it('throws HTTP errors', async () => {
		server.use(
			http.patch(`${webhook}/messages/123456789`, () =>
				HttpResponse.text('gone', { status: 404, statusText: 'Not Found' }),
			),
		);
		await expect(
			editDiscordMessage(
				webhook,
				'123456789',
				buildMatchSummaryMessage(createMatch()),
			),
		).rejects.toThrow('Discord webhook edit failed: HTTP 404');
	});

	it('throws network errors without exposing the secret URL', async () => {
		server.use(
			http.patch(`${webhook}/messages/123456789`, () => HttpResponse.error()),
		);
		await expect(
			editDiscordMessage(
				`${webhook}?token=secret`,
				'123456789',
				buildMatchSummaryMessage(createMatch()),
			),
		).rejects.toThrow(/^Discord webhook edit request failed$/);
	});
});

describe('createDiscordThread', () => {
	const sourceUrl = `${webhook}/messages/123456789`;
	const threadUrl =
		'https://discord.com/api/v10/channels/987654321/messages/123456789/threads';

	it.each([
		{ expected: 'Team A vs Team B', name: '  Team A\n vs\t Team B  ' },
		{ expected: 'x'.repeat(100), name: 'x'.repeat(101) },
		{ expected: 'Match discussion', name: ' \n\t ' },
		{ expected: 'A', name: 'A' },
	])(
		'uses the message channel, bot authentication and a bounded name: $expected',
		async ({ name, expected }) => {
			const requests: Array<unknown> = [];
			server.use(
				http.get(sourceUrl, ({ request }) => {
					requests.push({
						authorization: request.headers.get('Authorization'),
						url: request.url,
					});
					return HttpResponse.json({ channel_id: '987654321' });
				}),
				http.post(threadUrl, async ({ request }) => {
					requests.push({
						authorization: request.headers.get('Authorization'),
						body: await request.json(),
						contentType: request.headers.get('Content-Type'),
						method: request.method,
						url: request.url,
					});
					return HttpResponse.json({ id: '123456789' });
				}),
			);
			await expect(
				createDiscordThread(
					`${webhook}?token=keep`,
					'bot-secret',
					'123456789',
					name,
				),
			).resolves.toBe('123456789');
			expect(requests).toEqual([
				{ authorization: null, url: `${sourceUrl}?token=keep` },
				{
					authorization: 'Bot bot-secret',
					body: { auto_archive_duration: 1440, name: expected },
					contentType: 'application/json',
					method: 'POST',
					url: threadUrl,
				},
			]);
		},
	);

	it('reuses the existing thread after the creation response was lost', async () => {
		let created = false;
		const post = vi.fn(() => {
			created = true;
			return HttpResponse.error();
		});
		server.use(
			http.get(sourceUrl, () =>
				HttpResponse.json({
					channel_id: '987654321',
					...(created ? { thread: { id: '123456789' } } : {}),
				}),
			),
			http.post(threadUrl, post),
		);
		await expect(
			createDiscordThread(webhook, 'bot-secret', '123456789', 'Match'),
		).rejects.toThrow(/^Discord thread creation request failed$/);
		await expect(
			createDiscordThread(webhook, 'bot-secret', '123456789', 'Match'),
		).resolves.toBe('123456789');
		expect(post).toHaveBeenCalledTimes(1);
	});

	it.each([
		{ body: {}, error: 'invalid channel ID' },
		{ body: { channel_id: 987654321 }, error: 'invalid channel ID' },
		{ body: { channel_id: '' }, error: 'invalid channel ID' },
		{ body: { channel_id: 'not-an-id' }, error: 'invalid channel ID' },
		{ body: null, error: 'invalid channel ID' },
		{ body: { thread: {} }, error: 'invalid thread ID' },
		{ body: { thread: { id: 123456789 } }, error: 'invalid thread ID' },
		{ body: { thread: { id: '42' } }, error: 'invalid thread ID' },
	])('rejects invalid lookup data $body', async ({ body, error }) => {
		server.use(http.get(sourceUrl, () => HttpResponse.json(body)));
		await expect(
			createDiscordThread(webhook, 'bot-secret', '123456789', 'Match'),
		).rejects.toThrow(error);
	});

	it.each([
		{ name: 'missing ID', response: () => HttpResponse.json({}) },
		{ name: 'empty ID', response: () => HttpResponse.json({ id: '' }) },
		{ name: 'numeric ID', response: () => HttpResponse.json({ id: 123456789 }) },
		{ name: 'mismatched ID', response: () => HttpResponse.json({ id: '42' }) },
		{ name: 'null body', response: () => HttpResponse.json(null) },
		{ name: 'invalid JSON', response: () => HttpResponse.text('bot-secret') },
		{
			name: 'empty response',
			response: () => new HttpResponse(null, { status: 204 }),
		},
	])('throws on a creation response with $name', async ({ response }) => {
		server.use(
			http.get(sourceUrl, () =>
				HttpResponse.json({ channel_id: '987654321', thread: null }),
			),
			http.post(threadUrl, response),
		);
		await expect(
			createDiscordThread(webhook, 'bot-secret', '123456789', 'Match'),
		).rejects.toThrow(/^Discord thread creation returned an invalid thread ID$/);
	});

	it.each([
		'lookup HTTP',
		'lookup network',
		'lookup JSON',
		'creation HTTP',
		'creation network',
	])('propagates %s failure without credentials', async (failure) => {
		server.use(
			http.get(sourceUrl, () => {
				if (failure === 'lookup HTTP')
					return HttpResponse.text('secret', { status: 404 });
				if (failure === 'lookup network') return HttpResponse.error();
				if (failure === 'lookup JSON') return HttpResponse.text('secret');
				return HttpResponse.json({ channel_id: '987654321' });
			}),
			http.post(threadUrl, () =>
				failure === 'creation HTTP'
					? HttpResponse.text('bot-secret', { status: 403 })
					: HttpResponse.error(),
			),
		);
		await expect(
			createDiscordThread(
				`${webhook}?token=secret`,
				'bot-secret',
				'123456789',
				'Match',
			),
		).rejects.toThrow(
			/^Discord (webhook message lookup|thread creation) (failed: HTTP (404|403)|request failed|returned invalid JSON)$/,
		);
	});
});

describe('Discord rate limits', () => {
	it.each([
		{ body: { retry_after: 0.02 }, expected: 20, header: '1' },
		{ body: 'not JSON', expected: 30, header: '0.03' },
		{ body: { retry_after: 120 }, expected: 60_000, header: null },
		{ body: { retry_after: -1 }, expected: null, header: null },
		{ body: {}, expected: null, header: 'invalid' },
	])(
		'waits for a bounded retry delay then throws without retrying ($expected ms)',
		async ({ body, header, expected }) => {
			const originalTimeout = globalThis.setTimeout;
			const timer = vi
				.spyOn(globalThis, 'setTimeout')
				.mockImplementation((callback, _delay, ...args) =>
					originalTimeout(callback, 0, ...args),
				);
			const post = vi.fn(
				() =>
					new HttpResponse(
						typeof body === 'string' ? body : JSON.stringify(body),
						{
							headers: header === null ? {} : { 'Retry-After': header },
							status: 429,
						},
					),
			);
			server.use(http.post(webhook, post));
			await expect(
				sendDiscordMessage(webhook, buildMatchSummaryMessage(createMatch())),
			).rejects.toThrow('HTTP 429');
			expect(post).toHaveBeenCalledTimes(1);
			const delays = timer.mock.calls
				.map((call) => call[1])
				.filter((delay) => delay !== 0);
			expect(delays).toEqual(expected === null ? [] : [expected]);
		},
	);
});
