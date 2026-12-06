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
	buildThreadTags,
	editDiscordMessage,
	sendDiscordMessage,
	updateDiscordThread,
} from '#/utils/discord.ts';

const api = 'https://discord.com/api/v10';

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
					case 17: {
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
					}
					case 9: {
						expect(component).toEqual({
							accessory: {
								media: { url: 'https://cdn.example.com/logo.png' },
								type: 11,
							},
							components: [{ content: expect.any(String), type: 10 }],
							type: 9,
						});
						break;
					}
					case 10: {
						expect(component).toEqual({
							content: expect.any(String),
							type: 10,
						});
						break;
					}
					case 11: {
						expect(component).toEqual({
							media: { url: 'https://cdn.example.com/logo.png' },
							type: 11,
						});
						break;
					}
					case 14: {
						expect(component).toEqual({
							divider: true,
							spacing: 1,
							type: 14,
						});
						break;
					}
					case 1: {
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
					}
					case 2: {
						expect(component).toEqual({
							label: expect.stringMatching(/^(View Match|Watch Stream)$/),
							style: 5,
							type: 2,
							url: expect.any(String),
						});
						break;
					}
					default: {
						throw new Error(`Unexpected component type ${component.type}`);
					}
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
		expect(text).toContain(
			String.raw`Best of 5 | Scheduled <t:1767268800:F> | Patch 12\.01`,
		);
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
				http.post(`${api}/channels/900/messages`, async ({ request }) => {
					captured = await request.json();
					return HttpResponse.json({ channel_id: '900', id: '901' });
				}),
			);
			await sendDiscordMessage(message, {
				idempotencyKey: 'replay/hook-start-0',
				pingHere: true,
				threadId: '900',
				threadName: 'Team A vs Team B',
			});
			expect(captured).toEqual({
				allowed_mentions: { parse: ['everyone'] },
				components: [{ content: '@here', type: 10 }, ...message.components],
				enforce_nonce: true,
				flags: 32768,
				nonce: expect.stringMatching(/^[\da-f]{25}$/),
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

const forum = {
	available_tags: [
		{ id: '1', name: 'Americas' },
		{ id: '2', name: 'stage' },
		{ id: '3', name: 'VCT' },
		{ id: '4', name: 'Live' },
		{ id: '5', name: 'Completed' },
		{ id: '6', name: 'Kickoff' },
	],
	id: '100',
};

interface Captured {
	authorization: string | null;
	body: unknown;
	contentType: string | null;
	method: string;
	url: string;
}

async function capture(
	request: Pick<Request, 'headers' | 'json' | 'method' | 'url'>,
): Promise<Captured> {
	return {
		authorization: request.headers.get('Authorization'),
		body: await request.json(),
		contentType: request.headers.get('Content-Type'),
		method: request.method,
		url: request.url,
	};
}

function mockForum(): void {
	server.use(http.get(`${api}/channels/100`, () => HttpResponse.json(forum)));
}

describe('sendDiscordMessage', () => {
	it.each([false, true])(
		'creates a forum thread tagged by name with the message as its starter (pingHere %s)',
		async (pingHere) => {
			const message = buildMatchStartMessage(createMatch());
			let captured: Captured | undefined;
			mockForum();
			server.use(
				http.post(`${api}/channels/100/threads`, async ({ request }) => {
					captured = await capture(request);
					return HttpResponse.json({
						id: '900',
						message: { channel_id: '900', id: '900' },
					});
				}),
			);
			expect(
				await sendDiscordMessage(message, {
					idempotencyKey: 'replay/hook-start-0',
					pingHere,
					tagNames: ['Americas', 'Stage', 'Unknown', 'vct', 'Live'],
					threadId: null,
					threadName: 'Team A vs Team B',
				}),
			).toEqual({ channelId: '900', messageId: '900' });
			expect(captured).toEqual({
				authorization: 'Bot test-token',
				body: {
					applied_tags: ['1', '2', '3', '4'],
					message: {
						allowed_mentions: { parse: pingHere ? ['everyone'] : [] },
						components: pingHere
							? [{ content: '@here', type: 10 }, ...message.components]
							: message.components,
						flags: 32768,
					},
					name: 'Team A vs Team B',
				},
				contentType: 'application/json',
				method: 'POST',
				url: `${api}/channels/100/threads`,
			});
		},
	);

	it('applies at most 5 tags', async () => {
		let body: unknown;
		mockForum();
		server.use(
			http.post(`${api}/channels/100/threads`, async ({ request }) => {
				body = await request.json();
				return HttpResponse.json({ id: '900' });
			}),
		);
		expect(
			await sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				tagNames: forum.available_tags.map((tag) => tag.name),
				threadId: null,
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '900', messageId: '900' });
		expect(body).toMatchObject({ applied_tags: ['1', '2', '3', '4', '5'] });
	});

	it('creates the thread without tags when the forum lookup fails', async () => {
		let body: unknown;
		server.use(
			http.get(`${api}/channels/100`, () =>
				HttpResponse.text('no', { status: 403, statusText: 'Forbidden' }),
			),
			http.post(`${api}/channels/100/threads`, async ({ request }) => {
				body = await request.json();
				return HttpResponse.json({ id: '900' });
			}),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		await sendDiscordMessage(buildMatchStartMessage(createMatch()), {
			idempotencyKey: 'replay/hook-start-0',
			tagNames: ['Live'],
			threadId: null,
			threadName: 'Team A vs Team B',
		});
		expect(body).not.toHaveProperty('applied_tags');
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'Discord forum lookup failed: 403 Forbidden',
		);
	});

	it('posts into an existing thread without creating one or looking up tags', async () => {
		const message = buildMatchCompleteMessage(createMatch());
		const lookup = vi.fn(() => HttpResponse.json(forum));
		let captured: Captured | undefined;
		server.use(
			http.get(`${api}/channels/100`, lookup),
			http.post(`${api}/channels/900/messages`, async ({ request }) => {
				captured = await capture(request);
				return HttpResponse.json({ channel_id: '900', id: '901' });
			}),
		);
		expect(
			await sendDiscordMessage(message, {
				idempotencyKey: 'replay/hook-start-0',
				tagNames: ['Live'],
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '900', messageId: '901' });
		expect(lookup).not.toHaveBeenCalled();
		expect(captured).toEqual({
			authorization: 'Bot test-token',
			body: {
				allowed_mentions: { parse: [] },
				components: message.components,
				enforce_nonce: true,
				flags: 32768,
				nonce: expect.stringMatching(/^[\da-f]{25}$/),
			},
			contentType: 'application/json',
			method: 'POST',
			url: `${api}/channels/900/messages`,
		});
	});

	it('throws HTTP errors so the step can retry', async () => {
		server.use(
			http.post(`${api}/channels/900/messages`, () =>
				HttpResponse.text('nope', {
					status: 429,
					statusText: 'Too Many Requests',
				}),
			),
		);
		await expect(
			sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).rejects.toThrow('Discord message failed: 429 Too Many Requests');
	});

	it('throws Network errors so the step can retry', async () => {
		server.use(http.post(`${api}/channels/900/messages`, () => HttpResponse.error()));
		await expect(
			sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).rejects.toThrow(/^Discord message request failed: .+/);
	});

	it('throws when the response is not JSON', async () => {
		server.use(
			http.post(`${api}/channels/900/messages`, () =>
				HttpResponse.text('not JSON'),
			),
		);
		await expect(
			sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).rejects.toThrow();
	});
});

function threadId(createdAt: number): string {
	return String((BigInt(createdAt) - 1_420_070_400_000n) << 22n);
}

function mockActiveThreads(
	threads: Array<{ id: string; name: string; parent_id: string }>,
): void {
	server.use(
		http.get(`${api}/channels/100`, () =>
			HttpResponse.json({ ...forum, guild_id: '10' }),
		),
		http.get(`${api}/guilds/10/threads/active`, () =>
			HttpResponse.json({ members: [], threads }),
		),
	);
}

describe('sendDiscordMessage retries', () => {
	it('sends the same nonce for the same key and a different one for another key', async () => {
		const nonces: Array<unknown> = [];
		server.use(
			http.post(`${api}/channels/900/messages`, async ({ request }) => {
				nonces.push(((await request.json()) as { nonce: unknown }).nonce);
				return HttpResponse.json({ channel_id: '900', id: '901' });
			}),
		);
		for (const idempotencyKey of [
			'replay/hook-map-3',
			'replay/hook-map-3',
			'replay/hook-map-4',
		])
			await sendDiscordMessage(buildMatchCompleteMessage(createMatch()), {
				idempotencyKey,
				threadId: '900',
				threadName: 'Team A vs Team B',
			});
		expect(nonces[0]).toBe(nonces[1]);
		expect(nonces[2]).not.toBe(nonces[0]);
	});

	it('reuses a same-named forum thread from the last few minutes instead of creating one', async () => {
		const create = vi.fn(() => HttpResponse.json({ id: '999' }));
		const recent = threadId(Date.now() - 60_000);
		mockActiveThreads([
			{
				id: threadId(Date.now() - 30_000),
				name: 'Team A vs Team B',
				parent_id: '200',
			},
			{
				id: threadId(Date.now() - 30_000),
				name: 'Team C vs Team D',
				parent_id: '100',
			},
			{ id: recent, name: 'Team A vs Team B', parent_id: '100' },
		]);
		server.use(http.post(`${api}/channels/100/threads`, create));
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
		expect(
			await sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				pingHere: true,
				threadId: null,
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: recent, messageId: recent });
		expect(create).not.toHaveBeenCalled();
		expect(warnSpy).toHaveBeenCalledOnce();
	});

	it('creates a thread when the same-named thread is older than a few minutes', async () => {
		mockActiveThreads([
			{
				id: threadId(Date.now() - 60 * 60_000),
				name: 'Team A vs Team B',
				parent_id: '100',
			},
		]);
		server.use(
			http.post(`${api}/channels/100/threads`, () =>
				HttpResponse.json({ id: '999' }),
			),
		);
		expect(
			await sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: null,
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '999', messageId: '999' });
	});

	it('creates the thread when the active threads cannot be read', async () => {
		server.use(
			http.get(`${api}/channels/100`, () =>
				HttpResponse.json({ ...forum, guild_id: '10' }),
			),
			http.get(`${api}/guilds/10/threads/active`, () =>
				HttpResponse.text('no', {
					status: 503,
					statusText: 'Service Unavailable',
				}),
			),
			http.post(`${api}/channels/100/threads`, () =>
				HttpResponse.json({ id: '999' }),
			),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(
			await sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: null,
				threadName: 'Team A vs Team B',
			}),
		).toEqual({ channelId: '999', messageId: '999' });
		expect(errorSpy).toHaveBeenCalledExactlyOnceWith(
			'Discord active thread lookup failed: 503 Service Unavailable',
		);
	});

	it.each([
		[400, 'Bad Request', 'NonRetryableError'],
		[403, 'Forbidden', 'NonRetryableError'],
		[404, 'Not Found', 'NonRetryableError'],
		[429, 'Too Many Requests', 'Error'],
		[503, 'Service Unavailable', 'Error'],
	])('throws a %i %s as a %s', async (status, statusText, name) => {
		server.use(
			http.post(`${api}/channels/900/messages`, () =>
				HttpResponse.text('nope', { status, statusText }),
			),
		);
		await expect(
			sendDiscordMessage(buildMatchStartMessage(createMatch()), {
				idempotencyKey: 'replay/hook-start-0',
				threadId: '900',
				threadName: 'Team A vs Team B',
			}),
		).rejects.toMatchObject({
			message: `Discord message failed: ${status} ${statusText}`,
			name,
		});
	});
});

