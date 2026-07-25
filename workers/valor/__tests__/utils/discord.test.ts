import type { ParsedMatch as Match, ParsedMatchMap } from '@vlr-gg/parser/types';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	buildLiveScoreboardEmbed,
	buildMapCompleteEmbed,
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	editDiscordEmbed,
	sendDiscordEmbed,
	sendOpsMessage,
} from '~/utils/discord';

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

describe('buildMatchStartEmbed', () => {
	it('produces `title` with both team names', () => {
		const embed = buildMatchStartEmbed(createMatch());
		expect(embed.title).toBe('Team A vs Team B');
	});

	it('uses the provided event name or falls back to VLR.gg', () => {
		expect(
			buildMatchStartEmbed(createMatch({ eventName: 'Masters' })).author?.name,
		).toBe('Masters');
		expect(buildMatchStartEmbed(createMatch()).author?.name).toBe('VLR.gg');
	});

	it('includes `bestOf` in fields when present', () => {
		const embed = buildMatchStartEmbed(createMatch({ bestOf: 5 }));
		expect(embed.fields).toContainEqual(
			expect.objectContaining({ name: 'Best of', value: '5' }),
		);
	});

	it('omits `bestOf` when falsy', () => {
		const embed = buildMatchStartEmbed(createMatch({ bestOf: undefined }));
		expect(embed.fields?.find((f) => f.name === 'Best of')).toBeUndefined();
	});

	it('includes a Discord timestamp when `scheduledAt` is set', () => {
		const embed = buildMatchStartEmbed(
			createMatch({ scheduledAt: '2026-01-01T12:00:00Z' }),
		);
		const field = embed.fields?.find((f) => f.name === 'Scheduled');
		expect(field?.value).toMatch(/^<t:\d+:F>$/);
	});

	it('sets footer to "Match Started"', () => {
		expect(buildMatchStartEmbed(createMatch()).footer?.text).toBe('Match Started');
	});

	it('appends map-level fields for each map', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				maps: [
					{
						duration: null,
						mapName: 'Lotus',
						mapNumber: 1,
						playerStats: [],
						rounds: [],
						team1Score: {},
						team2Score: {},
					},
				],
			}),
		);

		expect(embed.fields).toContainEqual(
			expect.objectContaining({
				name: 'Map 1',
				value: 'Lotus',
			}),
		);
	});

	it('adds a Stream field with the first Twitch link as a markdown link', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				streams: [
					{ name: 'Official', url: 'https://www.twitch.tv/valorant' },
					{ name: 'Co-stream', url: 'https://www.twitch.tv/tarik' },
				],
			}),
		);

		const field = embed.fields?.find((f) => f.name === 'Stream');
		expect(field).toMatchObject({
			value: '[Official](https://www.twitch.tv/valorant)',
		});
		expect(field?.inline).toBeUndefined();
	});

	it('skips non-Twitch streams when choosing the Stream link', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				streams: [
					{ name: 'YouTube', url: 'https://www.youtube.com/@vlr/live' },
					{ name: 'Twitch', url: 'https://twitch.tv/vlr' },
				],
			}),
		);

		expect(embed.fields?.find((f) => f.name === 'Stream')?.value).toBe(
			'[Twitch](https://twitch.tv/vlr)',
		);
	});

	it('omits the Stream field when there are no Twitch streams', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				streams: [{ name: 'YouTube', url: 'https://www.youtube.com/@vlr/live' }],
			}),
		);
		expect(embed.fields?.find((f) => f.name === 'Stream')).toBeUndefined();
	});

	it('uses fallback "TBD" when mapName is missing', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				maps: [
					{
						duration: null,
						mapNumber: 2,
						playerStats: [],
						rounds: [],
						team1Score: {},
						team2Score: {},
					},
				],
			}),
		);
		expect(embed.fields).toContainEqual(
			expect.objectContaining({ name: 'Map 2', value: 'TBD' }),
		);
	});

	it('renders the veto as one field with a line per action', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				vetoes: [
					{ action: 'ban', map: 'Split', teamShort: 'KRX' },
					{ action: 'pick', map: 'Haven', teamShort: 'TS' },
					{ action: 'remains', map: 'Sunset' },
				],
			}),
		);

		expect(embed.fields).toContainEqual(
			expect.objectContaining({
				name: 'Map Veto',
				value: 'KRX ban Split\nTS pick Haven\nSunset remains',
			}),
		);
	});

	it('suppresses "Map N: TBD" fields when the veto is present and no map is named', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				maps: [
					{
						duration: null,
						mapName: 'TBD',
						mapNumber: 1,
						playerStats: [],
						rounds: [],
						team1Score: {},
						team2Score: {},
					},
				],
				vetoes: [{ action: 'ban', map: 'Split', teamShort: 'KRX' }],
			}),
		);

		expect(embed.fields?.find((f) => f.name === 'Map 1')).toBeUndefined();
		expect(embed.fields?.find((f) => f.name === 'Map Veto')).toBeDefined();
	});

	it('keeps per-map fields alongside the veto once a map name is known', () => {
		const embed = buildMatchStartEmbed(
			createMatch({
				maps: [
					{
						duration: null,
						mapName: 'Haven',
						mapNumber: 1,
						playerStats: [],
						rounds: [],
						team1Score: {},
						team2Score: {},
					},
				],
				vetoes: [{ action: 'pick', map: 'Haven', teamShort: 'TS' }],
			}),
		);

		expect(embed.fields).toContainEqual(
			expect.objectContaining({ name: 'Map 1', value: 'Haven' }),
		);
		expect(embed.fields?.find((f) => f.name === 'Map Veto')).toBeDefined();
	});
});

