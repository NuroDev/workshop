import type { APICollapsibleItem, APIContainerComponent } from 'discord-api-types/v10';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

import { ComponentType } from '#/lib/discord-enums.ts';
import {
	buildFinalScoreboardMessage,
	buildMapMessage,
	buildResultMessage,
	buildScoreboardMessage,
	buildStartMessage,
} from '#/lib/messages.ts';
import { buildMap, buildMatch, buildPlayer } from '#/tests/helpers/match.ts';

beforeEach(() => {
	vi.useFakeTimers({
		now: new Date('2027-01-11T10:00:00Z'),
		toFake: ['Date'],
	});
});

afterEach(() => {
	vi.useRealTimers();
});

function listTexts(message: APIContainerComponent): Array<string> {
	return message.components
		.slice(1)
		.flatMap((component) => ('content' in component ? component.content : []));
}

function findStatsItems(message: APIContainerComponent): Array<APICollapsibleItem> {
	return message.components.flatMap((component) =>
		component.type === ComponentType.Collapsible ? component.items : [],
	);
}

describe('every message', () => {
	it('has a header, the text, a link to the match, and the time', ({ expect }) => {
		const message = buildStartMessage(
			buildMatch({
				bestOf: 3,
			}),
		);
		expect(message).toEqual({
			accent_color: 0xfe5360,
			components: [
				{
					content: 'VCT 2027: Pacific Kickoff\n## Gen\\.G vs T1',
					type: 10,
				},
				{
					divider: true,
					spacing: 1,
					type: 14,
				},
				{
					content: 'Best of 3',
					type: 10,
				},
				{
					divider: true,
					spacing: 1,
					type: 14,
				},
				{
					components: [
						{
							label: 'View Match',
							style: 5,
							type: 2,
							url: 'https://www.vlr.gg/1',
						},
					],
					type: 1,
				},
				{
					content: '-# Match Started | Updated <t:1799661600:t>',
					type: 10,
				},
			],
			type: 17,
		});
	});

	it('shows the logo of the event', ({ expect }) => {
		const message = buildStartMessage(
			buildMatch({
				event: {
					id: 1,
					logo: 'https://owcdn.net/logo.png',
					name: null,
					series: null,
				},
			}),
		);
		expect(message.components[0]).toEqual({
			accessory: {
				media: {
					url: 'https://owcdn.net/logo.png',
				},
				type: 11,
			},
			components: [
				{
					content: 'VLR\\.gg\n## Gen\\.G vs T1',
					type: 10,
				},
			],
			type: 9,
		});
	});

	it('links to the first stream on Twitch', ({ expect }) => {
		const message = buildStartMessage(
			buildMatch({
				streams: [
					{
						name: 'YouTube',
						url: 'https://www.youtube.com/@vct/live',
					},
					{
						name: 'Not Twitch',
						url: 'https://example.com/twitch.tv/',
					},
					{
						name: 'Twitch',
						url: 'https://www.twitch.tv/valorant',
					},
				],
			}),
		);
		expect(message.components).toContainEqual({
			components: [
				expect.objectContaining({
					label: 'View Match',
				}),
				{
					label: 'Watch Stream',
					style: 5,
					type: 2,
					url: 'https://www.twitch.tv/valorant',
				},
			],
			type: 1,
		});
	});

	it('cannot be formatted, or ping, through a name from the site', ({ expect }) => {
		const match = buildMatch();
		const message = buildStartMessage({
			...match,
			team1: {
				...match.team1,
				name: '@everyone',
			},
			team2: {
				...match.team2,
				name: '[T1](x)',
			},
		});
		expect(message.components[0]).toMatchObject({
			content: expect.stringContaining('## @\u200Beveryone vs \\[T1\\]\\(x\\)'),
		});
	});
});