describe('editDiscordMessage', () => {
	it('PATCHes the thread message with V2 components and no mentions', async () => {
		const message = buildLiveScoreboardMessage(createMatch(), round);
		let captured: Captured | undefined;
		server.use(
			http.patch(`${api}/channels/900/messages/901`, async ({ request }) => {
				captured = await capture(request);
				return HttpResponse.json({ id: '901' });
			}),
		);
		expect(
			await editDiscordMessage({ messageId: '901', threadId: '900' }, message),
		).toBeUndefined();
		expect(captured).toEqual({
			authorization: 'Bot test-token',
			body: {
				allowed_mentions: { parse: [] },
				components: message.components,
				flags: 32768,
			},
			contentType: 'application/json',
			method: 'PATCH',
			url: `${api}/channels/900/messages/901`,
		});
	});

	it('throws a 403 as a NonRetryableError so the step does not retry it', async () => {
		server.use(
			http.patch(`${api}/channels/900/messages/901`, () =>
				HttpResponse.text('no', { status: 403, statusText: 'Forbidden' }),
			),
		);
		await expect(
			editDiscordMessage(
				{ messageId: '901', threadId: '900' },
				buildMatchStartMessage(createMatch()),
			),
		).rejects.toMatchObject({
			message: 'Discord edit failed: 403 Forbidden',
			name: 'NonRetryableError',
		});
	});
});

