import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '~/router';

const ADMIN_HEADERS = {
	Authorization: 'Bearer test-admin-key',
	'Content-Type': 'application/json',
};

describe('Admin Routes', () => {
	beforeEach(async () => {
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM tenants').run();
	});

	describe('POST /admin/tenants', () => {
		it('rejects unauthenticated requests', async () => {
			const res = await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'Test Gym',
						ownerEmail: 'test@example.com',
						slug: 'test-gym',
					}),
					headers: { 'Content-Type': 'application/json' },
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(401);
		});

		it('creates a tenant', async () => {
			const res = await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'Coach Mike Training',
						ownerEmail: 'mike@example.com',
						slug: 'coach-mike',
					}),
					headers: ADMIN_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.slug).toBe('coach-mike');
			expect(body.data.name).toBe('Coach Mike Training');
			expect(body.data.status).toBe('active');
			expect(body.data.plan).toBe('trial');
			expect(body.data.id).toMatch(/^ten_/);
		});

		it('rejects duplicate slugs', async () => {
			await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'First',
						ownerEmail: 'first@example.com',
						slug: 'duplicate',
					}),
					headers: ADMIN_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'Second',
						ownerEmail: 'second@example.com',
						slug: 'duplicate',
					}),
					headers: ADMIN_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(409);
		});

		it('validates slug format', async () => {
			const res = await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'Test',
						ownerEmail: 'test@example.com',
						slug: 'INVALID SLUG!',
					}),
					headers: ADMIN_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(400);
		});
	});

	describe('GET /admin/tenants', () => {
		it('lists tenants', async () => {
			for (const slug of ['gym-a', 'gym-b']) {
				await app.request(
					'/admin/tenants',
					{
						body: JSON.stringify({
							name: slug,
							ownerEmail: `${slug}@example.com`,
							slug,
						}),
						headers: ADMIN_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request(
				'/admin/tenants',
				{ headers: ADMIN_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(2);
		});
	});

	describe('PATCH /admin/tenants/:id', () => {
		it('updates a tenant', async () => {
			const createRes = await app.request(
				'/admin/tenants',
				{
					body: JSON.stringify({
						name: 'Original',
						ownerEmail: 'test@example.com',
						slug: 'update-me',
					}),
					headers: ADMIN_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/admin/tenants/${created.data.id}`,
				{
					body: JSON.stringify({
						name: 'Updated Name',
						plan: 'pro',
					}),
					headers: ADMIN_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.name).toBe('Updated Name');
			expect(body.data.plan).toBe('pro');
		});
	});
});