describe('buildMatchCompleteEmbed', () => {
	it('sets footer to "Match Complete"', () => {
		expect(buildMatchCompleteEmbed(createMatch()).footer?.text).toBe(
			'Match Complete',
		);
	});

	it('includes score fields for both teams', () => {
		const embed = buildMatchCompleteEmbed(
			createMatch({
				team1: {
					id: 1,
					logo: null,
					name: 'A',
					score: 2,
					url: '/team/1',
				},
				team2: {
					id: 2,
					logo: null,
					name: 'B',
					score: 1,
					url: '/team/2',
				},
			}),
		);

		expect(embed.fields?.[0]).toMatchObject({
			name: 'A',
			value: '2',
		});
		expect(embed.fields?.[1]).toMatchObject({
			name: 'B',
			value: '1',
		});
	});

	it('defaults scores to 0 when not set', () => {
		const embed = buildMatchCompleteEmbed(
			createMatch({
				team1: {
					id: 1,
					logo: null,
					name: 'A',
					score: undefined,
					url: '/team/1',
				},
				team2: {
					id: 2,
					logo: null,
					name: 'B',
					score: undefined,
					url: '/team/2',
				},
			}),
		);

		expect(embed.fields?.[0]?.value).toBe('0');
		expect(embed.fields?.[1]?.value).toBe('0');
	});

	it('sets the footer to "Match Forfeited" for forfeited matches', () => {
		const embed = buildMatchCompleteEmbed(createMatch({ status: 'forfeited' }));
		expect(embed.footer?.text).toBe('Match Forfeited');
	});
});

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

