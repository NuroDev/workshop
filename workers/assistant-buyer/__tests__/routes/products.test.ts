import { env } from 'cloudflare:workers';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '~/db';
import { products } from '~/db/schema';
import { app } from '~/router';

const client = testClient(app, env);

describe('products API', () => {
	beforeEach(async () => {
		await db.delete(products);
	});

	it('creates a product and lists it', async () => {
		const createRes = await client.api.products.$post({
			json: {
				mode: 'notify',
				priority: 'hot',
				site: 'imax',
				url: 'https://imaxstore.com/products/example',
			},
		});
		expect(createRes.status).toBe(201);
		const created = await createRes.json();
		expect(created.data.url).toBe('https://imaxstore.com/products/example');
		expect(created.data.intervalSeconds).toBe(10); // hot default

		const listRes = await client.api.products.$get();
		const list = await listRes.json();
		expect(list.data).toHaveLength(1);
		expect(list.data[0]!.id).toBe(created.data.id);
	});

	it('defaults slow-tier interval to 60s', async () => {
		const res = await client.api.products.$post({
			json: {
				mode: 'notify',
				priority: 'slow',
				site: 'imax',
				url: 'https://imaxstore.com/products/slow',
			},
		});
		const body = await res.json();
		expect(body.data.intervalSeconds).toBe(60);
	});

	it('updates a product', async () => {
		const createRes = await client.api.products.$post({
			json: {
				mode: 'notify',
				priority: 'slow',
				site: 'imax',
				url: 'https://imaxstore.com/products/x',
			},
		});
		const { data: created } = await createRes.json();

		const patchRes = await client.api.products[':id'].$patch({
			json: { mode: 'auto', title: 'Cool poster' },
			param: { id: created.id },
		});
		expect(patchRes.status).toBe(200);
		const patched = await patchRes.json();
		expect(patched.data!.mode).toBe('auto');
		expect(patched.data!.title).toBe('Cool poster');
	});

	it('deletes a product', async () => {
		const createRes = await client.api.products.$post({
			json: {
				mode: 'notify',
				priority: 'slow',
				site: 'imax',
				url: 'https://imaxstore.com/products/gone',
			},
		});
		const { data: created } = await createRes.json();

		const deleteRes = await client.api.products[':id'].$delete({
			param: { id: created.id },
		});
		expect(deleteRes.status).toBe(204);

		const listRes = await client.api.products.$get();
		const list = await listRes.json();
		expect(list.data).toHaveLength(0);
	});

	it('rejects invalid intervals', async () => {
		const res = await client.api.products.$post({
			json: {
				intervalSeconds: 1,
				mode: 'notify',
				priority: 'hot',
				site: 'imax',
				url: 'https://imaxstore.com/products/x',
			},
		});
		expect(res.status).toBe(400);
	});
});