describe('the start message', () => {
	it('has the format, the time, the patch and the veto', ({ expect }) => {
		const message = buildStartMessage(
			buildMatch({
				bestOf: 3,
				maps: [buildMap(1, [null, null])],
				patch: '12.04',
				scheduledAt: '2027-01-11T10:00:00.000Z',
				vetoes: [
					{
						action: 'ban',
						map: 'Split',
						team: 'GEN',
					},
					{
						action: 'pick',
						map: 'Haven',
						team: 'T1',
					},
					{
						action: 'remains',
						map: 'Bind',
					},
				],
			}),
		);
		expect(listTexts(message).slice(0, -1)).toEqual([
			String.raw`Best of 3 | Scheduled <t:1799661600:F> | Patch 12\.04`,
			'**Map Veto**\nGEN ban Split\nT1 pick Haven\nBind remains',
		]);
	});

	it('lists the maps when there is no veto, or when one has a name', ({ expect }) => {
		const maps = [
			buildMap(1, [null, null], {
				name: 'Haven',
			}),
			buildMap(2, [null, null]),
		];
		const vetoes = [
			{
				action: 'remains',
				map: 'Bind',
			} as const,
		];

		expect(
			listTexts(
				buildStartMessage(
					buildMatch({
						maps: maps.slice(1),
					}),
				),
			),
		).toContain('Map 2: TBD');
		expect(
			listTexts(
				buildStartMessage(
					buildMatch({
						maps,
						vetoes,
					}),
				),
			),
		).toContain('Map 1: Haven\nMap 2: TBD');
	});
});

describe('the scoreboard', () => {
	it('has the score of each map that was played, and marks the live one', ({
		expect,
	}) => {
		const match = buildMatch();
		const active = buildMap(2, [3, 1]);

		const message = buildScoreboardMessage(
			{
				...match,
				maps: [
					buildMap(1, [13, 5], {
						name: 'Haven',
					}),
					active,
					buildMap(3, [null, null]),
				],
				team1: {
					...match.team1,
					score: 1,
					tag: 'GEN',
				},
				team2: {
					...match.team2,
					score: 0,
				},
			},
			active,
		);
		expect(listTexts(message)).toEqual([
			'## GEN 1 : 0 T1',
			'Haven: 13-5\nMap 2: 3-1 **LIVE**',
			'-# Live | Map 2, Round 4 | Updated <t:1799661600:t>',
		]);
	});
});

describe('the final scoreboard', () => {
	it.for([
		{
			outcome: 'cancelled',
			text: 'Match Cancelled',
		},
		{
			outcome: 'completed',
			text: 'Match Complete',
		},
		{
			outcome: 'forfeited',
			text: 'Match Forfeited',
		},
		{
			outcome: 'unresolved',
			text: 'No Result',
		},
	] as const)(
		'has the scores and says $text for a match that is $outcome',
		({ outcome, text }, { expect }) => {
			const message = buildFinalScoreboardMessage(
				buildMatch({
					maps: [buildMap(1, [13, 5]), buildMap(2, [3, 1])],
				}),
				outcome,
			);
			expect(listTexts(message)).toEqual([
				String.raw`## Gen\.G 0 : 0 T1`,
				'Map 1: 13-5\nMap 2: 3-1',
				`-# ${text} | Updated <t:1799661600:t>`,
			]);
		},
	);
});

