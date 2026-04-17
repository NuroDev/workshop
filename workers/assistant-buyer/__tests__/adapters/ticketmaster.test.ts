import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { checkStock } from '~/adapters/ticketmaster/availability';
import type { AdapterContext } from '~/adapters/types';

import { server } from '../mocks/server';

const URL_ = 'https://www.ticketmaster.com/event/123';

const fixtureCtx = (): AdapterContext => ({
	env: {} as Cloudflare.Env,
	fetch,
	product: {
		active: true,
		createdAt: Date.now(),
		id: 'p1',
		intervalSeconds: 10,
		lastCheckedAt: null,
		lastInStockAt: null,
		lastState: 'unknown',
		mode: 'notify',
		priority: 'hot',
		profileId: null,
		site: 'ticketmaster',
		targetPriceCents: null,
		title: null,
		updatedAt: Date.now(),
		url: URL_,
	},
	profile: null,
});

describe('ticketmaster availability', () => {
	it('flags Queue-it interstitials as QueuedError', async () => {
		server.use(
			http.get(URL_, () =>
				HttpResponse.text('<html><body>Loading queue-it...</body></html>'),
			),
		);

		const result = await checkStock(fixtureCtx());
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('QueuedError');
	});

	it('flags 403 as BlockedError', async () => {
		server.use(http.get(URL_, () => HttpResponse.text('nope', { status: 403 })));

		const result = await checkStock(fixtureCtx());
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('BlockedError');
	});

	it('parses AVAILABLE status from __NEXT_DATA__', async () => {
		const nextData = JSON.stringify({ props: { availabilityStatus: 'AVAILABLE' } });
		server.use(
			http.get(URL_, () =>
				HttpResponse.text(
					`<html><head><title>Test Event</title></head><body><script id="__NEXT_DATA__" type="application/json">${nextData}</script></body></html>`,
				),
			),
		);

		const result = await checkStock(fixtureCtx());
		expect(result.isOk()).toBe(true);
		if (!result.isOk()) return;
		expect(result.value.inStock).toBe(true);
		expect(result.value.title).toBe('Test Event');
	});

	it('returns inStock=false when __NEXT_DATA__ reports SOLD_OUT', async () => {
		const nextData = JSON.stringify({ props: { availabilityStatus: 'SOLD_OUT' } });
		server.use(
			http.get(URL_, () =>
				HttpResponse.text(
					`<html><script id="__NEXT_DATA__" type="application/json">${nextData}</script></html>`,
				),
			),
		);

		const result = await checkStock(fixtureCtx());
		expect(result.isOk()).toBe(true);
		if (!result.isOk()) return;
		expect(result.value.inStock).toBe(false);
	});
});
