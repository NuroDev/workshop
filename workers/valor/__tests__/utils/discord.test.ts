import type { ParsedMatch as Match } from '@vlr-gg/parser/types';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	buildMatchCompleteEmbed,
	buildMatchStartEmbed,
	sendDiscordEmbed,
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
});
