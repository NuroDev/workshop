import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { checkStock, productJsonUrl } from '~/adapters/imax/stock';
import type { AdapterContext } from '~/adapters/types';
import type { Product } from '~/db/schema';

import { server } from '../mocks/server';

const fixtureProduct = (url: string): Product => ({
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
	site: 'imax',
	targetPriceCents: null,
	title: null,
	updatedAt: Date.now(),
	url,
});

const fixtureCtx = (url: string): AdapterContext => ({
	env: {} as Cloudflare.Env,
	fetch,
	product: fixtureProduct(url),
	profile: null,
});

describe('imax stock', () => {
	it('derives the Shopify JSON URL', () => {
		expect(productJsonUrl('https://imaxstore.com/products/example')).toBe(
			'https://imaxstore.com/products/example.json',
		);
		expect(productJsonUrl('https://imaxstore.com/products/example?foo=bar')).toBe(
			'https://imaxstore.com/products/example.json',
		);
	});

	it('detects in-stock variants', async () => {
		server.use(
			http.get('https://imaxstore.com/products/example.json', () =>
				HttpResponse.json({
					product: {
						id: 1,
						title: 'Cool poster',
						variants: [
							{ available: false, id: 101, price: '149.00' },
							{ available: true, id: 102, price: '149.00' },
						],
					},
				}),
			),
		);

		const result = await checkStock(
			fixtureCtx('https://imaxstore.com/products/example'),
		);
		expect(result.isOk()).toBe(true);
		if (!result.isOk()) return;
		expect(result.value.inStock).toBe(true);
		expect(result.value.availableVariantId).toBe('102');
		expect(result.value.priceCents).toBe(14900);
		expect(result.value.title).toBe('Cool poster');
	});

	it('detects out-of-stock products', async () => {
		server.use(
			http.get('https://imaxstore.com/products/example.json', () =>
				HttpResponse.json({
					product: {
						id: 1,
						title: 'Sold out',
						variants: [{ available: false, id: 101, price: '99.00' }],
					},
				}),
			),
		);

		const result = await checkStock(
			fixtureCtx('https://imaxstore.com/products/example'),
		);
		expect(result.isOk()).toBe(true);
		if (!result.isOk()) return;
		expect(result.value.inStock).toBe(false);
		expect(result.value.availableVariantId).toBeUndefined();
	});

	it('treats 403 as BlockedError', async () => {
		server.use(
			http.get('https://imaxstore.com/products/example.json', () =>
				HttpResponse.text('forbidden', { status: 403 }),
			),
		);

		const result = await checkStock(
			fixtureCtx('https://imaxstore.com/products/example'),
		);
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('BlockedError');
	});

	it('treats malformed JSON as ParseError', async () => {
		server.use(
			http.get('https://imaxstore.com/products/example.json', () =>
				HttpResponse.text('not json', { status: 200 }),
			),
		);

		const result = await checkStock(
			fixtureCtx('https://imaxstore.com/products/example'),
		);
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('ParseError');
	});

	it('falls back to inventory_quantity when `available` is missing', async () => {
		server.use(
			http.get('https://imaxstore.com/products/example.json', () =>
				HttpResponse.json({
					product: {
						id: 1,
						variants: [
							{ id: 101, inventory_quantity: 0, price: '10.00' },
							{ id: 102, inventory_quantity: 3, price: '10.00' },
						],
					},
				}),
			),
		);

		const result = await checkStock(
			fixtureCtx('https://imaxstore.com/products/example'),
		);
		expect(result.isOk()).toBe(true);
		if (!result.isOk()) return;
		expect(result.value.inStock).toBe(true);
		expect(result.value.availableVariantId).toBe('102');
	});
});
