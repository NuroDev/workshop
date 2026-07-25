import { env } from 'cloudflare:test';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { postAvailabilityMessage } from '../../src/lib/discord';
import { parseListing, type Performance } from '../../src/lib/tnew';
import { buildListingHtml, type PerformanceFixture } from '../fixtures/listing';
import { server } from '../mocks/server';

const WEBHOOK_URL = 'https://discord.com/api/webhooks/1/test-token';

const performances = parseListing(buildListingHtml()).unwrap();
const limited = performances[3]!;
const good = performances[4]!;

interface WebhookBody {
	allowed_mentions: { parse: Array<string> };
	content: string;
	embeds: Array<{ description: string; title: string }>;
}

/**
 * Captures the JSON body of the next webhook POST. The reader throws rather than
 * returning `undefined`, so a test that never triggers a request fails loudly.
 */
function captureWebhook(status = 204): () => WebhookBody {
	let body: WebhookBody | undefined;

	server.use(
		http.post(WEBHOOK_URL, async ({ request }) => {
			body = (await request.json()) as WebhookBody;
			return new HttpResponse(null, { status });
		}),
	);

	return () => {
		if (!body) throw new Error('no webhook request was captured');
		return body;
	};
}

describe('postAvailabilityMessage', () => {
	it('prefixes the configured mention and lets Discord parse it', async () => {
		const read = captureWebhook();

		const result = await postAvailabilityMessage(env, [limited]);

		expect(result.isOk()).toBe(true);
		expect(read().content).toBe(
			'@here Tickets just opened up for a screening of The Odyssey at BFI IMAX',
		);
		expect(read().allowed_mentions).toStrictEqual({
			parse: ['everyone', 'roles', 'users'],
		});
	});

	it('pluralises the summary across several screenings', async () => {
		const read = captureWebhook();

		await postAvailabilityMessage(env, [limited, good]);

		expect(read().content).toContain('2 screenings of The Odyssey');
	});

	it('lists each screening with its seat count and booking link', async () => {
		const read = captureWebhook();

		await postAvailabilityMessage(env, [limited, good]);

		const [embed] = read().embeds;
		expect(embed!.title).toBe('🎟️ The Odyssey — seats available');
		expect(embed!.description).toBe(
			`**Monday 27 July 2026 12:30** — 84 seats · [Book](${limited.bookingUrl})\n` +
				`**Thursday 10 September 2026 13:45** — 288 seats · [Book](${good.bookingUrl})`,
		);
	});

	it('says "1 seat" rather than "1 seats"', async () => {
		const read = captureWebhook();

		await postAvailabilityMessage(env, [{ ...limited, availableSeats: 1 }]);

		const [embed] = read().embeds;
		expect(embed!.description).toContain('— 1 seat ·');
	});

	it('caps the list and summarises the remainder', async () => {
		const many: Array<PerformanceFixture> = Array.from(
			{ length: 25 },
			(_, index) => ({
				availabilityStatus: 'G',
				id: `0000${String(index).padStart(4, '0')}-0000-4000-8000-000000000000`,
				seats: 10 + index,
				startDate: `Screening ${index}`,
			}),
		);
		const bulk: Array<Performance> = parseListing(buildListingHtml(many)).unwrap();
		const read = captureWebhook();

		await postAvailabilityMessage(env, bulk);

		const [embed] = read().embeds;
		const lines = embed!.description.split('\n');
		expect(lines).toHaveLength(21);
		expect(lines.at(-1)).toBe('…and 5 more screening(s)');
	});

	it('keeps the embed title within Discord’s 256-character limit', async () => {
		const read = captureWebhook();

		await postAvailabilityMessage(env, [{ ...limited, title: 'A'.repeat(400) }]);

		// Overshooting would earn a 400 from Discord, failing the run every hour
		// over a display field.
		expect(read().embeds[0]!.title).toHaveLength(256);
		expect(read().embeds[0]!.title.endsWith('…')).toBe(true);
	});

	it('reports a rejection from Discord', async () => {
		captureWebhook(400);

		const result = await postAvailabilityMessage(env, [limited]);

		expect(result.isErr()).toBe(true);
		expect(
			result.match({ err: (error) => error.message, ok: () => 'unexpected Ok' }),
		).toMatch(/Discord webhook rejected: 400/);
	});
});
