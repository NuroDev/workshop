import type { APIContainerComponent } from 'discord-api-types/v10';
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test';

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
});