describe('the message for a map', () => {
	it('has the score and the best player', ({ expect }) => {
		const map = buildMap(1, [13, 5], {
			name: 'Haven',
			players: [
				buildPlayer({
					acs: 200,
					name: 'second',
				}),
				buildPlayer({
					name: 'unknown',
				}),
				buildPlayer({
					acs: 310,
					assists: 4,
					deaths: 9,
					kills: 25,
					name: 'first',
				}),
			],
		});

		const message = buildMapMessage(
			buildMatch({
				maps: [map],
			}),
			map,
		);
		expect(listTexts(message)).toEqual([
			'## Haven: 13-5\nSeries: Gen\\.G 0 : 0 T1',
			'**Top Performer**\nfirst | 25/9/4 K/D/A (310 ACS)',
			'-# Map 1 Complete | Updated <t:1799661600:t>',
		]);
	});

	it('shows 0 for a stat that is not known', ({ expect }) => {
		const map = buildMap(1, [13, null], {
			players: [
				buildPlayer({
					acs: 200,
					name: 'one',
				}),
			],
		});

		const texts = listTexts(buildMapMessage(buildMatch(), map));
		expect(texts).toContain('**Top Performer**\none | 0/0/0 K/D/A (200 ACS)');
		expect(texts[0]).toContain('Map 1: 13-0');
	});

	it('has no best player without stats', ({ expect }) => {
		const map = buildMap(1, [null, 13], {
			players: [buildPlayer({}), buildPlayer({})],
		});

		const texts = listTexts(buildMapMessage(buildMatch(), map));
		expect(texts).toHaveLength(2);
	});

	it('has the stats of the players in a closed collapsible', ({ expect }) => {
		const match = buildMatch();
		const map = buildMap(1, [13, 5], {
			players: [
				buildPlayer({
					acs: 98,
					adr: 71,
					agent: 'Omen',
					assists: 11,
					deaths: 14,
					kills: 7,
					name: 'Karon',
				}),
				buildPlayer({
					acs: 187,
					adr: 120,
					agent: 'Killjoy',
					assists: 3,
					deaths: 12,
					kills: 15,
					name: 'Meteor',
					team: 'team2',
				}),
				buildPlayer({
					acs: 310,
					adr: 201,
					agent: 'Jett',
					assists: 4,
					deaths: 9,
					kills: 25,
					name: 't3xture',
				}),
				buildPlayer({
					deaths: 13,
					name: 'BuZz',
					team: 'team2',
				}),
			],
		});

		const message = buildMapMessage(
			{
				...match,
				team1: {
					...match.team1,
					tag: 'GEN',
				},
			},
			map,
		);
		expect(message.components.slice(-5)).toEqual([
			{
				divider: true,
				spacing: 1,
				type: 14,
			},
			{
				items: [
					{
						components: [
							{
								content: [
									'```',
									'GEN      Agent    K/D/A    ACS  ADR',
									't3xture  Jett     25/9/4   310  201',
									'Karon    Omen     7/14/11   98   71',
									'',
									'T1       Agent    K/D/A    ACS  ADR',
									'Meteor   Killjoy  15/12/3  187  120',
									'BuZz     -        -/13/-     -    -',
									'```',
								].join('\n'),
								type: 10,
							},
						],
						label: 'Player stats',
					},
				],
				type: 24,
			},
			{
				divider: true,
				spacing: 1,
				type: 14,
			},
			expect.objectContaining({
				type: 1,
			}),
			expect.objectContaining({
				type: 10,
			}),
		]);
	});

	it('has no collapsible when no stats are known', ({ expect }) => {
		const map = buildMap(1, [13, 5], {
			players: [
				buildPlayer({
					agent: 'Jett',
				}),
			],
		});

		const { components } = buildMapMessage(buildMatch(), map);
		expect(components.map(({ type }) => type)).toEqual([10, 14, 10, 14, 1, 10]);
	});

	it('leaves out a team without players, and backticks from the site', ({ expect }) => {
		const match = buildMatch();
		const map = buildMap(1, [13, 5], {
			players: [
				buildPlayer({
					acs: 200,
					agent: '`Jett`',
					name: '```one',
				}),
			],
		});

		const message = buildMapMessage(
			{
				...match,
				team1: {
					...match.team1,
					tag: 'G`EN',
				},
			},
			map,
		);
		expect(findStatsItems(message)).toEqual([
			{
				components: [
					{
						content:
							'```\nGEN  Agent  K/D/A  ACS  ADR\none  Jett   -/-/-  200    -\n```',
						type: 10,
					},
				],
				label: 'Player stats',
			},
		]);
	});
});

