import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { attemptPurchase } from '~/adapters/imax/checkout';
import type { AdapterContext, DecryptedProfile } from '~/adapters/types';
import type { Product } from '~/db/schema';

import { server } from '../mocks/server';

const fixtureProduct = (): Product => ({
	active: true,
	createdAt: Date.now(),
	id: 'p1',
	intervalSeconds: 10,
	lastCheckedAt: null,
	lastInStockAt: null,
	lastState: 'unknown',
	mode: 'auto',
	priority: 'hot',
	profileId: 'prof1',
	site: 'imax',
	targetPriceCents: null,
	title: null,
	updatedAt: Date.now(),
	url: 'https://imaxstore.com/products/example',
});

const fixtureProfile = (): DecryptedProfile => ({
	card: {
		cvv: '123',
		expiryMonth: 11,
		expiryYear: 2028,
		name: 'Jane Doe',
		number: '4242424242424242',
	},
	credentials: null,
	id: 'prof1',
	label: 'Personal',
	shippingAddress: {
		city: 'London',
		country: 'GB',
		line1: '1 Test Lane',
		name: 'Jane Doe',
		postalCode: 'SW1A 1AA',
	},
});

const snapshot = { availableVariantId: '42', inStock: true, observedAt: Date.now() };

const ctxWith = (
	env: Record<string, string>,
	profile: DecryptedProfile | null,
): AdapterContext => ({
	env: { DRY_RUN: '1', ...env } as unknown as Cloudflare.Env,
	fetch,
	product: fixtureProduct(),
	profile,
});

describe('imax auto-checkout', () => {
	it('returns a ProfileMissingError when profile is null', async () => {
		const result = await attemptPurchase(ctxWith({}, null), snapshot);
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('ProfileMissingError');
	});

	it('completes in dry-run when cart + checkout succeed', async () => {
		server.use(
			http.post('https://imaxstore.com/cart/add.js', () =>
				HttpResponse.json(
					{ id: 42 },
					{
						headers: { 'Set-Cookie': 'cart=cart-token-abc; Path=/' },
					},
				),
			),
			http.get('https://imaxstore.com/checkout', () =>
				HttpResponse.text('', {
					headers: { Location: 'https://imaxstore.com/checkouts/chk-123' },
					status: 302,
				}),
			),
		);

		const result = await attemptPurchase(
			ctxWith({ DRY_RUN: '1' }, fixtureProfile()),
			snapshot,
		);
		expect(result.isErr()).toBe(false);
		if (result.isErr()) return;
		expect(result.value.checkoutUrl).toContain('/checkouts/chk-123');
		expect(result.value.orderRef).toMatch(/^dry-run:/);
	});

	it('surfaces add-to-cart failure', async () => {
		server.use(
			http.post('https://imaxstore.com/cart/add.js', () =>
				HttpResponse.json({ error: 'sold out' }, { status: 422 }),
			),
		);

		const result = await attemptPurchase(
			ctxWith({ DRY_RUN: '1' }, fixtureProfile()),
			snapshot,
		);
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('CheckoutError');
		if (result.error._tag !== 'CheckoutError') return;
		expect(result.error.step).toBe('add_to_cart');
	});

	it('fails closed when DRY_RUN is disabled (submit step not implemented)', async () => {
		server.use(
			http.post('https://imaxstore.com/cart/add.js', () =>
				HttpResponse.json(
					{ id: 42 },
					{ headers: { 'Set-Cookie': 'cart=tok; Path=/' } },
				),
			),
			http.get('https://imaxstore.com/checkout', () =>
				HttpResponse.text('', {
					headers: { Location: 'https://imaxstore.com/checkouts/chk' },
					status: 302,
				}),
			),
		);

		const result = await attemptPurchase(
			ctxWith({ DRY_RUN: '0' }, fixtureProfile()),
			snapshot,
		);
		expect(result.isErr()).toBe(true);
		if (!result.isErr()) return;
		expect(result.error._tag).toBe('CheckoutError');
		if (result.error._tag !== 'CheckoutError') return;
		expect(result.error.step).toBe('submit');
	});
});
