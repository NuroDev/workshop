import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { AVAILABLE_KEY } from '../../src/lib/state';
import {
	buildListingHtml,
	CHALLENGE_HTML,
	PERFORMANCES,
	type PerformanceFixture,
} from '../fixtures/listing';
import { server } from '../mocks/server';

const LISTING_PATH =
	'https://whatson.bfi.org.uk/imax/Online/article/odyssey-the-film-imax-70mm-2026';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/1/test-token';

const [soldOut, errored, alsoSoldOut, limited, good] = PERFORMANCES as [
	PerformanceFixture,
	PerformanceFixture,
	PerformanceFixture,
	PerformanceFixture,
	PerformanceFixture,
];

interface WebhookBody {
	content: string;
	embeds: Array<{ description: string }>;
}

/**
 * Serves the given listing and captures every Discord webhook payload.
 */
function mockUpstreams(
	performances: Array<PerformanceFixture> = PERFORMANCES,
	webhookStatus = 204,
): Array<WebhookBody> {
	const posted: Array<WebhookBody> = [];

	server.use(
		http.get(LISTING_PATH, () => HttpResponse.text(buildListingHtml(performances))),
		http.post(WEBHOOK_URL, async ({ request }) => {
			posted.push((await request.json()) as WebhookBody);
			return new HttpResponse(null, { status: webhookStatus });
		}),
	);

	return posted;
}

/**
 * Runs one instance to a finite status.
 *
 * Retry backoff is disabled so a failing step burns through its attempts
 * immediately instead of stalling the test for minutes.
 */
async function runWorkflow(
	id: string,
	status: 'complete' | 'errored' = 'complete',
): Promise<void> {
	await using instance = await introspectWorkflowInstance(env.SEAT_WATCH, id);
	await instance.modify((modifier) => modifier.disableRetryDelays());

	await env.SEAT_WATCH.create({ id });
	await instance.waitForStatus(status);
}

describe('SeatWatchWorkflow', () => {
	beforeEach(async () => {
		await env.SEAT_STATE.delete(AVAILABLE_KEY);
	});

	it('announces the bookable screenings and records them', async () => {
		const posted = mockUpstreams();

		await runWorkflow('run-first');

		expect(posted).toHaveLength(1);
		expect(posted[0]!.content).toContain('2 screenings of The Odyssey');
		expect(posted[0]!.embeds[0]!.description).toContain('Monday 27 July 2026 12:30');
		expect(posted[0]!.embeds[0]!.description).toContain(
			'Thursday 10 September 2026 13:45',
		);

		expect(await env.SEAT_STATE.get(AVAILABLE_KEY, 'json')).toStrictEqual([
			limited.id,
			good.id,
		]);
	});

	it('stays silent when the whole run is sold out', async () => {
		const posted = mockUpstreams([soldOut, errored, alsoSoldOut]);

		await runWorkflow('run-sold-out');

		expect(posted).toStrictEqual([]);
		expect(await env.SEAT_STATE.get(AVAILABLE_KEY, 'json')).toStrictEqual([]);
	});

	it('does not re-announce the same seats on the next run', async () => {
		const first = mockUpstreams();
		await runWorkflow('run-seed');
		expect(first).toHaveLength(1);

		const second = mockUpstreams();
		await runWorkflow('run-again');

		expect(second).toStrictEqual([]);
	});

	it('announces a screening that sells out and later reopens', async () => {
		mockUpstreams([soldOut, limited]);
		await runWorkflow('run-open');

		const whileGone = mockUpstreams([soldOut, { ...limited, seats: 0 }]);
		await runWorkflow('run-gone');
		expect(whileGone).toStrictEqual([]);
		expect(await env.SEAT_STATE.get(AVAILABLE_KEY, 'json')).toStrictEqual([]);

		const whenBack = mockUpstreams([soldOut, limited]);
		await runWorkflow('run-back');

		expect(whenBack).toHaveLength(1);
		expect(whenBack[0]!.embeds[0]!.description).toContain(
			'Monday 27 July 2026 12:30',
		);
	});

	it('announces a newly on-sale date the run has never seen before', async () => {
		mockUpstreams([soldOut, alsoSoldOut]);
		await runWorkflow('run-before');

		const extraDate: PerformanceFixture = {
			availabilityStatus: 'G',
			id: 'FEED1234-0000-4000-8000-000000000000',
			seats: 400,
			startDate: 'Friday 11 September 2026 19:00',
		};
		const posted = mockUpstreams([soldOut, alsoSoldOut, extraDate]);
		await runWorkflow('run-after');

		expect(posted).toHaveLength(1);
		expect(posted[0]!.embeds[0]!.description).toContain(
			'Friday 11 September 2026 19:00',
		);
	});

	it('leaves state untouched when Discord never accepts the message', async () => {
		mockUpstreams(PERFORMANCES, 500);

		await runWorkflow('run-discord-down', 'errored');

		// Nothing was recorded, so the next run re-detects and retries the ping.
		expect(await env.SEAT_STATE.get(AVAILABLE_KEY, 'json')).toBeNull();
	});

	it('fails the run when the listing is behind a challenge', async () => {
		// 403, as a real managed challenge is served — not 200.
		server.use(
			http.get(LISTING_PATH, () =>
				HttpResponse.text(CHALLENGE_HTML, { status: 403 }),
			),
		);

		await runWorkflow('run-challenged', 'errored');

		expect(await env.SEAT_STATE.get(AVAILABLE_KEY, 'json')).toBeNull();
	});
});
