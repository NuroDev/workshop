import type {
	ParsedMatch as Match,
	ParsedMatchMap,
	ParsedPlayerMapStats,
} from '@vlr-gg/parser/types';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { server } from '#/tests/mocks/server.ts';
import {
	buildLiveScoreboardMessage,
	buildMapCompleteMessage,
	buildMatchCompleteMessage,
	buildMatchStartMessage,
	buildThreadName,
	editDiscordMessage,
	sendDiscordMessage,
} from '#/utils/discord.ts';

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

const round = { mapNumber: 2, roundNumber: 5, totalRounds: 27 };
const builders = [
	{ build: buildMatchStartMessage, name: 'start' },
	{
		build: (match: Match) => buildLiveScoreboardMessage(match, round),
		name: 'live',
	},
	{
		build: (match: Match) => buildMapCompleteMessage(match, 1),
		name: 'map complete',
	},
	{ build: buildMatchCompleteMessage, name: 'complete' },
	{
		build: (match: Match) =>
			buildMatchCompleteMessage({ ...match, status: 'forfeited' }),
		name: 'forfeit',
	},
];
const updated = '-# Match Started | Updated <t:1767268800:t>';

beforeEach(() => {
	vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T12:00:00Z'));
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('message layouts', () => {
	it('builds the exact start container with event/match header, summary, links and status', () => {
		expect(buildMatchStartMessage(createMatch({ eventName: 'Masters' }))).toEqual({
			components: [
				{
					accent_color: 0xfe5360,
					components: [
						{ content: 'Masters\n## Team A vs Team B', type: 10 },
						{ divider: true, spacing: 1, type: 14 },
						{ content: 'Best of 3', type: 10 },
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
			const message = buildMatchStartMessage(createMatch({ eventLogo }));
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
		const message = buildMatchStartMessage(createMatch({ eventLogo }));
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

describe('buildMatchStartMessage', () => {
	it('includes bestOf, a valid scheduled timestamp and escaped patch in the summary', () => {
		const text = getText(
			buildMatchStartMessage(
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
				buildMatchStartMessage(
					createMatch({ bestOf, scheduledAt: 'not a date' }),
				),
			);
			expect(text).not.toMatch(/Best of|Scheduled|NaN|Patch/);
		},
	);

	it('keeps veto order and suppresses unknown maps when a veto is available', () => {
		const text = getText(
			buildMatchStartMessage(
				createMatch({
					maps: [makeMap({ mapName: 'tBd' }), makeMap({ mapNumber: 2 })],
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
		expect(text).not.toMatch(/Map [12]:/);
	});

	it('shows TBD without vetoes and retains all maps once any map is known', () => {
		expect(
			getText(buildMatchStartMessage(createMatch({ maps: [makeMap()] }))),
		).toContain('Map 1: TBD');
		const text = getText(
			buildMatchStartMessage(
				createMatch({
					maps: [makeMap({ mapName: 'Haven' }), makeMap({ mapNumber: 2 })],
					vetoes: [{ action: 'pick', map: 'Haven', teamShort: 'TS' }],
				}),
			),
		);
		expect(text).toContain('**Map Veto**\nTS pick Haven');
		expect(text).toContain('Map 1: Haven\nMap 2: TBD');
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
			const message = buildMatchStartMessage(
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
			const message = buildMatchStartMessage(createMatch({ streams }));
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
			const message = buildMatchStartMessage(createMatch({ url }));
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

describe('scoreboards', () => {
	it.each(builders.filter(({ name }) => name !== 'start'))(
		'$name uses tags, falls back to names and defaults missing series scores to zero',
		({ build }) => {
			const match = createMatch({ maps: [makeMap()] });
			match.team1 = { ...match.team1, score: 2, tag: 'A' };
			match.team2 = { ...match.team2, score: undefined };
			const message = build(match);
			expect(message).not.toBeNull();
			if (!message) throw new Error('Expected a message');
			expect(getText(message)).toContain('A 2 : 0 Team B');
			match.team1 = { ...match.team1, score: undefined, tag: undefined };
			match.team2 = { ...match.team2, score: 1, tag: 'B' };
			const fallback = build(match);
			if (!fallback) throw new Error('Expected a message');
			expect(getText(fallback)).toContain('Team A 0 : 1 B');
		},
	);

	it('lists only played maps, marks only the active map LIVE and reports map/round status', () => {
		const text = getText(
			buildLiveScoreboardMessage(
				createMatch({
					maps: [
						makeMap({
							mapName: 'Ascent',
							team1Score: { total: 13 },
							team2Score: { total: 9 },
						}),
						makeMap({
							mapName: 'Bind',
							mapNumber: 2,
							team1Score: { total: 3 },
							team2Score: { total: 2 },
						}),
						makeMap({
							mapName: 'Haven',
							mapNumber: 3,
							team1Score: { total: 0 },
							team2Score: { total: 0 },
						}),
						makeMap({ mapName: 'Lotus', mapNumber: 4 }),
						makeMap({ mapNumber: 5, team1Score: { total: 1 } }),
					],
				}),
				round,
			),
		);
		expect(text).toContain('Ascent: 13-9\nBind: 3-2 **LIVE**\nMap 5: 1-?');
		expect(text.match(/\*\*LIVE\*\*/g)).toHaveLength(1);
		expect(text).not.toMatch(/Haven|Lotus/);
		expect(text).toContain('-# Live | Map 2, Round 5 | Updated <t:1767268800:t>');
	});

	it('does not mark an unplayed active map LIVE', () => {
		const text = getText(
			buildLiveScoreboardMessage(
				createMatch({ maps: [makeMap({ mapNumber: 2 })] }),
				round,
			),
		);
		expect(text).not.toContain('**LIVE**');
		expect(text).toContain('Live | Map 2, Round 5');
	});

	it.each([
		{ status: 'completed', title: 'Match Complete' },
		{ status: 'forfeited', title: 'Match Forfeited' },
	] as const)(
		'renders $status with final and unknown map scores',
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
							makeMap({ mapNumber: 2, team2Score: { total: 0 } }),
							makeMap({ mapNumber: 3 }),
						],
						status,
					}),
				),
			);
			expect(text).toContain(`## Team A 0 : 0 Team B\n**${title}**`);
			expect(text).toContain('Ascent: 13-9\nMap 2: ?-0\nMap 3: ?-?');
			expect(text).toContain(`-# ${title} | Updated <t:1767268800:t>`);
		},
	);
});

describe('buildMapCompleteMessage', () => {
	it('selects the highest ACS regardless of order, ignores missing ACS and shows K/D/A', () => {
		const message = buildMapCompleteMessage(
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
		expect(message).not.toBeNull();
		if (!message) throw new Error('Expected a message');
		expect(getText(message)).toContain(
			'## Ascent: 9-13\nSeries: Team A 0 : 0 Team B',
		);
		expect(getText(message)).toContain(
			'**Top Performer**\nspidey | 25/10/2 K/D/A (310 ACS)',
		);
		expect(getText(message)).not.toMatch(/unknown|sanoj|runner|missing/);
		expect(getText(message)).toContain(
			'-# Map 1 Complete | Updated <t:1767268800:t>',
		);
	});

	it('defaults missing K/D/A to zero and accepts zero ACS', () => {
		const message = buildMapCompleteMessage(
			createMatch({ maps: [makeMap({ playerStats: [makePlayer({ acs: 0 })] })] }),
			1,
		);
		if (!message) throw new Error('Expected a message');
		expect(getText(message)).toContain('## Map 1: ?-?');
		expect(getText(message)).toContain('spidey | 0/0/0 K/D/A (0 ACS)');
	});

	it.each([{ playerStats: [] }, { playerStats: [makePlayer()] }])(
		'omits Top Performer without usable ACS: $playerStats',
		({ playerStats }) => {
			const message = buildMapCompleteMessage(
				createMatch({ maps: [makeMap({ playerStats })] }),
				1,
			);
			if (!message) throw new Error('Expected a message');
			expect(getText(message)).not.toMatch(/Top Performer|ACS|K\/D\/A/);
		},
	);

	it('returns null when the requested map is missing, even when another map exists', () => {
		expect(buildMapCompleteMessage(createMatch(), 1)).toBeNull();
		expect(buildMapCompleteMessage(createMatch({ maps: [makeMap()] }), 4)).toBeNull();
	});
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
			if (!message) throw new Error('Expected a message');
			const text = getText(message);
			const fields = ['event', 'teamOne', 'teamTwo', 'map'];
			if (name === 'start')
				fields.push('patch', 'ban', 'pick', 'remains', 'vetoTeam');
			else fields.push('tagOne', 'tagTwo');
			if (name === 'map complete') fields.push('player');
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
			if (!message) throw new Error('Expected a message');
			let captured: unknown;
			server.use(
				http.post(
					'https://discord.com/api/webhooks/test',
					async ({ request }) => {
						captured = await request.json();
						return new HttpResponse(null, { status: 204 });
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
			const message = buildMatchStartMessage(createMatch());
			let captured: unknown;
			server.use(
				http.post(webhook, async ({ request }) => {
					captured = {
						body: await request.json(),
						contentType: request.headers.get('Content-Type'),
						method: request.method,
						url: request.url,
					};
					return HttpResponse.json({ channel_id: '42', id: '123456789' });
				}),
			);
			const post = await sendDiscordMessage(
				`${webhook}?thread_id=42&token=keep&wait=false&with_components=false`,
				message,
				pingHere === undefined ? undefined : { pingHere },
			);
			expect(post).toEqual({ channelId: '42', messageId: '123456789' });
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

	it('creates a forum thread from thread_name when no thread ID is given', async () => {
		const message = buildMatchStartMessage(createMatch());
		let captured: unknown;
		server.use(
			http.post(webhook, async ({ request }) => {
				captured = { body: await request.json(), url: request.url };
				return HttpResponse.json({ channel_id: '900', id: '901' });
			}),
		);
		expect(
			await sendDiscordMessage(webhook, message, {
				pingHere: true,
				threadId: null,
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '900', messageId: '901' });
		expect(captured).toEqual({
			body: {
				allowed_mentions: { parse: ['everyone'] },
				components: [{ content: '@here', type: 10 }, ...message.components],
				flags: 32768,
				thread_name: 'Team A vs Team B',
			},
			url: `${webhook}?wait=true&with_components=true`,
		});
	});

	it('posts into an existing thread with thread_id and no thread_name', async () => {
		const message = buildMatchCompleteMessage(createMatch());
		let captured: unknown;
		server.use(
			http.post(webhook, async ({ request }) => {
				captured = { body: await request.json(), url: request.url };
				return HttpResponse.json({ channel_id: '900', id: '902' });
			}),
		);
		expect(
			await sendDiscordMessage(webhook, message, {
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '900', messageId: '902' });
		expect(captured).toEqual({
			body: {
				allowed_mentions: { parse: [] },
				components: message.components,
				flags: 32768,
			},
			url: `${webhook}?thread_id=900&wait=true&with_components=true`,
		});
	});

	it.each([
		{ name: 'missing ID', response: () => HttpResponse.json({}) },
		{ name: 'missing channel ID', response: () => HttpResponse.json({ id: '1' }) },
		{
			name: 'numeric channel ID',
			response: () => HttpResponse.json({ channel_id: 2, id: '1' }),
		},
		{ name: 'numeric ID', response: () => HttpResponse.json({ id: 123 }) },
		{ name: 'null ID', response: () => HttpResponse.json({ id: null }) },
		{ name: 'object ID', response: () => HttpResponse.json({ id: {} }) },
		{ name: 'invalid JSON', response: () => HttpResponse.text('not JSON') },
		{ name: '204', response: () => new HttpResponse(null, { status: 204 }) },
	])('returns null for $name', async ({ response }) => {
		server.use(http.post(webhook, response));
		expect(
			await sendDiscordMessage(webhook, buildMatchStartMessage(createMatch())),
		).toBeNull();
	});

	it('logs HTTP errors and returns null', async () => {
		server.use(
			http.post(webhook, () =>
				HttpResponse.text('nope', {
					status: 429,
					statusText: 'Too Many Requests',
				}),
			),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await sendDiscordMessage(webhook, buildMatchStartMessage(createMatch())),
		).toBeNull();
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'Discord webhook failed: 429 Too Many Requests',
		);
	});

	it('logs Network errors and returns null', async () => {
		server.use(http.post(webhook, () => HttpResponse.error()));
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await sendDiscordMessage(webhook, buildMatchStartMessage(createMatch())),
		).toBeNull();
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			expect.stringMatching(/^Discord webhook request failed: .+/),
		);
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
			buildLiveScoreboardMessage(createMatch(), round),
			buildLiveScoreboardMessage(
				createMatch({
					maps: [
						makeMap({
							mapNumber: 2,
							team1Score: { total: 4 },
							team2Score: { total: 2 },
						}),
					],
				}),
				{ ...round, roundNumber: 7 },
			),
		];
		for (const message of messages) {
			expect(
				await editDiscordMessage(
					`${webhook}?thread_id=42&token=keep&wait=false&with_components=false`,
					{ messageId: '123456789' },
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

	it('targets the thread holding the message with thread_id', async () => {
		let url: string | undefined;
		server.use(
			http.patch(`${webhook}/messages/123456789`, ({ request }) => {
				url = request.url;
				return HttpResponse.json({ id: '123456789' });
			}),
		);
		await editDiscordMessage(
			webhook,
			{ messageId: '123456789', threadId: '900' },
			buildLiveScoreboardMessage(createMatch(), round),
		);
		expect(url).toBe(
			`${webhook}/messages/123456789?thread_id=900&with_components=true`,
		);
	});

	it('logs HTTP errors without throwing', async () => {
		server.use(
			http.patch(`${webhook}/messages/123456789`, () =>
				HttpResponse.text('gone', { status: 404, statusText: 'Not Found' }),
			),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await editDiscordMessage(
				webhook,
				{ messageId: '123456789' },
				buildMatchStartMessage(createMatch()),
			),
		).toBeUndefined();
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'Discord webhook edit failed: 404 Not Found',
		);
	});

	it('logs Network errors without throwing', async () => {
		server.use(
			http.patch(`${webhook}/messages/123456789`, () => HttpResponse.error()),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await editDiscordMessage(
				webhook,
				{ messageId: '123456789' },
				buildMatchStartMessage(createMatch()),
			),
		).toBeUndefined();
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			expect.stringMatching(/^Discord webhook edit request failed: .+/),
		);
	});
});

describe('buildThreadName', () => {
	it('joins teams, event and stage', () => {
		expect(
			buildThreadName(
				createMatch({
					eventName: 'Champions 2026',
					eventSeries: 'Playoffs: Grand Final',
				}),
			),
		).toBe('Team A vs Team B | Champions 2026 | Playoffs: Grand Final');
	});

	it('omits a missing event or stage', () => {
		expect(buildThreadName(createMatch())).toBe('Team A vs Team B');
		expect(buildThreadName(createMatch({ eventSeries: 'Week 3' }))).toBe(
			'Team A vs Team B | Week 3',
		);
	});

	it('collapses whitespace and keeps Markdown and mentions as plain text', () => {
		const match = createMatch({ eventName: '  VCT\n *Masters* @here ' });
		match.team1 = { ...match.team1, name: 'Team_A' };
		expect(buildThreadName(match)).toBe('Team_A vs Team B | VCT *Masters* @here');
	});

	it('cuts names over 100 characters without splitting a code point', () => {
		const name = buildThreadName(
			createMatch({ eventName: '🏆'.repeat(100), eventSeries: 'Playoffs' }),
		);
		expect(Array.from(name)).toHaveLength(100);
		expect(name.startsWith('Team A vs Team B | 🏆')).toBe(true);
		expect(name.endsWith('🏆…')).toBe(true);
	});
});