describe('the result', () => {
	it.for([
		{
			status: 'completed',
			text: 'Match Complete',
		},
		{
			status: 'forfeited',
			text: 'Match Forfeited',
		},
	] as const)(
		'says $text for a match that is $status',
		({ status, text }, { expect }) => {
			const message = buildResultMessage(
				buildMatch({
					maps: [buildMap(1, [13, 5]), buildMap(2, [0, 0])],
					status,
				}),
			);
			expect(listTexts(message)).toEqual([
				`## Gen\\.G 0 : 0 T1\n**${text}**`,
				'Map 1: 13-5',
				`-# ${text} | Updated <t:1799661600:t>`,
			]);
		},
	);

	it('has the player stats of each map that was played', ({ expect }) => {
		const players = [
			buildPlayer({
				acs: 200,
				name: 'one',
			}),
		];

		const message = buildResultMessage(
			buildMatch({
				maps: [
					buildMap(1, [13, 5], {
						name: 'Haven',
						players,
					}),
					buildMap(2, [13, 5], {
						players,
					}),
					buildMap(3, [13, 5], {
						name: 'Bind',
						players: [buildPlayer({})],
					}),
					buildMap(4, [null, null], {
						name: 'Split',
						players,
					}),
				],
				status: 'completed',
			}),
		);
		const components = [
			{
				content:
					'```\nGen.G  Agent  K/D/A  ACS  ADR\none    -      -/-/-  200    -\n```',
				type: 10,
			},
		];
		expect(findStatsItems(message)).toEqual([
			{
				components,
				label: 'Haven',
			},
			{
				components,
				label: 'Map 2',
			},
		]);
	});

	it('has no collapsible when no stats are known', ({ expect }) => {
		const { components } = buildResultMessage(
			buildMatch({
				maps: [
					buildMap(1, [13, 5], {
						players: [buildPlayer({})],
					}),
				],
				status: 'completed',
			}),
		);
		expect(components.map(({ type }) => type)).toEqual([
			10, 14, 10, 14, 10, 14, 1, 10,
		]);
	});

	it('fits the limits of Discord for a full best of 5', ({ expect }) => {
		const match = buildMatch();
		const players = Array.from(
			{
				length: 10,
			},
			(_, index) =>
				buildPlayer({
					acs: 300,
					adr: 200,
					agent: 'Brimstone',
					assists: 20,
					deaths: 25,
					kills: 30,
					name: `johnqtcoach${index}`,
					team: index < 5 ? 'team1' : 'team2',
				}),
		);

		const message = buildResultMessage(
			buildMatch({
				event: {
					id: 1,
					logo: 'https://owcdn.net/logo.png',
					name: 'VCT 2027: China Evolution Series Act 3',
					series: null,
				},
				maps: [1, 2, 3, 4, 5].map((number) =>
					buildMap(number, [15, 13], {
						name: 'Icebox',
						players,
					}),
				),
				status: 'completed',
				streams: [
					{
						name: 'Twitch',
						url: 'https://www.twitch.tv/valorant',
					},
				],
				team1: {
					...match.team1,
					name: 'Guangzhou Huadu Bilibili Gaming',
					tag: 'BLG',
				},
				team2: {
					...match.team2,
					name: 'Wolves Esports Chongqing',
					tag: 'WOL',
				},
			}),
		);

		// Every component has a type, and every text display has its text in `content`.
		const contents: Array<string> = [];
		let componentCount = 0;
		JSON.stringify(message, (key, value: unknown) => {
			if (key === 'type') componentCount += 1;
			if (key === 'content' && typeof value === 'string') contents.push(value);
			return value;
		});
		expect(findStatsItems(message)).toHaveLength(5);
		expect(contents.join('').length).toBeLessThanOrEqual(4_000);
		expect(componentCount).toBeLessThanOrEqual(40);
	});
});