describe('buildLiveScoreboardEmbed', () => {
	const round = { mapNumber: 2, roundNumber: 5, totalRounds: 27 };

	it('shows the series score using team tags when available', () => {
		const embed = buildLiveScoreboardEmbed(
			createMatch({
				team1: {
					id: 10,
					logo: null,
					name: 'Kiwoom DRX',
					score: 1,
					tag: 'KRX',
					url: '/team/10',
				},
				team2: {
					id: 20,
					logo: null,
					name: 'Team Secret',
					score: 0,
					tag: 'TS',
					url: '/team/20',
				},
			}),
			round,
		);

		expect(embed.description).toBe('**KRX 1 : 0 TS**');
	});

	it('lists played maps with scores and marks the live one', () => {
		const embed = buildLiveScoreboardEmbed(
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
					makeMap({ mapName: 'Haven', mapNumber: 3 }),
				],
			}),
			round,
		);

		expect(embed.fields).toContainEqual(
			expect.objectContaining({ name: 'Ascent', value: '13-9' }),
		);
		expect(embed.fields).toContainEqual(
			expect.objectContaining({ name: 'Bind 🔴', value: '3-2' }),
		);
		// Unplayed maps stay out of the scoreboard
		expect(embed.fields?.find((f) => f.name.startsWith('Haven'))).toBeUndefined();
	});

	it('puts the live map and round in the footer', () => {
		const embed = buildLiveScoreboardEmbed(createMatch(), round);
		expect(embed.footer?.text).toBe('Live — Map 2, Round 5');
	});
});

describe('buildMapCompleteEmbed', () => {
	it('summarizes the map score, series score, and top performer', () => {
		const embed = buildMapCompleteEmbed(
			createMatch({
				maps: [
					makeMap({
						mapName: 'Ascent',
						playerStats: [
							{
								acs: 310,
								assists: 2,
								deaths: 10,
								kills: 25,
								playerId: 1,
								playerName: 'spidey',
								playerUrl: null,
								teamId: 20,
							},
							{
								acs: 250,
								assists: 5,
								deaths: 14,
								kills: 18,
								playerId: 2,
								playerName: 'sanoj',
								playerUrl: null,
								teamId: 10,
							},
						],
						team1Score: { total: 9 },
						team2Score: { total: 13 },
					}),
				],
				team1: {
					id: 10,
					logo: null,
					name: 'Team A',
					score: 0,
					tag: 'A',
					url: '/team/10',
				},
				team2: {
					id: 20,
					logo: null,
					name: 'Team B',
					score: 1,
					tag: 'B',
					url: '/team/20',
				},
			}),
			1,
		);

		expect(embed?.description).toBe(
			[
				'**Ascent** — 9-13',
				'Series: A 0 : 1 B',
				'Top: spidey — 25/10/2 (310 ACS)',
			].join('\n'),
		);
		expect(embed?.footer?.text).toBe('Map 1 Complete');
	});

	it('returns null when the map is not in the parse', () => {
		expect(buildMapCompleteEmbed(createMatch(), 4)).toBeNull();
	});
});

