import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '~/router';

const ADMIN_HEADERS = {
	Authorization: 'Bearer test-admin-key',
	'Content-Type': 'application/json',
};

const TENANT_HEADERS = {
	'Content-Type': 'application/json',
	'X-Tenant-Slug': 'test-pt',
};

describe('Client Routes', () => {
	beforeEach(async () => {
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM clients').run();
		await env.CONTROL_PLANE_DB.prepare('DELETE FROM tenants').run();

		// Create a test tenant
		await app.request(
			'/admin/tenants',
			{
				body: JSON.stringify({
					name: 'Test PT',
					ownerEmail: 'pt@example.com',
					slug: 'test-pt',
				}),
				headers: ADMIN_HEADERS,
				method: 'POST',
			},
			env,
		);
	});

	describe('POST /v1/clients', () => {
		it('creates a client', async () => {
			const res = await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						email: 'client@example.com',
						firstName: 'John',
						lastName: 'Doe',
						phone: '07123456789',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(201);

			const body = await res.json();
			expect(body.error).toBeNull();
			expect(body.data.firstName).toBe('John');
			expect(body.data.lastName).toBe('Doe');
			expect(body.data.id).toMatch(/^cli_/);
			expect(body.data.status).toBe('active');
		});

		it('validates required fields', async () => {
			const res = await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						email: 'client@example.com',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			expect(res.status).toBe(400);
		});
	});

	describe('GET /v1/clients', () => {
		it('lists clients', async () => {
			for (const name of ['Alice', 'Bob']) {
				await app.request(
					'/v1/clients',
					{
						body: JSON.stringify({
							firstName: name,
							lastName: 'Smith',
						}),
						headers: TENANT_HEADERS,
						method: 'POST',
					},
					env,
				);
			}

			const res = await app.request(
				'/v1/clients',
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(2);
			expect(body.cursor).toBeNull();
		});

		it('filters by status', async () => {
			await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						firstName: 'Active',
						lastName: 'Client',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);

			const res = await app.request(
				'/v1/clients?status=inactive',
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data).toHaveLength(0);
		});
	});

	describe('GET /v1/clients/:id', () => {
		it('returns a single client', async () => {
			const createRes = await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						firstName: 'Jane',
						lastName: 'Doe',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/clients/${created.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.firstName).toBe('Jane');
		});

		it('returns 404 for non-existent client', async () => {
			const res = await app.request(
				'/v1/clients/cli_nonexistent',
				{ headers: TENANT_HEADERS },
				env,
			);
			expect(res.status).toBe(404);
		});
	});

	describe('PATCH /v1/clients/:id', () => {
		it('updates a client', async () => {
			const createRes = await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						firstName: 'Original',
						lastName: 'Name',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/clients/${created.data.id}`,
				{
					body: JSON.stringify({ firstName: 'Updated' }),
					headers: TENANT_HEADERS,
					method: 'PATCH',
				},
				env,
			);
			expect(res.status).toBe(200);

			const body = await res.json();
			expect(body.data.firstName).toBe('Updated');
			expect(body.data.lastName).toBe('Name');
		});
	});

	describe('DELETE /v1/clients/:id', () => {
		it('archives a client (soft delete)', async () => {
			const createRes = await app.request(
				'/v1/clients',
				{
					body: JSON.stringify({
						firstName: 'ToDelete',
						lastName: 'Client',
					}),
					headers: TENANT_HEADERS,
					method: 'POST',
				},
				env,
			);
			const created = await createRes.json();

			const res = await app.request(
				`/v1/clients/${created.data.id}`,
				{ headers: TENANT_HEADERS, method: 'DELETE' },
				env,
			);
			expect(res.status).toBe(200);

			// Verify client is archived, not hard-deleted
			const getRes = await app.request(
				`/v1/clients/${created.data.id}`,
				{ headers: TENANT_HEADERS },
				env,
			);
			const client = await getRes.json();
			expect(client.data.status).toBe('archived');
		});
	});
});