describe('updateDiscordThread', () => {
	it('replaces the tags by name and archives the thread without locking it', async () => {
		let captured: Captured | undefined;
		mockForum();
		server.use(
			http.patch(`${api}/channels/900`, async ({ request }) => {
				captured = await capture(request);
				return HttpResponse.json({ id: '900' });
			}),
		);
		await updateDiscordThread('900', {
			archived: true,
			tagNames: ['Americas', 'Completed'],
		});
		expect(captured).toEqual({
			authorization: 'Bot test-token',
			body: { applied_tags: ['1', '5'], archived: true },
			contentType: 'application/json',
			method: 'PATCH',
			url: `${api}/channels/900`,
		});
	});

	it('throws when the update request fails so the step can retry', async () => {
		mockForum();
		server.use(
			http.patch(`${api}/channels/900`, () =>
				HttpResponse.text('nope', {
					status: 503,
					statusText: 'Service Unavailable',
				}),
			),
		);
		await expect(
			updateDiscordThread('900', { archived: true, tagNames: ['Completed'] }),
		).rejects.toThrow('Discord thread update failed: 503 Service Unavailable');
	});

	it('archives without touching tags when the forum lookup fails', async () => {
		let body: unknown;
		server.use(
			http.get(`${api}/channels/100`, () => HttpResponse.error()),
			http.patch(`${api}/channels/900`, async ({ request }) => {
				body = await request.json();
				return HttpResponse.json({ id: '900' });
			}),
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await updateDiscordThread('900', { archived: true, tagNames: ['Completed'] });
		expect(body).toEqual({ archived: true });
	});
});

describe('buildThreadTags', () => {
	it.each([
		{
			eventName: 'VCT 2026: Americas Stage 1',
			status: 'live',
			tags: ['Americas', 'Stage', 'VCT', 'Live'],
			tier: 'vct',
		},
		{
			eventName: 'Champions Tour 2026: Pacific Kickoff',
			status: 'completed',
			tags: ['Pacific', 'Kickoff', 'VCT', 'Completed'],
			tier: 'vct',
		},
		{
			eventName: 'Champions Tour 2026: EMEA Stage 2',
			status: 'live',
			tags: ['EMEA', 'Stage', 'VCT', 'Live'],
			tier: 'vct',
		},
		{
			eventName: 'Valorant Masters Toronto 2026',
			status: 'forfeited',
			tags: ['International', 'Masters', 'Forfeited'],
			tier: null,
		},
		{
			eventName: 'Valorant Champions 2026',
			status: 'live',
			tags: ['International', 'Champions', 'VCT', 'Live'],
			tier: 'vct',
		},
		{
			eventName: 'Challengers 2026: China Split 1',
			status: 'live',
			tags: ['China', 'Challengers', 'Live'],
			tier: 'vcl',
		},
		{ eventName: undefined, status: 'upcoming', tags: ['Live'], tier: 'all' },
	] as const)(
		'tags $eventName ($status, tier $tier) as $tags',
		({ eventName, status, tags, tier }) => {
			expect(buildThreadTags(createMatch({ eventName, status }), tier)).toEqual(
				tags,
			);
		},
	);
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