describe('sendDiscordEmbed', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POSTs the embed as JSON', async () => {
		let captured: {
			body: unknown;
			method: string;
		} | null = null;

		server.use(
			http.post('https://discord.com/api/webhooks/test', async ({ request }) => {
				captured = {
					body: await request.json(),
					method: request.method,
				};

				return new HttpResponse(null, {
					status: 204,
				});
			}),
		);

		await sendDiscordEmbed('https://discord.com/api/webhooks/test', {
			title: 'Test',
		});

		expect(captured).toEqual({
			body: {
				embeds: [
					{
						title: 'Test',
					},
				],
			},
			method: 'POST',
		});
	});

	it('pings `@here` when pingHere is true', async () => {
		let captured: { body: unknown } | null = null;
		server.use(
			http.post('https://discord.com/api/webhooks/test', async ({ request }) => {
				captured = { body: await request.json() };
				return new HttpResponse(null, { status: 204 });
			}),
		);

		await sendDiscordEmbed(
			'https://discord.com/api/webhooks/test',
			{ title: 'Test' },
			{ pingHere: true },
		);

		expect(captured!.body).toEqual({
			allowed_mentions: { parse: ['everyone'] },
			content: '@here',
			embeds: [{ title: 'Test' }],
		});
	});

	it('omits `content` and `allowed_mentions` when pingHere is unset', async () => {
		let captured: { body: Record<string, unknown> } | null = null;
		server.use(
			http.post('https://discord.com/api/webhooks/test', async ({ request }) => {
				captured = { body: (await request.json()) as Record<string, unknown> };
				return new HttpResponse(null, { status: 204 });
			}),
		);

		await sendDiscordEmbed('https://discord.com/api/webhooks/test', {
			title: 'Test',
		});

		expect(captured!.body).not.toHaveProperty('content');
		expect(captured!.body).not.toHaveProperty('allowed_mentions');
	});

	it('logs an error when the webhook response is not ok', async () => {
		server.use(
			http.post('https://discord.com/api/webhooks/test', () =>
				HttpResponse.text('nope', {
					status: 429,
					statusText: 'Too Many Requests',
				}),
			),
		);

		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		await sendDiscordEmbed('https://discord.com/api/webhooks/test', {});

		expect(errorSpy).toHaveBeenCalledTimes(1);
		expect(errorSpy.mock.calls[0]?.[0]).toContain('429');
	});

	it('requests `wait=true` and returns the created message id', async () => {
		let waitParam: string | null = null;
		server.use(
			http.post('https://discord.com/api/webhooks/test', ({ request }) => {
				waitParam = new URL(request.url).searchParams.get('wait');
				return HttpResponse.json({ id: '123456789' });
			}),
		);

		const messageId = await sendDiscordEmbed(
			'https://discord.com/api/webhooks/test',
			{
				title: 'Test',
			},
		);

		expect(waitParam).toBe('true');
		expect(messageId).toBe('123456789');
	});

	it('returns null when the response has no message id', async () => {
		server.use(
			http.post('https://discord.com/api/webhooks/test', () =>
				HttpResponse.json({}),
			),
		);

		const messageId = await sendDiscordEmbed(
			'https://discord.com/api/webhooks/test',
			{
				title: 'Test',
			},
		);

		expect(messageId).toBeNull();
	});

	it('returns null when the send fails', async () => {
		server.use(
			http.post('https://discord.com/api/webhooks/test', () =>
				HttpResponse.text('nope', { status: 500 }),
			),
		);
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const messageId = await sendDiscordEmbed(
			'https://discord.com/api/webhooks/test',
			{
				title: 'Test',
			},
		);

		expect(messageId).toBeNull();
	});
});

describe('editDiscordEmbed', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('PATCHes the embed to the message endpoint', async () => {
		let captured: { body: unknown; method: string } | null = null;
		server.use(
			http.patch(
				'https://discord.com/api/webhooks/test/messages/123456789',
				async ({ request }) => {
					captured = {
						body: await request.json(),
						method: request.method,
					};
					return HttpResponse.json({ id: '123456789' });
				},
			),
		);

		await editDiscordEmbed('https://discord.com/api/webhooks/test', '123456789', {
			title: 'Updated',
		});

		expect(captured).toEqual({
			body: { embeds: [{ title: 'Updated' }] },
			method: 'PATCH',
		});
	});

	it('logs an error when the edit fails', async () => {
		server.use(
			http.patch('https://discord.com/api/webhooks/test/messages/123456789', () =>
				HttpResponse.text('gone', { status: 404, statusText: 'Not Found' }),
			),
		);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		await editDiscordEmbed('https://discord.com/api/webhooks/test', '123456789', {});

		expect(errorSpy).toHaveBeenCalledTimes(1);
		expect(errorSpy.mock.calls[0]?.[0]).toContain('404');
	});
});

describe('sendOpsMessage', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POSTs plain content without embeds', async () => {
		let captured: { body: unknown } | null = null;
		server.use(
			http.post('https://discord.com/api/webhooks/ops', async ({ request }) => {
				captured = { body: await request.json() };
				return new HttpResponse(null, { status: 204 });
			}),
		);

		await sendOpsMessage('https://discord.com/api/webhooks/ops', 'tracker died');

		expect(captured).toEqual({ body: { content: 'tracker died' } });
	});
});
