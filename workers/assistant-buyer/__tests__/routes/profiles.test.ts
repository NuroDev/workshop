import { env } from 'cloudflare:workers';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '~/db';
import { checkoutProfiles } from '~/db/schema';
import { app } from '~/router';
import { decrypt } from '~/utils/crypto';

const client = testClient(app, env);

describe('profiles API', () => {
	beforeEach(async () => {
		await db.delete(checkoutProfiles);
	});

	it('creates a profile with an encrypted card + exposes only masked data', async () => {
		const res = await client.api.profiles.$post({
			json: {
				card: {
					cvv: '123',
					expiryMonth: 11,
					expiryYear: 2028,
					name: 'Jane Doe',
					number: '4242 4242 4242 4242',
				},
				label: 'Personal',
			},
		});
		expect(res.status).toBe(201);
		const body = await res.json();

		expect(body.data.cardLast4).toBe('4242');
		expect(body.data.cardBrand).toBe('visa');
		expect(body.data.hasCard).toBe(true);
		expect(body.data.hasShippingAddress).toBe(false);
		// Ensure the public response never includes ciphertext
		expect(body.data).not.toHaveProperty('cardCiphertext');
		expect(body.data).not.toHaveProperty('cardIv');

		// Verify the ciphertext in the DB actually decrypts to the original card.
		const [row] = await db.select().from(checkoutProfiles);
		expect(row).toBeDefined();
		const plaintext = await decrypt(
			{ ciphertext: row!.cardCiphertext!, iv: row!.cardIv! },
			env.ENCRYPTION_KEY,
		);
		expect(JSON.parse(plaintext)).toMatchObject({ number: '4242 4242 4242 4242' });
	});

	it('allows updating a shipping address via the dedicated endpoint', async () => {
		const createRes = await client.api.profiles.$post({
			json: { label: 'Starter' },
		});
		const { data: created } = await createRes.json();

		const shippingRes = await client.api.profiles[':id'].shipping.$put({
			json: {
				city: 'London',
				country: 'GB',
				line1: '1 Test Lane',
				name: 'Jane Doe',
				postalCode: 'SW1A 1AA',
			},
			param: { id: created.id },
		});
		expect(shippingRes.status).toBe(200);
		const updated = await shippingRes.json();
		expect(updated.data!.hasShippingAddress).toBe(true);
		expect(updated.data!.shippingName).toBe('Jane Doe');
	});

	it('renames a profile via PATCH', async () => {
		const createRes = await client.api.profiles.$post({
			json: { label: 'First' },
		});
		const { data: created } = await createRes.json();

		const patchRes = await client.api.profiles[':id'].$patch({
			json: { label: 'Second' },
			param: { id: created.id },
		});
		expect(patchRes.status).toBe(200);
		const patched = await patchRes.json();
		expect(patched.data!.label).toBe('Second');
	});

	it('returns 404 for a missing profile on PATCH', async () => {
		const res = await client.api.profiles[':id'].$patch({
			json: { label: 'x' },
			param: { id: 'not-real' },
		});
		expect(res.status).toBe(404);
	});
});
